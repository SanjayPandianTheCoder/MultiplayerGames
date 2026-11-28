namespace GameArena.Games;

public sealed class LastWordState : GameState
{
    public int[] Lives { get; set; } = [];
    /// <summary>Each seat's letter this round ("" = not picked, or out of lives). Private until the picks are revealed.</summary>
    public string[] Picks { get; set; } = [];
    public List<LetterSwap> Swaps { get; set; } = [];
    /// <summary>Each seat's accepted word this round (null = not found yet). Private until the reveal.</summary>
    public string?[] Words { get; set; } = [];
    public bool[] LostLife { get; set; } = [];
    /// <summary>Words found in earlier rounds (seen by everyone at the reveal); they can't be used again.</summary>
    public List<string> Used { get; set; } = [];
    public string[] Examples { get; set; } = [];
}

/// <summary>
/// Every player secretly picks a letter, then everyone races to find a word containing all of them. When all but
/// one player have found a word, the last one loses a life; when time runs out, everyone without a word loses a
/// life. Three lives each, last one standing wins.
/// </summary>
public sealed class LastWord : Engine<LastWordState>
{
    public const string GameKey = "last-word";
    public const int Picking = -1;
    public const int Finding = -2;
    public const int Revealing = -3;
    public const int StartingLives = 3;
    const int PickSeconds = 12;
    const int RevealSeconds = 7;
    const int ExampleCount = 6;
    /// <summary>Letters given to players who don't pick in time.</summary>
    const string FallbackLetters = "etaoinsrl";

    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options => [new("seconds", "Find time", Values(15, 20, 30), "s")];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 4, "Last Word Standing supports 2–4 players.");
        Require(settings.Seconds is 15 or 20 or 30, "Choose a find time of 15, 20 or 30 seconds.");
    }

    protected override int Seconds(LastWordState state) => state.Turn switch
    {
        Picking => PickSeconds,
        Revealing => RevealSeconds,
        _ => state.Settings.Seconds,
    };

    protected override void Setup(LastWordState state)
    {
        state.Lives = Enumerable.Repeat(StartingLives, state.Players.Length).ToArray();
        state.Scores = [.. state.Lives];
        StartRound(state);
    }

    static void StartRound(LastWordState state)
    {
        int seats = state.Players.Length;
        state.Turn = Picking;
        state.Picks = Enumerable.Repeat("", seats).ToArray();
        state.Swaps = [];
        state.Words = new string?[seats];
        state.LostLife = new bool[seats];
        state.Examples = [];
    }

    public static bool IsAlive(LastWordState state, int seat) => state.Lives[seat] > 0 && !state.Eliminated.Contains(seat);

    static List<int> Alive(LastWordState state) =>
        Enumerable.Range(0, state.Players.Length).Where(seat => IsAlive(state, seat)).ToList();

    /// <summary>The letters in play this round, in seat order.</summary>
    public static string[] Letters(LastWordState state) => state.Picks.Where(p => p.Length == 1).ToArray();

    protected override void Play(LastWordState state, int seat, Move move)
    {
        Require(IsAlive(state, seat), "You're out of lives. Watch the others battle it out.");
        switch (state.Turn)
        {
            case Picking:
                Pick(state, seat, move);
                break;
            case Finding:
                Find(state, seat, move);
                break;
            default:
                throw new GameRuleException("This round is over. The next one is on its way.");
        }
    }

    static void Pick(LastWordState state, int seat, Move move)
    {
        Require(move.Kind == "letter", "Pick a letter first.");
        Require(state.Picks[seat].Length == 0, "You already picked a letter.");
        var letter = move.Text?.Trim().ToLowerInvariant() ?? "";
        Require(letter.Length == 1 && letter[0] is >= 'a' and <= 'z', "Pick a single letter from A to Z.");
        state.Picks[seat] = letter;
        if (Alive(state).TrueForAll(s => state.Picks[s].Length == 1)) BeginFinding(state);
    }

    static void BeginFinding(LastWordState state)
    {
        foreach (var seat in Alive(state).Where(s => state.Picks[s].Length == 0))
        {
            state.Picks[seat] = FallbackLetters[RandomIndex(FallbackLetters.Length)].ToString();
        }
        state.Swaps = WordList.MakeFair(state.Picks, RandomIndex);
        state.Turn = Finding;
    }

    static void Find(LastWordState state, int seat, Move move)
    {
        Require(move.Kind == "word", "Type a word.");
        Require(state.Words[seat] == null, "You already found a word this round.");
        var word = move.Text?.Trim().ToLowerInvariant() ?? "";
        Require(word.Length is >= WordList.MinLength and <= WordList.MaxLength && word.All(c => c is >= 'a' and <= 'z'),
            $"Enter one word of {WordList.MinLength}–{WordList.MaxLength} letters.");
        var letters = Letters(state);
        Require(WordList.HasLetters(word, letters), $"“{word}” needs {string.Join(", ", letters.Select(l => l.ToUpperInvariant()))}.");
        Require(WordList.IsWord(word), $"“{word}” isn't in the dictionary.");
        // Only earlier rounds' words are off limits: rejecting a word a rival found this round would reveal it.
        Require(!state.Used.Contains(word), $"“{word}” was already used in an earlier round.");
        state.Words[seat] = word;
        CheckLastStanding(state);
    }

    /// <summary>When exactly one alive player is still without a word, they lose a life and the round ends.</summary>
    static void CheckLastStanding(LastWordState state)
    {
        var waiting = Alive(state).Where(s => state.Words[s] == null).ToList();
        if (waiting.Count == 1) EndRound(state, waiting);
        else if (waiting.Count == 0) EndRound(state, []);
    }

    static void EndRound(LastWordState state, List<int> losers)
    {
        foreach (int seat in losers)
        {
            state.LostLife[seat] = true;
            state.Lives[seat]--;
        }
        state.Scores = [.. state.Lives];
        state.Used.AddRange(state.Words.OfType<string>().Where(w => !state.Used.Contains(w)).Distinct());
        var examples = WordList.CommonWith(Letters(state)).Where(w => !state.Used.Contains(w)).ToList();
        state.Examples = Enumerable.Range(0, Math.Min(ExampleCount, examples.Count))
            .Select(_ =>
            {
                int i = RandomIndex(examples.Count);
                var word = examples[i];
                examples.RemoveAt(i);
                return word;
            }).Order(StringComparer.Ordinal).ToArray();
        state.Turn = Revealing;
    }

    protected override void Expire(LastWordState state)
    {
        switch (state.Turn)
        {
            case Picking:
                BeginFinding(state);
                break;
            case Finding:
                EndRound(state, Alive(state).Where(s => state.Words[s] == null).ToList());
                break;
            default:
                NextRound(state);
                break;
        }
    }

    static void NextRound(LastWordState state)
    {
        var alive = Alive(state);
        if (alive.Count > 1)
        {
            state.Round++;
            StartRound(state);
            return;
        }
        if (alive.Count == 1)
        {
            state.Result = new([state.Players[alive[0]]], state.Scores);
            return;
        }
        // Everyone left lost their last life in the same round: they share the win.
        var together = Enumerable.Range(0, state.Players.Length)
            .Where(s => state.LostLife[s] && !state.Eliminated.Contains(s)).ToArray();
        state.Result = new(together.Select(s => state.Players[s]).ToArray(), state.Scores);
    }

    protected override void OnForfeit(LastWordState state, int seat)
    {
        var alive = Alive(state);
        if (alive.Count <= 1)
        {
            state.Result = new(alive.Select(s => state.Players[s]).ToArray(), state.Scores);
            return;
        }
        if (state.Turn == Picking && alive.TrueForAll(s => state.Picks[s].Length == 1)) BeginFinding(state);
        else if (state.Turn == Finding) CheckLastStanding(state);
    }

    protected override object View(LastWordState state, int seat)
    {
        bool picking = state.Turn == Picking && state.Result == null;
        bool revealed = state.Turn == Revealing || state.Result != null;
        return new
        {
            phase = revealed ? "reveal" : picking ? "pick" : "find",
            lives = state.Lives,
            maxLives = StartingLives,
            alive = Enumerable.Range(0, state.Players.Length).Select(s => IsAlive(state, s)),
            picked = state.Picks.Select(p => p.Length == 1),
            myLetter = state.Picks[seat].Length == 1 ? state.Picks[seat] : null,
            letters = picking ? [] : state.Picks,
            swaps = picking ? [] : state.Swaps,
            answered = state.Words.Select(w => w != null),
            myWord = state.Words[seat],
            words = revealed ? state.Words : [],
            lostLife = revealed ? state.LostLife : [],
            examples = revealed ? state.Examples : [],
        };
    }
}
