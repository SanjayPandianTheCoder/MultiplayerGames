namespace GameArena.Games.Bots;

/// <summary>
/// Picks a letter (common ones when easy, awkward ones when hard, to trip people up), then finds a common word
/// containing every letter. It never looks at other players' hidden letters or this round's words; difficulty
/// sets how quickly it finds a word, since the last player to answer loses a life.
/// </summary>
public sealed class LastWordBot : Bot<LastWordState>
{
    const string Easy = "etaoinsrl";
    const string Awkward = "mpbgfhkwyvc";

    public override string Key => LastWord.GameKey;

    protected override Move? Choose(LastWordState state, int seat, BotMind mind)
    {
        if (!LastWord.IsAlive(state, seat)) return null;
        if (state.Turn == LastWord.Picking && state.Picks[seat].Length == 0)
        {
            if (mind.Slips(0.4, 0.4, 0.4)) return null; // a moment to choose
            bool awkward = mind.Level == BotLevel.Hard ? mind.Random.NextDouble() < 0.6 : mind.Level == BotLevel.Medium && mind.Random.NextDouble() < 0.25;
            var pool = awkward ? Awkward : Easy;
            return new Move("letter", Text: pool[mind.Random.Next(pool.Length)].ToString());
        }
        if (state.Turn != LastWord.Finding || state.Words[seat] != null) return null;

        // Searching: each tick the bot finds a word with a chance that depends on its level.
        if (mind.Slips(0.82, 0.7, 0.55)) return null;
        var options = WordList.CommonWith(LastWord.Letters(state)).Where(w => !state.Used.Contains(w)).ToList();
        return options.Count == 0 ? null : new Move("word", Text: mind.Pick(options));
    }
}
