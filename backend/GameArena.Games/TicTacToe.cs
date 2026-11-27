namespace GameArena.Games;

public sealed class GridState : GameState
{
    /// <summary>0 = empty, 1 = seat 0, 2 = seat 1.</summary>
    public int[] Cells { get; set; } = new int[9];
    /// <summary>Seat that opens the current round and therefore plays X.</summary>
    public int Starter { get; set; }
    public int[] Line { get; set; } = [];
}

/// <summary>Two-player Tic Tac Toe with single, best-of-3 and best-of-5 series. Starters alternate each round.</summary>
public sealed class TicTacToe : Engine<GridState>
{
    const int NoWinner = -1;
    static readonly int[][] Lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

    public override string Key => "tic-tac-toe";

    public override IReadOnlyList<SettingOption> Options { get; } =
    [
        new("bestOf", "Match format", Values(1, 3, 5), "best of"),
        new("seconds", "Turn duration", Values(10, 15, 20, 30), "seconds"),
    ];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players == 2, "Tic Tac Toe needs exactly two players.");
        Require(settings.BestOf is 1 or 3 or 5, "Choose a single match, best of 3 or best of 5.");
        Require(settings.Seconds is >= 5 and <= 120, "Turn duration must be 5–120 seconds.");
    }

    protected override void Setup(GridState state)
    {
        // Seat 0 opens the first round; the default state already reflects that.
    }

    protected override void Play(GridState state, int seat, Move move)
    {
        Require(move.Kind == "cell", "Choose a cell.");
        Require(state.Turn == seat, "Wait for your turn.");
        Require(move.Value is >= 0 and < 9, "That cell does not exist.");
        Require(state.Cells[move.Value] == 0, "That cell is already taken.");
        int mark = seat + 1;
        state.Cells[move.Value] = mark;
        state.Line = Lines.FirstOrDefault(line => line.All(i => state.Cells[i] == mark)) ?? [];
        if (state.Line.Length > 0) FinishRound(state, seat);
        else if (state.Cells.All(c => c != 0)) FinishRound(state, NoWinner);
        else state.Turn = 1 - seat;
    }

    /// <summary>A player who runs out of time forfeits the current round.</summary>
    protected override void Expire(GridState state) => FinishRound(state, 1 - state.Turn);

    static void FinishRound(GridState state, int winner)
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
        state.Cells = new int[9];
        state.Line = [];
    }

    static string[] SeriesWinners(GridState state)
    {
        if (state.Scores[0] == state.Scores[1]) return [];
        int leader = state.Scores[0] > state.Scores[1] ? 0 : 1;
        return [state.Players[leader]];
    }

    static string Symbol(GridState state, int seat) => state.Starter == seat ? "X" : "O";

    protected override object View(GridState state, int seat) => new
    {
        cells = state.Cells,
        starter = state.Starter,
        line = state.Line,
        symbols = new[] { Symbol(state, 0), Symbol(state, 1) },
    };
}
