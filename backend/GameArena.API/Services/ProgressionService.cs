using System.Text.Json;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.Games;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>
/// Credits statistics, experience and achievements when a match result is written. Runs inside the result
/// transaction. The result's unique id makes crediting idempotent: a retried finish fails on the duplicate result.
/// </summary>
public sealed class ProgressionService(Database db)
{
    const int StreakWins = 5;
    const int UnbeatableWins = 10;
    const int GameMasteryWins = 10;
    const int HundredMatches = 100;

    public static readonly Achievement[] Definitions =
    [
        new("first-win", "First Victory", "Win your first match."),
        new("five-streak", "Five Consecutive Wins", "Win five matches in a row."),
        new("unbeatable", "Unbeatable", "Win ten matches in a row."),
        new("hundred", "Hundred Matches Played", "Finish one hundred matches."),
        new("bingo-master", "Bingo Master", "Win ten Bingo matches."),
        new("grid-tactician", "Grid Tactician", "Win ten Tic Tac Toe matches."),
        new("perfect-shootout", "Perfect Shootout", "Score every regulation penalty and win."),
    ];

    /// <summary>Returns the experience earned by each participant (empty for void matches).</summary>
    public async Task<Dictionary<string, int>> Credit(IClientSessionHandle tx, MatchResult result, Session session)
    {
        var earned = new Dictionary<string, int>();
        if (result.Game == "word-ladder") return earned;
        if (EndReasons.IsVoid(result.Reason)) return earned;
        // Matches with computer players are unranked practice; otherwise easy bots would be an XP farm.
        if (Array.Exists(result.Players, p => p.IsBot)) return earned;
        var rules = await db.Settings();

        foreach (var player in result.Players)
        {
            bool won = result.Winners.Contains(player.Id);
            bool draw = result.Winners.Length == 0;
            int xp = rules.PlayXp + (won ? rules.WinXp : 0);
            earned[player.Id] = xp;
            await db.Leaderboard.InsertOneAsync(tx, new(
                result.Id + "/" + player.Id, player.Id, player.Name, result.Game, result.Completed, xp,
                won ? 1 : 0, draw ? 1 : 0, !won && !draw ? 1 : 0, result.Mode));

            var global = await Accumulate(tx, player.Id, PlayerStats.Global, won, draw, xp);
            var perGame = await Accumulate(tx, player.Id, result.Game, won, draw, xp);
            var awards = GlobalAwards(global, won).Concat(GameAwards(perGame, result, session, player.Id, won));
            foreach (var award in awards) await Grant(tx, player.Id, award);
        }
        return earned;
    }

    async Task<PlayerStats> Accumulate(IClientSessionHandle tx, string user, string game, bool won, bool draw, int xp)
    {
        var id = PlayerStats.Key(user, game);
        var stats = await db.Stats.Find(tx, x => x.Id == id).FirstOrDefaultAsync() ?? new PlayerStats { Id = id, User = user, Game = game };
        stats.Played++;
        if (won) stats.Wins++;
        else if (draw) stats.Draws++;
        else stats.Losses++;
        stats.Xp += xp;
        stats.Streak = won ? stats.Streak + 1 : 0;
        stats.BestStreak = Math.Max(stats.BestStreak, stats.Streak);
        await db.Stats.ReplaceOneAsync(tx, x => x.Id == id, stats, new ReplaceOptions { IsUpsert = true });
        return stats;
    }

    static IEnumerable<string> GlobalAwards(PlayerStats stats, bool won)
    {
        if (won && stats.Wins == 1) yield return "first-win";
        if (stats.Streak == StreakWins) yield return "five-streak";
        if (stats.Streak == UnbeatableWins) yield return "unbeatable";
        if (stats.Played == HundredMatches) yield return "hundred";
    }

    /// <summary>Game-specific milestones.</summary>
    static IEnumerable<string> GameAwards(PlayerStats stats, MatchResult result, Session session, string user, bool won)
    {
        if (!won) yield break;
        if (result.Game == "bingo" && stats.Wins == GameMasteryWins) yield return "bingo-master";
        if (result.Game == "tic-tac-toe" && stats.Wins == GameMasteryWins) yield return "grid-tactician";
        if (result.Game == "penalty-shootout" && result.Reason == EndReasons.Completed && IsPerfectShootout(session, user))
        {
            yield return "perfect-shootout";
        }
    }

    static bool IsPerfectShootout(Session session, string user)
    {
        var pitch = JsonSerializer.Deserialize<PitchState>(session.State);
        if (pitch == null) return false;
        int seat = Array.IndexOf(pitch.Players, user);
        return seat >= 0 && pitch.Taken[seat] >= pitch.Settings.Attempts && pitch.Taken[seat] == pitch.Scores[seat];
    }

    async Task Grant(IClientSessionHandle tx, string user, string achievement)
    {
        var id = user + "/" + achievement;
        await db.Awards.ReplaceOneAsync(tx, x => x.Id == id, new(id, user, achievement, DateTime.UtcNow),
            new ReplaceOptions { IsUpsert = true });
    }

    public async Task<PlayerStats> StatsFor(string user, string game) =>
        await db.Stats.Find(x => x.Id == PlayerStats.Key(user, game)).FirstOrDefaultAsync()
        ?? new PlayerStats { Id = PlayerStats.Key(user, game), User = user, Game = game };

    public async Task<IEnumerable<object>> Achievements(string user)
    {
        var awards = await db.Awards.Find(x => x.User == user).ToListAsync();
        return Definitions.Select(a =>
        {
            var award = awards.Find(x => x.Achievement == a.Id);
            return (object)new { a.Id, a.Name, a.Description, unlocked = award != null, unlockedAt = award?.Time };
        });
    }
}
