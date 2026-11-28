namespace GameArena.Games;

/// <summary>One guess. <c>Rank</c> is 0 for the secret itself, 1–1000 for its nearest words, null further away.</summary>
public sealed record CloseGuess(string Word, double Score, int? Rank, int Order);

public sealed class CloseCallState : GameState
{
    public string Secret { get; set; } = "";
    public List<string> UsedSecrets { get; set; } = [];
    /// <summary>Each seat's guesses this round, in the order made. Private to that seat until the reveal.</summary>
    public List<CloseGuess>[] Guesses { get; set; } = [];
    /// <summary>Finishing place this round per seat; 0 = not found yet.</summary>
    public int[] Place { get; set; } = [];
    public int[] RoundPoints { get; set; } = [];
}

/// <summary>
/// Everyone hunts the same secret word at once. Each guess scores how close its meaning is to the secret
/// (cosine similarity of bundled word vectors). Guesses stay private; rivals only see each other's best
/// closeness and guess count until the word is revealed.
/// </summary>
public sealed class CloseCall : Engine<CloseCallState>
{
    public const string GameKey = "close-call";
    public const int Guessing = -1;
    public const int Revealing = -2;
    public const int MaxGuesses = 200;
    public const int MaxLength = 15;
    const int RevealSeconds = 8;
    const int NearestShown = 10;
    const string SecretsResource = "GameArena.Games.close-call-secrets.txt";

    static readonly int[] FindPoints = [100, 75, 60];

    /// <summary>Secret words, all guaranteed to be in the vocabulary by the build script and the tests.</summary>
    public static IReadOnlyList<string> Secrets { get; } = LoadSecrets();

