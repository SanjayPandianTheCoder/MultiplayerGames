namespace GameArena.Games;

/// <summary>One line of the guess feed. <c>Kind</c> is letter, solve, timeout or setter.</summary>
public sealed record HangmanEvent(int Seat, string Kind, string? Text, bool Correct, int Points);

public sealed class HangmanState : GameState
{
    public int Setter { get; set; }
    public string[] Choices { get; set; } = [];
    /// <summary>The secret word in upper case. Never projected to guessers before the reveal.</summary>
    public string Word { get; set; } = "";
    public List<string> UsedWords { get; set; } = [];
    /// <summary>Correctly guessed letters, in guess order.</summary>
    public string Guessed { get; set; } = "";
    /// <summary>Wrong letters, in guess order.</summary>
    public string Wrong { get; set; } = "";
    public int LivesLeft { get; set; }
    /// <summary>Guessers who already tried a wrong solve for this word.</summary>
    public List<int> SolveLocked { get; set; } = [];
    public int[] TimeoutStreak { get; set; } = [];
    public List<HangmanEvent> Log { get; set; } = [];
    /// <summary>How the current word ended: solved, failed or skipped (empty while it is still in play).</summary>
    public string Ending { get; set; } = "";
}

/// <summary>
/// Word guessing for 2–6 players. Each turn one player (the setter) picks one of three secret words; the
/// others take turns guessing letters or solving it while sharing a pool of lives. Every player sets once per
/// cycle; the highest score after the last cycle wins.
/// </summary>
public sealed class Hangman : Engine<HangmanState>
{
    public const string GameKey = "hangman";
    const int Choosing = -1;
    const int Revealing = -2;
    const int ChoiceCount = 3;
    const int LetterPoints = 10;
    const int SolveBonus = 50;
    const int SetterBonus = 40;
    const int TimeoutsPerLife = 3;
    const int MaxSolveLength = 40;
    const int MaxLog = 12;

    public static readonly string[] Words =
    [
        "ADVENTURE", "ALPHABET", "AVALANCHE", "BACKPACK", "BAKERY", "BANDANA", "BLIZZARD", "BOOKSHELF",
        "BREAKFAST", "BUBBLE", "CALENDAR", "CAMPFIRE", "CANDLE", "CARNIVAL", "CHAMPION", "CHIMNEY",
        "CINNAMON", "CLOCKWORK", "COCONUT", "COOKIE", "CRAYON", "CRYSTAL", "CUPCAKE", "DAISY", "DINOSAUR",
        "DOLPHIN", "DOORBELL", "ECLIPSE", "ELEPHANT", "EMERALD", "FEATHER", "FESTIVAL", "FIREFLY",
        "FOOTPRINT", "FOUNTAIN", "GALAXY", "GARDEN", "GIRAFFE", "GLACIER", "HAMMOCK", "HARVEST", "HEDGEHOG",
        "HONEYCOMB", "ICEBERG", "JIGSAW", "JUNGLE", "KANGAROO", "KEYBOARD", "LEMONADE", "LIBRARY",
        "MAGNET", "MARATHON", "MEADOW", "MOSAIC", "NECKLACE", "NOODLES", "OASIS", "ORCHESTRA", "PADDLE",
        "PAJAMAS", "PARADE", "PEACOCK", "PEPPERMINT", "PICNIC", "POSTCARD", "PUZZLE", "QUILT", "RACCOON",
        "RIDDLE", "SANDCASTLE", "SATELLITE", "SNOWFLAKE", "SQUIRREL", "SUNFLOWER", "SYMPHONY", "TEAPOT",
        "THUNDER", "TRAMPOLINE", "UNICORN", "VELVET", "VOYAGE", "WAFFLE", "WALRUS", "WATERFALL", "WHISTLE",
        "YOGURT", "ZIGZAG", "HOT CHOCOLATE", "ICE CREAM", "PAPER PLANE", "ROLLER COASTER", "BIRTHDAY CAKE",
    ];

    public override string Key => GameKey;

