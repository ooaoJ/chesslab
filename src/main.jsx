import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Chess } from "chess.js";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  Search,
  LayoutDashboard,
  Gamepad2,
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  ExternalLink,
  TrendingUp,
  Trophy,
  Target,
  AlertTriangle,
  Sparkles,
  Menu,
  X,
  ArrowUpRight,
} from "lucide-react";
import "./style.css";
import {
  ReviewBoard,
  QualityLegend,
  MoveFeedback,
  QualityIcon,
} from "./ReviewBoard.jsx";
const API = "/api";
function gameId(game) {
  if (!game) return null;
  return (
    game.uuid ||
    game.url ||
    `${game.end_time}-${game.white?.username}-${game.black?.username}`
  );
}
function validGame(game) {
  if (!game?.pgn) return false;
  try {
    const chess = new Chess();
    chess.loadPgn(game.pgn);
    const length = chess.history().length;
    return length > 0 && length <= 180;
  } catch {
    return false;
  }
}
function buildCoachingGame(game, data, username, result) {
  const playerColor =
    game.white.username.toLowerCase() === username.toLowerCase() ? "w" : "b";
  const opponent = playerColor === "w" ? game.black.username : game.white.username;
  const ownMoves = data.moves.filter((move) => move.color === playerColor);
  const errors = ownMoves
    .filter((move) => ["inaccuracy", "mistake", "blunder"].includes(move.key))
    .sort((a, b) => b.loss - a.loss);
  const critical = (errors.length ? errors : [...ownMoves].sort((a, b) => b.loss - a.loss))
    .slice(0, 4)
    .sort((a, b) => a.ply - b.ply)
    .map((move) => ({
      ply: move.ply,
      move: `${Math.ceil(move.ply / 2)}${move.color === "w" ? "." : "..."} ${move.san}`,
      playedSan: move.san,
      classification: move.label,
      lossPercentagePoints: move.loss,
      evalBeforeWhite: move.evalBefore,
      evalAfterWhite: move.eval,
      bestSan: move.bestSan,
      bestLine: move.bestLine,
      replyLineAfterPlayedMove: move.replyLine,
      positionBeforeMove: move.beforeFen,
    }));
  return {
    id: gameId(game),
    opponent,
    playerSide: playerColor === "w" ? "White" : "Black",
    result,
    timeControl: game.time_class,
    date: game.end_time ? new Date(game.end_time * 1000).toISOString().slice(0, 10) : null,
    analysisDepth: data.depth,
    playerAccuracyEstimate: data.accuracy[playerColor === "w" ? "white" : "black"],
    moveCounts: {
      blunders: ownMoves.filter((move) => move.key === "blunder").length,
      mistakes: ownMoves.filter((move) => move.key === "mistake").length,
      inaccuracies: ownMoves.filter((move) => move.key === "inaccuracy").length,
    },
    criticalMoments: critical,
  };
}
function App() {
  const [username, setUsername] = useState(
    localStorage.getItem("chesslab-user") || "",
  );
  const [input, setInput] = useState(username);
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState(null);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("dashboard");
  const [selected, setSelected] = useState(null);
  const [ply, setPly] = useState(0);
  const [flip, setFlip] = useState(false);
  const [analysis, setAnalysis] = useState({});
  const [analyzing, setAnalyzing] = useState(false);
  const [depth, setDepth] = useState(12);
  const [coach, setCoach] = useState("");
  const [coaching, setCoaching] = useState(false);
  const [coachCount, setCoachCount] = useState(3);
  const [coachProgress, setCoachProgress] = useState("");
  const [coachCases, setCoachCases] = useState([]);
  const [coachMeta, setCoachMeta] = useState(null);
  const [filter, setFilter] = useState("all");
  const [menu, setMenu] = useState(false);
  const [months, setMonths] = useState(3);
  async function load(name = input) {
    name = name.trim().replace(/^@/, "");
    if (!name) return;
    setLoading(true);
    setError("");
    setCoach("");
    setCoachCases([]);
    setCoachMeta(null);
    try {
      const p = await fetch(`${API}/player/${encodeURIComponent(name)}`);
      const data = await p.json();
      if (!p.ok) throw Error(data.error || "Failed to load player");
      const g = await fetch(
        `${API}/games/${encodeURIComponent(name)}?months=${months}&limit=500`,
      );
      const gd = await g.json();
      if (!g.ok) throw Error(gd.error || "Failed to load games");
      setUsername(name);
      setInput(name);
      localStorage.setItem("chesslab-user", name);
      setProfile(data.profile);
      setStats(data.stats);
      setGames(gd.games || []);
      setAnalysis({});
      setSelected(null);
      setTab("dashboard");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (username) load(username);
  }, []);
  const selectedId = gameId(selected);
  const currentAnalysis = analysis[selectedId];
  const parsed = useMemo(() => {
    if (!selected?.pgn) return null;
    try {
      const c = new Chess();
      c.loadPgn(selected.pgn);
      return { moves: c.history({ verbose: true }), headers: c.header() };
    } catch {
      return null;
    }
  }, [selected]);
  const board = useMemo(() => {
    const c = new Chess(parsed?.moves[0]?.before || undefined);
    for (let i = 0; i < Math.min(ply, parsed?.moves.length || 0); i++)
      c.move(parsed.moves[i]);
    return c;
  }, [parsed, ply]);
  useEffect(() => {
    if (tab !== "review" || !selected) return;
    const handle = (e) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(
          document.activeElement?.tagName,
        ) ||
        document.activeElement?.isContentEditable
      )
        return;
      const max = parsed?.moves.length || 0;
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
        e.preventDefault();
        setPly((n) =>
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? max
              : e.key === "ArrowLeft"
                ? Math.max(0, n - 1)
                : Math.min(max, n + 1),
        );
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [tab, selected, parsed]);
  useEffect(() => {
    if (tab === "review" && ply > 0) {
      const el = document.querySelector(".moves-scroll .move-cell.selected");
      const sc = el?.closest(".moves-scroll");
      if (el && sc) {
        const r = el.getBoundingClientRect(),
          b = sc.getBoundingClientRect();
        if (r.top < b.top) sc.scrollTop -= b.top - r.top;
        else if (r.bottom > b.bottom) sc.scrollTop += r.bottom - b.bottom;
      }
    }
  }, [ply, tab, selected]);
  const history = useMemo(
    () =>
      [...games]
        .sort((a, b) => (a.end_time || 0) - (b.end_time || 0))
        .map((g) => {
          const side =
            g.white.username.toLowerCase() === username.toLowerCase()
              ? "white"
              : "black";
          return {
            date: new Date((g.end_time || 0) * 1000).toLocaleDateString(
              "en-US",
              { day: "2-digit", month: "2-digit" },
            ),
            rating: g[side].rating,
            time: g.end_time,
            type: g.time_class,
          };
        }),
    [games, username],
  );
  const filtered = games.filter(
    (g) => filter === "all" || g.time_class === filter,
  );
  const summary = useMemo(() => {
    let wins = 0,
      losses = 0,
      draws = 0;
    games.forEach((g) => {
      const s =
        g.white.username.toLowerCase() === username.toLowerCase()
          ? "white"
          : "black";
      if (g[s].result === "win") wins++;
      else if (
        [
          "agreed",
          "repetition",
          "stalemate",
          "insufficient",
          "50move",
          "timevsinsufficient",
        ].includes(g[s].result)
      )
        draws++;
      else losses++;
    });
    return {
      wins,
      losses,
      draws,
      total: games.length,
      rate: games.length ? Math.round((100 * wins) / games.length) : 0,
    };
  }, [games, username]);
  const lessons = useMemo(() => {
    const all = Object.values(analysis).flatMap((a) => a.moves || []);
    const blunders = all.filter((x) => x.key === "blunder").length,
      errors = all.filter((x) => x.key === "mistake").length;
    return [
      {
        title: "Tactical awareness",
        detail: blunders
          ? `${blunders} blunders found in analyzed games. Practice forks, pins, and spotting undefended pieces.`
          : "Solve tactical puzzles daily to reduce serious mistakes.",
        tag: "Tactics",
        icon: Target,
      },
      {
        title: "Decision-making",
        detail: errors
          ? `${errors} mistakes detected. Before each move, look for threats and captures.`
          : "Build a habit of checking threats and your opponent's possible replies.",
        tag: "Calculation",
        icon: Sparkles,
      },
      {
        title: "Consistency",
        detail: `You won ${summary.rate}% of your ${summary.total} imported games. Review your losses to identify recurring patterns.`,
        tag: "Routine",
        icon: TrendingUp,
      },
    ];
  }, [analysis, summary]);
  function openGame(g) {
    setSelected(g);
    setPly(0);
    setFlip(g.black.username.toLowerCase() === username.toLowerCase());
    setTab("review");
    setMenu(false);
  }
  async function runAnalysis() {
    if (!selected) return;
    setAnalyzing(true);
    setError("");
    try {
      const r = await fetch(API + "/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pgn: selected.pgn, depth }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setAnalysis((a) => ({ ...a, [selectedId]: d }));
    } catch (e) {
      setError(e.message);
    } finally {
      setAnalyzing(false);
    }
  }
  async function askCoach() {
    if (coaching) return;
    setCoaching(true);
    setError("");
    setCoach("");
    setCoachCases([]);
    setCoachMeta(null);
    setCoachProgress("Checking AI coach configuration...");
    try {
      const statusResponse = await fetch(API + "/coach/status");
      const status = await statusResponse.json();
      if (!statusResponse.ok || !status.enabled) {
        throw Error("Add GROQ_API_KEY to your .env file and restart the server.");
      }
      const eligible = games.filter(validGame);
      if (!eligible.length) {
        throw Error("No completed games suitable for analysis were found.");
      }
      const recent = [...eligible].sort(
        (a, b) => (b.end_time || 0) - (a.end_time || 0),
      );
      const losses = recent.filter((game) => result(game) === "Loss");
      const draws = recent.filter((game) => result(game) === "Draw");
      const wins = recent.filter((game) => result(game) === "Win");
      const candidates = [
        ...recent.filter((game) => analysis[gameId(game)]?.moves?.length),
        ...losses.slice(0, Math.ceil(coachCount * 0.6)),
        ...wins.slice(0, 1),
        ...draws.slice(0, 1),
        ...losses,
        ...draws,
        ...wins,
      ];
      const seen = new Set();
      const chosen = candidates.filter((game) => {
        const id = gameId(game);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      }).slice(0, coachCount);
      const available = { ...analysis };
      const successful = [];
      let skipped = 0;
      for (let i = 0; i < chosen.length; i++) {
        const game = chosen[i];
        const id = gameId(game);
        if (!available[id]?.moves?.length) {
          const opponent =
            game.white.username.toLowerCase() === username.toLowerCase()
              ? game.black.username
              : game.white.username;
          setCoachProgress(
            `Analyzing game ${i + 1}/${chosen.length} vs ${opponent} with Stockfish (depth 8)...`,
          );
          try {
            const response = await fetch(API + "/analyze", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ pgn: game.pgn, depth: 8 }),
            });
            const data = await response.json();
            if (!response.ok) throw Error(data.error || "Analysis failed");
            available[id] = data;
            setAnalysis((previous) => ({ ...previous, [id]: data }));
          } catch {
            skipped++;
            continue;
          }
        }
        successful.push(buildCoachingGame(game, available[id], username, result(game)));
      }
      if (!successful.length) {
        throw Error("Stockfish could not analyze the selected games. Check STOCKFISH_PATH and try again.");
      }
      const cases = successful
        .flatMap((game) =>
          game.criticalMoments.map((moment) => ({
            ...moment,
            id: game.id,
            opponent: game.opponent,
            result: game.result,
          })),
        )
        .sort((a, b) => b.lossPercentagePoints - a.lossPercentagePoints)
        .slice(0, 8);
      setCoachProgress(`Teaching from ${successful.length} analyzed games...`);
      const response = await fetch(API + "/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: {
            player: username,
            results: summary,
            analyzedGameCount: successful.length,
            games: successful.map(({ id, ...game }) => game),
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "AI coaching failed");
      setCoach(data.advice);
      setCoachCases(cases);
      setCoachMeta({ games: successful.length, skipped, positions: cases.length });
    } catch (e) {
      setError(e.message);
    } finally {
      setCoachProgress("");
      setCoaching(false);
    }
  }
  function reviewCoachPosition(item) {
    const game = games.find((g) => gameId(g) === item.id);
    if (!game) return;
    openGame(game);
    setPly(Math.max(0, item.ply - 1));
  }
  function result(g) {
    const s =
      g.white.username.toLowerCase() === username.toLowerCase()
        ? "white"
        : "black";
    return g[s].result === "win"
      ? "Win"
      : [
            "agreed",
            "repetition",
            "stalemate",
            "insufficient",
            "50move",
            "timevsinsufficient",
          ].includes(g[s].result)
        ? "Draw"
        : "Loss";
  }
  const nav = [
    ["dashboard", "Overview", LayoutDashboard],
    ["games", "My games", Gamepad2],
    ["review", "Game review", Target],
    ["study", "My training", GraduationCap],
  ];
  return (
    <div className="app">
      <aside className={"sidebar " + (menu ? "open" : "")}>
        <div className="brand">
          <div className="brand-mark">♞</div>
          <div>
            chess<span>lab</span>
            <small>ANALYTICS STUDIO</small>
          </div>
          <button className="mobile-close" onClick={() => setMenu(false)}>
            <X size={20} />
          </button>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {nav.map(([id, label, Icon]) => (
            <button
              key={id}
              className={"nav-item " + (tab === id ? "active" : "")}
              onClick={() => {
                setTab(id);
                setMenu(false);
              }}
            >
              <Icon size={19} />
              {label}
              {tab === id && <span className="active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <Sparkles size={18} />
            <strong>Your next level starts here.</strong>
            <span>Analyze. Learn. Improve.</span>
          </div>
          <div className="side-foot">CHESSLAB v1.1 · INDEPENDENT</div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <button className="hamb" onClick={() => setMenu(true)}>
            <Menu />
          </button>
          <div className="breadcrumb">
            PLATFORM <span>/</span>{" "}
            <b>{nav.find((n) => n[0] === tab)?.[1]}</b>
          </div>
          <div className="top-right">
            <div className="live">
              <span /> CHESS ANALYSIS
            </div>
            <div className="avatar">{username?.[0]?.toUpperCase() || "♞"}</div>
          </div>
        </header>
        <div className="content">
          <div className="page-head">
            <div>
              <div className="eyebrow">✦ INSIGHTS FOR YOUR GAME</div>
              <h1>
                {tab === "dashboard"
                  ? "Your chess, in perspective."
                  : tab === "games"
                    ? "Your game history."
                    : tab === "review"
                      ? "Analysis lab."
                      : "Your improvement journey."}
              </h1>
              <p>
                {tab === "dashboard"
                  ? "Discover your patterns, track your progress, and find your next step."
                  : tab === "games"
                    ? "Every game tells a story. Choose one to explore."
                    : tab === "review"
                      ? "Review every move and understand your decisions."
                      : "A study plan built around your performance."}
              </p>
            </div>
            {profile && (
              <div className="player-chip">
                {profile.avatar ? (
                  <img src={profile.avatar} />
                ) : (
                  <div className="avatar">{username[0].toUpperCase()}</div>
                )}
                <div>
                  <b>{profile.username}</b>
                  <span>Chess.com connected</span>
                </div>
                <span className="connected">●</span>
              </div>
            )}
          </div>
          <div className="search-panel">
            <div className="search-icon">
              <Search size={21} />
            </div>
            <div className="search-content">
              <label>SEARCH PLAYER</label>
              <input
                placeholder="Enter your Chess.com username..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && load()}
              />
            </div>
            <select
              value={months}
              onChange={(e) => setMonths(+e.target.value)}
              aria-label="Months of history"
            >
              <option value="1">1 month</option>
              <option value="3">3 months</option>
              <option value="6">6 months</option>
              <option value="12">12 months</option>
            </select>
            <button
              className="primary"
              onClick={() => load()}
              disabled={loading}
            >
              {loading ? (
                <RefreshCw className="spin" size={17} />
              ) : (
                <ArrowUpRight size={18} />
              )}{" "}
              {loading ? "Importing..." : "Analyze player"}
            </button>
          </div>
          {error && (
            <div className="error">
              <AlertTriangle size={17} />
              {error}
              <button onClick={() => setError("")}>×</button>
            </div>
          )}
          {!profile && !loading ? (
            <div className="welcome">
              <div className="welcome-icon">♞</div>
              <h2>Ready to take your game to the next level?</h2>
              <p>
                Enter your Chess.com username above to import your
                games and unlock your performance dashboard.
              </p>
              <div className="welcome-features">
                <span>✓ Real game history</span>
                <span>✓ Stockfish</span>
                <span>✓ Personalized training</span>
              </div>
            </div>
          ) : null}
          {profile && tab === "dashboard" && (
            <>
              <div className="section-caption">
                YOUR PERFORMANCE <span>· LAST {months} MONTHS IMPORTED</span>
              </div>
              <div className="stats-grid">
                <Metric
                  icon={Trophy}
                  label="GAMES"
                  value={summary.total}
                  detail="In the imported period"
                />
                <Metric
                  icon={TrendingUp}
                  label="WIN RATE"
                  value={summary.rate + "%"}
                  detail={`${summary.wins} wins · ${summary.draws} draws`}
                />
                <Metric
                  icon={Target}
                  label="RAPID RATING"
                  value={stats?.chess_rapid?.last?.rating ?? "—"}
                  detail={`Peak ${stats?.chess_rapid?.best?.rating ?? "—"}`}
                />
                <Metric
                  icon={Sparkles}
                  label="RATING BLITZ"
                  value={stats?.chess_blitz?.last?.rating ?? "—"}
                  detail={`Peak ${stats?.chess_blitz?.best?.rating ?? "—"}`}
                />
              </div>
              <div className="dashboard-grid">
                <section className="panel chart-panel">
                  <div className="panel-head">
                    <div>
                      <div className="tiny">PERFORMANCE OVER TIME</div>
                      <h2>Rating progression</h2>
                    </div>
                    <div className="pill">Imported history</div>
                  </div>
                  <div className="chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={history.filter(
                          (_, i) =>
                            i % Math.max(1, Math.floor(history.length / 70)) ===
                            0,
                        )}
                        margin={{ top: 15, right: 12, bottom: 0, left: -20 }}
                      >
                        <CartesianGrid
                          stroke="#27313c"
                          strokeDasharray="3 5"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="date"
                          tick={{ fill: "#758393", fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          minTickGap={28}
                        />
                        <YAxis
                          tick={{ fill: "#758393", fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          domain={["auto", "auto"]}
                        />
                        <Tooltip
                          contentStyle={{
                            background: "#19232d",
                            border: "1px solid #34414b",
                            borderRadius: 12,
                            color: "#fff",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="rating"
                          stroke="#a5db82"
                          strokeWidth={2.6}
                          dot={false}
                          activeDot={{ r: 5, fill: "#b4ef91" }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="chart-note">
                    Rating recorded after each game · combined time controls
                  </div>
                </section>
                <section className="panel result-panel">
                  <div className="panel-head">
                    <div>
                      <div className="tiny">RESULTS</div>
                      <h2>Your results</h2>
                    </div>
                  </div>
                  <div
                    className="donut"
                    style={{
                      background: `conic-gradient(#a9d987 0 ${summary.total ? (summary.wins / summary.total) * 100 : 0}%,#e3b66e 0 ${summary.total ? ((summary.wins + summary.draws) / summary.total) * 100 : 0}%,#e47d7b 0)`,
                    }}
                  >
                    <div>
                      <strong>{summary.total}</strong>
                      <span>GAMES</span>
                    </div>
                  </div>
                  <div className="legend">
                    <div>
                      <i style={{ background: "#a9d987" }} />
                      Wins <b>{summary.wins}</b>
                    </div>
                    <div>
                      <i style={{ background: "#e3b66e" }} />
                      Draws <b>{summary.draws}</b>
                    </div>
                    <div>
                      <i style={{ background: "#e47d7b" }} />
                      Losses <b>{summary.losses}</b>
                    </div>
                  </div>
                </section>
              </div>
              <div className="section-row">
                <div>
                  <div className="tiny">RECENT SESSIONS</div>
                  <h2>Recent games</h2>
                </div>
                <button className="text-btn" onClick={() => setTab("games")}>
                  View all <ArrowUpRight size={16} />
                </button>
              </div>
              <GameList
                games={games.slice(0, 5)}
                username={username}
                result={result}
                openGame={openGame}
              />
            </>
          )}
          {profile && tab === "games" && (
            <>
              <div className="section-row">
                <h2>{filtered.length} games found</h2>
                <select
                  className="filter"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All time controls</option>
                  <option value="rapid">Rapid</option>
                  <option value="blitz">Blitz</option>
                  <option value="bullet">Bullet</option>
                  <option value="daily">Daily</option>
                </select>
              </div>
              <GameList
                games={filtered}
                username={username}
                result={result}
                openGame={openGame}
              />
            </>
          )}
          {profile &&
            tab === "review" &&
            (!selected ? (
              <div className="empty">
                <Gamepad2 size={38} />
                <h2>Choose a game</h2>
                <p>
                  Open your game history to select a game and start
                  reviewing it.
                </p>
                <button className="primary" onClick={() => setTab("games")}>
                  View games
                </button>
              </div>
            ) : (
              <div className="review-grid">
                <section className="panel board-panel">
                  <div className="board-top">
                    <div>
                      <div className="tiny">GAME REVIEW</div>
                      <h2>
                        {selected.white.username} <span>vs</span>{" "}
                        {selected.black.username}
                      </h2>
                    </div>
                    <button
                      className="icon-btn"
                      onClick={() => setFlip((f) => !f)}
                      title="Flip board"
                    >
                      <RefreshCw size={18} />
                    </button>
                  </div>
                  <ReviewBoard
                    board={board}
                    flip={flip}
                    last={parsed?.moves[ply - 1]}
                    tag={currentAnalysis?.moves[ply - 1]}
                  />
                  <MoveFeedback
                    tag={currentAnalysis?.moves[ply - 1]}
                    last={parsed?.moves[ply - 1]}
                    analyzing={analyzing}
                  />
                  <div className="board-controls">
                    <button
                      title="First move"
                      aria-label="First move"
                      disabled={ply === 0}
                      onClick={() => setPly(0)}
                    >
                      <ChevronsLeft />
                    </button>
                    <button
                      title="Previous move"
                      aria-label="Previous move"
                      disabled={ply === 0}
                      onClick={() => setPly(Math.max(0, ply - 1))}
                    >
                      <ChevronLeft />
                    </button>
                    <div className="move-count">
                      {ply === 0
                        ? "Starting position"
                        : `Move ${parsed?.moves[ply - 1]?.before?.split(" ")[5] || Math.ceil(ply / 2)} · ${parsed?.moves[ply - 1]?.color === "w" ? "White" : "Black"}`}
                    </div>
                    <button
                      title="Next move"
                      aria-label="Next move"
                      disabled={ply >= (parsed?.moves.length || 0)}
                      onClick={() =>
                        setPly(Math.min(parsed?.moves.length || 0, ply + 1))
                      }
                    >
                      <ChevronRight />
                    </button>
                    <button
                      title="Last move"
                      aria-label="Last move"
                      disabled={ply >= (parsed?.moves.length || 0)}
                      onClick={() => setPly(parsed?.moves.length || 0)}
                    >
                      <ChevronsRight />
                    </button>
                  </div>
                  <div className="board-link">
                    <a href={selected.url} target="_blank" rel="noreferrer">
                      Open original game <ExternalLink size={14} />
                    </a>
                  </div>
                </section>
                <section className="panel moves-panel">
                  <div className="panel-head">
                    <div>
                      <div className="tiny">ANALYSIS ENGINE</div>
                      <h2>Move review</h2>
                    </div>
                    <span className="pill">
                      {parsed?.moves.length || 0} half-moves
                    </span>
                  </div>
                  <div className="analysis-actions">
                    <label>
                      Depth{" "}
                      <select
                        value={depth}
                        onChange={(e) => setDepth(+e.target.value)}
                      >
                        <option value="8">8 · Fast</option>
                        <option value="12">12 · Normal</option>
                        <option value="16">16 · Detailed</option>
                      </select>
                    </label>
                    <button
                      className="primary"
                      onClick={runAnalysis}
                      disabled={analyzing}
                    >
                      {analyzing ? (
                        <RefreshCw size={16} className="spin" />
                      ) : (
                        <Sparkles size={16} />
                      )}{" "}
                      {analyzing
                        ? "Analyzing..."
                        : currentAnalysis
                          ? "Reanalyze"
                          : "Analyze with Stockfish"}
                    </button>
                  </div>
                  {currentAnalysis && (
                    <div className="accuracy-row">
                      <div>
                        <span>White accuracy</span>
                        <b>{currentAnalysis.accuracy.white}%</b>
                      </div>
                      <div>
                        <span>Black accuracy</span>
                        <b>{currentAnalysis.accuracy.black}%</b>
                      </div>
                    </div>
                  )}
                  <div className="moves-scroll">
                    <div className="moves-table">
                      {Array.from(
                        { length: Math.ceil((parsed?.moves.length || 0) / 2) },
                        (_, i) => (
                          <div className="move-row" key={i}>
                            <div className="move-number">{i + 1}.</div>
                            {[0, 1].map((offset) => {
                              const idx = i * 2 + offset,
                                m = parsed?.moves[idx],
                                tag = currentAnalysis?.moves[idx];
                              return m ? (
                                <button
                                  key={idx}
                                  className={
                                    "move-cell " +
                                    (ply === idx + 1 ? "selected" : "")
                                  }
                                  onClick={() => setPly(idx + 1)}
                                >
                                  <span>{m.san}</span>
                                  {tag && <QualityIcon tag={tag} />}
                                </button>
                              ) : (
                                <div key={idx} className="move-cell" />
                              );
                            })}
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                  <QualityLegend moves={currentAnalysis?.moves} />
                  <div className="move-explainer">
                    <strong>
                      {currentAnalysis
                        ? "Understanding the analysis"
                        : "Explore the moves"}
                    </strong>
                    <p>
                      {currentAnalysis
                        ? "Symbols appear on the destination square and in the move list. Navigate through the moves to compare your decisions with the engine's suggestions."
                        : "Run a Stockfish analysis to classify moves by quality."}
                    </p>
                  </div>
                </section>
              </div>
            ))}
          {profile && tab === "study" && (
            <>
              <div className="study-intro">
                <div>
                  <div className="eyebrow">PERSONALIZED TRAINING</div>
                  <h2>Improve one move at a time.</h2>
                  <p>
                    Stockfish will review your actual games. Your AI coach will
                    explain specific mistakes, show better moves, and create
                    practice exercises from your own positions.
                  </p>
                </div>
                <div className="coach-controls">
                  <label htmlFor="coach-count">Games to review</label>
                  <select
                    id="coach-count"
                    value={coachCount}
                    disabled={coaching}
                    onChange={(e) => setCoachCount(Number(e.target.value))}
                  >
                    <option value={3}>3 games</option>
                    <option value={5}>5 games</option>
                    <option value={8}>8 games</option>
                  </select>
                  <button className="primary" disabled={coaching} onClick={askCoach}>
                    <Sparkles size={17} />
                    {coaching ? "Reviewing games..." : "Analyze my games & coach me"}
                  </button>
                </div>
              </div>
              <div className="lesson-grid">
                {lessons.map((l, i) => (
                  <div className="lesson panel" key={i}>
                    <div className="lesson-top">
                      <div className="lesson-icon">
                        <l.icon size={22} />
                      </div>
                      <span>{l.tag}</span>
                    </div>
                    <h3>{l.title}</h3>
                    <p>{l.detail}</p>
                    <div className="lesson-bottom">
                      STEP 0{i + 1} <ArrowUpRight size={16} />
                    </div>
                  </div>
                ))}
              </div>
              {coaching && coachProgress && (
                <div className="coach-progress" role="status" aria-live="polite">
                  <RefreshCw size={16} className="spin" />
                  <span>{coachProgress}</span>
                </div>
              )}
              {coach && (
                <div className="panel coach-panel">
                  <div className="tiny">AI COACH · GROQ + STOCKFISH</div>
                  <h2>Lessons from your own games</h2>
                  {coachMeta && (
                    <p className="coach-meta">
                      Based on {coachMeta.games} analyzed games
                      {coachMeta.skipped > 0 ? ` · ${coachMeta.skipped} skipped` : ""}
                      {` · ${coachMeta.positions} review positions`}
                    </p>
                  )}
                  <div className="coach-text">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{coach}</ReactMarkdown>
                  </div>
                  {coachCases.length > 0 && (
                    <section className="coach-practice">
                      <h3>Practice your own mistakes</h3>
                      <p>Open the board just before your move. Try to find a better move before advancing.</p>
                      <div className="coach-case-grid">
                        {coachCases.map((item) => (
                          <button
                            key={`${item.id}-${item.ply}`}
                            className="coach-case"
                            onClick={() => reviewCoachPosition(item)}
                          >
                            <span>
                              <strong>vs {item.opponent}</strong>
                              <small>{item.move} · {item.classification}</small>
                            </span>
                            <span className="coach-case-action">
                              Review position <ArrowUpRight size={15} />
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
              <div className="note">
                The coach analyzes completed games with Stockfish at depth 8, unless
                an existing analysis is available. It uses real moves and engine
                variations, not just your win rate. Results are estimates and
                analysis can take several minutes.
              </div>
            </>
          )}
          <footer>
            CHESSLAB · INDEPENDENT TOOL, NOT AFFILIATED WITH CHESS.COM ·
            ESTIMATED MOVE CLASSIFICATIONS
          </footer>
        </div>
      </main>
    </div>
  );
}
function Metric({ icon: Icon, label, value, detail }) {
  return (
    <div className="metric panel">
      <div className="metric-top">
        <span>{label}</span>
        <div className="metric-icon">
          <Icon size={19} />
        </div>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
function GameList({ games, username, result, openGame }) {
  return (
    <div className="games-list panel">
      {!games.length ? (
        <div className="no-games">
          No games found in this period.
        </div>
      ) : (
        games.map((g, i) => {
          const ownWhite =
              g.white.username.toLowerCase() === username.toLowerCase(),
            opp = ownWhite ? g.black : g.white,
            r = result(g);
          return (
            <button
              className="game-row"
              key={g.uuid || g.url || i}
              onClick={() => openGame(g)}
            >
              <div
                className={
                  "game-result " +
                  (r === "Win" ? "win" : r === "Loss" ? "loss" : "draw")
                }
              >
                {r === "Win" ? "W" : r === "Loss" ? "L" : "D"}
              </div>
              <div className="game-opponent">
                <b>vs. {opp.username}</b>
                <span>
                  {new Date(g.end_time * 1000).toLocaleDateString("en-US", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}{" "}
                  · {ownWhite ? "White pieces" : "Black pieces"}
                </span>
              </div>
              <div className="game-mode">{g.time_class || "—"}</div>
              <div className="game-rating">
                {(ownWhite ? g.white : g.black).rating}
                <small>RATING</small>
              </div>
              <span
                className={
                  "result-label " +
                  (r === "Win" ? "win" : r === "Loss" ? "loss" : "draw")
                }
              >
                {r}
              </span>
              <ChevronRight className="game-arrow" size={19} />
            </button>
          );
        })
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
