namespace GameArena.Games.Bots;

/// <summary>
/// Locks an order as soon as rankings open. Nothing about the ranker's taste is public before the reveal, so
/// every level ranks at random.
/// </summary>
public sealed class GuessTheRankingBot : Bot<RankingState>
{
    const int Collecting = -1;
    const int Items = 4;

    public override string Key => GuessTheRanking.GameKey;

    protected override Move? Choose(RankingState state, int seat, BotMind mind)
    {
        if (state.Turn != Collecting || state.Orders[seat] != null) return null;
        var order = Enumerable.Range(0, Items).ToArray();
        mind.Random.Shuffle(order);
        return new("order", Board: order);
    }
}