    static SemanticSpace Space => SemanticSpace.Shared;

    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options =>
        [new("seconds", "Round time", Values(120, 180, 300), "s"), new("bestOf", "Words", Values(1, 3, 5))];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 8, "Close Call supports 2–8 players.");
        Require(settings.Seconds is 120 or 180 or 300, "Choose a round time of 120, 180 or 300 seconds.");
        Require(settings.BestOf is 1 or 3 or 5, "Choose 1, 3 or 5 words.");
    }

    protected override int Seconds(CloseCallState state) => state.Turn == Revealing ? RevealSeconds : state.Settings.Seconds;

    protected override void Setup(CloseCallState state) => StartRound(state);

    static void StartRound(CloseCallState state)
    {
        int seats = state.Players.Length;
        state.Turn = Guessing;
        state.Guesses = Enumerable.Range(0, seats).Select(_ => new List<CloseGuess>()).ToArray();
        state.Place = new int[seats];
        state.RoundPoints = new int[seats];
        var available = Secrets.Except(state.UsedSecrets).ToList();
        if (available.Count == 0) available = [.. Secrets];
        state.Secret = available[RandomIndex(available.Count)];
        state.UsedSecrets.Add(state.Secret);
    }

    /// <summary>Lowercase, trimmed, letters only; null when the text is not a single plain word.</summary>
    public static string? Normalize(string? text)
    {
        var word = text?.Trim().ToLowerInvariant() ?? "";
        return word.Length is > 0 and <= MaxLength && word.All(c => c is >= 'a' and <= 'z') ? word : null;
    }

    protected override void Play(CloseCallState state, int seat, Move move)
    {
        Require(state.Turn == Guessing, "This word has been revealed. The next one is on its way.");
        Require(move.Kind == "guess", "Unknown action.");
        Require(state.Place[seat] == 0, "You already found this word.");
        var guesses = state.Guesses[seat];
        Require(guesses.Count < MaxGuesses, $"You've used all {MaxGuesses} guesses for this word.");
        if (Normalize(move.Text) is not { } word) throw new GameRuleException($"Enter a single word of up to {MaxLength} letters.");
        Require(guesses.TrueForAll(g => g.Word != word), $"You already tried “{word}”.");
        if (Space.Index(word) is not { } guess) throw new GameRuleException($"Close Call doesn't know “{word}”. Try another word.");

        int order = guesses.Count + 1;
        if (word == state.Secret)
        {
            guesses.Add(new(word, 100, 0, order));
            int place = state.Place.Count(p => p > 0) + 1;
            state.Place[seat] = place;
            Award(state, seat, FindPoints[Math.Min(place, FindPoints.Length) - 1]);
            if (AllFound(state)) state.Turn = Revealing;
            return;
        }
        int secret = Space.Index(state.Secret)!.Value;
        guesses.Add(new(word, Space.Score(secret, guess), Space.Around(secret).Rank(guess), order));
    }

    static void Award(CloseCallState state, int seat, int points)
    {
        state.Scores[seat] += points;
        state.RoundPoints[seat] += points;
    }

    static IEnumerable<int> Active(CloseCallState state) =>
        Enumerable.Range(0, state.Players.Length).Where(seat => !state.Eliminated.Contains(seat));

    static bool AllFound(CloseCallState state) => Active(state).All(seat => state.Place[seat] > 0);

    /// <summary>The closest rank a seat reached this round (0 = found), or null if none in the top 1000.</summary>
    static int? BestRank(IEnumerable<CloseGuess> guesses) => guesses.Where(g => g.Rank != null).Min(g => g.Rank);

    /// <summary>Points for getting close without finding the word.</summary>
    public static int ClosenessPoints(int? rank) => rank switch
    {
        null => 0,
        <= 10 => 30,
        <= 100 => 20,
        _ => 10,
    };

    protected override void Expire(CloseCallState state)
    {
        if (state.Turn == Revealing)
        {
            NextRound(state);
            return;
        }
        foreach (var seat in Active(state).Where(seat => state.Place[seat] == 0))
        {
            Award(state, seat, ClosenessPoints(BestRank(state.Guesses[seat])));
        }
        state.Turn = Revealing;
    }

    static void NextRound(CloseCallState state)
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

    protected override void OnForfeit(CloseCallState state, int seat)
    {
        if (state.Players.Length - state.Eliminated.Count == 1)
        {
            base.OnForfeit(state, seat);
            return;
        }
        if (state.Turn == Guessing && AllFound(state)) state.Turn = Revealing;
    }

    protected override object View(CloseCallState state, int seat)
    {
        bool revealed = state.Turn == Revealing || state.Result != null;
        int secret = Space.Index(state.Secret)!.Value;
        var around = Space.Around(secret);
        return new
        {
            phase = revealed ? "reveal" : "guess",
            totalRounds = state.Settings.BestOf,
            guesses = state.Guesses[seat],
            found = state.Place[seat] > 0,
            maxGuesses = MaxGuesses,
            scale = new { top = around.Top, tenth = around.Tenth, thousandth = around.Thousandth },
            rivals = state.Guesses.Select((guesses, i) => new
            {
                guessCount = guesses.Count,
                bestScore = guesses.Count == 0 ? (double?)null : guesses.Max(g => g.Score),
                bestRank = BestRank(guesses),
                place = state.Place[i],
            }),
            secret = revealed ? state.Secret : null,
            nearest = revealed
                ? around.Nearest.Take(NearestShown).Select(w => new { word = Space.Word(w), score = Space.Score(secret, w) })
                : [],
            best = revealed
                ? state.Guesses.Select(guesses => guesses.MaxBy(g => g.Score)?.Word).ToArray()
                : [],
            roundPoints = revealed ? state.RoundPoints : [],
        };
    }

    static string[] LoadSecrets()
    {
        using var stream = typeof(CloseCall).Assembly.GetManifestResourceStream(SecretsResource)
            ?? throw new InvalidOperationException($"Missing embedded resource {SecretsResource}.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd().Split('\n')
            .Select(line => line.Trim())
            .Where(line => line.Length > 0 && !line.StartsWith('#'))
            .ToArray();
    }
}
