namespace GameArena.Games;

public sealed class BorderHuntState : GameState
{
    public string Target { get; set; } = "";
    public List<CountryClue>[] Guesses { get; set; } = [];
    public List<int> SolveOrder { get; set; } = [];
}

public sealed class BorderHunt : Engine<BorderHuntState>
{
    public const string GameKey = "border-hunt";
    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options =>
        [new("seconds", "Round time", Values(120, 180, 300), "s")];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 8, "Border Hunt supports 2–8 players.");
        Require(settings.Seconds is 120 or 180 or 300, "Choose a round time of 120, 180 or 300 seconds.");
        Require(settings.BestOf == 1, "Border Hunt is played in one round.");
    }

    protected override void Setup(BorderHuntState state)
    {
        var codes = CountryDistances.PlayableCodes;
        state.Target = codes[RandomIndex(codes.Count)];
        state.Turn = -1;
        state.Guesses = Enumerable.Range(0, state.Players.Length).Select(_ => new List<CountryClue>()).ToArray();
    }

    protected override void Play(BorderHuntState state, int seat, Move move)
    {
        Require(move.Kind == "guess", "Unknown action.");
        Require(!state.SolveOrder.Contains(seat), "You already found the country.");
        var clue = CountryDistances.Guess(state.Target, move.Text) ?? throw new GameRuleException("Choose a country from the list.");
        var guesses = state.Guesses[seat];
        Require(guesses.TrueForAll(g => g.Code != clue.Code), "You already guessed that country.");

        guesses.Add(clue);
        if (clue.Solved) state.SolveOrder.Add(seat);
        if (state.SolveOrder.Count(s => !state.Eliminated.Contains(s)) == state.Players.Length - state.Eliminated.Count)
            Finish(state);
    }

    protected override void Expire(BorderHuntState state) => Finish(state);

    protected override void OnForfeit(BorderHuntState state, int seat)
    {
        var active = Enumerable.Range(0, state.Players.Length).Except(state.Eliminated).ToArray();
        if (active.Length == 1) Award(state, active[0]);
        else if (active.All(state.SolveOrder.Contains)) Finish(state);
    }

    static void Finish(BorderHuntState state)
    {
        // OrderBy is stable: among equal guess counts the earlier accepted solve wins.
        var winner = state.SolveOrder.Where(s => !state.Eliminated.Contains(s))
            .OrderBy(s => state.Guesses[s].Count).FirstOrDefault(-1);
        Award(state, winner);
    }

    static void Award(BorderHuntState state, int winner)
    {
        if (winner >= 0) state.Scores[winner] = 1;
        state.Result = new(winner < 0 ? [] : [state.Players[winner]], state.Scores);
    }

    protected override object View(BorderHuntState state, int seat) => new
    {
        guesses = state.Guesses[seat],
        solved = state.SolveOrder.Contains(seat),
        target = state.Result is null ? null : state.Target,
        players = state.Guesses.Select((g, s) => new
        {
            count = g.Count,
            solved = state.SolveOrder.Contains(s),
            guesses = state.Result is null ? null : g,
        }),
    };
}
