using System.Security.Cryptography;

namespace GameArena.Games;

public sealed class BingoState : GameState
{
    /// <summary>One 5×5 board per seat stored row-major. Never projected to other players.</summary>
    public int[][] Boards { get; set; } = [];
    public bool[] Confirmed { get; set; } = [];
    public List<int> Called { get; set; } = [];
}

/// <summary>
/// Competitive 5×5 number Bingo for 2–4 players. Turn = -1 during board setup. Each completed row,
/// column or main diagonal earns a letter; five letters win and simultaneous finishers share victory.
/// </summary>
public sealed class Bingo : Engine<BingoState>
{
    public const int Size = 5;
    public const int Cells = Size * Size;
    public const int RequiredLines = 5;
    public const int SetupPhase = -1;

    static readonly int[][] AllLines = BuildLines();

    public override string Key => "bingo";

    public override IReadOnlyList<SettingOption> Options { get; } =
    [
        new("seconds", "Turn duration", Values(10, 15, 20, 30), "seconds"),
        new("setupSeconds", "Board setup time", Values(30, 45, 60, 90), "seconds"),
    ];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 4, "Bingo needs two to four players.");
        Require(settings.Seconds is 10 or 15 or 20 or 30, "Choose a 10, 15, 20 or 30 second turn.");
        Require(settings.SetupSeconds is >= 10 and <= 120, "Board setup must last 10–120 seconds.");
    }

    protected override void Setup(BingoState state)
    {
        state.Boards = state.Players.Select(_ => RandomBoard()).ToArray();
        state.Confirmed = new bool[state.Players.Length];
        state.Turn = SetupPhase;
    }

    protected override int Seconds(BingoState state) =>
        state.Turn == SetupPhase ? state.Settings.SetupSeconds : base.Seconds(state);

    protected override void Play(BingoState state, int seat, Move move)
    {
        if (state.Turn == SetupPhase) ArrangeBoard(state, seat, move);
        else CallNumber(state, seat, move);
    }

    static void ArrangeBoard(BingoState state, int seat, Move move)
    {
        Require(!state.Confirmed[seat], "Your board is already locked.");
        if (move.Kind == "shuffle")
        {
            state.Boards[seat] = RandomBoard();
            return;
        }
        Require(move.Kind == "confirm", "Confirm your board first.");
        if (move.Board != null)
        {
            Require(IsValidBoard(move.Board), "Use each number from 1 to 25 exactly once.");
            bool duplicate = state.Boards.Where((_, i) => i != seat).Any(b => b.SequenceEqual(move.Board));
            Require(!duplicate, "Choose a unique arrangement.");
            state.Boards[seat] = move.Board;
        }
        state.Confirmed[seat] = true;
        if (state.Confirmed.All(x => x)) state.Turn = RandomActiveSeat(state);
    }

    static void CallNumber(BingoState state, int seat, Move move)
    {
        Require(move.Kind == "call", "Choose a number to call.");
        Require(seat == state.Turn, "Wait for your turn.");
        Require(move.Value is >= 1 and <= Cells && !state.Called.Contains(move.Value), "Choose an uncalled number.");
        state.Called.Add(move.Value);
        state.Scores = state.Boards.Select(b => CompletedLines(b, state.Called).Count).ToArray();
        var winners = state.Players
            .Where((_, i) => !state.Eliminated.Contains(i) && state.Scores[i] >= RequiredLines)
            .ToArray();
        if (winners.Length > 0) state.Result = new(winners, state.Scores);
        else AdvanceTurn(state);
    }

    protected override void OnForfeit(BingoState state, int seat)
    {
        if (state.Players.Length - state.Eliminated.Count < 2)
        {
            base.OnForfeit(state, seat);
            return;
        }
        state.Confirmed[seat] = true;
        if (state.Turn == seat) AdvanceTurn(state);
        else if (state.Turn == SetupPhase && state.Confirmed.All(x => x)) state.Turn = RandomActiveSeat(state);
    }

    protected override void Expire(BingoState state)
    {
        if (state.Turn == SetupPhase)
        {
            // Unconfirmed players keep the valid random board they were dealt.
            Array.Fill(state.Confirmed, true);
            state.Turn = RandomActiveSeat(state);
            return;
        }
        var choices = Enumerable.Range(1, Cells).Except(state.Called).ToArray();
        CallNumber(state, state.Turn, new("call", choices[RandomIndex(choices.Length)]));
    }

    protected override object View(BingoState state, int seat) => new
    {
        cells = state.Boards[seat],
        confirmed = state.Confirmed,
        called = state.Called,
        lines = CompletedLines(state.Boards[seat], state.Called),
    };

    public static bool IsValidBoard(int[] board) =>
        board.Length == Cells && board.Order().SequenceEqual(Enumerable.Range(1, Cells));

    public static int Lines(int[] board, IReadOnlyCollection<int> called) => CompletedLines(board, called).Count;

    /// <summary>Completed rows, columns and the two main diagonals as cell indexes.</summary>
    public static List<int[]> CompletedLines(int[] board, IReadOnlyCollection<int> called)
    {
        var marked = called.ToHashSet();
        return AllLines.Where(line => line.All(i => marked.Contains(board[i]))).ToList();
    }

    static int[][] BuildLines()
    {
        var range = Enumerable.Range(0, Size).ToArray();
        var rows = range.Select(r => range.Select(c => r * Size + c).ToArray());
        var columns = range.Select(c => range.Select(r => r * Size + c).ToArray());
        int[] diagonal = range.Select(i => i * (Size + 1)).ToArray();
        int[] antiDiagonal = range.Select(i => (i + 1) * (Size - 1)).ToArray();
        return [.. rows, .. columns, diagonal, antiDiagonal];
    }

    static int[] RandomBoard()
    {
        var board = Enumerable.Range(1, Cells).ToArray();
        RandomNumberGenerator.Shuffle<int>(board);
        return board;
    }

    static int RandomActiveSeat(BingoState state)
    {
        var seats = Enumerable.Range(0, state.Players.Length).Except(state.Eliminated).ToArray();
        return seats[RandomIndex(seats.Length)];
    }

    static void AdvanceTurn(BingoState state)
    {
        do state.Turn = (state.Turn + 1) % state.Players.Length;
        while (state.Eliminated.Contains(state.Turn));
    }
}
