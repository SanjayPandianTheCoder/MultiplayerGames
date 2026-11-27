namespace GameArena.Games.Bots;

/// <summary>
/// Alpha-beta search over column drops with a window-counting heuristic. Difficulty sets how many plies the bot
/// looks ahead and how often it plays a casual move instead.
/// </summary>
public sealed class DropFourBot : Bot<DropState>
{
    const int Columns = DropFour.Columns;
    const int Rows = DropFour.Rows;
    const int Win = 1_000_000;
    /// <summary>Centre columns first, which makes alpha-beta cut off far sooner.</summary>
    static readonly int[] SearchOrder = [3, 2, 4, 1, 5, 0, 6];
    static readonly int[][] Windows = BuildWindows();

    public override string Key => DropFour.GameKey;

    protected override Move? Choose(DropState state, int seat, BotMind mind)
    {
        if (state.Turn != seat) return null;
        var legal = SearchOrder.Where(c => DropFour.LandingRow(state.Cells, c) >= 0).ToList();
        if (legal.Count == 0) return null;
        if (mind.Slips(easy: 0.3, medium: 0.08)) return new("drop", mind.Pick(legal));

        int depth = mind.Level switch { BotLevel.Easy => 2, BotLevel.Medium => 4, _ => 6 };
        int me = seat + 1;
        var cells = (int[])state.Cells.Clone();
        int column = mind.Best(legal, c => -Search(cells, c, me, depth));
        return new("drop", column);
    }

    /// <summary>Drops <paramref name="mark"/> into <paramref name="column"/> and scores it for the opponent.</summary>
    static int Search(int[] cells, int column, int mark, int depth)
    {
        int cell = DropFour.LandingRow(cells, column) * Columns + column;
        cells[cell] = mark;
        int score = Connects(cells, cell) ? -(Win + depth) : Negamax(cells, 3 - mark, depth - 1, -int.MaxValue, int.MaxValue);
        cells[cell] = 0;
        return score;
    }

    static int Negamax(int[] cells, int toMove, int depth, int alpha, int beta)
    {
        if (depth == 0) return Evaluate(cells, toMove);
        int best = int.MinValue;
        foreach (int column in SearchOrder)
        {
            int row = DropFour.LandingRow(cells, column);
            if (row < 0) continue;
            int cell = row * Columns + column;
            cells[cell] = toMove;
            // Negamax: the child's window is this node's window negated and swapped.
            int childAlpha = -beta, childBeta = -alpha;
            int score = Connects(cells, cell) ? Win + depth : -Negamax(cells, 3 - toMove, depth - 1, childAlpha, childBeta);
            cells[cell] = 0;
            best = Math.Max(best, score);
            alpha = Math.Max(alpha, score);
            if (alpha >= beta) break;
        }
        return best == int.MinValue ? 0 : best;
    }

    /// <summary>Open lines of two and three plus centre control, from <paramref name="mark"/>'s point of view.</summary>
    static int Evaluate(int[] cells, int mark)
    {
        int other = 3 - mark, score = 0;
        for (int row = 0; row < Rows; row++)
        {
            int centre = cells[row * Columns + Columns / 2];
            if (centre == mark) score += 3;
            else if (centre == other) score -= 3;
        }
        foreach (var window in Windows)
        {
            int mine = 0, theirs = 0;
            foreach (int cell in window)
            {
                if (cells[cell] == mark) mine++;
                else if (cells[cell] == other) theirs++;
            }
            if (theirs == 0) score += mine switch { 3 => 5, 2 => 2, _ => 0 };
            else if (mine == 0) score -= theirs switch { 3 => 4, 2 => 2, _ => 0 };
        }
        return score;
    }

    static bool Connects(int[] cells, int cell)
    {
        int mark = cells[cell], row = cell / Columns, column = cell % Columns;
        foreach (var (dr, dc) in new[] { (0, 1), (1, 0), (1, 1), (1, -1) })
        {
            int run = 1;
            for (int r = row + dr, c = column + dc; Owns(cells, r, c, mark); r += dr, c += dc) run++;
            for (int r = row - dr, c = column - dc; Owns(cells, r, c, mark); r -= dr, c -= dc) run++;
            if (run >= 4) return true;
        }
        return false;
    }

    static bool Owns(int[] cells, int row, int column, int mark) =>
        row is >= 0 and < Rows && column is >= 0 and < Columns && cells[row * Columns + column] == mark;

    static int[][] BuildWindows()
    {
        var windows = new List<int[]>();
        foreach (var (dr, dc) in new[] { (0, 1), (1, 0), (1, 1), (1, -1) })
        {
            for (int row = 0; row < Rows; row++)
            {
                for (int column = 0; column < Columns; column++)
                {
                    int endRow = row + 3 * dr, endColumn = column + 3 * dc;
                    if (endRow is < 0 or >= Rows || endColumn is < 0 or >= Columns) continue;
                    windows.Add(Enumerable.Range(0, 4).Select(i => (row + i * dr) * Columns + column + i * dc).ToArray());
                }
            }
        }
        return [.. windows];
    }
}
