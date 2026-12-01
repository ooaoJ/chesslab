# ♞ ChessLab — Chess Analysis & Coaching Platform

**Analyze your games. Learn from your mistakes. Improve your chess.**

ChessLab is an independent chess analysis platform that imports public games from Chess.com, tracks player performance, and provides local Stockfish analysis with optional AI coaching through Groq.

## Features

- **Chess.com integration:** Import public games, ratings, and player statistics.
- **Dashboard:** Track wins, losses, draws, and rating history.
- **Game review:** Replay games on a chessboard, flip the board, and navigate moves.
- **Stockfish analysis:** Classify moves as Best, Excellent, Good, Inaccuracy, Mistake, or Blunder.
- **Best-move suggestions:** Preview the engine's recommended alternative.
- **Game-based AI coach (optional):** Analyze your own games with Stockfish and learn from specific mistakes using Groq.

## Tech Stack

React · Vite · Node.js · Express · chess.js · Stockfish · Recharts · Groq API

## Installation

### 1. Requirements

- Node.js 22+ and npm
- [Stockfish](https://stockfishchess.org/download/) installed locally
- Internet access to retrieve public Chess.com data

### 2. Install dependencies

Open a terminal in the project directory and run:

```bash
npm install
```

### 3. Configure Stockfish

On Windows, download Stockfish and extract the executable to a permanent location, such as `C:\stockfish\stockfish.exe`. Confirm the actual filename of the executable.

Create your own `.env` by copying `.env.example`. If you already have a configured `.env`, keep it and do not overwrite your API key:

```powershell
Copy-Item .env.example .env
```

Example `.env`:

```dotenv
STOCKFISH_PATH=C:/stockfish/stockfish.exe
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
CHESS_USER_AGENT="ChessLab/1.2"
```

On Linux, install Stockfish with your package manager (for example, `sudo apt install stockfish`) and set `STOCKFISH_PATH` to the executable's location, or omit it if `stockfish` is available in PATH.

`GROQ_API_KEY` is optional. Create a key at [Groq Console](https://console.groq.com/keys) if you want AI coaching. Never commit your `.env` file or API keys to Git.

### 4. Start ChessLab

```bash
npm run dev
```

Open **http://localhost:5173** in your browser. The backend runs at `http://localhost:3001`.

## How to Use

1. **Import a profile:** Enter a Chess.com username, select a history period, and click **Analyze Player**.
2. **Explore the dashboard:** Review ratings, win rate, results, and recent games.
3. **Open a game:** Select a match in **My Games** to replay its moves.
4. **Analyze with Stockfish:** Choose depth 8, 12, or 16 and click **Analyze with Stockfish**.
5. **Review mistakes:** Read move classifications and preview better alternatives.
6. **Train:** Visit **My Training**, select 3, 5, or 8 games, and click **Analyze my games & coach me**. The AI coach teaches using your real mistakes and creates exercises from your positions.

Use `←` and `→` to navigate moves, `Home` for the starting position, and `End` for the final position.

## Troubleshooting

**Stockfish not found (`spawn stockfish ENOENT`):** Verify `STOCKFISH_PATH` points to the executable. In PowerShell, you can override the path for the current session:

```powershell
$env:STOCKFISH_PATH="C:\stockfish\stockfish.exe"
npm run dev
```

**Slow analysis:** Select depth 8 for faster results.

**AI coach unavailable:** Set a valid `GROQ_API_KEY`, ensure the model is available to your account, and restart the server.

**Environment changes not applied:** Restart the server. Variables already set in the terminal take precedence over `.env`.

## Production

```bash
npm run build
npm start
```

Production requires Node.js, Stockfish, HTTPS, and appropriate API rate limiting and caching.

## Important Notes

- Analysis supports games with up to **180 half-moves**.
- Move classifications and accuracy scores are independent estimates, not official Chess.com metrics.
- Analysis results are stored temporarily in browser memory.
- The rating chart combines different time controls.
- Only analyze completed games; respect chess fair-play rules.
- ChessLab is not affiliated with Chess.com.

**ChessLab — Every move is an opportunity to learn.**


## Game-Based AI Coaching (v1)

ChessLab analyzes a sample of 3, 5, or 8 recent completed games (prioritizing losses), reuses existing analyses, and sends specific moves, positions, and engine variations to Groq. The coach explains actual mistakes, creates exercises, and suggests a focused training routine. Click **Review position** to open a game just before a critical move.

Set `GROQ_API_KEY` and `GROQ_MODEL=openai/gpt-oss-120b` in `.env`. Stockfish analysis is sequential and can take several minutes. Coaching is based on the selected sample, not every imported game, and engine evaluations are depth-limited estimates.
