# Cricket Hub

Run a local cricket league in the browser: teams and players, knockout or round-robin fixtures, ball-by-ball live scoring that updates for every viewer, match chat, and a points table with net run rate.

**Demo:** https://cricket-hub-y63h.vercel.app (the API is on a free host, so the first request can take a minute to wake it)

| Live scoring | Fixtures |
| --- | --- |
| ![Live scoring screen with quick score buttons and match chat](docs/screenshots/live-scoring.png) | ![Round-robin fixtures with completed and live matches](docs/screenshots/fixtures.png) |

| Standings | Spectator on a phone |
| --- | --- |
| ![Points table with net run rate](docs/screenshots/standings.png) | <img src="docs/screenshots/match-mobile.png" alt="Live match and chat on a phone" width="240"> |

*Screenshots use made-up demo data.*

## Features

- **Roles.** Spectators watch and chat. Managers run their own teams and tournaments. Admins manage everything.
- **Fixtures.** Knockout (byes are given when the team count is not a power of two) and round robin. Winners advance automatically. The champion is recorded unless a round robin ends level on points.
- **Live scoring.** Runs, wickets, wides, no balls and byes, pushed to viewers over Socket.IO.
- **Chat.** One room per match. Anyone can read it and signed-in users can post.
- **Stats.** Points table with net run rate, and batting and bowling leaderboards built from player career stats.
- **AI predictions (optional).** A short Gemini forecast from a player's stats.

## How it works

```
React (CRA) ── REST ──> Express ──> MongoDB
      └────── Socket.IO ──┘  └──> Gemini (optional)
```

Some decisions worth reading the code for:

- **The server never trusts the client for identity or results.** Google ID tokens are verified against Google's keys ([lib/google.js](backend/lib/google.js)), admin cannot be chosen at sign-up, request bodies are filtered through allow-lists, and chat names come from the socket's token ([socket.js](backend/socket.js)).
- **A result is counted once.** Ending a match claims it with a single conditional update, so a double click or two scorers cannot award points twice. Generating fixtures works the same way ([matches.js](backend/api/routes/matches.js), [tournaments.js](backend/api/routes/tournaments.js)).
- **Cricket overs are not decimals.** `4.3` means 27 balls. Both the [scoring buttons](frontend/src/lib/cricket.js) and the [net run rate](backend/lib/nrr.js) convert to balls before doing arithmetic.

## Run it locally

You need Node 22 or newer and MongoDB (for example `docker run -d -p 27017:27017 mongo:7`).

```bash
git clone https://github.com/ronak-kumar-sing/cricket-hub.git
cd cricket-hub

# API on http://localhost:8001
cd backend
cp .env.example .env      # then set JWT_SECRET
npm ci
npm run dev
```

```bash
# Web app on http://localhost:3000, in a second terminal
cd cricket-hub/frontend
cp .env.example .env
npm ci
npm run dev
```

Check it: open http://localhost:8001/api/health, then register at http://localhost:3000 as a **Team Manager**, create two teams and a tournament, generate the fixtures and start a match.

To make an account an admin (this needs database access on purpose):

```bash
cd backend
npm run make-admin -- you@example.com
```

## Settings

| Variable | Where | Required | Purpose |
| --- | --- | --- | --- |
| `MONGO_URL` | backend | yes | MongoDB connection string, without a database name |
| `JWT_SECRET` | backend | yes | Signs login tokens. The server will not start without it |
| `DB_NAME`, `PORT`, `JWT_EXPIRATION` | backend | no | Default to `cricket_league`, `8001`, `24h` |
| `FRONTEND_URL` | backend | no | Extra origin allowed by CORS |
| `GOOGLE_CLIENT_ID` | backend | for Google sign-in | Same value as the frontend's |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | backend | for AI predictions | Model defaults to `gemini-3.5-flash-lite` |
| `REACT_APP_BACKEND_URL` | frontend | yes | API address, no trailing slash |
| `REACT_APP_GOOGLE_CLIENT_ID` | frontend | no | Shows the Google button |

## Tests

```bash
cd backend && npm test                            # needs MongoDB on localhost, or set MONGO_TEST_URL
cd frontend && npm test -- --watchAll=false
```

The backend tests start the real server against a throwaway database and cover permissions, sign-in, scoring rules, both tournament formats and the socket events. CI runs both suites on every pull request.

## Deployment

The web app runs on Vercel (root directory `frontend`) and the API on Render (root directory `backend`, see [render.yaml](backend/render.yaml)), with MongoDB Atlas. Set the variables above in each dashboard.

## Known limitations

- Email addresses are not verified at sign-up, and there is no password reset or login rate limit.
- Match results do not update player career stats, and there is no screen to edit them. Team managers can set them with `PUT /api/players/:id`.
- Scoring is manual per ball: there is no ball-by-ball history or undo.
- "Group + knockout" tournaments are not implemented.

API routes and socket events are listed in [backend/README.md](backend/README.md). The original coursework requirements are in [SRS_DOCUMENTATION.md](SRS_DOCUMENTATION.md).
