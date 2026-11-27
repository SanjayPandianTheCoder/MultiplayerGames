using System.Globalization;

namespace GameArena.Games.Bots;

/// <summary>
/// Locks a random secret, then guesses a number consistent with the feedback on its own earlier guesses. Lower
/// levels only remember their most recent clues, so they waste more guesses.
/// </summary>
public sealed class NumberGuessingBot : Bot<DuelState>
{
    const int Lowest = 1000;
    const int Highest = 9999;

    public override string Key => "number-guessing";

    protected override Move? Choose(DuelState state, int seat, BotMind mind)
    {
        if (state.Turn < 0) return state.Secrets[seat] == 0 ? new("secret", mind.Random.Next(Lowest, Highest + 1)) : null;
        if (state.Turn != seat) return null;

        var mine = state.History.Where(g => g.Seat == seat).ToList();
        int memory = mind.Level switch { BotLevel.Easy => 2, BotLevel.Medium => 5, _ => int.MaxValue };
        var clues = mine.Skip(Math.Max(0, mine.Count - memory)).ToList();
        var tried = mine.Select(g => g.Number).ToHashSet();

        var candidates = Enumerable.Range(Lowest, Highest - Lowest + 1)
            .Where(n => !tried.Contains(n) && clues.TrueForAll(g => Matches(n, g.Number) == g.Correct))
            .ToList();
        int guess = candidates.Count > 0 ? mind.Pick(candidates) : mind.Random.Next(Lowest, Highest + 1);
        return new("guess", guess);
    }

    /// <summary>Digits in the same position, exactly as the engine scores a guess.</summary>
    static int Matches(int a, int b) =>
        a.ToString(CultureInfo.InvariantCulture).Zip(b.ToString(CultureInfo.InvariantCulture)).Count(p => p.First == p.Second);
}