    public override IReadOnlyList<SettingOption> Options =>
    [
        new("seconds", "Guess time", Values(15, 20, 30), "s"),
        new("attempts", "Lives", Values(5, 6, 7, 8)),
        new("bestOf", "Cycles", Values(1, 2, 3)),
    ];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 6, "Hangman supports 2–6 players.");
        Require(settings.Seconds is 15 or 20 or 30, "Choose a guess time of 15, 20 or 30 seconds.");
        Require(settings.Attempts is >= 5 and <= 8, "Choose 5–8 lives.");
        Require(settings.BestOf is >= 1 and <= 3, "Choose 1–3 cycles.");
    }

    protected override int Seconds(HangmanState state) => state.Turn switch
    {
        Choosing => 12,
        Revealing => 5,
        _ => state.Settings.Seconds,
    };

    /// <summary>Every guess earns a fresh timer, even when the same (only) guesser keeps the turn.</summary>
    protected override bool RestartsTimer(HangmanState state, Move move) => state.Turn >= 0;

    protected override void Setup(HangmanState state) => StartTurn(state);

    static void StartTurn(HangmanState state)
    {
        state.Setter = (state.Round - 1) % state.Players.Length;
        state.Turn = Choosing;
        state.Word = "";
        state.Guessed = "";
        state.Wrong = "";
        state.LivesLeft = state.Settings.Attempts;
        state.SolveLocked.Clear();
        state.TimeoutStreak = new int[state.Players.Length];
        state.Log.Clear();
        state.Ending = "";

        var available = Words.Except(state.UsedWords).ToList();
        state.Choices = new string[ChoiceCount];
        for (int i = 0; i < state.Choices.Length; i++)
        {
            int index = RandomIndex(available.Count);
            state.Choices[i] = available[index];
            available.RemoveAt(index);
        }
    }

    static void Choose(HangmanState state, int choice)
    {
        state.Word = state.Choices[choice];
        state.UsedWords.Add(state.Word);
        state.Choices = [];
        state.Turn = NextGuesser(state, state.Setter);
    }

    /// <summary>The next active player after <paramref name="from"/> in seat order, skipping the setter.</summary>
    static int NextGuesser(HangmanState state, int from)
    {
        int count = state.Players.Length;
        for (int step = 1; step <= count; step++)
        {
            int seat = (from + step) % count;
            if (seat != state.Setter && !state.Eliminated.Contains(seat)) return seat;
        }
        return Revealing;
    }

    protected override void Play(HangmanState state, int seat, Move move)
    {
        if (state.Turn == Choosing)
        {
            Require(seat == state.Setter && move.Kind == "choose", "The setter is choosing a word.");
            Require(move.Value >= 0 && move.Value < state.Choices.Length, "Choose one of the offered words.");
            Choose(state, move.Value);
            return;
        }
        Require(state.Turn != Revealing, "This word has finished.");
        Require(seat != state.Setter, "The setter can't guess their own word.");
        Require(seat == state.Turn, "Wait for your turn.");
        switch (move.Kind)
        {
            case "letter": GuessLetter(state, seat, move.Text); break;
            case "solve": Solve(state, seat, move.Text); break;
            default: throw new GameRuleException("Guess a letter or solve the word.");
        }
        state.TimeoutStreak[seat] = 0;
    }

    static void GuessLetter(HangmanState state, int seat, string? text)
    {
        var letter = (text ?? "").Trim().ToUpperInvariant();
        Require(letter.Length == 1 && letter[0] is >= 'A' and <= 'Z', "Guess a single letter from A to Z.");
        char c = letter[0];
        Require(!state.Guessed.Contains(c) && !state.Wrong.Contains(c), "That letter has already been guessed.");

        int hits = state.Word.Count(ch => ch == c);
        if (hits > 0)
        {
            state.Guessed += c;
            int points = hits * LetterPoints;
            state.Scores[seat] += points;
            AddLog(state, new(seat, "letter", letter, true, points));
            if (state.Word.All(ch => ch == ' ' || state.Guessed.Contains(ch))) EndWord(state, "solved");
        }
        else
        {
            state.Wrong += c;
            state.LivesLeft--;
            AddLog(state, new(seat, "letter", letter, false, 0));
            if (state.LivesLeft == 0) EndWord(state, "failed");
        }
        if (state.Turn != Revealing) state.Turn = NextGuesser(state, seat);
    }

    static void Solve(HangmanState state, int seat, string? text)
    {
        var attempt = Normalize(text ?? "");
        Require(attempt.Length is > 0 and <= MaxSolveLength && attempt.All(char.IsLetter), "Enter the word using letters only.");
        Require(!state.SolveLocked.Contains(seat), "You've already tried to solve this word.");

        if (attempt == Normalize(state.Word))
        {
            int hidden = state.Word.Count(ch => ch != ' ' && !state.Guessed.Contains(ch));
            int points = SolveBonus + hidden * LetterPoints;
            state.Scores[seat] += points;
            AddLog(state, new(seat, "solve", null, true, points));
            EndWord(state, "solved");
            return;
        }
        state.SolveLocked.Add(seat);
        state.LivesLeft--;
        AddLog(state, new(seat, "solve", attempt, false, 0));
        if (state.LivesLeft == 0) EndWord(state, "failed");
        else state.Turn = NextGuesser(state, seat);
    }

    static string Normalize(string value) =>
        string.Concat(value.Where(c => !char.IsWhiteSpace(c))).ToUpperInvariant();

    static void EndWord(HangmanState state, string ending)
    {
        state.Ending = ending;
        if (ending == "failed")
        {
            state.Scores[state.Setter] += SetterBonus;
            AddLog(state, new(state.Setter, "setter", null, true, SetterBonus));
        }
        state.Turn = Revealing;
    }

    static void AddLog(HangmanState state, HangmanEvent entry)
    {
        state.Log.Add(entry);
        if (state.Log.Count > MaxLog) state.Log.RemoveAt(0);
    }

    protected override void Expire(HangmanState state)
    {
        switch (state.Turn)
        {
            case Choosing: Choose(state, 0); break;
            case Revealing: NextTurn(state); break;
            default: TimeOut(state, state.Turn); break;
        }
    }

    /// <summary>A missed guess passes the turn; every third miss in a row by the same guesser costs a life.</summary>
    static void TimeOut(HangmanState state, int seat)
    {
        AddLog(state, new(seat, "timeout", null, false, 0));
        if (++state.TimeoutStreak[seat] >= TimeoutsPerLife)
        {
            state.TimeoutStreak[seat] = 0;
            if (--state.LivesLeft == 0)
            {
                EndWord(state, "failed");
                return;
            }
        }
        state.Turn = NextGuesser(state, seat);
    }

    static void NextTurn(HangmanState state)
    {
        int totalTurns = state.Players.Length * state.Settings.BestOf;
        for (int next = state.Round + 1; next <= totalTurns; next++)
        {
            if (state.Eliminated.Contains((next - 1) % state.Players.Length)) continue;
            state.Round = next;
            StartTurn(state);
            return;
        }

        var active = Enumerable.Range(0, state.Players.Length).Where(seat => !state.Eliminated.Contains(seat)).ToArray();
        int highest = active.Max(seat => state.Scores[seat]);
        var leaders = active.Where(seat => state.Scores[seat] == highest).ToArray();
        state.Result = new(leaders.Length == 1 ? [state.Players[leaders[0]]] : [], state.Scores);
    }

    protected override void OnForfeit(HangmanState state, int seat)
    {
        if (state.Players.Length - state.Eliminated.Count == 1)
        {
            base.OnForfeit(state, seat);
            return;
        }
        if (state.Turn == Revealing) return;
        if (seat == state.Setter)
        {
            if (state.Turn == Choosing) NextTurn(state);
            else EndWord(state, "skipped");
        }
        else if (state.Turn == seat)
        {
            state.Turn = NextGuesser(state, seat);
        }
    }

    protected override object View(HangmanState state, int seat)
    {
        bool setter = seat == state.Setter;
        bool revealed = state.Turn == Revealing || state.Result != null;
        string phase = state.Turn == Choosing ? "choose" : "guess";
        return new
        {
            phase = revealed ? "reveal" : phase,
            setter = state.Setter,
            totalTurns = state.Players.Length * state.Settings.BestOf,
            choices = setter && !revealed ? state.Choices : [],
            word = (setter || revealed) && state.Word.Length > 0 ? state.Word : null,
            pattern = string.Concat(state.Word.Select(c => c == ' ' || state.Guessed.Contains(c) ? c : '_')),
            guessed = state.Guessed,
            wrong = state.Wrong,
            livesLeft = state.LivesLeft,
            maxLives = state.Settings.Attempts,
            log = state.Log,
            canSolve = !revealed && state.Turn >= 0 && !setter && !state.SolveLocked.Contains(seat),
            ending = state.Ending.Length > 0 ? state.Ending : null,
        };
    }
}
