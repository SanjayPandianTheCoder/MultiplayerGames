using System.IO.Compression;

namespace GameArena.Games;

/// <summary>A letter replaced because the picked set had too few common words.</summary>
public sealed record LetterSwap(int Seat, string From, string To);

/// <summary>
/// Last Word Standing's dictionary (Data/last-word-dictionary.txt.gz, built by tools/last-word/build_dictionary.py
/// from the public-domain ENABLE list). Every word is a valid answer; common words decide whether a letter set is
/// fair and provide the example answers shown at the reveal.
/// </summary>
public static class WordList
{
    /// <summary>A letter set is fair when at least this many common words contain it.</summary>
    public const int FairThreshold = 3;
    public const int MinLength = 3;
    public const int MaxLength = 15;
    const string Resource = "GameArena.Games.last-word-dictionary.txt.gz";

    static readonly (HashSet<string> All, string[] Common) Data = Load();

    public static IReadOnlySet<string> All => Data.All;
    public static IReadOnlyList<string> Common => Data.Common;

    /// <summary>Letters ordered from the most to the least common across common words.</summary>
    public static string ByFrequency { get; } = string.Concat(Enumerable.Range('a', 26).Select(c => (char)c)
        .OrderByDescending(c => Data.Common.Count(w => w.Contains(c))));

    public static bool IsWord(string word) => Data.All.Contains(word);

    /// <summary>True when the word holds every letter at least as many times as it was picked.</summary>
    public static bool HasLetters(string word, IEnumerable<string> letters) =>
        letters.Where(l => l.Length == 1).GroupBy(l => l[0]).All(g => word.Count(c => c == g.Key) >= g.Count());

    public static IEnumerable<string> CommonWith(IReadOnlyList<string> letters) => Data.Common.Where(w => HasLetters(w, letters));

    public static bool IsFair(IReadOnlyList<string> letters) => CommonWith(letters).Take(FairThreshold).Count() == FairThreshold;

    /// <summary>
    /// Replaces the rarest letters, one at a time, with a random letter that makes the set fair. Returns the swaps
    /// made (empty when the set was already fair). <paramref name="next"/> returns a random integer below its argument.
    /// </summary>
    public static List<LetterSwap> MakeFair(string[] letters, Func<int, int> next)
    {
        var swaps = new List<LetterSwap>();
        while (!IsFair(letters.Where(l => l.Length == 1).ToArray()))
        {
            int seat = Enumerable.Range(0, letters.Length).Where(i => letters[i].Length == 1)
                .OrderByDescending(i => ByFrequency.IndexOf(letters[i][0], StringComparison.Ordinal)).First();
            var options = ByFrequency.Select(c => c.ToString()).Where(c =>
            {
                var trial = (string[])letters.Clone();
                trial[seat] = c;
                return IsFair(trial.Where(l => l.Length == 1).ToArray());
            }).ToList();
            // If no single swap is enough, fall back to the most common letter and keep going.
            string replacement = options.Count > 0 ? options[next(options.Count)] : ByFrequency[0].ToString();
            swaps.Add(new(seat, letters[seat], replacement));
            letters[seat] = replacement;
        }
        return swaps;
    }

    static (HashSet<string>, string[]) Load()
    {
        using var stream = typeof(WordList).Assembly.GetManifestResourceStream(Resource)
            ?? throw new InvalidOperationException($"Missing embedded resource {Resource}.");
        using var reader = new StreamReader(new GZipStream(stream, CompressionMode.Decompress));
        var all = new HashSet<string>(StringComparer.Ordinal);
        var common = new List<string>();
        while (reader.ReadLine() is { } line)
        {
            if (line.Length == 0) continue;
            bool isCommon = line[0] == '*';
            var word = isCommon ? line[1..] : line;
            all.Add(word);
            if (isCommon) common.Add(word);
        }
        return (all, common.ToArray());
    }
}
