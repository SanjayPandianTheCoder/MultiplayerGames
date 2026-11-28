# GameArena architecture

GameArena is a single ASP.NET Core 8 (LTS) host that serves the REST API, the authenticated SignalR hub and the compiled React client from one origin. MongoDB (replica set or Atlas, because transactions are required) is the durable source of truth. In development Vite serves the client and proxies `/api` and `/hub` to the host.

## Architectural decisions

| Decision | Reason |
|---|---|
| Two backend assemblies: `GameArena.Games` (pure rules, no I/O) and `GameArena.API` (layered folders `Domain`, `Infrastructure`, `Services`, `Hubs`, `Endpoints`, `BackgroundServices`) | Game rules stay isolated and unit-testable. The platform layers are separated by folder and namespace, which keeps the solution small while preserving the dependency direction Endpoints/Hubs → Services → Infrastructure → Domain. |
| Minimal API endpoint groups instead of MVC controllers | One file per resource, same OpenAPI output, less ceremony. |
| One SignalR hub (`/hub`, `GameHub`) with typed method and event names | The browser keeps one WebSocket across layout switches and page changes. Lobby, game, presence and notification traffic are separated by method name and SignalR groups instead of by hub. |
| Clients receive *signals* about room changes and pull a personalised snapshot | Private state (Bingo boards, penalty choices) is never placed in a broadcast. Each member fetches `GET /api/rooms/{code}` or invokes `RequestGameState`, and the engine projects only that member's view. |
| Engine state is stored as JSON inside `gameSessions.state` | Each engine owns its strongly typed state class. The platform persists it without knowing its shape. |
| Optimistic concurrency on `gameSessions.version` plus unique `gameActions._id` (`session/actor/actionId`) inside one transaction | Prevents duplicate, stale and conflicting moves, including when two timeouts or two hosts race. |
| Timers are absolute UTC deadlines | Nothing is written per second. Clients render `deadline - serverTime`. `DeadlineService` advances expired sessions. |
| Configuration comes from `.env` files | The API loads the root `.env` before the host starts and maps flat names (`MONGODB_URI`, `JWT_KEY`, `SMTP_*`) onto typed options. Real environment variables win, so containers and CI override it. The UI reads `frontend/.env` through `src/config/env.ts` only. |
| Engine rule violations throw `GameRuleException`, platform violations throw `ArenaException` | Only these two exception types reach users with their message. Anything else is logged and reported as a generic error. |
| Presence is in-process | Single instance. The Redis backplane is enabled when `Redis__Connection` is set, but presence, the quick-play lock and the deadline loop then need distributed equivalents before running more than one replica. |

## Collections

| Collection | Contents | Indexes |
|---|---|---|
| users | profile, normalised username and email, password hash, role, status, created, lastActive | unique username, unique email |
| refreshTokens | SHA-256 of opaque token, owner, purpose (refresh/reset), expiry | TTL on expiry |
| games | catalog entry keyed by game key (also slug) | `_id` |
| gameRooms | short code `_id`, game, mode, host, seats, capacity, settings, status, session, version | mode+status+game |
| playerClaims | one active room per user (`_id` = user) | `_id` uniqueness prevents double joins |
| gameSessions | room, game, engine state JSON, status, participants, turn, round, winners, deadline, version, started/updated/completed | status+deadline, room |
| gameActions | `session/actor/actionId`, accepted move, version, time | `_id` uniqueness gives idempotency, session+version |
| matchResults | immutable result keyed by session id | players.id + completed |
| playerGameStats | `user/game` and `user/global` aggregates, XP, streaks | game+xp |
| leaderboardEntries | one row per player per result, used for period filters | game+completed, user |
| friendships | canonical pair id, from, to, status Pending/Friends/Blocked. Requests and blocks are edges in this collection. | from, to |
| notifications | recipient, sender, kind, text, room, read, time | user+time |
| chatMessages | room, user, message, time | room+time, TTL 7 days |
| achievements, userAchievements | definitions, `user/achievement` awards | `_id` |
| playerReports | reporter, subject, reason, status | time |
| rareOrbitCounts, rareOrbitPlays | Rare Orbit daily answer counts per day/prompt/answer (-1 = total) and the once-per-player guard (`user/day/prompt`) | day+prompt, TTL on expires |
| adminAuditLogs | actor, action, subject, time | time |
| platformSettings | singleton `default` | `_id` |

