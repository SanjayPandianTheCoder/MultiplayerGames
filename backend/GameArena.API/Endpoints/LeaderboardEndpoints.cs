using System.Security.Claims;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.API.Services;
using MongoDB.Driver;

namespace GameArena.API.Endpoints;

public static class LeaderboardEndpoints
{
    const int Size = 100;

    public static void MapLeaderboardEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/leaderboards/{game}", Leaderboard).WithTags("Leaderboards");
    }

    /// <summary>Aggregates per-result entries, so daily, weekly and monthly windows are exact.</summary>
    static async Task<IEnumerable<object>> Leaderboard(string game, string? period, bool? friends, ClaimsPrincipal principal,
        Database db, SocialService social)
    {
        var f = Builders<LeaderEntry>.Filter;
        var filter = f.Gte(x => x.Completed, PeriodStart(period));
        if (game != PlayerStats.Global) filter &= f.Eq(x => x.Game, game);
        if (friends == true)
        {
            var me = principal.OptionalUserId() ?? throw new ArenaException("Sign in to view friends.", 401);
            var circle = await social.FriendIds(me);
            circle.Add(me);
            filter &= f.In(x => x.User, circle);
        }

        var rows = await db.Leaderboard.Aggregate()
            .Match(filter)
            .SortBy(x => x.Completed)
            .Group(x => x.User, g => new
            {
                Id = g.Key,
                Name = g.Last().Name,
                Played = g.Count(),
                Wins = g.Sum(x => x.Wins),
                Losses = g.Sum(x => x.Losses),
                Draws = g.Sum(x => x.Draws),
                Xp = g.Sum(x => x.Xp),
            })
            .SortByDescending(x => x.Xp)
            .ThenBy(x => x.Id)
            .Limit(Size)
            .ToListAsync();

        var ids = rows.ConvertAll(r => r.Id);
        var accounts = await db.Users.Find(x => ids.Contains(x.Id)).Project(x => new { x.Id, x.Name, x.Avatar }).ToListAsync();
        return rows.Select((row, index) =>
        {
            var account = accounts.Find(a => a.Id == row.Id);
            return (object)new
            {
                rank = index + 1,
                row.Id,
                name = account?.Name ?? row.Name,
                avatar = account?.Avatar ?? "",
                row.Played,
                row.Wins,
                row.Losses,
                row.Draws,
                winRate = row.Played == 0 ? 0 : (int)Math.Round(100.0 * row.Wins / row.Played),
                row.Xp,
            };
        });
    }

    static DateTime PeriodStart(string? period) => period switch
    {
        "Daily" => DateTime.UtcNow.Date,
        "Weekly" => DateTime.UtcNow.AddDays(-7),
        "Monthly" => DateTime.UtcNow.AddMonths(-1),
        _ => DateTime.UnixEpoch,
    };
}
