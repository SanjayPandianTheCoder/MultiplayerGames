using System.Collections.Concurrent;
using System.Globalization;
using System.Text;
using System.Text.Json;

namespace GameArena.Games;

/// <summary>A correct answer: its display name, the expected share of players giving it, and accepted aliases.</summary>
public sealed record OrbitAnswer(string Name, double Prior, string[] Aliases);

/// <summary>An open category with a closed set of correct answers, e.g. "Name a moon of Jupiter".</summary>
public sealed record OrbitPrompt(string Id, string Text, string Category, OrbitAnswer[] Answers);

/// <summary>
/// The Rare Orbit prompts (Data/rare-orbit-prompts.json, built by tools/rare-orbit/build_prompts.py from Wikidata
/// and curated lists), daily selection and answer matching.
/// </summary>
public static class PromptBank
{
    public const int DailyCount = 7;
    public const string SpaceCategory = "Space";

    public static IReadOnlyList<OrbitPrompt> Prompts { get; } = Load();

    static readonly Dictionary<string, OrbitPrompt> ById = Prompts.ToDictionary(p => p.Id, StringComparer.Ordinal);
    static readonly ConcurrentDictionary<string, AnswerIndex> Indexes = new(StringComparer.Ordinal);

    public static OrbitPrompt? Find(string id) => ById.GetValueOrDefault(id);

    public static OrbitPrompt Get(string id) => Find(id) ?? throw new GameRuleException("Unknown prompt.");

    /// <summary>The same varied set of prompts for everyone on a UTC date.</summary>
    public static string[] Daily(DateOnly date)
    {
        // Deliberately seeded: every player must get the same prompts, and nothing here is secret.
#pragma warning disable S2245
        var random = new Random(date.DayNumber * 7919 + 17);
#pragma warning restore S2245
        return Pick(DailyCount, random.Next);
    }

    /// <summary>
    /// Picks prompts with as many different categories as possible and always one Space prompt (the theme).
    /// <paramref name="next"/> returns a random integer below its argument.
    /// </summary>
    public static string[] Pick(int count, Func<int, int> next)
    {
        var order = Enumerable.Range(0, Prompts.Count).ToList();
        for (int i = order.Count - 1; i > 0; i--)
        {
            int j = next(i + 1);
            (order[i], order[j]) = (order[j], order[i]);
        }
        var chosen = new List<OrbitPrompt>();
        var space = order.Select(i => Prompts[i]).FirstOrDefault(p => p.Category == SpaceCategory);
        if (space != null) chosen.Add(space);
        // First pass: one per category; then fill with whatever is left.
        foreach (var prompt in order.Select(i => Prompts[i]))
        {
            if (chosen.Count >= count) break;
            if (!chosen.Contains(prompt) && chosen.TrueForAll(c => c.Category != prompt.Category)) chosen.Add(prompt);
        }
        foreach (var prompt in order.Select(i => Prompts[i]))
        {
            if (chosen.Count >= count) break;
            if (!chosen.Contains(prompt)) chosen.Add(prompt);
        }
        // Shuffle the final order so the Space prompt isn't always first.
        var ids = chosen.Select(p => p.Id).ToArray();
        for (int i = ids.Length - 1; i > 0; i--)
        {
            int j = next(i + 1);
            (ids[i], ids[j]) = (ids[j], ids[i]);
        }
        return ids;
    }

    /// <summary>The index of the answer <paramref name="text"/> refers to, or -1 when it isn't a correct answer.</summary>
    public static int Match(OrbitPrompt prompt, string? text) =>
        Indexes.GetOrAdd(prompt.Id, _ => new AnswerIndex(prompt)).Lookup(text);