## Game engine contract

```csharp
public interface IGameEngine {
    string Key { get; }
    IReadOnlyList<SettingOption> Options { get; }                    // settings a room may choose
    string InitializeGame(string[] players, MatchSettings s, DateTime now);
    void   ValidateSettings(int players, MatchSettings s);
    void   ValidateAction(string state, string actor, Move m, DateTime now);   // throws GameRuleException
    string ExecuteAction(string state, string actor, Move m, DateTime now);
    object GetPlayerGameState(string state, string actor);           // personalised projection
    int    GetNextTurn(string state);                                // -1 = simultaneous / setup phase
    GameStatus CheckGameStatus(string state);                        // InProgress or Completed
    string HandleTimeout(string state, DateTime now);
    string HandlePlayerDisconnected(string state, string actor, DateTime now);
    Outcome? CalculateResult(string state);
    GameState Read(string state);
}
```

`Engine<TState>` implements the plumbing. A game implements `Setup`, `Play`, `Expire`, `View` and optionally `OnForfeit`, `Seconds`, `Validate`, `IsPreviewable` (moves that may be streamed live through `StreamMove`) and `RestartsTimer` (restart the deadline after a move that keeps the same turn). Engines are registered with `AddSingleton<IGameEngine, T>()` and resolved by `Key` through `GameRegistry`. Commands carry the snapshot version they were made against. The server accepts them when `phaseVersion <= version <= current`, so simultaneous moves in the same phase (Bingo setup, penalty choices) do not conflict, while moves made against an earlier turn are rejected as out of order.

`MatchSettings` keys (JSON camelCase): `seconds`, `bestOf`, `attempts`, `setupSeconds`, `suddenDeath`.
`SettingOption`: `{ key, label, values: (number|boolean)[], unit? }`. The catalog response embeds the engine's options as `options`, so the client renders room settings generically.

### Personalised projections (`game.board`)

