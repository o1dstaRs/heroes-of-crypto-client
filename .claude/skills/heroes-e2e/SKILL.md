---
name: heroes-e2e
description: Start a local end-to-end Heroes of Crypto match and generate browser join links. Supports human-vs-human multiplayer (real pick/ban through play, two links GREEN/LEFT + RED/RIGHT) and single-human "Play vs AI" (one link, AI opponent drives picks/placement/fight). Use when the user asks to start an e2e game, test multiplayer, or play/test against the AI.
---

# Heroes of Crypto — Local E2E Multiplayer (pick-phase)

Boots the full local stack and creates a **real multiplayer match** that starts at the
pick & ban phase, then play. Prints two browser links — one per team. Each browser
auto-logs-in as its player and lands directly in the match.

## Stack

```
PostgreSQL + Redis (Docker)  ->  server :3001  ->  game client :5174
```

- **PostgreSQL** (`hoc-e2e-postgres`, :15432 on loopback) — persistence. The harness creates
  the `heroes_e2e` database and installs the server's schema before booting the API.
- **Redis** (`hoc-redis`, :6379) — started by the helper for configured session, queue, and
  SSE pub/sub features.
- **server** — `bun index.ts` in `heroes-of-crypto-server`.
- **client** — vite dev server, started with `--port 5174 --strictPort`.

## How a pick-phase match is created

`simple_client/create_pick_match.ts`:
1. Seeds two **active** players directly in the DB (bcrypt password via the server's
   `hashPassword`) — Green=LEFT (team 2), Red=RIGHT (team 1) — each with `inGameId` set.
2. Inserts a `CONFIRMING` game linking them.
3. Logs both in over HTTP and POSTs `/v1/game/confirm/<gameId>` for each. Final confirmation
   promotes the game to `PICK` (GameStatus.PICK=2) and creates its Pick document. The ranked
   matchmaking stream also reconciles readiness from persisted game state; a combined local
   server alone does not verify the separate-process, Redis-disabled handoff. See the server
   README's **Matchmaking handoff** section and the acceptance requirements in `AGENTS.md`.
4. Prints two links of the form:
   `http://localhost:5174/game/<gameId>?e2eEmail=<email>&e2ePassword=<encoded-password>`

Use the links printed by the helper; the seeded password differs between launch modes.

