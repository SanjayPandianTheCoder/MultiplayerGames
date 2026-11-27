namespace GameArena.Games.Bots;

/// <summary>
/// Keeps its dealt board and calls the number that advances its own lines most, finishing a line when it can.
/// It only reads its own board, never the others'.
/// </summary>
public sealed class BingoBot : Bot<BingoState>
{
    const int Size = Bingo.Size;
    const int CompletionBonus = 100;

    public override string Key => "bingo";

    protected override Move? Choose(BingoState state, int seat, BotMind mind)
    {
        if (state.Turn == Bingo.SetupPhase) return state.Confirmed[seat] ? null : new("confirm");
        if (state.Turn != seat) return null;

        var uncalled = Enumerable.Range(1, Bingo.Cells).Except(state.Called).ToList();
        if (uncalled.Count == 0) return null;
        if (mind.Slips(easy: 0.5, medium: 0.15)) return new("call", mind.Pick(uncalled));

        var board = state.Boards[seat];
        var called = state.Called.ToHashSet();
        return new("call", mind.Best(uncalled, n => Value(board, called, Array.IndexOf(board, n))));
    }

    /// <summary>Lines through the cell, weighted by how close each one is to completion.</summary>
    static double Value(int[] board, HashSet<int> called, int cell)
    {
        double value = 0;
        foreach (var line in LinesThrough(cell))
        {
            int marked = line.Count(i => called.Contains(board[i]));
            value += marked == Size - 1 ? CompletionBonus : (marked + 1) * (marked + 1);
        }
        return value;
    }

    static IEnumerable<int[]> LinesThrough(int cell)
    {
        int row = cell / Size, column = cell % Size;
        var range = Enumerable.Range(0, Size);
        yield return range.Select(c => row * Size + c).ToArray();
        yield return range.Select(r => r * Size + column).ToArray();
        if (row == column) yield return range.Select(i => i * (Size + 1)).ToArray();
        if (row + column == Size - 1) yield return range.Select(i => (i + 1) * (Size - 1)).ToArray();
    }
}