| Game | `board` |
|---|---|
| tic-tac-toe | `{ cells: int[9] (0 empty, 1 = seat 0, 2 = seat 1), starter, line: int[], symbols: ['X'\|'O', 'X'\|'O'] }` (X is always the round's starter) |
| bingo | `{ cells: int[25] (own board only), confirmed: bool[], called: int[] (ordered), lines: int[][] (own completed lines as cell indexes) }` |
| drop-four | `{ cells: int[42] (7×6 row-major, row 0 at the top; 0 empty, 1 = seat 0, 2 = seat 1), columns: 7, rows: 6, starter, line: int[] (winning cells), lastCell, columnsFull: bool[7] }`. Move `{ kind: 'drop', value: column }`; the player to move may stream it as a preview to show where they are aiming. |
| hangman | `{ phase: 'choose'\|'guess'\|'reveal', setter, totalTurns, choices: string[] (setter only), word: string\|null (setter, or everyone after the reveal), pattern ('_' for unguessed letters), guessed, wrong, livesLeft, maxLives, log: { seat, kind: 'letter'\|'solve'\|'timeout'\|'setter', text, correct, points }[], canSolve, ending: 'solved'\|'failed'\|'skipped'\|null }`. `turn` is the guessing seat (-1 choosing, -2 reveal). Moves `choose` (value), `letter` (text), `solve` (text). |
| penalty-shootout | `{ locked, opponentLocked, taken: int[2], history: Kick[], lastKick?: Kick, suddenDeath }` with `Kick = { shooter, shot, save, goal }` (zones 0–5: TL, TC, TR, BL, BC, BR; -1 = no choice). `turn` is the shooter seat. |
| close-call | `{ phase: 'guess'\|'reveal', totalRounds, guesses: { word, score, rank, order }[] (own only), found, maxGuesses, scale: { top, tenth, thousandth }, rivals: { guessCount, bestScore, bestRank, place }[] (every seat, never words), secret: string\|null, nearest: { word, score }[], best: (string\|null)[], roundPoints: int[] }`. `secret`, `nearest`, `best` and `roundPoints` are filled only after the reveal. `score` is cosine similarity × 100 (1 decimal); `rank` is 0 for the secret, 1–1000 among its nearest words, null further away. `turn` is -1 while everyone guesses, -2 during the reveal. Move `{ kind: 'guess', text }`. Similarity comes from GloVe vectors bundled as `GameArena.Games/Data/close-call.vec.gz` (built by `tools/close-call/build_vectors.py`). |
| word-bridge | `{ phase: 'build'\|'reveal', totalRounds, start, target, maxWords, board: Board (own), rivals: { wordCount, progress, place }[] (every seat, never words), boards: Board[] (all seats, reveal only), bridge: string[] (one shortest bridge, reveal only), roundPoints: int[] }` with `Board = { nodes: { word, position, toTarget }[] (0 = start, 1 = target, then added words), edges: [int, int][], reached: int[] (nodes joined to the start), path: int[] (shortest start→target chain once connected), connected, progress }`. Two words link when their similarity is at least 55 (`BridgeRules.LinkThreshold`); words that link to nothing still count. `turn` is -1 while building, -2 during the reveal. Move `{ kind: 'add', text }`. Puzzles and the blocked list of overly general words come from `tools/word-bridge/build_pairs.py`. |
| rare-orbit | `{ phase: 'answer'\|'reveal', totalRounds, prompt: { id, text, category, answerCount }, mine: Pick\|null, answered: bool[], picks: (Pick\|null)[] (reveal only), top: { answer, share, tier }[] (reveal only), tiers }` with `Pick = { text, valid, answer, tier, share, points, bonus }`. One answer per prompt (`{ kind: 'answer', text }`); the prompt reveals when everyone has answered or time runs out. Points come from the answer's rarity tier (Cloud Layer 10 … Lone Star 100); a correct answer nobody else in the room gave earns +20 at the reveal. `turn` is -1 while answering, -2 during the reveal. Prompts and answers live in `GameArena.Games/Data/rare-orbit-prompts.json`, built by `tools/rare-orbit/build_prompts.py` from Wikidata plus curated sets. |
| last-word | `{ phase: 'pick'\|'find'\|'reveal', lives: int[], maxLives, alive: bool[], picked: bool[], myLetter, letters: string[] (one per seat, "" for none; after picking), swaps: { seat, from, to }[], answered: bool[], myWord, words: (string\|null)[] (reveal only), lostLife: bool[] (reveal only), examples: string[] (reveal only) }`. Moves `{ kind: 'letter', text }` while picking (12 s, hidden until all have picked) and `{ kind: 'word', text }` while finding. A word must be in the ENABLE dictionary and contain every letter (repeats counted). When all but one alive player have a word, the last loses a life; at the timeout everyone without a word does. Three lives, last standing wins. Unfair letter sets (fewer than 3 common words) get their rarest letter swapped. `turn` is -1 picking, -2 finding, -3 reveal. Dictionary: `GameArena.Games/Data/last-word-dictionary.txt.gz` from `tools/last-word/build_dictionary.py`. |

## Computer players

Hosts of private and public rooms can fill open seats with bots (`POST rooms/{code}/bots`). A bot is a room seat with a `bot-` id, a difficulty and no account or room claim. It is always ready and always shown online.

- **Strategies** live in `GameArena.Games/Bots`, one `Bot<TState>` per game, registered with `AddSingleton<IGameBot, T>()` and resolved through `BotRegistry`. `Decide` returns the bot's next move or null. A strategy only uses what its own seat's view exposes: public state plus its own board, secret or word. It never reads an opponent's hidden data. Tests check that Hangman, Hidden Fleet, Close Call, Word Bridge, Rare Orbit and Last Word Standing decisions don't depend on the hidden word or layout. Difficulty sets search depth (Drop Four), how much the bot remembers (Number Guessing), whether it uses the word list (Hangman), how precisely it triangulates from its own guess scores (Close Call), how carefully it extends its chain from both ends (Word Bridge) and how often it plays a casual move instead of its best one.
- **Driver**: `BotService` runs on the `DeadlineService` tick. For each unfinished session with `bots`, a bot whose thinking pause has passed (0.9–2.3 s after the last change, always at least 1.5 s before the deadline) submits its move through `MatchService.Act` like a person, so versioning, idempotency and events are unchanged. Nothing is held in memory, so bots carry on after a restart.
- **Lifecycle**: bots never host or keep a room open. When the last person leaves a waiting room it closes. When the last person leaves a match, the remaining bots win it. Bots are always ready for a rematch.
- **Unranked**: a result with any bot awards no XP, statistics, leaderboard rows or achievements, so easy bots can't be farmed.
- Every game has a bot except Scribble.IO, which needs a person to draw.
- **Play vs computer**: `POST rooms/practice` opens a private room, seats bots of one level in every other seat, readies the caller and starts the match. It runs the ordinary room operations in sequence, so all their rules still apply.

## Solo games

Single-player games run entirely in the browser. They have catalog entries with `solo: true`, `min = max = 1` and no modes, so they appear in Explore and the admin portal and can be hidden or paused like any other game. They have no engine, so the server never opens rooms for them, and `Seeder.EnsureEnginesInstalled` skips them.

- `src/games/solo/registry.ts` maps a slug to a lazily loaded page rendered at `/games/:slug/solo`. That covers the solo-only games (Daily Five, Word Scramble, Number Merge, Grid Logic, Mine Field, Memory Match, Sequence Recall, Toggle Grid) and the solo modes of Hangman, Word Ladder and Number Guessing. The page checks the catalog for availability first. Guests can play.
- `meta.ts` declares each game's personal-best modes and whether higher or lower is better. `records.ts` stores bests and daily results in localStorage on this device only.
- Daily puzzles use `dailyRandom(game, date)`, a seeded generator keyed by the UTC date, so every player gets the same puzzle without a server round trip.

## REST API (all under `/api`, JSON camelCase, errors `{ error: string }` with an HTTP status)

Authentication: `POST auth/register|login|refresh|logout|forgot-password|reset-password`. The access token (15 min) is returned in the body. The refresh token is an HTTP-only `arena_refresh` cookie scoped to `/api/auth`.

| Endpoint | Response |
|---|---|
| `GET games`, `GET games/featured` | `Game[]` visible entries ordered by `order` |
| `GET games/{slug}`, `GET games/{slug}/rules` | `Game`, `{ rules, howToPlay }` |
| `GET games/word-bridge/daily`, `POST games/word-bridge/practice` | `{ puzzle, date, start, target, par, maxWords, board }` (solo Word Bridge) |
| `POST games/word-bridge/board` `{ puzzle, words }` | `{ board, bridge: string[]\|null }`: evaluates a solo board statelessly; `bridge` is filled once connected. 400 with a message for a rejected word |
| `GET games/rare-orbit/daily`, `POST games/rare-orbit/practice` | `{ date, seconds, tiers, prompts: { id, text, category, answerCount }[] }` (solo Rare Orbit; the same 7 prompts for everyone each UTC day) |
| `POST games/rare-orbit/start` `{ prompt, daily }` | `{ token, seconds }`: a signed token carrying the prompt and start time |
| `POST games/rare-orbit/answer` `{ token, text }` | `{ valid, answer, tier, points, share, top, counted }`. Rejected after the answer time plus 5 s grace. Daily answers from signed-in players are counted once per prompt (collections `rareOrbitCounts`, `rareOrbitPlays`, 30-day TTL) and blended with the curated priors |
| `GET games/{slug}/stats` (auth) | `PlayerStats` for the caller |
| `GET activity` | `{ [gameId]: { online, played, rooms } }` |
| `GET pulse` | `{ online, rooms, active, announcement }` |
| `POST rooms` `{ game, capacity, mode: Quick\|Private\|Public, settings? }` | `Room` |
| `GET rooms/public` | `Room[]` |
| `POST rooms/join` `{ code }` | `Room` |
| `GET rooms/{code}` (member) | `Snapshot` |
| `GET rooms/{code}/chat` (member) | `ChatMessage[]` (last 50) |
| `PATCH rooms/{code}/settings` (host, waiting) | 204 |
| `POST rooms/practice` `{ game, capacity, level, settings? }` | `Room`, already `Playing`, with bots in every seat but the caller's |
| `POST rooms/{code}/bots` `{ level: Easy\|Medium\|Hard }` (host, waiting, Private/Public, game with a bot) | `Room`. Remove a bot with `kick`. |
| `POST rooms/{code}/{op}?target=` op ∈ `leave, ready, unready, start, transfer, kick, rematch, surrender` | 204 |
| `GET matches/active` | `{ id: userId, room } \| null` |
| `GET matches/history?game=&result=Victory\|Defeat\|Draw\|Cancelled&mode=&from=&to=&page=` | `Paged<Result>` |
| `GET matches/{id}` | `{ result, actions: { id, actor, name, action: Move, version, time }[], durationSeconds }` (only after completion, participants only) |
| `GET matches/{id}/state` | `Snapshot` of the live session |
| `GET users/me`, `PATCH users/me` `{ name, bio, country, avatar }` | `Self` |
| `POST users/me/password` `{ current, next }` | 204 |
| `GET users/me/achievements` | `{ id, name, description, unlocked, unlockedAt? }[]` |
| `GET users/{id}` | `PublicProfile` with global stats |
| `GET users/search?q=` | `PublicUser[]` |
| `GET friends` | `{ edge: { from, to, status }, player: PublicUser, status: Presence }[]` |
| `POST friends/{op}` `{ user, room?, message? }` op ∈ `request, accept, reject, cancel, remove, block, unblock, invite, report` | 204 |
| `GET notifications`, `POST notifications/read` | `Notice[]` |
| `GET leaderboards/global`, `GET leaderboards/{gameId}` `?period=Daily\|Weekly\|Monthly\|All time&friends=true` | `{ id, name, avatar, played, wins, losses, draws, winRate, xp }[]` |
| `GET admin/dashboard` | counts, `popular`, `health` |
| `GET admin/games`, `PATCH admin/games/{id}` | full catalog entries |
| `PATCH admin/games/{id}/visibility` `{ visible, featured, order }` | 204 |
| `PATCH admin/games/{id}/availability` `{ enabled, comingSoon, maintenance }` | 204 |
| `GET admin/users?q=&page=`, `GET admin/users/{id}`, `PATCH admin/users/{id}/status\|role` `{ value }` | |
| `GET admin/matches?status=active\|completed`, `GET admin/matches/{id}`, `POST admin/matches/{id}/cancel` `{ value: reason }` | |
| `GET admin/reports`, `POST admin/reports/{id}/resolve` | |
| `GET admin/settings`, `PATCH admin/settings`, `GET admin/audit` | |

Shapes:

```ts
Game = { id, slug, name, shortDescription, description, category, rules, howToPlay, art, banner,
         min, max, playerCounts: number[], minutes, order, modes: ('Quick'|'Private'|'Public')[], defaults: Settings,
         options: SettingOption[], visible, enabled, featured, comingSoon, maintenance, available, bots, solo,
         version, created, updated }
Seat = { id, name, avatar, ready, bot?: 'Easy'|'Medium'|'Hard'|null }
Room = { id, game, host, players: Seat[], capacity, mode, status: 'Waiting'|'Playing'|'Completed'|'Closed',
         settings, session, version, created }
Snapshot = { room, version: number|null, game: GameView|null, result: Result|null,
             presence: { [userId]: 'Online'|'Offline' }, graceSeconds, serverTime }
GameView = { players: string[], eliminated: number[], turn, round, scores: number[], result: Outcome|null,
             deadline, settings, seat, status: 'InProgress'|'Completed', board }
Result = { id, game, mode, players: Seat[], winners: string[], scores: number[], started, completed,
           reason: 'Completed'|'Surrender'|'Disconnected'|'Abandoned'|'Cancelled', xp: { [userId]: number } }
Paged<T> = { items: T[], page, pageSize, total }
Self = { id, username, name, email, avatar, bio, country, role, created, lastActive,
         stats: { level, xp, played, wins, losses, draws, streak, bestStreak } }
```

## SignalR contract (`/hub`, JWT via `access_token` query string)

Client → server (every method checks membership and permissions on the server and never accepts a user id for the caller):

| Method | Arguments | Returns |
|---|---|---|
| `JoinRoom` | code | `Snapshot` (joins the room if it is waiting and has space, then subscribes) |
| `RejoinGame` | code | `Snapshot` (member only, re-subscribes after refresh or reconnect) |
| `RequestGameState` | code | `Snapshot` |
| `LeaveRoom` | code | |
| `SetReady` | code, ready | |
| `UpdateRoomSettings` | code, settings | |
| `StartGame` | code | |
| `SubmitGameAction` | `{ room, session, version, actionId (uuid), move: { kind, value?, board? } }` | |
| `StreamMove` | `{ room, session, move: Move \| null }` (a move still in progress, such as a Scribble.IO stroke being drawn; `null` withdraws it) | (sent without awaiting; own rate limit of 250 per 10 s) |
| `SendChatMessage` | code, message | |
| `SendReaction` | code, emoji (👍 👏 😂 😮 🔥 😢 🎉 ❤️) | |
| `InvitePlayer` | code, userId | |
| `RequestRematch` / `AcceptRematch` | code | |
| `Surrender` | code | |
| `KickPlayer` / `TransferHost` | code, userId | |
| `AddBot` | code, level (`Easy`, `Medium`, `Hard`) | |
| `SetAway` | away | |

Server → client:

| Event | Payload | Audience |
|---|---|---|
| `RoomUpdated` | `{ room, version }` | room group |
| `PlayerJoined` | `{ room, player: Seat }` | room group |
| `PlayerLeft` | `{ room, playerId }` | room group |
| `PlayerReadyChanged` | `{ room, playerId, ready }` | room group |
| `HostChanged` | `{ room, hostId }` | room group |
| `GameStarted` | `{ room, session }` | room group |
| `GameStateUpdated` | `{ room, session, version }` | room group (fetch the personalised snapshot) |
| `TurnChanged` | `{ room, turn, round }` | room group |
| `TimerUpdated` | `{ room, deadline, serverTime }` | room group |
| `GameActionRejected` | `{ room, actionId, reason }` | caller |
| `MovePreviewed` | `{ room, session, round, seat, move \| null }` | room group except the sender |
| `PlayerDisconnected` | `{ room, playerId, graceUntil }` | room group |
| `PlayerReconnected` | `{ room, playerId }` | room group |
| `GameEnded` | `{ room, session, winners, reason }` | room group |
| `MatchFound` | `{ room, game }` | each matched player |
| `InvitationReceived` | `{ room, game, from: { id, name } }` | invitee |
| `RematchRequested` | `{ room, playerId }` | room group |
| `RematchStarted` | `{ room, session }` | room group |
| `ChatMessageReceived` | `{ id, room, user, name, message, time }` | room members |
| `ReactionReceived` | `{ room, user, name, emoji }` | room group |
| `NotificationReceived` | `{ kind, text }` | recipient |
| `PresenceChanged` | `{ userId, status }` | everyone |
| `CatalogUpdated` | none | everyone |

Presence values are `Online`, `Offline`, `InLobby`, `InGame`, `Matchmaking` and `Away`. They are derived from live connections, the user's room claim, the room status and the client's `SetAway` signal. A user is offline only when the last connection closes.

## Reconnection

1. When the last connection closes, `PresenceTracker` records the time and the hub emits `PlayerDisconnected` with `graceUntil`.
2. The client reconnects automatically and invokes `RejoinGame`. The server verifies membership, re-adds the group, emits `PlayerReconnected` and returns the snapshot including `serverTime`, so the client re-bases its timer.
3. When the grace period (`platformSettings.grace`, default 60 s) passes: a waiting room drops the player, a running session applies the engine's `HandlePlayerDisconnected` (remaining players continue in Bingo, the opponent wins in 2-player games), and a session whose members are all offline ends as `Abandoned` with no winners.
4. After a restart every player with an active claim starts a fresh grace period, so live matches resume once players reconnect.

## Implementation roadmap

1. Foundation: catalog, authentication, profiles, layouts. ✔
2. Multiplayer infrastructure: rooms, lobby, matchmaking, sessions, reconnection, engine abstraction. ✔
3. Tic Tac Toe. ✔ 4. Bingo. ✔ 5. Penalty Shootout. ✔
6. Admin portal with its own layout. ✔
7. Social: friends, invitations, chat, reactions, notifications, leaderboards, history, progression. ✔
8. Production readiness: integration and two-browser tests, Docker, CI, documentation. ✔
