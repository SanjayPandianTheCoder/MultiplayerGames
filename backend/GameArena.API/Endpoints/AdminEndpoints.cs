using System.Diagnostics;
using System.Security.Claims;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.API.Services;
using GameArena.Games;
using MongoDB.Driver;

namespace GameArena.API.Endpoints;

/// <summary>Administration API. Every write is validated server side and recorded in the audit log.</summary>
public static class AdminEndpoints
{
    const int ListLimit = 100;
    const int MaxNameLength = 64;
    const int MaxTextLength = 2000;
    const int MaxReasonLength = 240;

    public static void MapAdminEndpoints(this RouteGroupBuilder api)
    {
        var admin = api.MapGroup("/admin").WithTags("Admin").RequireAuthorization(Policies.Admin);
        var staff = api.MapGroup("/admin").WithTags("Admin").RequireAuthorization(Policies.Staff);

        admin.MapGet("/dashboard", Dashboard);

        admin.MapGet("/games", (CatalogService catalog) => catalog.All());
        admin.MapPatch("/games/{id}", UpdateGame);
        admin.MapPatch("/games/{id}/visibility", (string id, VisibilityUpdate input, ClaimsPrincipal principal, Database db, Notifier notify) =>
            PatchGame(db, notify, principal.UserId(), id, "game-visibility", Builders<Catalog>.Update
                .Set(x => x.Visible, input.Visible)
                .Set(x => x.Featured, input.Featured)
                .Set(x => x.Order, input.Order)));
        admin.MapPatch("/games/{id}/availability", (string id, AvailabilityUpdate input, ClaimsPrincipal principal, Database db, Notifier notify) =>
            PatchGame(db, notify, principal.UserId(), id, "game-availability", Builders<Catalog>.Update
                .Set(x => x.Enabled, input.Enabled)
                .Set(x => x.ComingSoon, input.ComingSoon)
                .Set(x => x.Maintenance, input.Maintenance)));

        admin.MapGet("/users", Users);
        admin.MapGet("/users/{id}", UserDetails);
        admin.MapPatch("/users/{id}/{op}", UpdateUser);

        admin.MapGet("/matches", Matches);
        admin.MapGet("/matches/{id}", MatchDetails);
        admin.MapPost("/matches/{id}/cancel", CancelMatch);

        staff.MapGet("/reports", (Database db) =>
            db.Reports.Find(FilterDefinition<Report>.Empty).SortByDescending(x => x.Time).Limit(ListLimit).ToListAsync());
        staff.MapPost("/reports/{id}/resolve", async (string id, ClaimsPrincipal principal, Database db) =>
        {
            var update = await db.Reports.UpdateOneAsync(x => x.Id == id, Builders<Report>.Update.Set(x => x.Status, "Resolved"));
            Guard.Check(update.MatchedCount == 1, "Report not found.", 404);
            await db.Audited(principal.UserId(), "resolve-report", id);
            return Results.NoContent();
        });

        admin.MapGet("/settings", (Database db) => db.Settings());
        admin.MapPatch("/settings", UpdateSettings);
        admin.MapGet("/audit", (Database db) =>
            db.Audit.Find(FilterDefinition<AuditEntry>.Empty).SortByDescending(x => x.Time).Limit(ListLimit).ToListAsync());
    }

    static async Task<object> Dashboard(Database db, PresenceTracker tracker)
    {
        var today = DateTime.UtcNow.Date;
        var popular = await db.Results.Aggregate()
            .Group(x => x.Game, g => new { game = g.Key, played = g.Count() })
            .SortByDescending(x => x.played)
            .Limit(5)
            .ToListAsync();
        var process = Process.GetCurrentProcess();
        return new
        {
            users = await db.Users.EstimatedDocumentCountAsync(),
            online = tracker.Online().Length,
            activeMatches = await db.Sessions.CountDocumentsAsync(x => !x.Finished),
            activeRooms = await db.Rooms.CountDocumentsAsync(x => x.Status == RoomStatus.Waiting || x.Status == RoomStatus.Playing),
            completedMatches = await db.Results.EstimatedDocumentCountAsync(),
            matchesToday = await db.Results.CountDocumentsAsync(x => x.Completed >= today),
            queue = await PlayersInQueue(db),
            openReports = await db.Reports.CountDocumentsAsync(x => x.Status == "Open"),
            popular,
            health = new
            {
                database = "ok",
                databaseMs = Math.Round(await db.PingMilliseconds(), 1),
                uptimeSeconds = (long)(DateTime.UtcNow - process.StartTime.ToUniversalTime()).TotalSeconds,
                memoryMb = process.WorkingSet64 / (1024 * 1024),
                connections = tracker.ConnectionCount(),
                version = typeof(AdminEndpoints).Assembly.GetName().Version?.ToString() ?? "1.0.0",
            },
        };
    }

