using System.Collections.Concurrent;

namespace GameArena.Games.Bots;

/// <summary>Perfect play by full minimax; lower levels sometimes play a random open cell instead.</summary>
public sealed class TicTacToeBot : Bot<GridState>
{
    static readonly int[][] Lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    const int WinScore = 10;

    /// <summary>
    /// Position values keyed by the base-3 board code and the side to move (either seat may open a round, so the
    /// board alone doesn't say whose turn it is). The depth follows from the board, so the cache is exact, small
    /// (a few thousand positions) and shared by every match.
    /// </summary>
    static readonly ConcurrentDictionary<int, int> Known = new();

    public override string Key => "tic-tac-toe";

    protected override Move? Choose(GridState state, int seat, BotMind mind)
    {
        if (state.Turn != seat) return null;
        var open = Enumerable.Range(0, state.Cells.Length).Where(i => state.Cells[i] == 0).ToList();
        if (open.Count == 0) return null;
        if (mind.Slips(easy: 0.55, medium: 0.2)) return new("cell", mind.Pick(open));

        int me = seat + 1;
        var cells = (int[])state.Cells.Clone();
        int cell = mind.Best(open, c =>
        {
            cells[c] = me;
            int value = -Negamax(cells, 3 - me);
            cells[c] = 0;
            return value;
        });
        return new("cell", cell);
    }

    /// <summary>Score for the side to move; faster wins and slower losses score better.</summary>
    static int Negamax(int[] cells, int toMove)
    {
        int code = Code(cells) * 3 + toMove;
        if (Known.TryGetValue(code, out int known)) return known;

        int filled = cells.Count(c => c != 0);
        int value;
        if (Wins(cells, 3 - toMove)) value = -(WinScore - filled);
        else if (filled == cells.Length) value = 0;
        else
        {
            value = int.MinValue;
            for (int i = 0; i < cells.Length; i++)
            {
                if (cells[i] != 0) continue;
                cells[i] = toMove;
                value = Math.Max(value, -Negamax(cells, 3 - toMove));
                cells[i] = 0;
            }
        }
        Known[code] = value;
        return value;
    }

    static int Code(int[] cells)
    {
        int code = 0;
        foreach (int c in cells) code = code * 3 + c;
        return code;
    }

    static bool Wins(int[] cells, int mark)
    {
        foreach (var line in Lines)
        {
            if (cells[line[0]] == mark && cells[line[1]] == mark && cells[line[2]] == mark) return true;
        }
        return false;
    }
}
