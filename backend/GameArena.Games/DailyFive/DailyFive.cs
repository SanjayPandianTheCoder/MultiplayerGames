namespace GameArena.Games;

public sealed class DailyFiveState : GameState
{
    /// <summary>Race answer, or each player's contribution in a duel.</summary>
    public string?[] Secrets { get; set; } = [];
    public List<FiveLetterGuess>[] Guesses { get; set; } = [];
    public List<int> SolveOrder { get; set; } = [];
}

public sealed class DailyFive : Engine<DailyFiveState>
{
    public const string GameKey = "daily-five";
    const int SettingWords = -1;
    const int Guessing = -2;

    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options =>
    [
        new("wordDuel", "Mode", [false, true], Labels: ["Shared-word race", "Secret-word duel"],
            MaxPlayersForChoices: [8, 2]),
        new("seconds", "Guessing time", Values(120, 180, 300), "s"),
    ];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 8, "Daily Five supports 2–8 players.");
        Require(!settings.WordDuel || players == 2, "Secret-word duel needs exactly two players.");
        Require(settings.Seconds is 120 or 180 or 300, "Choose a guessing time of 120, 180 or 300 seconds.");
    }

    protected override int Seconds(DailyFiveState state) => state.Turn == SettingWords ? 60 : state.Settings.Seconds;

    protected override void Setup(DailyFiveState state)
    {
        state.Turn = state.Settings.WordDuel ? SettingWords : Guessing;
        state.Secrets = state.Settings.WordDuel ? new string?[2] : [FiveLetterWords.Answers[RandomIndex(FiveLetterWords.Answers.Count)]];
        state.Guesses = state.Players.Select(_ => new List<FiveLetterGuess>()).ToArray();
    }

    static string? Target(DailyFiveState state, int seat) => state.Secrets[state.Settings.WordDuel ? 1 - seat : 0];

    protected override void Play(DailyFiveState state, int seat, Move move)
    {
        if (state.Turn == SettingWords)
        {
            Require(move.Kind == "set-word", "Choose a secret word first.");
            Require(state.Secrets[seat] is null, "Your secret word is already locked.");
            state.Secrets[seat] = CheckedWord(move.Text);
            if (state.Secrets.All(word => word is not null)) state.Turn = Guessing;
            return;
        }

        Require(move.Kind == "guess", "Submit a guess.");
        Require(!Done(state, seat), "Your board is finished.");
        string word = CheckedWord(move.Text);
        string answer = Target(state, seat)!;
        state.Guesses[seat].Add(FiveLetterWords.Score(word, answer));
        if (word == answer)
        {
            state.SolveOrder.Add(seat);
            if (!state.Settings.WordDuel)
            {
                Finish(state, seat);
                return;
            }
        }
        if (Active(state).All(i => Done(state, i))) ResolveGuesses(state);
    }

    static string CheckedWord(string? word) => FiveLetterWords.ValidWord(word)
        ?? throw new GameRuleException("Enter a five-letter word from the Daily Five dictionary.");

    static bool Done(DailyFiveState state, int seat) =>
        state.SolveOrder.Contains(seat) || state.Guesses[seat].Count >= FiveLetterWords.Attempts;

    static IEnumerable<int> Active(DailyFiveState state) =>
        Enumerable.Range(0, state.Players.Length).Where(i => !state.Eliminated.Contains(i));

    static void ResolveGuesses(DailyFiveState state)
    {
        // OrderBy is stable, so an equal guess count goes to the first accepted solve.
        var winner = state.SolveOrder.Where(i => !state.Eliminated.Contains(i))
            .OrderBy(i => state.Guesses[i].Count).FirstOrDefault(-1);
        Finish(state, winner);
    }

    protected override void Expire(DailyFiveState state)
    {
        if (state.Turn == SettingWords)
            Finish(state, Active(state).FirstOrDefault(i => state.Secrets[i] is not null, -1));
        else ResolveGuesses(state);
    }

    protected override void OnForfeit(DailyFiveState state, int seat)
    {
        var remaining = Active(state).ToArray();
        if (remaining.Length <= 1) Finish(state, remaining.FirstOrDefault(-1));
        else if (remaining.All(i => Done(state, i))) ResolveGuesses(state);
    }

    static void Finish(DailyFiveState state, int winner)
    {
        if (winner >= 0) state.Scores[winner] = 1;
        state.Result = new(winner < 0 ? [] : [state.Players[winner]], state.Scores);
    }

    protected override object View(DailyFiveState state, int seat)
    {
        bool finished = state.Result is not null;
        return new
        {
            duel = state.Settings.WordDuel,
            choosing = state.Turn == SettingWords,
            locked = state.Settings.WordDuel && state.Secrets[seat] is not null,
            guesses = state.Guesses[seat],
            done = Done(state, seat),
            answer = finished ? Target(state, seat) : null,
            players = state.Guesses.Select((guesses, i) => new
            {
                count = guesses.Count,
                solved = state.SolveOrder.Contains(i),
                locked = state.Settings.WordDuel && state.Secrets[i] is not null,
                guesses = finished ? guesses : null,
                answer = finished ? Target(state, i) : null,
            }),
        };
    }
}
