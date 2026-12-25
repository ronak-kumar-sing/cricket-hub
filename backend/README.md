# Cricket Hub API

Express, Mongoose and Socket.IO. Setup and settings are in the [main README](../README.md).

Send the token from login as `Authorization: Bearer <token>`. Errors look like `{ "detail": "..." }`; validation errors also carry an `errors` array.

"Owner" means the manager who created the team or tournament, or an admin.

## Routes (all under `/api`)

| Method and path | Who | Purpose |
| --- | --- | --- |
| `GET /health` | anyone | Liveness check |
| `POST /auth/register` | anyone | `{ name, email, password, role? }`, role is `spectator` or `manager` |
| `POST /auth/login` | anyone | `{ email, password }` |
| `POST /auth/google/callback` | anyone | `{ id_token }` from Google Identity Services |
| `GET /auth/me` | signed in | Current user |
| `GET /teams`, `/teams/:id`, `/teams/:id/players` | anyone | Read teams |
| `POST /teams` | manager, admin | Create a team |
| `PUT`, `DELETE /teams/:id` | owner | Change or delete a team |
| `GET /players`, `/players/:id` | anyone | Read players (email only for the team's owner) |
| `POST`, `PUT`, `DELETE /players` | owner of the team | Manage players |
| `GET /tournaments`, `/tournaments/:id`, `/tournaments/:id/matches` | anyone | Read tournaments |
| `POST /tournaments` | manager, admin | Create |
| `PUT /tournaments/:id` | owner | Rename, change venue, overs or dates |
| `POST /tournaments/:id/teams`, `DELETE /tournaments/:id/teams/:teamId` | owner | Edit a draft's teams |
| `POST /tournaments/:id/generate-bracket` | owner | Create fixtures (once) |
| `GET /tournament-matches`, `/live`, `/upcoming`, `/:id` | anyone | Read matches |
| `POST /tournament-matches/:id/start` | owner | `{ toss_winner, toss_decision: "bat" \| "bowl" }` |
| `PUT /tournament-matches/:id/score` | owner | `{ innings, runs, wickets, overs, extras }` |
| `POST /tournament-matches/:id/switch-innings` | owner | End the first innings |
| `POST /tournament-matches/:id/end` | owner | `{ winner_id, result_summary, man_of_match }`; `winner_id` may be `tie` in a round robin |
| `GET /stats/standings`, `/stats/leaderboard/batting`, `/stats/leaderboard/bowling` | anyone | Tables |
| `GET /chat/:matchId` | anyone | Recent messages |
| `GET /ai/predict/:playerId` | signed in | Gemini forecast |
| `GET /admin/users`, `PUT /admin/users/:id/role`, `DELETE /admin/users/:id` | admin | Manage users |
| `POST /admin/seed-data` | admin | Add sample teams to an empty database |

## Socket.IO

Pass the login token as `io(url, { auth: { token } })`. Watching needs no token.

| Client sends | Server sends |
| --- | --- |
| `join_match { match_id }` | `recent_messages`, `viewer_count` |
| `send_message { match_id, message }` (signed in, 500 characters at most) | `new_message` or `chat_error` |
| `join_tournament { tournament_id }` | `tournament_viewer_count`, `match_update`, `tournament_update` |
| `leave_match`, `leave_tournament` | updated counts |

Score changes arrive in a match room as `score_update`.