The `?e2eEmail=&e2ePassword=` dev auto-login (`auth_provider.tsx`, enabled when not PROD)
authenticates the browser so `getCurrentGame()` returns the PICK game → the client renders
PickAndBanView. (The earlier `?e2ePlayerId=` observer links only work for the *play* phase
and show an empty board during pick — don't use them for pick.)

## Usage

```bash
.claude/skills/heroes-e2e/scripts/hoc-e2e.sh match       # human-vs-human: full pick/ban -> play match, print TWO links
.claude/skills/heroes-e2e/scripts/hoc-e2e.sh vs-ai       # human-vs-AI: ONE link, opens in pick phase against the bot
.claude/skills/heroes-e2e/scripts/hoc-e2e.sh placement   # SKIP pick/ban: start in placement, randomized rosters
.claude/skills/heroes-e2e/scripts/hoc-e2e.sh status      # what's running (incl. monitor)
.claude/skills/heroes-e2e/scripts/hoc-e2e.sh monitor     # start watchdog (if needed) + print recorded anomalies
.claude/skills/heroes-e2e/scripts/hoc-e2e.sh cleanup     # stop server + client + monitor (leaves DB containers)
```

### `vs-ai` mode (play against the AI, from picks)

One-command "Play vs AI": brings up the stack, seeds a single active player, **creates the vs-AI game
server-side**, and prints a **reliable auto-login link** straight into pick & ban:

```
http://localhost:5174/game/<gameId>?e2eEmail=<email>&e2ePassword=<encoded-password>
```

Open it in one browser. It uses the same `/game/<gameId>?e2eEmail=&e2ePassword=` auto-login form as the
two-human pick match (waits for auth, renders `PickAndBanView` for the PICK game). The game is created
up front via `POST /v1/mm/vs-ai` — the human on one team, a persistent bot seat (`ai:<version>:<tier>`
playerId) on the other. From there the **server drives the AI end-to-end** — the pick-phase daemon takes
the bot's draft turns immediately, and the play session pins the bot seat `aiControlled` so it
auto-places its army and runs every fight turn. No opponent browser needed; the human just plays their
own side.

> **Why not `/play?mode=vs-ai`?** That client-driven deep link *also* works, but its async auto-login can
> lose a race with the route's sign-in gate (link "just shows the login screen"). The helper prints it as
> a secondary `(alt, client-driven start)` line, but hand out the `/game/<gameId>` link — it's stable.

Difficulty tiers are defined by the server's `src/api/game/v1/ai_seat.ts`: `easy`=v0.4,
`normal`=v0.6, `hard`=v0.7 without rollout search, and `brutal`=v0.8 with per-match rollout search.
Check that table when choosing a version. `HOC_VS_AI_DIFFICULTY` is passed per game and works with an
already-running server. For example:

```bash
HOC_VS_AI_DIFFICULTY=brutal .claude/skills/heroes-e2e/scripts/hoc-e2e.sh vs-ai
```

The older `HOC_VS_AI_VERSION` path maps v0.4→easy, v0.6→normal, and v0.7→hard in the helper;
other supported versions use the server's configured default seat. That override requires `cleanup`
before starting a fresh server. With neither override, the server chooses its default seat.
Helper: `heroes-of-crypto-server/simple_client/create_vs_ai_match.ts`. Each run
seeds a fresh player + game — re-run for a new match. The entire vs-AI feature (client button + deep link
+ server ingress + bot driving) is shipped product code; this mode is just a convenience launcher.

### Server-log monitoring (always-on)

`match`, `vs-ai`, and `placement` auto-start a detached **watchdog** (`.claude/skills/heroes-e2e/scripts/hoc-monitor.sh`) that keeps watching the
server for the whole session. It **self-discovers** the running server's log file via `lsof` on the listening
pid (robust to whichever launcher started the server, and to different log paths), scans new lines for FATAL
anomalies (`uncaught_exception`, `RangeError`, `must be safe integers`, …), and detects crashes (port gone
for ~9s). Findings are appended, timestamped, to `$HOC_ANOMALY_LOG` (default `/private/tmp/hoc-anomalies.log`);
known-benign noise (`Game not found`, journal dedup) is ignored, and intentional SIGTERM restarts are not
flagged. **Check it any time** with `.claude/skills/heroes-e2e/scripts/hoc-e2e.sh monitor` (or `tail -f /private/tmp/hoc-anomalies.log`). This
exists because a server that dies on an uncaught exception otherwise fails silently — every in-flight game
just "gets stuck" with no board updates.

### `placement` mode (fast iteration)

Skips pick/ban via `POST /v1/game/play-dev-create` and drops both players straight
into the **placement** phase. Each team gets a randomized roster of **2× L1, 2× L2,
1× L3, 1× L4** creatures (the game's standard `CreaturePoolByLevel = [2,2,1,1]`), and a
couple of each side's creatures are revealed to the opponent. Helper:
`heroes-of-crypto-server/simple_client/create_play_match.ts`.

These are **observer-style** links (`?e2ePlayerId=<uuid>`), which are fully playable in
dev (play-action is public in non-prod). No player registration needed — faster than the
pick flow. Env overrides: `HOC_UNIT_AMOUNT` (stack size, default 7),
`HOC_PLACEMENT_SECONDS` (default 180).

Present the output as two labelled links — GREEN in one browser, RED in the other.
Each `match` run creates a fresh game + fresh players; re-run for a new match.

## Requirements / gotchas

- Check out `heroes-of-crypto-client` and `heroes-of-crypto-server` side by side, or set
  `HOC_CLIENT_DIR` and `HOC_SERVER_DIR`.
- A working Docker-compatible CLI and runtime, such as Docker Desktop, with host port forwarding
  for PostgreSQL (:15432) and Redis (:6379).
- `timeout` is not installed on macOS by default — don't rely on it in probes.
- Team colors: **LEFT = Green (team 2)**, **RIGHT = Red (team 1)**.

## Tuning

Edit `simple_client/create_pick_match.ts`: starting creatures (`leftCreatureIds` /
`rightCreatureIds` are applied later in the play phase), password, emails.