    static async Task<int> PlayersInQueue(Database db)
    {
        var waiting = await db.Rooms.Find(x => x.Status == RoomStatus.Waiting && x.Mode == RoomModes.Quick)
            .Project(x => x.Players.Count)
            .ToListAsync();
        return waiting.Sum();
    }

    /// <summary>Administrators configure implemented games; capacity bounds stay tied to the engine.</summary>
    static async Task<IResult> UpdateGame(string id, Catalog input, ClaimsPrincipal principal, Database db, GameRegistry registry,
        Notifier notify)
    {
        var existing = await db.Games.Find(x => x.Id == id).SingleOrDefaultAsync() ?? throw new ArenaException("Game not found.", 404);
        Guard.Check(input.Id == id && input.Min == existing.Min && input.Max == existing.Max, "Player limits are defined by the game engine.");
        Guard.Check(input.Name.Trim().Length is > 0 and <= MaxNameLength, "Enter a name of up to 64 characters.");
        Guard.Check(input.Description.Length <= MaxTextLength && input.Rules.Length <= MaxTextLength
            && input.HowToPlay.Length <= MaxTextLength && input.ShortDescription.Length <= 160, "Text fields are too long.");
        Guard.Check(IsSafeImage(input.Art) && (input.Banner.Length == 0 || IsSafeImage(input.Banner)),
            "Images must be site paths (/art/...) or https URLs.");
        Guard.Check(input.PlayerCounts.Length > 0 && input.PlayerCounts.All(n => n >= existing.Min && n <= existing.Max),
            "Supported player counts must be within the game's limits.");
        Guard.Check(input.Modes.Count > 0 && input.Modes.TrueForAll(m => RoomModes.All.Contains(m)), "Choose at least one supported mode.");
        if (registry.Contains(id)) registry.Get(id).ValidateSettings(input.PlayerCounts.Min(), input.Defaults);

        input.Created = existing.Created;
        input.Updated = DateTime.UtcNow;
        input.Version = existing.Version + 1;
        await db.Games.ReplaceOneAsync(x => x.Id == id, input);
        await db.Audited(principal.UserId(), "update-game", id);
        await notify.ToAll(HubEvents.CatalogUpdated);
        return Results.NoContent();
    }

    static bool IsSafeImage(string url) =>
        (url.StartsWith('/') && !url.StartsWith("//", StringComparison.Ordinal))
        || (Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps);

    /// <summary>Hiding or disabling a game never terminates matches already in progress.</summary>
    static async Task<IResult> PatchGame(Database db, Notifier notify, string actor, string id, string action, UpdateDefinition<Catalog> update)
    {
        var result = await db.Games.UpdateOneAsync(x => x.Id == id,
            update.Set(x => x.Updated, DateTime.UtcNow).Inc(x => x.Version, 1));
        Guard.Check(result.MatchedCount == 1, "Game not found.", 404);
        await db.Audited(actor, action, id);
        await notify.ToAll(HubEvents.CatalogUpdated);
        return Results.NoContent();
    }

    static async Task<Paged<object>> Users(Database db, string? q, int? page)
    {
        var term = (q ?? "").Trim().ToLowerInvariant();
        var filter = term.Length == 0
            ? FilterDefinition<Account>.Empty
            : UserEndpoints.UsernamePrefix(term) | Builders<Account>.Filter.Eq(x => x.Email, term);
        int current = Paging.Clamp(page);
        var accounts = await db.Users.Find(filter).SortBy(x => x.Username).Skip(current * Paging.DefaultSize).Limit(Paging.DefaultSize).ToListAsync();
        var keys = accounts.ConvertAll(a => PlayerStats.Key(a.Id, PlayerStats.Global));
        var stats = await db.Stats.Find(x => keys.Contains(x.Id)).ToListAsync();
        var items = accounts.ConvertAll(a => AccountViews.Admin(a, stats.Find(s => s.User == a.Id) ?? new PlayerStats()));
        return new(items, current, Paging.DefaultSize, await db.Users.CountDocumentsAsync(filter));
    }

    static async Task<object> UserDetails(string id, Database db)
    {
        var account = await db.Users.Find(x => x.Id == id).SingleOrDefaultAsync() ?? throw new ArenaException("Player not found.", 404);
        var stats = await db.Stats.Find(x => x.User == id).ToListAsync();
        var recent = await db.Results.Find(MatchEndpoints.ParticipantFilter(id)).SortByDescending(x => x.Completed).Limit(10).ToListAsync();
        var reports = await db.Reports.Find(x => x.Subject == id).SortByDescending(x => x.Time).Limit(20).ToListAsync();
        var global = stats.Find(s => s.Game == PlayerStats.Global) ?? new PlayerStats();
        return new { account = AccountViews.Admin(account, global), stats, recent, reports };
    }

