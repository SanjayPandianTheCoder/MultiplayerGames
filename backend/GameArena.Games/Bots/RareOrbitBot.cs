namespace GameArena.Games.Bots;

/// <summary>
/// Answers from the prompt's answer list, never from other players' picks. Easy bots give common answers and
/// sometimes blank; medium bots mix; hard bots reach for rarer answers that still feel guessable. They answer
/// after a varied pause, like a person typing.
/// </summary>
public sealed class RareOrbitBot : Bot<RareOrbitState>
{
    public override string Key => RareOrbit.GameKey;

    protected override Move? Choose(RareOrbitState state, int seat, BotMind mind)
    {
        if (state.Turn != RareOrbit.Answering || state.Picks[seat] != null) return null;
        if (mind.Slips(0.7, 0.65, 0.6)) return null; // thinking

        var answers = RareOrbit.PromptOf(state).Answers;
        int count = answers.Length;
        if (mind.Level == BotLevel.Easy && mind.Random.NextDouble() < 0.15) return new Move("answer", Text: "pass");

        // Answers are ordered from most to least common; each level samples a different band of that list.
        var (from, to) = mind.Level switch
        {
            BotLevel.Easy => (0, Math.Min(count, 6)),
            BotLevel.Medium => (0, Math.Max(1, Math.Min(count, count / 3 + 3))),
            _ => (Math.Min(count - 1, Math.Max(2, count / 8)), Math.Max(Math.Min(count - 1, Math.Max(2, count / 8)) + 1, count / 2)),
        };
        var pick = answers[from + mind.Random.Next(to - from)];
        return new Move("answer", Text: pick.Name);
    }
}
