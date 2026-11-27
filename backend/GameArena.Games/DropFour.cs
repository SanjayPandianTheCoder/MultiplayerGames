namespace GameArena.Games;

public sealed class DropState : GameState
{
    /// <summary>Row-major, row 0 at the top. 0 = empty, 1 = seat 0, 2 = seat 1.</summary>
    public int[] Cells { get; set; } = new int[DropFour.CellCount];
    /// <summary>Seat that opens the current round.</summary>
    public int Starter { get; set; }
    /// <summary>Cells of the winning line (four or more), or empty.</summary>
    public int[] Line { get; set; } = [];
    public int LastCell { get; set; } = -1;
}

/// <summary>
/// Two-player four-in-a-row with gravity on a 7×6 grid. Single, best-of-3 and best-of-5 series; starters
/// alternate each round and a player who runs out of time forfeits the round.
/// </summary>
public sealed class DropFour : Engine<DropState>
{
    public const string GameKey = "drop-four";
    public const int Columns = 7;
    public const int Rows = 6;
    public const int CellCount = Columns * Rows;
    const int ToWin = 4;
    const int NoWinner = -1;
    static readonly (int Row, int Column)[] Directions = [(0, 1), (1, 0), (1, 1), (1, -1)];

    public override string Key => GameKey;

    public override IReadOnlyList<SettingOption> Options { get; } =
    [
        new("bestOf", "Match format", Values(1, 3, 5), "best of"),
        new("seconds", "Turn duration", Values(10, 15, 20, 30), "seconds"),
    ];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players == 2, "Drop Four needs exactly two players.");
        Require(settings.BestOf is 1 or 3 or 5, "Choose a single match, best of 3 or best of 5.");
        Require(settings.Seconds is 10 or 15 or 20 or 30, "Choose a 10, 15, 20 or 30 second turn.");
    }

    protected override void Setup(DropState state)
    {
        // Seat 0 opens the first round; the default state already reflects that.
    }

    /// <summary>The player whose turn it is may stream the column they are aiming at.</summary>
    public override bool IsPreviewable(Move action) => action.Kind == "drop";

    protected override void Play(DropState state, int seat, Move move)
    {
        Require(move.Kind == "drop", "Choose a column.");
        Require(state.Turn == seat, "Wait for your turn.");
        Require(move.Value is >= 0 and < Columns, "That column does not exist.");
        int row = LandingRow(state.Cells, move.Value);
        Require(row >= 0, "That column is full.");

        int cell = row * Columns + move.Value;
        state.Cells[cell] = seat + 1;
        state.LastCell = cell;
        state.Line = WinningLine(state.Cells, cell);
        if (state.Line.Length > 0) FinishRound(state, seat);
        else if (state.Cells.All(c => c != 0)) FinishRound(state, NoWinner);
        else state.Turn = 1 - seat;
    }

    /// <summary>A player who runs out of time forfeits the current round.</summary>
    protected override void Expire(DropState state) => FinishRound(state, 1 - state.Turn);

    /// <summary>The lowest empty row in a column, or -1 when the column is full.</summary>
    public static int LandingRow(int[] cells, int column)
    {
        for (int row = Rows - 1; row >= 0; row--)
        {
            if (cells[row * Columns + column] == 0) return row;
        }
        return -1;
    }

    /// <summary>The longest run through <paramref name="cell"/> of at least four matching discs, or empty.</summary>
    static int[] WinningLine(int[] cells, int cell)
    {
        int mark = cells[cell], row = cell / Columns, column = cell % Columns;
        foreach (var (dr, dc) in Directions)
        {
            var run = new List<int> { cell };
            for (int r = row - dr, c = column - dc; Owns(cells, r, c, mark); r -= dr, c -= dc) run.Insert(0, r * Columns + c);
            for (int r = row + dr, c = column + dc; Owns(cells, r, c, mark); r += dr, c += dc) run.Add(r * Columns + c);
            if (run.Count >= ToWin) return [.. run];
        }
        return [];
    }

    static bool Owns(int[] cells, int row, int column, int mark) =>
        row is >= 0 and < Rows && column is >= 0 and < Columns && cells[row * Columns + column] == mark;

    static void FinishRound(DropState state, int winner)
    {
        if (winner != NoWinner) state.Scores[winner]++;
        bool seriesDecided = state.Settings.BestOf == 1 || state.Scores.Max() > state.Settings.BestOf / 2;
        if (seriesDecided)
        {
            state.Result = new(SeriesWinners(state), state.Scores);
            return;
        }
        state.Round++;
        state.Starter = 1 - state.Starter;
        state.Turn = state.Starter;
        state.Cells = new int[CellCount];
        state.Line = [];
        state.LastCell = -1;
    }

    static string[] SeriesWinners(DropState state)
    {
        if (state.Scores[0] == state.Scores[1]) return [];
        return [state.Players[state.Scores[0] > state.Scores[1] ? 0 : 1]];
    }

    protected override object View(DropState state, int seat) => new
    {
        cells = state.Cells,
        columns = Columns,
        rows = Rows,
        starter = state.Starter,
        line = state.Line,
        lastCell = state.LastCell,
        columnsFull = Enumerable.Range(0, Columns).Select(c => state.Cells[c] != 0).ToArray(),
    };
}
