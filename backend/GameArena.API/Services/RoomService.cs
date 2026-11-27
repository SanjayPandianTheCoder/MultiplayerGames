using System.Security.Cryptography;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.Games;
using GameArena.Games.Bots;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>Room lifecycle and matchmaking. Knows nothing about individual game rules.</summary>
public sealed class RoomService(
    Database db,
    GameRegistry games,
    BotRegistry bots,
    CatalogService catalog,
    MatchService matches,
    PresenceTracker tracker,
    Notifier notify) : IDisposable
{
    const int CodeBytes = 3;
    const int CodeAttempts = 5;
    const int BotIdBytes = 6;

    /// <summary>Serialises quick-play pairing on this instance so two players never open two half-empty queues.</summary>
    readonly SemaphoreSlim matchmaking = new(1, 1);

    delegate Task RoomEdit(IClientSessionHandle tx, Room room);

    public Task<Room> Get(string code) => RoomRules.Load(db, code);

    public void Dispose() => matchmaking.Dispose();

    public async Task<Room> Create(string user, CreateRoomRequest request)
    {
        await matchmaking.WaitAsync();
        try
        {
            return await CreateOrMatch(user, request);
        }
        finally
        {
            matchmaking.Release();
        }
    }

    async Task<Room> CreateOrMatch(string user, CreateRoomRequest request)
    {
        var game = await catalog.RequireAvailable(request.Game);
        Guard.Check(game.Modes.Contains(request.Mode) && RoomModes.All.Contains(request.Mode), "This game does not support that mode.");
        Guard.Check(game.PlayerCounts.Contains(request.Capacity), "Choose a supported player count.");
        var settings = request.Settings ?? game.Defaults;
        games.Get(game.Id).ValidateSettings(request.Capacity, settings);
        await RequireNoActiveRoom(user);

        if (request.Mode == RoomModes.Quick)
        {
            var waiting = await FindQuickRoom(game.Id, request.Capacity, settings);
            if (waiting != null) return await Join(user, waiting.Id);
        }

        var platform = await db.Settings();
        var open = await db.Rooms.CountDocumentsAsync(x => x.Status == RoomStatus.Waiting || x.Status == RoomStatus.Playing);
        Guard.Check(open < platform.MaxRooms, "The arena is full right now. Try again shortly.", 503);

        var account = await LoadAccount(user);
        var room = new Room
        {
            Id = await NewCode(),
            Game = game.Id,
            Mode = request.Mode,
            Capacity = request.Capacity,
            Settings = settings,
            Host = user,
            Players = [RoomRules.SeatFor(account, ready: request.Mode == RoomModes.Quick)],
        };
        await db.Transaction(async tx =>
        {
            await db.Claims.InsertOneAsync(tx, new(user, room.Id));
            await db.Rooms.InsertOneAsync(tx, room);
        });
        return room;
    }

    async Task<Room?> FindQuickRoom(string game, int capacity, MatchSettings settings)
    {
        var candidates = await db.Rooms
            .Find(x => x.Game == game && x.Mode == RoomModes.Quick && x.Status == RoomStatus.Waiting && x.Capacity == capacity)
            .SortBy(x => x.Created)
            .Limit(50)
            .ToListAsync();
        return candidates.Find(r => r.Settings == settings && r.Players.Count < r.Capacity);
    }

    public async Task<Room> Join(string user, string code)
    {
        var account = await LoadAccount(user);
        bool joined = false;
        bool started = false;
        var room = await Edit(code, async (tx, r) =>
        {
            if (RoomRules.IsMember(r, user)) return;
            await catalog.RequireAvailable(r.Game);
            Guard.Check(r.Status == RoomStatus.Waiting && r.Players.Count < r.Capacity, "This room is full or already started.", 409);
            await RequireNotBlocked(user, r);
            await ClaimSeat(tx, user, r.Id);
            r.Players.Add(RoomRules.SeatFor(account, ready: r.Mode == RoomModes.Quick));
            joined = true;
            if (r.Mode == RoomModes.Quick && r.Players.Count == r.Capacity)
            {
                await matches.StartSession(tx, r);
                started = true;
            }
        });
        if (joined) await notify.ToRoom(code, HubEvents.PlayerJoined, new { room = code, player = room.Players[^1] });
        if (started) await AnnounceStart(room, matchFound: true);
        return room;
    }

    public async Task Leave(string user, string code)
    {
        string? newHost = null;
        await Edit(code, async (tx, r) =>
        {
            RoomRules.RequireMember(r, user);
            Guard.Check(r.Status != RoomStatus.Playing, "Surrender to leave a running match.", 409);
            if (r.Status == RoomStatus.Completed)
            {
                // Leaving after a match cancels any pending rematch for everyone.
                await db.Claims.DeleteManyAsync(tx, x => x.Room == r.Id);
                r.Players.RemoveAll(p => p.Id == user);
                r.Status = RoomStatus.Closed;
                return;
            }
            newHost = await RemovePlayer(tx, r, user);
        });
        await notify.ToRoom(code, HubEvents.PlayerLeft, new { room = code, playerId = user });
        if (newHost != null) await notify.ToRoom(code, HubEvents.HostChanged, new { room = code, hostId = newHost });
    }

    public async Task SetReady(string user, string code, bool ready)
    {
        await Edit(code, (_, r) =>
        {
            RoomRules.RequireMember(r, user);
            RoomRules.RequireWaiting(r);
            int seat = r.Players.FindIndex(p => p.Id == user);
            r.Players[seat] = r.Players[seat] with { Ready = ready };
            return Task.CompletedTask;
        });
        await notify.ToRoom(code, HubEvents.PlayerReadyChanged, new { room = code, playerId = user, ready });
    }

    public async Task UpdateSettings(string user, string code, MatchSettings settings)
    {
        await Edit(code, (_, r) =>
        {
            RoomRules.RequireHost(r, user);
            RoomRules.RequireWaiting(r);
            Guard.Check(r.Mode != RoomModes.Quick, "Quick play settings are fixed.");
            games.Get(r.Game).ValidateSettings(r.Capacity, settings);
            r.Settings = settings;
            // Everyone confirms again after the rules change. Bots accept any rules.
            r.Players = r.Players.ConvertAll(p => p with { Ready = p.IsBot });
            return Task.CompletedTask;
        });
    }

    public async Task Start(string user, string code)
    {
        var room = await Edit(code, async (tx, r) =>
        {
            RoomRules.RequireHost(r, user);
            RoomRules.RequireWaiting(r);
            await matches.StartSession(tx, r);
        });
        await AnnounceStart(room, matchFound: false);
    }

    public async Task TransferHost(string user, string code, string target)
    {
        await Edit(code, (_, r) =>
        {
            RoomRules.RequireHost(r, user);
            Guard.Check(RoomRules.IsMember(r, target) && target != user, "Select another room member.");
            Guard.Check(!BotPlayers.IsBot(target), "A bot can't host the room.");
            r.Host = target;
            return Task.CompletedTask;
        });
        await notify.ToRoom(code, HubEvents.HostChanged, new { room = code, hostId = target });
    }

    public async Task Kick(string user, string code, string target)
    {
        await Edit(code, async (tx, r) =>
        {
            RoomRules.RequireHost(r, user);
            RoomRules.RequireWaiting(r);
            Guard.Check(target != user && RoomRules.IsMember(r, target), "Select another room member.");
            await RemovePlayer(tx, r, target);
        });
        await notify.ToRoom(code, HubEvents.PlayerLeft, new { room = code, playerId = target, removed = true });
    }

    /// <summary>
    /// "Play vs computer": opens a private room, fills every other seat with bots of one level and starts the
    /// match. Each step is an ordinary room operation, so the usual rules (availability, one room per player,
    /// supported player counts and settings) all apply.
    /// </summary>
    public async Task<Room> Practice(string user, PracticeRequest request)
    {
        bool known = Enum.TryParse<BotLevel>(request.Level, ignoreCase: true, out var level) && Enum.IsDefined(level);
        Guard.Check(known, "Choose an Easy, Medium or Hard bot.");
        Guard.Check(bots.Supports(request.Game), "This game can't be played with bots.");
        var room = await Create(user, new CreateRoomRequest(request.Game, request.Capacity, RoomModes.Private, request.Settings));
        for (int seat = 1; seat < room.Capacity; seat++) await AddBot(user, room.Id, level.ToString());
        await SetReady(user, room.Id, true);
        await Start(user, room.Id);
        return await Get(room.Id);
    }

    /// <summary>Seats a computer player. Hosts of private and public rooms can fill open seats with bots.</summary>
    public async Task<Room> AddBot(string user, string code, string level)
    {
        bool known = Enum.TryParse<BotLevel>(level, ignoreCase: true, out var skill) && Enum.IsDefined(skill);
        Guard.Check(known, "Choose an Easy, Medium or Hard bot.");
        Seat? bot = null;
        var room = await Edit(code, async (_, r) =>
        {
            RoomRules.RequireHost(r, user);
            RoomRules.RequireWaiting(r);
            Guard.Check(r.Mode != RoomModes.Quick, "Bots can't join quick play.");
            Guard.Check(bots.Supports(r.Game), "This game can't be played with bots.");
            await catalog.RequireAvailable(r.Game);
            Guard.Check(r.Players.Count < r.Capacity, "The room is full.", 409);
            bot = NewBot(r, skill);
            r.Players.Add(bot);
        });
        await notify.ToRoom(code, HubEvents.PlayerJoined, new { room = code, player = bot });
        return room;
    }

    static Seat NewBot(Room room, BotLevel level)
    {
        var taken = room.Players.Select(p => p.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var name = Array.Find(BotPlayers.Names, n => !taken.Contains(n)) ?? $"Bot {room.Players.Count + 1}";
        var id = BotPlayers.Prefix + Convert.ToHexString(RandomNumberGenerator.GetBytes(BotIdBytes)).ToLowerInvariant();
        return new Seat(id, name, Ready: true, Avatar: BotPlayers.Avatar, Bot: level.ToString());
    }

    /// <summary>Marks the caller ready for a rematch. When everyone accepts, a brand new session starts.</summary>
    public async Task Rematch(string user, string code)
    {
        bool started = false;
        var room = await Edit(code, async (tx, r) =>
        {
            RoomRules.RequireMember(r, user);
            Guard.Check(r.Status == RoomStatus.Completed, "Finish the match first.", 409);
            await ClaimSeat(tx, user, r.Id);
            int seat = r.Players.FindIndex(p => p.Id == user);
            r.Players[seat] = r.Players[seat] with { Ready = true };
            if (!r.Players.TrueForAll(p => p.Ready)) return;
            r.Status = RoomStatus.Waiting;
            await matches.StartSession(tx, r);
            started = true;
        });
        if (!started)
        {
            await notify.ToRoom(code, HubEvents.RematchRequested, new { room = code, playerId = user });
            return;
        }
        await notify.ToRoom(code, HubEvents.RematchStarted, new { room = code, session = room.Session });
        await AnnounceStart(room, matchFound: false);
    }

    public async Task<object> Snapshot(string user, string code)
    {
        var room = await Get(code);
        RoomRules.RequireMember(room, user);
        var session = room.Session == null ? null : await db.Sessions.Find(x => x.Id == room.Session).SingleOrDefaultAsync();
        var result = session is { Finished: true } ? await db.Results.Find(x => x.Id == session.Id).SingleOrDefaultAsync() : null;
        var platform = await db.Settings();
        var presence = room.Players.ToDictionary(
            p => p.Id,
            p => p.IsBot || tracker.IsOnline(p.Id) ? PresenceStatus.Online : PresenceStatus.Offline);
        return new
        {
            room,
            version = session?.Version,
            game = session == null ? null : games.Get(room.Game).GetPlayerGameState(session.State, user),
            result,
            presence,
            graceSeconds = platform.Grace,
            serverTime = DateTime.UtcNow,
        };
    }

    /// <summary>Cancels waiting quick-play rooms whose game became unavailable or whose queue timed out.</summary>
    public async Task DissolveQueue(Room room, string message)
    {
        foreach (var player in room.Players.Select(p => p.Id))
        {
            try
            {
                await Leave(player, room.Id);
                await notify.ToUser(player, HubEvents.NotificationReceived, new { kind = "matchmaking", text = message });
            }
            catch (ArenaException)
            {
                // The player already left or the room changed; nothing to dissolve for them.
            }
        }
    }

    async Task<Room> Edit(string code, RoomEdit edit)
    {
        var room = await db.Transaction(async tx =>
        {
            var r = await db.Rooms.Find(tx, x => x.Id == code).SingleOrDefaultAsync() ?? throw new ArenaException("Room not found.", 404);
            await edit(tx, r);
            r.Version++;
            await db.Rooms.ReplaceOneAsync(tx, x => x.Id == r.Id, r);
            return r;
        });
        await notify.ToRoom(code, HubEvents.RoomUpdated, new { room = code, version = room.Version });
        return room;
    }

    /// <summary>Removes a waiting player and returns the new host when the host changed.</summary>
    async Task<string?> RemovePlayer(IClientSessionHandle tx, Room room, string user)
    {
        room.Players.RemoveAll(p => p.Id == user);
        await db.Claims.DeleteOneAsync(tx, x => x.Id == user && x.Room == room.Id);
        // Bots never keep a room open or host it on their own.
        var person = room.Players.Find(p => !p.IsBot);
        if (person == null)
        {
            room.Status = RoomStatus.Closed;
            return null;
        }
        if (room.Host != user) return null;
        room.Host = person.Id;
        return room.Host;
    }

    async Task AnnounceStart(Room room, bool matchFound)
    {
        var players = room.Players.Select(p => p.Id).ToList();
        if (matchFound) await notify.ToUsers(players, HubEvents.MatchFound, new { room = room.Id, game = room.Game });
        await notify.ToRoom(room.Id, HubEvents.GameStarted, new { room = room.Id, session = room.Session });
    }

    /// <summary>
    /// The room the player is currently held in, or null. A claim whose room was closed, removed or no longer
    /// seats the player is released here, so a stale claim can never lock someone out of new games.
    /// </summary>
    public async Task<CurrentRoom?> Current(string user)
    {
        var claim = await db.Claims.Find(x => x.Id == user).SingleOrDefaultAsync();
        if (claim == null) return null;
        var room = await db.Rooms.Find(x => x.Id == claim.Room).SingleOrDefaultAsync();
        if (room == null || IsStale(room, user))
        {
            await db.Claims.DeleteOneAsync(x => x.Id == user && x.Room == claim.Room);
            return null;
        }
        var name = await db.Games.Find(x => x.Id == room.Game).Project(x => x.Name).SingleOrDefaultAsync();
        return new CurrentRoom(room.Id, room.Game, name ?? room.Game, room.Status, room.Mode,
            room.Players.Count, room.Capacity, room.Host == user);
    }

    /// <summary>A claim on a completed room is a pending rematch and still counts; a closed room never does.</summary>
    static bool IsStale(Room room, string user) => room.Status == RoomStatus.Closed || !RoomRules.IsMember(room, user);

    static string AlreadyInRoom(string code) => $"You are already in room {code}. Leave it before joining another.";

    async Task ClaimSeat(IClientSessionHandle tx, string user, string code)
    {
        var claim = await db.Claims.Find(tx, x => x.Id == user).SingleOrDefaultAsync();
        if (claim?.Room == code) return;
        if (claim != null)
        {
            var held = await db.Rooms.Find(tx, x => x.Id == claim.Room).SingleOrDefaultAsync();
            Guard.Check(held == null || IsStale(held, user), AlreadyInRoom(claim.Room), 409);
            await db.Claims.DeleteOneAsync(tx, x => x.Id == user && x.Room == claim.Room);
        }
        await db.Claims.InsertOneAsync(tx, new(user, code));
    }

    async Task RequireNoActiveRoom(string user)
    {
        var current = await Current(user);
        if (current != null) throw new ArenaException(AlreadyInRoom(current.Code), 409);
    }

    async Task RequireNotBlocked(string user, Room room)
    {
        var members = room.Players.Select(p => p.Id).ToArray();
        bool blocked = await db.Friendships
            .Find(x => x.Status == FriendStatus.Blocked
                && ((x.From == user && members.Contains(x.To)) || (x.To == user && members.Contains(x.From))))
            .AnyAsync();
        Guard.Check(!blocked, "You can't join this room.", 403);
    }

    async Task<Account> LoadAccount(string user) =>
        await db.Users.Find(x => x.Id == user).SingleOrDefaultAsync() ?? throw new ArenaException("Account not found.", 404);

    async Task<string> NewCode()
    {
        for (int attempt = 0; attempt < CodeAttempts; attempt++)
        {
            var code = Convert.ToHexString(RandomNumberGenerator.GetBytes(CodeBytes));
            if (!await db.Rooms.Find(x => x.Id == code).AnyAsync()) return code;
        }
        throw new ArenaException("Could not allocate a room code. Try again.", 503);
    }
}
