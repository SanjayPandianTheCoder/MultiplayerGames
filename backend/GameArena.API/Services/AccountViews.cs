using GameArena.API.Domain;

namespace GameArena.API.Services;

/// <summary>Projections of <see cref="Account"/>. Password hashes and tokens never leave the server.</summary>
public static class AccountViews
{
    public static object Public(Account a) => new { a.Id, a.Username, a.Name, a.Avatar, a.Bio, a.Country };

    public static object Self(Account a, PlayerStats stats) => new
    {
        a.Id,
        a.Username,
        a.Name,
        a.Avatar,
        a.Bio,
        a.Country,
        a.Role,
        a.Email,
        a.Created,
        a.LastActive,
        stats = Stats(stats),
    };

    public static object Admin(Account a, PlayerStats stats) => new
    {
        player = Self(a, stats),
        a.Status,
    };

    public static object Stats(PlayerStats s) => new
    {
        s.Level,
        s.Xp,
        s.Played,
        s.Wins,
        s.Losses,
        s.Draws,
        s.Streak,
        s.BestStreak,
    };
}
