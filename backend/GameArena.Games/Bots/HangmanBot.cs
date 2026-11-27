namespace GameArena.Games.Bots;

/// <summary>
/// As setter it picks one of the offered words. As guesser it sees only the public pattern and the letters
/// tried so far. Easy bots guess by English letter frequency. Stronger bots narrow the word list down to the
/// words that still fit the pattern, guess the letter most of them share, and solve once only one is left.
/// </summary>
public sealed class HangmanBot : Bot<HangmanState>
{
    const int Choosing = -1;
    const string Frequency = "ETAOINSRHLDCUMFPGWYBVKXJQZ";
    const int CasualChoices = 4;

    public override string Key => Hangman.GameKey;

    protected override Move? Choose(HangmanState state, int seat, BotMind mind)
    {
        if (state.Turn == Choosing)
        {
            return seat == state.Setter && state.Choices.Length > 0 ? new("choose", mind.Random.Next(state.Choices.Length)) : null;
        }
        if (state.Turn != seat || seat == state.Setter) return null;

        // The pattern is exactly what the guessers' view shows: spaces and guessed letters, '_' elsewhere.
        string pattern = string.Concat(state.Word.Select(c => c == ' ' || state.Guessed.Contains(c) ? c : '_'));
        string tried = state.Guessed + state.Wrong;
        var untried = Frequency.Where(c => !tried.Contains(c)).ToList();
        if (untried.Count == 0) return null;

        bool usesWordList = mind.Level switch { BotLevel.Easy => false, BotLevel.Medium => mind.Random.NextDouble() < 0.5, _ => true };
        var candidates = usesWordList
            ? Hangman.Words.Where(w => Fits(w, pattern, tried)).ToList()
            : [];

        if (candidates.Count == 1 && CanSolve(state, seat, pattern, mind.Level)) return new("solve", Text: candidates[0]);
        if (candidates.Count > 0)
        {
            return Letter(mind.Best(untried, c => candidates.Count(w => w.Contains(c))));
        }
        return Letter(mind.Pick(untried.Take(CasualChoices).ToList()));
    }

    static Move Letter(char c) => new("letter", Text: c.ToString());

    /// <summary>Hard bots solve as soon as they are sure; medium bots wait until half the word is showing.</summary>
    static bool CanSolve(HangmanState state, int seat, string pattern, BotLevel level)
    {
        if (state.SolveLocked.Contains(seat)) return false;
        if (level == BotLevel.Hard) return true;
        int letters = pattern.Count(c => c != ' ');
        int shown = pattern.Count(c => c is not ' ' and not '_');
        return shown * 2 >= letters;
    }

    /// <summary>A word fits when revealed letters line up and no hidden position holds a letter already tried.</summary>
    static bool Fits(string word, string pattern, string tried)
    {
        if (word.Length != pattern.Length) return false;
        for (int i = 0; i < word.Length; i++)
        {
            if (pattern[i] == '_' ? word[i] == ' ' || tried.Contains(word[i]) : word[i] != pattern[i]) return false;
        }
        return true;
    }
}