    static async Task<IResult> UpdateUser(string id, string op, ValueRequest input, ClaimsPrincipal principal, Database db)
    {
        var actor = principal.UserId();
        var target = await db.Users.Find(x => x.Id == id).SingleOrDefaultAsync() ?? throw new ArenaException("Player not found.", 404);
        Guard.Check(id != actor && target.Role != Roles.SuperAdmin, "This account is protected.", 403);
        if (op == "role")
        {
            Guard.Check(principal.IsInRole(Roles.SuperAdmin), "Only a super administrator can change roles.", 403);
            Guard.Check(Roles.Assignable.Contains(input.Value), "Choose Player, Moderator or Admin.");
            await db.Users.UpdateOneAsync(x => x.Id == id, Builders<Account>.Update.Set(x => x.Role, input.Value));
        }
        else
        {
            Guard.Check(op == "status" && AccountStatus.All.Contains(input.Value), "Choose Active, Suspended or Banned.");
            await db.Users.UpdateOneAsync(x => x.Id == id, Builders<Account>.Update.Set(x => x.Status, input.Value));
            // Suspended players cannot refresh their session.
            if (input.Value != AccountStatus.Active) await db.Tokens.DeleteManyAsync(x => x.User == id);
        }
        await db.Audited(actor, op, id + "/" + input.Value);
        return Results.NoContent();
    }

    static async Task<IEnumerable<object>> Matches(Database db, PresenceTracker tracker, string? status)
    {
        var filter = status switch
        {
            "active" => Builders<Session>.Filter.Eq(x => x.Finished, false),
            "completed" => Builders<Session>.Filter.Eq(x => x.Finished, true),
            _ => FilterDefinition<Session>.Empty,
        };
        var sessions = await db.Sessions.Find(filter).SortByDescending(x => x.Started).Limit(ListLimit).ToListAsync();
        return sessions.Select(s => (object)new
        {
            s.Id, s.Room, s.Game, s.Status, s.Started, s.Updated, s.Completed, s.Finished, s.Version, s.Round,
            s.Participants,
            disconnected = s.Finished ? [] : s.Participants.Where(p => !tracker.IsOnline(p)).ToArray(),
        });
    }

    /// <summary>Includes the action log and private state for moderation; administrators only.</summary>
    static async Task<object> MatchDetails(string id, Database db, PresenceTracker tracker)
    {
        var session = await db.Sessions.Find(x => x.Id == id).SingleOrDefaultAsync() ?? throw new ArenaException("Match not found.", 404);
        var room = await db.Rooms.Find(x => x.Id == session.Room).SingleOrDefaultAsync();
        var result = await db.Results.Find(x => x.Id == id).SingleOrDefaultAsync();
        var actions = await db.Actions.Find(x => x.Session == id).SortBy(x => x.Version).Limit(500).ToListAsync();
        return new
        {
            session = new { session.Id, session.Room, session.Game, session.Status, session.Started, session.Completed, session.Round,
                session.Turn, session.Deadline, session.Version, session.Participants, session.Settings, session.Winners },
            players = room?.Players ?? [],
            presence = session.Participants.ToDictionary(p => p, p => tracker.IsOnline(p) ? PresenceStatus.Online : PresenceStatus.Offline),
            result,
            actions = actions.Select(a => new { a.Id, a.Actor, action = a.Action, a.Version, a.Time }),
        };
    }

    static async Task<IResult> CancelMatch(string id, ValueRequest input, ClaimsPrincipal principal, Database db, MatchService matches)
    {
        var reason = input.Value.Trim();
        Guard.Check(reason.Length is > 0 and <= MaxReasonLength, "Provide a cancellation reason.");
        var session = await db.Sessions.Find(x => x.Id == id).SingleOrDefaultAsync() ?? throw new ArenaException("Match not found.", 404);
        await matches.End(session.Room, session.Id, EndReasons.Cancelled);
        await db.Audited(principal.UserId(), "cancel-match", id + "/" + reason);
        return Results.NoContent();
    }

    static async Task<IResult> UpdateSettings(PlatformSettings input, ClaimsPrincipal principal, Database db, Notifier notify)
    {
        bool valid = input.Id == PlatformSettings.DefaultId && input.Grace is >= 5 and <= 600 && input.MaxRooms > 0
            && input.QueueSeconds is >= 10 and <= 3600 && input.WinXp >= 0 && input.PlayXp >= 0 && input.Announcement.Length <= 280;
        Guard.Check(valid, "Check the configuration values.");
        await db.SettingsTable.ReplaceOneAsync(x => x.Id == PlatformSettings.DefaultId, input);
        await db.Audited(principal.UserId(), "update-settings", PlatformSettings.DefaultId);
        await notify.ToAll(HubEvents.CatalogUpdated);
        return Results.NoContent();
    }
}
