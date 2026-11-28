using System.Text.Json;

namespace GameArena.Games;

public sealed record FiveLetterGuess(string Word, string[] Marks);

public static class FiveLetterWords
{
    sealed record Lexicon(string[] Answers, string[] Extra);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    static readonly Lazy<Lexicon> Source = new(Load);
    static readonly Lazy<string[]> AnswerWords = new(() => Split(Source.Value.Answers).ToArray());
    static readonly Lazy<HashSet<string>> Dictionary = new(() =>
        Answers.Concat(Split(Source.Value.Extra)).ToHashSet(StringComparer.Ordinal));

    public const int Length = 5;
    public const int Attempts = 6;

    public static IReadOnlyList<string> Answers => AnswerWords.Value;

    public static string? ValidWord(string? text)
    {
        if (text is null || text.Length > 24) return null;
        string word = text.Trim().ToUpperInvariant();
        return Dictionary.Value.Contains(word) ? word : null;
    }

    public static FiveLetterGuess Score(string guess, string answer)
    {
        var marks = new[] { "absent", "absent", "absent", "absent", "absent" };
        Span<int> remaining = stackalloc int[26];
        remaining.Clear();
        for (int i = 0; i < Length; i++)
        {
            if (guess[i] == answer[i]) marks[i] = "correct";
            else remaining[answer[i] - 'A']++;
        }
        for (int i = 0; i < Length; i++)
        {
            int offset = guess[i] - 'A';
            if (marks[i] == "correct" || remaining[offset] == 0) continue;
            marks[i] = "present";
            remaining[offset]--;
        }
        return new(guess, marks);
    }

    static IEnumerable<string> Split(string[] lines) => lines
        .SelectMany(line => line.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
        .Select(word => word.ToUpperInvariant());

    static Lexicon Load()
    {
        using var stream = typeof(FiveLetterWords).Assembly.GetManifestResourceStream("GameArena.Games.daily-five-lexicon.json")
            ?? throw new InvalidOperationException("Missing Daily Five lexicon.");
        return JsonSerializer.Deserialize<Lexicon>(stream, Json) ?? throw new InvalidDataException("Invalid Daily Five lexicon.");
    }
}
