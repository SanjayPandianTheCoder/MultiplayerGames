namespace GameArena.Games;

public sealed record ScribbleStroke(int Style, int[] Points);
public sealed record ScribbleGuess(int Seat, string? Text, int Points);

public sealed class ScribbleState : GameState
{
    public int Drawer { get; set; }
    public string[] Choices { get; set; } = [];
    public string Word { get; set; } = "";
    public List<string> UsedWords { get; set; } = [];
    public List<ScribbleStroke> Strokes { get; set; } = [];
    public int DrawingRevision { get; set; }
    public List<string> DrawingEdits { get; set; } = [];
    public List<ScribbleGuess> Guesses { get; set; } = [];
    public List<int> Guessed { get; set; } = [];
    public int[] Attempts { get; set; } = [];
}

public sealed class Scribble : Engine<ScribbleState>
{
    public const string GameKey = "scribble-io";
    const int Choosing = -1;
    const int Revealing = -2;
    const int MaxStrokes = 160;
    const int MaxPoints = 192;
    const int MaxAttempts = 20;
    const int ChoiceCount = 3;
    const int StyleCount = 27;
    const int RecentEdits = 64;

    static readonly string[] Words =
    [
        "anchor", "apple", "astronaut", "balloon", "banana", "bicycle", "butterfly", "cactus",
        "camera", "canoe", "castle", "cloud", "compass", "crown", "donut", "dragon", "drum",
        "fire truck", "flashlight", "flower", "frog", "guitar", "hamburger", "helicopter",
        "igloo", "jellyfish", "key", "kite", "ladder", "lighthouse", "mermaid", "moon",
        "mushroom", "octopus", "owl", "paintbrush", "palm tree", "pancakes", "penguin", "piano",
        "pineapple", "pirate ship", "pizza", "rainbow", "robot", "rocket", "sailboat", "scissors",
        "shark", "skateboard", "snowman", "soccer ball", "spider", "sunglasses", "telescope",
        "tent", "toothbrush", "tornado", "train", "treasure chest", "trophy", "turtle",
        "umbrella", "volcano", "watermelon", "whale", "windmill", "wizard",
    ];

    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options =>
        [new("seconds", "Drawing time", Values(30, 60, 90), "s"), new("bestOf", "Drawing cycles", Values(1, 2, 3))];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 6, "Scribble.IO supports 2–6 players.");
        Require(settings.Seconds is 30 or 60 or 90, "Choose a drawing time of 30, 60, or 90 seconds.");
        Require(settings.BestOf is >= 1 and <= 3, "Choose 1–3 drawing cycles.");
    }

    protected override int Seconds(ScribbleState state) => state.Turn switch
    {
        Choosing => 12,
        Revealing => 5,
        _ => state.Settings.Seconds,
    };

    protected override void Setup(ScribbleState state) => StartTurn(state);

    /// <summary>Strokes are visible to everyone, so the artist's pen is streamed while it moves.</summary>
    public override bool IsPreviewable(Move action) => action.Kind == "stroke";

    public static bool IsDrawingEdit(Move action) => action.Kind is "stroke" or "undo" or "clear";

    public static Move IdentifyDrawingEdit(Move action, string id) => action with { AcceptedId = id };

    public static void ValidateStrokePreview(ScribbleState state, int seat, Move action, DateTime now)
    {
        Require(state.Result is null && now < state.Deadline && state.Turn == seat && seat == state.Drawer
            && !state.Eliminated.Contains(seat), "Only the current artist can share a stroke.");
        ValidateStroke(action);
    }

    static void StartTurn(ScribbleState state)
    {
        state.Drawer = (state.Round - 1) % state.Players.Length;
        state.Turn = Choosing;
        state.Word = "";
        state.Strokes.Clear();
        state.DrawingRevision = 0;
        state.DrawingEdits.Clear();
        state.Guesses.Clear();
        state.Guessed.Clear();
        state.Attempts = new int[state.Players.Length];

        var available = Words.Except(state.UsedWords).ToList();
        state.Choices = new string[ChoiceCount];
        for (int i = 0; i < state.Choices.Length; i++)
        {
            int index = RandomIndex(available.Count);
            state.Choices[i] = available[index];
            available.RemoveAt(index);
        }
    }

    static void Choose(ScribbleState state, int choice)
    {
        state.Word = state.Choices[choice];
        state.UsedWords.Add(state.Word);
        state.Choices = [];
        state.Turn = state.Drawer;
    }

    protected override void Play(ScribbleState state, int seat, Move move)
    {
        if (state.Turn == Choosing)
        {
            Require(seat == state.Drawer && move.Kind == "choose", "The artist is choosing a word.");
            Require(move.Value >= 0 && move.Value < state.Choices.Length, "Choose one of the offered words.");
            Choose(state, move.Value);
            return;
        }
        Require(state.Turn != Revealing, "This drawing turn has ended.");
        if (move.Kind == "guess")
        {
            Require(seat != state.Drawer, "Only the other players can guess.");
            Guess(state, seat, move.Text);
            return;
        }
        Require(seat == state.Drawer, "Only the artist can draw.");
        EditDrawing(state, move);
    }

    static void EditDrawing(ScribbleState state, Move move)
    {
        switch (move.Kind)
        {
            case "stroke":
                Require(state.Strokes.Count < MaxStrokes, "The canvas is full. Undo or clear a stroke to keep drawing.");
                ValidateStroke(move);
                state.Strokes.Add(new(move.Value, move.Board!));
                break;
            case "undo":
                Require(state.Strokes.Count > 0, "There are no strokes to undo.");
                state.Strokes.RemoveAt(state.Strokes.Count - 1);
                break;
            case "clear":
                Require(state.Strokes.Count > 0, "The drawing is already empty.");
                state.Strokes.Clear();
                break;
            default:
                throw new GameRuleException("Unknown drawing action.");
        }
        state.DrawingRevision++;
        if (move.AcceptedId is not { } id) return;
        state.DrawingEdits.Add(id);
        if (state.DrawingEdits.Count > RecentEdits) state.DrawingEdits.RemoveAt(0);
    }

    static void ValidateStroke(Move move)
    {
        Require(move.Kind == "stroke" && move.Value is >= 0 and < StyleCount, "Invalid brush style.");
        var points = move.Board;
        Require(points is { Length: >= 2 and <= MaxPoints * 2 }
            && points.Length % 2 == 0 && points.All(point => point is >= 0 and <= 1000), "Invalid stroke.");
    }

    static void Guess(ScribbleState state, int seat, string? text)
    {
        var guess = text?.Trim() ?? "";
        Require(guess.Length is > 0 and <= 48 && !guess.Any(char.IsControl), "Enter a guess of 1–48 characters.");
        Require(!state.Guessed.Contains(seat), "You already guessed the word.");
        Require(state.Attempts[seat] < MaxAttempts, "You've used all your guesses for this turn.");
        state.Attempts[seat]++;

        if (Normalize(guess) == Normalize(state.Word))
        {
            int points = 100 - state.Guessed.Count * 10;
            state.Guessed.Add(seat);
            state.Scores[seat] += points;
            state.Scores[state.Drawer] += 25;
            state.Guesses.Add(new(seat, null, points));
            if (AllGuessed(state)) state.Turn = Revealing;
        }
        else
        {
            state.Guesses.Add(new(seat, guess, 0));
        }
        if (state.Guesses.Count > 12) state.Guesses.RemoveAt(0);
    }

    static string Normalize(string value) =>
        string.Concat(value.Where(c => !char.IsWhiteSpace(c))).ToUpperInvariant();

    static bool AllGuessed(ScribbleState state) =>
        Enumerable.Range(0, state.Players.Length)
            .All(seat => seat == state.Drawer || state.Eliminated.Contains(seat) || state.Guessed.Contains(seat));

    protected override void Expire(ScribbleState state)
    {
        switch (state.Turn)
        {
            case Choosing: Choose(state, 0); break;
            case Revealing: NextTurn(state); break;
            default: state.Turn = Revealing; break;
        }
    }

    static void NextTurn(ScribbleState state)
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

    protected override void OnForfeit(ScribbleState state, int seat)
    {
        if (state.Players.Length - state.Eliminated.Count == 1)
        {
            base.OnForfeit(state, seat);
            return;
        }
        if (state.Turn == Revealing) return;
        if (state.Drawer == seat)
        {
            if (state.Turn == Choosing) NextTurn(state);
            else state.Turn = Revealing;
        }
        else if (state.Turn != Choosing && AllGuessed(state))
        {
            state.Turn = Revealing;
        }
    }

    protected override object View(ScribbleState state, int seat)
    {
        bool artist = seat == state.Drawer;
        bool revealed = state.Turn == Revealing || state.Result != null;
        string phase = state.Turn == Choosing ? "choose" : "draw";
        return new
        {
            phase = revealed ? "reveal" : phase,
            drawer = state.Drawer,
            totalTurns = state.Players.Length * state.Settings.BestOf,
            choices = artist && !revealed ? state.Choices : [],
            word = (artist || revealed) && state.Word.Length > 0 ? state.Word : null,
            hint = string.Concat(state.Word.Select(c => c == ' ' ? ' ' : '_')),
            state.Strokes,
            state.DrawingRevision,
            state.DrawingEdits,
            state.Guesses,
            state.Guessed,
            guessesLeft = MaxAttempts - state.Attempts[seat],
        };
    }
}
