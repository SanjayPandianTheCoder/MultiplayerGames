namespace GameArena.Games.Bots;

/// <summary>
/// Picks a zone as shooter or keeper. Easy bots choose uniformly; stronger bots read the opponent's public kick
/// history, diving where they tend to shoot and shooting away from where they tend to dive. Choices stay
/// weighted-random so the bot is never fully predictable.
/// </summary>
public sealed class PenaltyShootoutBot : Bot<PitchState>
{
    const int Zones = PenaltyShootout.Zones;

    public override string Key => "penalty-shootout";

    protected override Move? Choose(PitchState state, int seat, BotMind mind)
    {
        if (state.Choices[seat] != PitchState.NoChoice) return null;
        if (mind.Slips(easy: 1, medium: 0.35)) return new("zone", mind.Random.Next(Zones));

        int opponent = 1 - seat;
        bool shooting = state.Turn == seat;
        // As shooter: where has the opponent dived? As keeper: where has the opponent shot?
        var habits = new int[Zones];
        var relevant = shooting
            ? state.History.Where(k => k.Shooter == seat).Select(k => k.Save)
            : state.History.Where(k => k.Shooter == opponent).Select(k => k.Shot);
        foreach (int zone in relevant.Where(z => z is >= 0 and < Zones)) habits[zone]++;

        double sharpness = mind.Level == BotLevel.Hard ? 1.0 : 0.5;
        var weights = habits.Select(count => shooting ? 1 / (1 + sharpness * count) : 1 + sharpness * count).ToArray();
        return new("zone", Weighted(weights, mind.Random));
    }

    static int Weighted(double[] weights, Random random)
    {
        double roll = random.NextDouble() * weights.Sum();
        for (int i = 0; i < weights.Length; i++)
        {
            roll -= weights[i];
            if (roll < 0) return i;
        }
        return weights.Length - 1;
    }
}
