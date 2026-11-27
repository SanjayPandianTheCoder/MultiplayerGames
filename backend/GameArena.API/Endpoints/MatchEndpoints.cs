using System.Security.Claims;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.API.Services;
using MongoDB.Driver;

namespace GameArena.API.Endpoints;

public static class MatchEndpoints
{
    static readonly string[] VoidReasons = [EndReasons.Cancelled, EndReasons.Abandoned];

    public static void MapMatchEndpoints(this RouteGroupBuilder user)
    {
        var matches = user.MapGroup("/matches").WithTags("Matches");

        // Kept for older clients; same payload as GET /rooms/current.
        matches.MapGet("/active", async (ClaimsPrincipal principal, RoomService rooms) =>
            Results.Ok(await rooms.Current(principal.UserId())));

        matches.MapGet("/history", (ClaimsPrincipal principal, Database db, [AsParameters] HistoryQuery query) =>
            History(db, principal.UserId(), query));

        matches.MapGet("/{id}", (string id, ClaimsPrincipal principal, Database db) => Details(db, principal.UserId(), id));

        matches.MapGet("/{id}/state", async (string id, ClaimsPrincipal principal, Database db, RoomService rooms) =>
        {
            var session = await db.Sessions.Find(x => x.Id == id).SingleOrDefaultAsync() ?? throw new ArenaException("Match not found.", 404);
            var room = await rooms.Get(session.Room);
            Guard.Check(room.Session == id, "This match is archived. View it in your history.", 410);
            return await rooms.Snapshot(principal.UserId(), room.Id);
        });
    }

    public static FilterDefinition<MatchResult> ParticipantFilter(string user) =>
        Builders<MatchResult>.Filter.ElemMatch(x => x.Players, p => p.Id == user);

    static async Task<Paged<MatchResult>> History(Database db, string user, HistoryQuery query)
    {
        var filter = ParticipantFilter(user) & OutcomeFilter(user, query.Result);
        var f = Builders<MatchResult>.Filter;
        if (!string.IsNullOrEmpty(query.Game)) filter &= f.Eq(x => x.Game, query.Game);
        if (!string.IsNullOrEmpty(query.Mode)) filter &= f.Eq(x => x.Mode, query.Mode);
        if (query.From is { } from) filter &= f.Gte(x => x.Completed, from.ToUniversalTime());
        if (query.To is { } to) filter &= f.Lt(x => x.Completed, to.ToUniversalTime().Date.AddDays(1));

        int page = Paging.Clamp(query.Page);
        var items = await db.Results.Find(filter)
            .SortByDescending(x => x.Completed)
            .Skip(page * Paging.DefaultSize)
            .Limit(Paging.DefaultSize)
            .ToListAsync();
        var total = await db.Results.CountDocumentsAsync(filter);
        return new(items, page, Paging.DefaultSize, total);
    }

    static FilterDefinition<MatchResult> OutcomeFilter(string user, string? outcome)
    {
        var f = Builders<MatchResult>.Filter;
        var counted = f.Nin(x => x.Reason, VoidReasons);
        return outcome switch
        {
            MatchOutcomes.Victory => f.AnyEq(x => x.Winners, user),
            MatchOutcomes.Defeat => counted & f.SizeGt(x => x.Winners, 0) & f.Not(f.AnyEq(x => x.Winners, user)),
            MatchOutcomes.Draw => counted & f.Ne(x => x.Game, "word-ladder") & f.Size(x => x.Winners, 0),
            MatchOutcomes.Cancelled => f.In(x => x.Reason, VoidReasons),
            _ => f.Empty,
        };
    }

    /// <summary>Completed matches only, so the action log can never reveal hidden information mid-match.</summary>
    static async Task<object> Details(Database db, string user, string id)
    {
        var result = await db.Results.Find(ParticipantFilter(user) & Builders<MatchResult>.Filter.Eq(x => x.Id, id))
            .SingleOrDefaultAsync() ?? throw new ArenaException("Match not found.", 404);
        return new
        {
            result,
            actions = await ActionLog(db, result),
            durationSeconds = (int)(result.Completed - result.Started).TotalSeconds,
        };
    }

    public static async Task<IEnumerable<object>> ActionLog(Database db, MatchResult result)
    {
        var actions = await db.Actions.Find(x => x.Session == result.Id).SortBy(x => x.Version).Limit(500).ToListAsync();
        return actions.Select(a => (object)new
        {
            a.Id,
            actor = a.Actor,
            name = Array.Find(result.Players, p => p.Id == a.Actor)?.Name ?? "Player",
            action = a.Action,
            a.Version,
            a.Time,
        });
    }
}
