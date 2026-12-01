import express from "express";
import cors from "cors";
import { Chess } from "chess.js";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "node:process";
const dir = path.dirname(fileURLToPath(import.meta.url));
try {
  loadEnvFile(path.resolve(dir, "../.env"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));
const base = "https://api.chess.com/pub/player/";
async function chessFetch(url) {
  const r = await fetch(url, {
    headers: {
      "User-Agent":
        process.env.CHESS_USER_AGENT ||
        "ChessLab/1.2 (independent chess training project)",
      Accept: "application/json",
    },
  });
  if (!r.ok) {
    const err = new Error(
      r.status === 404
        ? "Player not found on Chess.com"
        : `Chess.com returned HTTP ${r.status}`,
    );
    err.status = r.status;
    throw err;
  }
  return r.json();
}
app.get("/api/player/:username", async (req, res) => {
  try {
    const name = encodeURIComponent(req.params.username);
    const [profile, stats, archives] = await Promise.all([
      chessFetch(base + name),
      chessFetch(base + name + "/stats"),
      chessFetch(base + name + "/games/archives"),
    ]);
    res.json({ profile, stats, archives: archives.archives || [] });
  } catch (e) {
    res.status(e.status || 502).json({ error: e.message });
  }
});
app.get("/api/games/:username", async (req, res) => {
  try {
    const name = encodeURIComponent(req.params.username);
    const archives = await chessFetch(base + name + "/games/archives");
    const count = Math.max(1, Math.min(12, Number(req.query.months) || 3));
    const urls = (archives.archives || []).slice(-count).reverse();
    let games = [];
    for (const url of urls) {
      const data = await chessFetch(url);
      games.push(...(data.games || []));
    }
    games.sort((a, b) => (b.end_time || 0) - (a.end_time || 0));
    res.json({
      games: games.slice(
        0,
        Math.max(1, Math.min(500, Number(req.query.limit) || 150)),
      ),
      months: urls.length,
    });
  } catch (e) {
    res.status(e.status || 502).json({ error: e.message });
  }
});
const ENGINE = process.env.STOCKFISH_PATH || "stockfish";
function analyzeFens(fens, depth = 12) {
  return new Promise((resolve, reject) => {
    const engine = spawn(ENGINE, [], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    let finished = false,
      idx = 0,
      last = null,
      buffer = "",
      timer,
      phase = "uci";
    const results = [];
    const done = (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      engine.kill();
      err ? reject(err) : resolve(results);
    };
    engine.on("error", (e) =>
      done(
        new Error(
          `Could not start Stockfish. Check STOCKFISH_PATH: ${e.message}`,
        ),
      ),
    );
    engine.stdin.on("error", (e) =>
      done(new Error(`Stockfish communication error: ${e.message}`)),
    );
    engine.stderr.resume();
    engine.on("exit", () => {
      if (!finished) done(new Error("Stockfish exited unexpectedly"));
    });
    timer = setTimeout(
      () =>
        done(
          new Error("Analysis timed out. Try depth 8."),
        ),
      300000,
    );
    const send = (cmd) => {
      if (!finished) engine.stdin.write(cmd + "\n");
    };
    const next = () => {
      if (idx >= fens.length) {
        done();
        return;
      }
      phase = "search";
      last = null;
      send("position fen " + fens[idx]);
      send("go depth " + depth);
    };
    engine.stdout.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop();
      for (const raw of lines) {
        if (finished) break;
        const line = raw.trim();
        if (phase === "uci" && line === "uciok") {
          phase = "ready";
          send("isready");
          continue;
        }
        if (phase === "ready" && line === "readyok") {
          next();
          continue;
        }
        if (phase !== "search") continue;
        if (
          line.startsWith("info ") &&
          line.includes(" score ") &&
          !/\b(lowerbound|upperbound)\b/.test(line)
        ) {
          const cp = line.match(/ score cp (-?\d+)/),
            mate = line.match(/ score mate (-?\d+)/);
          if (cp || mate) {
            const currentDepth = Number(line.match(/\bdepth (\d+)/)?.[1] || 0);
            const pv = line.match(/\bpv (.+)$/)?.[1]?.trim().split(/\s+/) || [];
            if (!last || currentDepth >= (last.depth || 0)) {
              last = {
                cp: cp ? Number(cp[1]) : null,
                mate: mate ? Number(mate[1]) : null,
                depth: currentDepth,
                pv: pv.length ? pv : last?.pv || [],
              };
            }
          }
        }
        if (line.startsWith("bestmove ")) {
          const best = line.split(/\s+/)[1];
          const position = new Chess(fens[idx]);
          if (position.isCheckmate()) last = { cp: null, mate: 0 };
          else if (position.isDraw()) last = { cp: 0, mate: null };
          if (!last) {
            done(
              new Error("Stockfish did not return an evaluation for a position."),
            );
            break;
          }
          const validBest = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(best)
            ? best
            : null;
          results.push({
            cp: last.cp,
            mate: last.mate,
            best: validBest,
            pv: validBest && last.pv?.[0] === validBest ? last.pv : [],
          });
          idx++;
          next();
        }
      }
    });
    send("uci");
  });
}
function moveToSan(fen, uci) {
  if (!uci || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  try {
    const chess = new Chess(fen);
    return chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      ...(uci[4] ? { promotion: uci[4] } : {}),
    }).san;
  } catch {
    return null;
  }
}
function formatLine(fen, pv, limit = 8) {
  if (!Array.isArray(pv) || !pv.length) return null;
  const chess = new Chess(fen);
  const result = [];
  let number = Number(fen.split(" ")[5]) || 1;
  let turn = fen.split(" ")[1];
  for (const uci of pv.slice(0, limit)) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) break;
    try {
      const move = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        ...(uci[4] ? { promotion: uci[4] } : {}),
      });
      if (turn === "w") result.push(`${number}. ${move.san}`);
      else if (!result.length) result.push(`${number}... ${move.san}`);
      else result.push(move.san);
      if (turn === "b") number++;
      turn = turn === "w" ? "b" : "w";
    } catch {
      break;
    }
  }
  return result.length ? result.join(" ") : null;
}
function whiteScore(e, turn) {
  const value = e.mate !== null ? (e.mate > 0 ? 10000 : -10000) : (e.cp ?? 0);
  return value * (turn === "w" ? 1 : -1);
}
function winProb(cp) {
  return 1 / (1 + Math.exp(-cp / 165));
}
function classify(loss, bestPlayed) {
  if (bestPlayed) return { key: "best", label: "Best", symbol: "★" };
  if (loss < 0.065)
    return { key: "excellent", label: "Excellent", symbol: "!" };
  if (loss < 0.12) return { key: "good", label: "Good", symbol: "✓" };
  if (loss < 0.22)
    return { key: "inaccuracy", label: "Inaccuracy", symbol: "?!" };
  if (loss < 0.38) return { key: "mistake", label: "Mistake", symbol: "?" };
  return { key: "blunder", label: "Blunder", symbol: "??" };
}
app.post("/api/analyze", async (req, res) => {
  try {
    const { pgn, depth = 12 } = req.body;
    if (typeof pgn !== "string" || pgn.length > 50000)
      return res.status(400).json({ error: "Invalid PGN" });
    const chess = new Chess();
    chess.loadPgn(pgn);
    const moves = chess.history({ verbose: true });
    if (!moves.length)
      return res.status(400).json({ error: "Game has no moves" });
    if (moves.length > 180)
      return res
        .status(400)
        .json({ error: "Game is too long (maximum 180 half-moves)" });
    const replay = new Chess(moves[0].before);
    const fens = [replay.fen()];
    for (const move of moves) {
      replay.move(move);
      fens.push(replay.fen());
    }
    const actualDepth = Math.max(
      6,
      Math.min(18, Math.trunc(Number(depth) || 12)),
    );
    const scores = await analyzeFens(fens, actualDepth);
    const annotated = moves.map((m, i) => {
      const before = scores[i],
        after = scores[i + 1],
        side = m.color;
      const sign = side === "w" ? 1 : -1;
      const beforeCp = whiteScore(before, fens[i].split(" ")[1]) * sign,
        afterWhite = whiteScore(after, fens[i + 1].split(" ")[1]),
        afterCp = afterWhite * sign;
      const loss = Math.max(0, winProb(beforeCp) - winProb(afterCp));
      const bestPlayed = before.best === m.from + m.to + (m.promotion || "");
      return {
        ...classify(loss, bestPlayed),
        san: m.san,
        from: m.from,
        to: m.to,
        loss: Math.round(loss * 1000) / 10,
        eval: afterWhite / 100,
        best: before.best,
        bestSan: moveToSan(fens[i], before.best),
        bestLine: formatLine(fens[i], before.pv),
        replyLine: formatLine(fens[i + 1], after.pv, 6),
        beforeFen: fens[i],
        afterFen: fens[i + 1],
        evalBefore: Math.round(whiteScore(before, fens[i].split(" ")[1])) / 100,
        ply: i + 1,
        color: side,
      };
    });
    const white = annotated.filter((m) => m.color === "w"),
      black = annotated.filter((m) => m.color === "b");
    const accuracy = (arr) =>
      arr.length
        ? Math.round(
            (1000 *
              arr.reduce(
                (sum, m) => sum + (1 - Math.min(1, m.loss / 100)),
                0,
              )) /
              arr.length,
          ) / 10
        : 0;
    res.json({
      moves: annotated,
      accuracy: { white: accuracy(white), black: accuracy(black) },
      depth: actualDepth,
    });
  } catch (e) {
    res.status(422).json({ error: e.message });
  }
});
app.get("/api/coach/status", (req, res) => {
  res.json({ enabled: Boolean(process.env.GROQ_API_KEY) });
});
app.post("/api/coach", async (req, res) => {
  try {
    const key = process.env.GROQ_API_KEY;
    if (!key) {
      return res.status(400).json({
        error: "Set GROQ_API_KEY on the server to enable the AI coach.",
      });
    }
    const { summary } = req.body || {};
    if (!summary || !Array.isArray(summary.games) || !summary.games.length) {
      return res.status(400).json({
        error: "Analyze at least one completed game before requesting coaching.",
      });
    }
    const context = JSON.stringify(summary);
    if (context.length > 60000) {
      return res.status(413).json({ error: "Coaching data is too large." });
    }
    const systemPrompt = `You are an expert chess teacher who explains the student's actual mistakes. Your job is NOT to summarize win rates or invent a generic training plan.
Use only the supplied game-by-game Stockfish analysis. The JSON contains the player's side, opponent, outcome, and specific critical moments with the played move, engine-recommended move, evaluation loss, the best engine line from the position BEFORE the move, and the engine's reply line AFTER the played move. The fields evalBeforeWhite and evalAfterWhite are pawn-unit scores from White's perspective (positive favors White). lossPercentagePoints measures the player's estimated winning-chance loss. These are limited-depth estimates, not guaranteed proofs.
Write in clear, encouraging English suitable for a beginner. Give practical chess lessons rather than vague advice. Do not claim to see tactics, hanging pieces, opening problems, or endgame weaknesses unless the supplied moves and variations actually support those claims. Never invent a move, variation, opponent, game result, or explanation of an unseen position. If the engine line is insufficient to establish why a move fails, explain the evaluation change and suggest examining the supplied position on the board rather than guessing.
Format the response in readable GitHub-flavored Markdown with these sections:
## What I found in your games: briefly identify how many games were analyzed and the most important concrete finding, not a long statistics recap.
## Learn from your own mistakes: explain 3 to 5 of the most instructive REAL critical moments. For each, identify the opponent and exact move notation, what the student played, what Stockfish recommended, the available engine variation, what changed in the evaluation, and one specific thought process to practice. If you have fewer than 3 usable moments, discuss only those available.
## Patterns to fix: mention recurring patterns only if supported by at least two specific examples; otherwise say there is not enough evidence yet. Distinguish observed facts from hypotheses.
## Practice with your own positions: give 2 to 3 short puzzles using the actual supplied positions by opponent and move number. Ask the student to find a better move. Include a separate **Answers** subsection with the supplied best SAN moves and a brief explanation grounded in the engine line.
## Your next 20-minute session: provide a focused and concrete routine based on those observed mistakes, with a checklist for the next game.
Keep the total response around 450-700 words. Prefer teaching and examples over generalities. Do not write tables.`;
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        temperature: 0.35,
        max_completion_tokens: 4500,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: context },
        ],
      }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error?.message || "Groq API error");
    const advice = data.choices?.[0]?.message?.content || "";
    if (!advice.trim()) {
      throw new Error("The AI coach returned an empty response. Try again.");
    }
    res.json({ advice });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});
app.use(express.static(path.resolve(dir, "../dist")));
app.get("*", (req, res) =>
  res.sendFile(path.resolve(dir, "../dist/index.html")),
);
app.listen(3001, () => console.log("ChessLab API: http://localhost:3001"));