    /// <summary>Lowercase ASCII letters, digits and single spaces; accents dropped; "&amp;" read as "and"; no leading "the".</summary>
    public static string Normalize(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return "";
        var decomposed = text.Normalize(NormalizationForm.FormKD);
        var builder = new StringBuilder(decomposed.Length);
        foreach (char raw in decomposed)
        {
            if (raw > 127) continue;
            char c = char.ToLowerInvariant(raw);
            if (c == '&') builder.Append(" and ");
            else if (c is >= 'a' and <= 'z' or >= '0' and <= '9') builder.Append(c);
            else builder.Append(' ');
        }
        var collapsed = string.Join(' ', builder.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries));
        return collapsed.StartsWith("the ", StringComparison.Ordinal) ? collapsed[4..] : collapsed;
    }

    static OrbitPrompt[] Load()
    {
        using var stream = typeof(PromptBank).Assembly.GetManifestResourceStream("GameArena.Games.rare-orbit-prompts.json")
            ?? throw new InvalidOperationException("Missing embedded resource rare-orbit-prompts.json.");
        using var document = JsonDocument.Parse(stream);
        return document.RootElement.GetProperty("prompts").EnumerateArray().Select(prompt => new OrbitPrompt(
            prompt.GetProperty("id").GetString()!,
            prompt.GetProperty("text").GetString()!,
            prompt.GetProperty("category").GetString()!,
            prompt.GetProperty("answers").EnumerateArray().Select(answer => new OrbitAnswer(
                answer[0].GetString()!,
                answer[1].GetDouble(),
                answer[2].EnumerateArray().Select(alias => alias.GetString()!).ToArray())).ToArray())).ToArray();
    }

    /// <summary>Exact lookup on names and aliases, then the same without spaces, then a unique near-miss for typos.</summary>
    sealed class AnswerIndex
    {
        readonly Dictionary<string, int> exact = new(StringComparer.Ordinal);
        readonly Dictionary<string, int> compact = new(StringComparer.Ordinal);
        readonly List<(string Key, int Answer)> keys = [];

        public AnswerIndex(OrbitPrompt prompt)
        {
            var ambiguous = new HashSet<string>(StringComparer.Ordinal);
            for (int i = 0; i < prompt.Answers.Length; i++)
            {
                var answer = prompt.Answers[i];
                foreach (var key in answer.Aliases.Prepend(answer.Name).Select(Normalize).Where(k => k.Length > 0).Distinct())
                {
                    Add(exact, key, i, ambiguous);
                    Add(compact, key.Replace(" ", "", StringComparison.Ordinal), i, ambiguous);
                    keys.Add((key, i));
                }
            }
        }

        static void Add(Dictionary<string, int> map, string key, int answer, HashSet<string> ambiguous)
        {
            if (map.TryGetValue(key, out int existing) && existing != answer) ambiguous.Add(key);
            else map[key] = answer;
            if (ambiguous.Contains(key)) map[key] = -1;
        }

        public int Lookup(string? text)
        {
            var key = Normalize(text);
            if (key.Length == 0 || key.Length > 80) return -1;
            if (exact.TryGetValue(key, out int answer)) return answer;
            if (compact.TryGetValue(key.Replace(" ", "", StringComparison.Ordinal), out answer)) return answer;
            if (key.Length < 5) return -1;

            // Tolerate small typos: one edit for 5+ letters, two for 9+, only when every near key means one answer.
            int allowed = key.Length >= 9 ? 2 : 1;
            int best = -1;
            foreach (var (candidate, index) in keys)
            {
                if (Math.Abs(candidate.Length - key.Length) > allowed || candidate.Length < 4) continue;
                if (Distance(key, candidate, allowed) > allowed) continue;
                if (best >= 0 && best != index) return -1;
                best = index;
            }
            return best;
        }

        /// <summary>Levenshtein distance, giving up early once it exceeds <paramref name="limit"/>.</summary>
        static int Distance(string a, string b, int limit)
        {
            var previous = new int[b.Length + 1];
            var current = new int[b.Length + 1];
            for (int j = 0; j <= b.Length; j++) previous[j] = j;
            for (int i = 1; i <= a.Length; i++)
            {
                current[0] = i;
                int rowMin = current[0];
                for (int j = 1; j <= b.Length; j++)
                {
                    int cost = a[i - 1] == b[j - 1] ? 0 : 1;
                    current[j] = Math.Min(Math.Min(current[j - 1] + 1, previous[j] + 1), previous[j - 1] + cost);
                    rowMin = Math.Min(rowMin, current[j]);
                }
                if (rowMin > limit) return limit + 1;
                (previous, current) = (current, previous);
            }
            return previous[b.Length];
        }
    }
}

/// <summary>A rarity tier: the share of players at or above which an answer lands here, and its points.</summary>
public sealed record OrbitTier(string Name, int Points, double MinShare);

/// <summary>Turns an answer's share of all answers into a tier, blending curated priors with live counts.</summary>
public static class Rarity
{
    /// <summary>How many answers the curated prior is worth when blended with real counts.</summary>
    public const double PriorWeight = 200;

    public static readonly OrbitTier[] Tiers =
    [
        new("Cloud Layer", 10, 0.25),
        new("Low Orbit", 25, 0.10),
        new("Moonshot", 40, 0.04),
        new("Red Planet", 60, 0.015),
        new("Ring World", 80, 0.005),
        new("Lone Star", 100, 0),
    ];

    public static OrbitTier For(double share) => Tiers.First(tier => share >= tier.MinShare);

    /// <summary>The prior counts as <see cref="PriorWeight"/> answers; real answers take over as they accumulate.</summary>
    public static double Blend(double prior, long count, long total) => (prior * PriorWeight + count) / (PriorWeight + total);

    public static string Percent(double share) => (share * 100).ToString(share < 0.01 ? "0.0" : "0", CultureInfo.InvariantCulture) + "%";
}
