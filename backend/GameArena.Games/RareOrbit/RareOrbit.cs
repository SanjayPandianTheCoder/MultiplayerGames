namespace GameArena.Games;

/// <summary>
/// One player's answer to a prompt. <c>Answer</c> is the matched answer index, or -1 when it isn't correct.
/// <c>Points</c> come from the answer's rarity tier; <c>Bonus</c> is added at the reveal when nobody else gave it.
/// </summary>
public sealed record OrbitPick(string Text, int Answer, int Points, int Bonus);

public sealed class RareOrbitState : GameState
{
    /// <summary>Prompt ids for the match; <see cref="GameState.Round"/> is the 1-based position in this list.</summary>
    public string[] Prompts { get; set; } = [];
    /// <summary>This prompt's answers per seat (null = not answered). Private to each seat until the reveal.</summary>
    public OrbitPick?[] Picks { get; set; } = [];
    /// <summary>Every finished prompt's picks, for the summary.</summary>
    public List<OrbitPick?[]> History { get; set; } = [];
}

/// <summary>
/// Everyone answers the same open prompt at once. Correct answers score by how rarely players give them (curated
/// priors), plus a bonus for an answer nobody else in the room gave. Points are altitude; highest climb wins.
/// </summary>
public sealed class RareOrbit : Engine<RareOrbitState>
{
    public const string GameKey = "rare-orbit";
    public const int Answering = -1;
    public const int Revealing = -2;
    public const int SoloBonus = 20;
    public const int MaxLength = 60;
    const int RevealSeconds = 8;
    const int TopShown = 5;

    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options =>
        [new("seconds", "Answer time", Values(20, 25, 40), "s"), new("bestOf", "Prompts", Values(5, 7, 10))];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 8, "Rare Orbit supports 2–8 players.");
        Require(settings.Seconds is 20 or 25 or 40, "Choose an answer time of 20, 25 or 40 seconds.");
        Require(settings.BestOf is 5 or 7 or 10, "Choose 5, 7 or 10 prompts.");
    }

    protected override int Seconds(RareOrbitState state) => state.Turn == Revealing ? RevealSeconds : state.Settings.Seconds;

    protected override void Setup(RareOrbitState state)
    {
        state.Prompts = PromptBank.Pick(state.Settings.BestOf, RandomIndex);
        StartPrompt(state);
    }

    static void StartPrompt(RareOrbitState state)
    {
        state.Turn = Answering;
        state.Picks = new OrbitPick?[state.Players.Length];
    }

    public static OrbitPrompt PromptOf(RareOrbitState state) => PromptBank.Get(state.Prompts[state.Round - 1]);

    /// <summary>Scores an answer against the curated priors (multiplayer has no live counts).</summary>
    public static OrbitPick Score(OrbitPrompt prompt, string text)
    {
        int answer = PromptBank.Match(prompt, text);
        int points = answer < 0 ? 0 : Rarity.For(prompt.Answers[answer].Prior).Points;
        return new(text, answer, points, 0);
    }

    protected override void Play(RareOrbitState state, int seat, Move move)
    {
        Require(state.Turn == Answering, "Answers are being revealed. The next prompt is on its way.");
        Require(move.Kind == "answer", "Unknown action.");
        Require(state.Picks[seat] == null, "You already answered this prompt.");
        var text = move.Text?.Trim() ?? "";
        Require(text.Length is > 0 and <= MaxLength && !text.Any(char.IsControl), $"Enter an answer of up to {MaxLength} characters.");
        state.Picks[seat] = Score(PromptOf(state), text);
        if (Active(state).All(s => state.Picks[s] != null)) Reveal(state);
    }

    static IEnumerable<int> Active(RareOrbitState state) =>
        Enumerable.Range(0, state.Players.Length).Where(seat => !state.Eliminated.Contains(seat));

    /// <summary>Adds the solo-orbit bonus, banks every seat's points and records the prompt.</summary>
    static void Reveal(RareOrbitState state)
    {
        var picks = state.Picks;
        for (int seat = 0; seat < picks.Length; seat++)
        {
            if (picks[seat] is not { Answer: >= 0 } pick) continue;
            bool unique = !picks.Where((other, i) => i != seat && other?.Answer == pick.Answer).Any();
            if (unique) picks[seat] = pick with { Bonus = SoloBonus };
            state.Scores[seat] += picks[seat]!.Points + picks[seat]!.Bonus;
        }
        state.History.Add([.. picks]);
        state.Turn = Revealing;
    }

    protected override void Expire(RareOrbitState state)
    {
        if (state.Turn == Answering)
        {
            Reveal(state);
            return;
        }
        if (state.Round < state.Prompts.Length)
        {
            state.Round++;
            StartPrompt(state);
            return;
        }
        var active = Active(state).ToArray();
        int highest = active.Max(seat => state.Scores[seat]);
        var leaders = active.Where(seat => state.Scores[seat] == highest).ToArray();
        state.Result = new(leaders.Length == 1 ? [state.Players[leaders[0]]] : [], state.Scores);
    }

    protected override void OnForfeit(RareOrbitState state, int seat)
    {
        if (state.Players.Length - state.Eliminated.Count == 1)
        {
            base.OnForfeit(state, seat);
            return;
        }
        if (state.Turn == Answering && Active(state).All(s => state.Picks[s] != null)) Reveal(state);
    }

    static object? Describe(OrbitPrompt prompt, OrbitPick? pick, bool withBonus)
    {
        if (pick == null) return null;
        var tier = pick.Answer < 0 ? null : Rarity.For(prompt.Answers[pick.Answer].Prior);
        return new
        {
            text = pick.Text,
            valid = pick.Answer >= 0,
            answer = pick.Answer < 0 ? null : prompt.Answers[pick.Answer].Name,
            tier = tier?.Name,
            share = pick.Answer < 0 ? (double?)null : prompt.Answers[pick.Answer].Prior,
            points = pick.Points,
            bonus = withBonus ? pick.Bonus : 0,
        };
    }

    protected override object View(RareOrbitState state, int seat)
    {
        bool revealed = state.Turn == Revealing || state.Result != null;
        var prompt = PromptOf(state);
        // During a reveal the banked picks (with bonuses) are shown; otherwise the live ones.
        var picks = state.Turn == Revealing ? state.History[^1] : state.Picks;
        return new
        {
            phase = revealed ? "reveal" : "answer",
            totalRounds = state.Prompts.Length,
            prompt = new { prompt.Id, prompt.Text, prompt.Category, answerCount = prompt.Answers.Length },
            mine = Describe(prompt, picks[seat], revealed),
            answered = picks.Select(p => p != null),
            picks = revealed ? picks.Select(p => Describe(prompt, p, true)) : [],
            top = revealed
                ? prompt.Answers.Take(TopShown).Select(a => new { answer = a.Name, share = a.Prior, tier = Rarity.For(a.Prior).Name })
                : [],
            tiers = Rarity.Tiers,
        };
    }
}
