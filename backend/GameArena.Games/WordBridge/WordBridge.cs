namespace GameArena.Games;

public sealed class WordBridgeState : GameState
{
    /// <summary>Index into <see cref="BridgeRules.Puzzles"/>.</summary>
    public int Puzzle { get; set; }
    public List<int> UsedPuzzles { get; set; } = [];
    /// <summary>Each seat's added words this round, in order. Private to that seat until the reveal.</summary>
    public List<string>[] Boards { get; set; } = [];
    /// <summary>Finishing place this round per seat; 0 = not connected yet.</summary>
    public int[] Place { get; set; } = [];
    public int[] RoundPoints { get; set; } = [];
}

/// <summary>
/// Everyone gets the same start and target words and races to join them with a chain of words close in meaning.
/// Each added word links to every word on the player's board within <see cref="BridgeRules.LinkThreshold"/>.
/// Boards stay private; rivals see only word counts and how close each player's chain has come to the target.
/// </summary>
public sealed class WordBridge : Engine<WordBridgeState>
{
    public const string GameKey = "word-bridge";
    public const int Building = -1;
    public const int Revealing = -2;
    const int RevealSeconds = 10;

    static readonly int[] FinishPoints = [100, 75, 60];

    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options =>
        [new("seconds", "Round time", Values(120, 180, 300), "s"), new("bestOf", "Puzzles", Values(1, 3, 5))];

    public static BridgePuzzle PuzzleOf(WordBridgeState state) => BridgeRules.Puzzles[state.Puzzle];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 8, "Word Bridge supports 2–8 players.");
        Require(settings.Seconds is 120 or 180 or 300, "Choose a round time of 120, 180 or 300 seconds.");
        Require(settings.BestOf is 1 or 3 or 5, "Choose 1, 3 or 5 puzzles.");
    }

    protected override int Seconds(WordBridgeState state) => state.Turn == Revealing ? RevealSeconds : state.Settings.Seconds;

    protected override void Setup(WordBridgeState state) => StartRound(state);

    static void StartRound(WordBridgeState state)
    {
        int seats = state.Players.Length;
        state.Turn = Building;
        state.Boards = Enumerable.Range(0, seats).Select(_ => new List<string>()).ToArray();
        state.Place = new int[seats];
        state.RoundPoints = new int[seats];
        var available = Enumerable.Range(0, BridgeRules.Puzzles.Count).Except(state.UsedPuzzles).ToList();
        if (available.Count == 0) available = [.. Enumerable.Range(0, BridgeRules.Puzzles.Count)];
        state.Puzzle = available[RandomIndex(available.Count)];
        state.UsedPuzzles.Add(state.Puzzle);
    }

    protected override void Play(WordBridgeState state, int seat, Move move)
    {
        Require(state.Turn == Building, "This puzzle is over. The next one is on its way.");
        Require(move.Kind == "add", "Unknown action.");
        Require(state.Place[seat] == 0, "Your bridge is already complete.");
        var puzzle = PuzzleOf(state);
        var board = state.Boards[seat];
        board.Add(BridgeRules.Check(move.Text, puzzle, board));
        if (!BridgeRules.Evaluate(puzzle, board).Connected) return;

        int place = state.Place.Count(p => p > 0) + 1;
        state.Place[seat] = place;
        Award(state, seat, FinishPoints[Math.Min(place, FinishPoints.Length) - 1] + EfficiencyBonus(board.Count));
        if (AllConnected(state)) state.Turn = Revealing;
    }

    /// <summary>5 points for every word under ten.</summary>
    public static int EfficiencyBonus(int words) => 5 * Math.Max(0, 10 - words);

    /// <summary>Points for an unfinished chain, by its best similarity to the target.</summary>
    public static int ProgressPoints(double progress) => progress switch
    {
        >= 45 => 20,
        >= 35 => 10,
        _ => 0,
    };

    static void Award(WordBridgeState state, int seat, int points)
    {
        state.Scores[seat] += points;
        state.RoundPoints[seat] += points;
    }

    static IEnumerable<int> Active(WordBridgeState state) =>
        Enumerable.Range(0, state.Players.Length).Where(seat => !state.Eliminated.Contains(seat));

    static bool AllConnected(WordBridgeState state) => Active(state).All(seat => state.Place[seat] > 0);

    protected override void Expire(WordBridgeState state)
    {
        if (state.Turn == Revealing)
        {
            NextRound(state);
            return;
        }
        var puzzle = PuzzleOf(state);
        foreach (var seat in Active(state).Where(seat => state.Place[seat] == 0))
        {
            Award(state, seat, ProgressPoints(BridgeRules.Evaluate(puzzle, state.Boards[seat]).Progress));
        }
        state.Turn = Revealing;
    }

    static void NextRound(WordBridgeState state)
    {
        if (state.Round < state.Settings.BestOf)
        {
            state.Round++;
            StartRound(state);
            return;
        }
        var active = Active(state).ToArray();
        int highest = active.Max(seat => state.Scores[seat]);
        var leaders = active.Where(seat => state.Scores[seat] == highest).ToArray();
        state.Result = new(leaders.Length == 1 ? [state.Players[leaders[0]]] : [], state.Scores);
    }

    protected override void OnForfeit(WordBridgeState state, int seat)
    {
        if (state.Players.Length - state.Eliminated.Count == 1)
        {
            base.OnForfeit(state, seat);
            return;
        }
        if (state.Turn == Building && AllConnected(state)) state.Turn = Revealing;
    }

    protected override object View(WordBridgeState state, int seat)
    {
        bool revealed = state.Turn == Revealing || state.Result != null;
        var puzzle = PuzzleOf(state);
        var boards = state.Boards.Select(words => BridgeRules.Evaluate(puzzle, words)).ToArray();
        return new
        {
            phase = revealed ? "reveal" : "build",
            totalRounds = state.Settings.BestOf,
            start = puzzle.Start,
            target = puzzle.Target,
            maxWords = BridgeRules.MaxWords,
            board = boards[seat],
            rivals = boards.Select((board, i) => new
            {
                wordCount = state.Boards[i].Count,
                progress = board.Progress,
                place = state.Place[i],
            }),
            boards = revealed ? boards : [],
            bridge = revealed ? puzzle.Bridge : [],
            roundPoints = revealed ? state.RoundPoints : [],
        };
    }
}
