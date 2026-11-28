using System.Security.Claims;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.API.Services;
using MongoDB.Driver;

namespace GameArena.API.Endpoints;

public static class GameEndpoints
{
    public static void MapGameEndpoints(this RouteGroupBuilder api, RouteGroupBuilder user)
    {
        var games = api.MapGroup("/games").WithTags("Games");
        games.MapBorderHunt();
        games.MapWordBridge();
        games.MapRareOrbit();
        games.MapGet("/", (CatalogService catalog) => catalog.Visible());
        games.MapGet("/word-ladder/daily", () => GameArena.Games.WordLadder.DailyPuzzle(DateOnly.FromDateTime(DateTime.UtcNow)));
        games.MapGet("/featured", (CatalogService catalog) => catalog.Visible(featuredOnly: true));
        games.MapGet("/{slug}", (string slug, CatalogService catalog) => catalog.VisibleBySlug(slug));
        games.MapGet("/{slug}/rules", async (string slug, CatalogService catalog) =>
        {
            var game = await catalog.VisibleBySlug(slug);
            return new { game.Rules, game.HowToPlay };
        });

        user.MapGet("/games/{slug}/stats", (string slug, ClaimsPrincipal principal, ProgressionService progression) =>
                progression.StatsFor(principal.UserId(), slug))
            .WithTags("Games");

        api.MapGet("/activity", Activity).WithTags("Games");
        api.MapGet("/pulse", Pulse).WithTags("Platform");
        api.MapGet("/health", async (Database db) => new { status = "ok", databaseMs = await db.PingMilliseconds() })
            .WithTags("Platform");
    }

    /// <summary>Per-game online players, open rooms and total matches played.</summary>
    static async Task<Dictionary<string, object>> Activity(Database db, PresenceTracker tracker)
    {
        var rooms = await db.Rooms
            .Find(x => x.Status == RoomStatus.Playing || x.Status == RoomStatus.Waiting)
            .Project(x => new { x.Game, x.Players, x.Status, x.Mode })
            .ToListAsync();
        var played = await db.Stats.Aggregate()
            .Match(x => x.Game != PlayerStats.Global)
            .Group(x => x.Game, g => new { Game = g.Key, Played = g.Sum(x => x.Played) })
            .ToListAsync();
        var visible = await db.Games.Find(x => x.Visible).Project(x => x.Id).ToListAsync();
        return visible.ToDictionary(id => id, id => (object)new
        {
            online = rooms.Where(r => r.Game == id).SelectMany(r => r.Players).Count(p => tracker.IsOnline(p.Id)),
            rooms = rooms.Count(r => r.Game == id && r.Status == RoomStatus.Waiting && r.Mode == RoomModes.Public),
            // Each match credits every participant, so this counts player-matches.
            played = played.Find(p => p.Game == id)?.Played ?? 0,
        });
    }

    static async Task<object> Pulse(Database db, PresenceTracker tracker)
    {
        var platform = await db.Settings();
        return new
        {
            online = tracker.Online().Length,
            rooms = await db.Rooms.CountDocumentsAsync(x => x.Status == RoomStatus.Waiting && x.Mode == RoomModes.Public),
            active = await db.Sessions.CountDocumentsAsync(x => !x.Finished),
            announcement = platform.Announcement,
            maintenance = platform.Maintenance,
            registration = platform.Registration,
            chat = platform.Chat,
        };
    }
}
