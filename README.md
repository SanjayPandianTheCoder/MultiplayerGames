# GameArena

A real-time multiplayer gaming platform with a React and TypeScript client, an ASP.NET Core 8 API, an authenticated SignalR hub, and MongoDB. Games include Scribble.IO, a drawing and guessing game for 2–6 players, Hangman, a word-guessing game for 2–6 players, Close Call, a race for 2–8 players to find a secret word by meaning, Word Bridge, a race (or daily solo puzzle) to link two distant words through a chain of related words, Rare Orbit, open trivia where rarer correct answers launch you higher, Last Word Standing, a 2–4 player race to find a word containing everyone's letters, and Drop Four, a four-in-a-row duel, along with Tic Tac Toe, Bingo, Penalty Shootout, Number Guessing, and Word Ladder. The platform supports quick play, public and private rooms, reconnection, friends, chat, leaderboards, progression, and an admin portal.

See [ARCHITECTURE.md](ARCHITECTURE.md) for decisions, the database schema, the engine contract and the REST and SignalR contracts.

## Repository layout

```text
backend/
  GameArena.sln
  Directory.Build.props        shared build settings + SonarAnalyzer rules
  GameArena.Games/             pure game rules (no I/O): Contracts.cs, TicTacToe.cs, Bingo.cs, PenaltyShootout.cs
  GameArena.API/
    Domain/                    entities, request DTOs, constants
    Infrastructure/            MongoDB context, seeding, options, .env loader, logging
    Services/                  rooms, matches, progression, auth, social, chat, presence, catalog
    Hubs/                      GameHub (SignalR) and HubGuard (rate limit, account checks, safe errors)
    Endpoints/                 one file per REST resource
    BackgroundServices/        deadlines, reconnection grace periods, matchmaking queues
    Middleware/                error translation
    Extensions/                service registration and HTTP pipeline
  GameArena.Tests/
    Engines/                   unit tests per game
    Integration/               API + SignalR tests against a real MongoDB
frontend/                      React app (see frontend/src for api/, layouts/, features/, games/, admin/ ...)
compose.yaml, Dockerfile       container build and local stack
.env.example                   every backend setting, documented
```

## Configuration with .env

Both the service and the UI read `.env` files. Real environment variables always take precedence.

| File | Read by | Contents |
|---|---|---|
| `.env` (repository root) | API at startup, Docker Compose | `MONGODB_URI`, `JWT_KEY`, `SMTP_*`, `PUBLIC_ORIGIN`, ... (copy from `.env.example`) |
| `frontend/.env` | Vite at dev/build time | `VITE_BRAND`, `VITE_API_BASE_URL`, `VITE_HUB_URL`, `VITE_DEV_API_TARGET` (copy from `frontend/.env.example`) |

`.env` files are git-ignored and docker-ignored. Never put secrets in `frontend/.env`: every `VITE_*` value is shipped to the browser.

Backend variables:

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | Replica set or Atlas URI (transactions are required) |
| `MONGODB_DATABASE` | Database name, default `gamearena` |
| `JWT_KEY` | Random signing secret, at least 32 bytes (`openssl rand -hex 48`) |
| `JWT_ISSUER`, `JWT_AUDIENCE` | Token issuer and audience, default `GameArena` |
| `JWT_EXPIRE_MINUTES`, `JWT_REFRESH_TOKEN_DAYS` | Access and refresh token lifetimes |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_FROM_NAME` | Password-reset email (Gmail: `smtp.gmail.com`, `587`, an app password). TLS is always on. |
| `PUBLIC_ORIGIN` | Browser-facing origin used in reset links |
| `ASPNETCORE_URLS`, `ASPNETCORE_ENVIRONMENT` | Listen address and environment |
| `CORS_ORIGINS` | Comma-separated cross-origin callers. Leave empty for same-origin. |
| `REDIS_CONNECTION` | Optional SignalR Redis backplane |
| `ADMIN_EMAIL` | Account to promote with `--promote-admin` |

## Local development

Prerequisites: .NET SDK 8 or newer, Node 22+, and MongoDB 8 running as a replica set, or an Atlas cluster.

1. **MongoDB.** For a local replica set: `mongod --dbpath ./data --replSet rs0 --bind_ip 127.0.0.1`, then in `mongosh` run `rs.initiate()` once. Atlas works as is. Paste its full `mongodb+srv://...` string into `MONGODB_URI`.
2. **Backend.** Run `cp .env.example .env`, set `MONGODB_URI` and `JWT_KEY`, then `dotnet run --project backend/GameArena.API`. The startup process seeds the game catalog, achievements, and platform settings and creates indexes. Swagger is at `http://127.0.0.1:5080/swagger`.
3. **Frontend.** Run `cd frontend && cp .env.example .env && npm ci && npm run dev`, then open the printed URL. For an existing frontend `.env`, set `VITE_API_BASE_URL=/api` and `VITE_HUB_URL=/hub` to use your local backend. Vite proxies both paths, including WebSocket traffic, to `VITE_DEV_API_TARGET`.
4. Register two accounts in two browsers (or a normal and a private window) to play.

### SignalR

The client opens one connection to `/hub`. JWTs are sent as `access_token` because browsers cannot set headers on WebSockets. Connections reconnect automatically and re-enter their room with `RejoinGame`, which re-subscribes the room group and returns the authoritative snapshot with `serverTime` for timer sync. Behind a reverse proxy, forward WebSocket upgrades on `/hub` and set `ForwardedHeaders=true` only when the proxy is trusted.

## Creating an administrator

No admin account is seeded. Register normally, then from a trusted shell with the same configuration:

```bash
ADMIN_EMAIL=you@example.com dotnet run --project backend/GameArena.API -- --promote-admin
# Docker Compose:
docker compose exec -e ADMIN_EMAIL=you@example.com arena dotnet GameArena.API.dll --promote-admin
```

Sign in again and open `/admin`. SuperAdmins can grant `Moderator` and `Admin` roles from the portal. Every admin action is written to `adminAuditLogs`.

## Testing

```bash
# Backend: engine unit tests always run. Integration tests run when a replica set is available.
ARENA_TEST_MONGO_URI="mongodb://127.0.0.1:27017/?replicaSet=rs0" dotnet test backend/GameArena.sln

# Frontend unit tests and type-checked build
cd frontend && npm test && npm run build

# Two-browser end-to-end tests against a running stack (uses a real database, so do not point at production)
npx playwright install chromium
ARENA_TEST_URL=http://localhost:5173 npm run e2e
```

Integration tests create a throwaway `gamearena_test_*` database and drop it afterwards. They ignore the developer `.env` file.

## Code quality

`backend/Directory.Build.props` adds `SonarAnalyzer.CSharp`, so SonarQube's C# rules run on every build. CI builds with `-warnaserror`. To publish to a SonarQube server, set the repository variables `SONAR_HOST_URL` and `SONAR_PROJECT_KEY` and the secret `SONAR_TOKEN`, and the `sonar` workflow job runs `dotnet sonarscanner`. The frontend is analysed with `frontend/sonar-project.properties`.

## Deployment

```bash
cp .env.example .env        # set JWT_KEY, MONGODB_URI (or leave empty for the bundled replica set), SMTP_*
docker compose up --build -d
open http://localhost:8080
```

For production, terminate HTTPS at a reverse proxy on the same origin. Forward WebSocket upgrades on `/hub`, set `COMPOSE_PUBLIC_ORIGIN` to the public HTTPS URL, keep MongoDB private with authentication enabled, and inject secrets from your secret store rather than a file. Refresh cookies are `Secure`, `HttpOnly` and `SameSite=Strict`. Run a single API replica unless you add the distributed pieces described in ARCHITECTURE.md (the Redis backplane alone is not enough).

## Adding a new multiplayer game

1. **Engine.** In `backend/GameArena.Games`, create `MyGameState : GameState` and `MyGame : Engine<MyGameState>`. Implement `Key`, `Options` (the settings rooms may choose), `Validate`, `Setup`, `Play`, `Expire` (timeout rule), `View` (the personalised projection, which must never include other players' secrets) and optionally `OnForfeit`. Throw with `Require(...)`, which raises `GameRuleException` with a user-safe message.
2. **Register.** Add `services.AddSingleton<IGameEngine, MyGame>();` in `Extensions/ServiceRegistration.AddGameEngines`.
3. **Catalog.** Add a seed entry in `Infrastructure/Seeder.InitialGames` (key, name, category, min/max players, rules, defaults) and an image under `frontend/public/art/`. Administrators control visibility and availability afterwards. A catalog record without an installed engine is never playable.
4. **Client.** Add `frontend/src/games/<key>/` with shared hooks and separate `desktop/` and `mobile/` boards, then register it in `frontend/src/games/index.ts`. Room settings render automatically from the engine's `Options`.
5. **Tests.** Add `backend/GameArena.Tests/Engines/MyGameTests.cs` covering validation, turn order, timeouts, hidden state and every terminal outcome.

No room, matchmaking, hub or persistence code changes are needed.

## Close Call and Word Bridge data

Close Call scores guesses by meaning using GloVe word vectors (Stanford NLP, public domain dedication licence). The compact file the engine embeds, `backend/GameArena.Games/Data/close-call.vec.gz` (~37k words, ~2.7 MB), is committed, so builds need nothing extra. Secret words live in `Data/close-call-secrets.txt`. After changing that list, or to rebuild the vectors, run the following (needs Python 3 with `numpy`; downloads ~130 MB once):

```bash
python tools/close-call/build_vectors.py
```

The script fails if any secret word is missing from the vocabulary.

Word Bridge reuses those vectors. Its 400 puzzles (`Data/word-bridge-pairs.json`, each with one shortest bridge) and the list of words too general to play (`Data/word-bridge-blocked.txt`, any word linking to more than 300 others) come from:

```bash
python tools/word-bridge/build_pairs.py
```

It takes a few minutes. Keep its `LINK_THRESHOLD` equal to `BridgeRules.LinkThreshold`; the engine tests check every stored bridge still connects.

## Rare Orbit prompts

Rare Orbit's prompts and answers live in `backend/GameArena.Games/Data/rare-orbit-prompts.json`, embedded in the engine. They are built from Wikidata (CC0) plus hand-curated sets in `tools/rare-orbit/curated.py`:

```bash
python tools/rare-orbit/build_prompts.py            # uses cached query results when present
python tools/rare-orbit/build_prompts.py --refresh  # fetch everything again
```

Each prompt in `build_prompts.py` is a Wikidata query (optionally sliced, e.g. by continent) with a fame threshold. Answers keep English aliases, and people also accept their surname. Aliases shared by two answers are dropped. Prior shares follow a Zipf curve over how many Wikipedia languages cover each answer, and live daily counts take over as players answer. To add prompts, add a source and a `PROMPTS` row (or a curated set) and rebuild. The engine tests check that every answer and alias still matches itself.

## Last Word Standing dictionary

`backend/GameArena.Games/Data/last-word-dictionary.txt.gz` holds the public-domain ENABLE word list (about 168k words, all valid answers). Words also among the 20k most frequent Close Call words are marked common; they decide whether a letter set is fair and supply the example answers. Rebuild with `python tools/last-word/build_dictionary.py`.

