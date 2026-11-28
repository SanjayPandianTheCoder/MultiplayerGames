using System.Text.Json;

namespace GameArena.Games;

/// <summary>A start and target word with one shortest bridge between them (from tools/word-bridge/build_pairs.py).</summary>
public sealed record BridgePuzzle(string Start, string Target, string[] Bridge);

/// <summary>
/// A word on a board. <c>Position</c> runs from 0 (the start) to 1 (the target) by relative closeness in meaning,
/// for layout. <c>ToTarget</c> is its similarity to the target on the 0–100 scale.
/// </summary>
public sealed record BridgeNode(string Word, double Position, double ToTarget);

/// <summary>
/// An evaluated board. Node 0 is the start, node 1 the target, then the added words in order. <c>Edges</c> are
/// node index pairs. <c>Reached</c> lists the nodes linked to the start through any chain. <c>Path</c> is a
/// shortest start-to-target chain once connected. <c>Progress</c> is the best target similarity among reached
/// words (100 once connected).
/// </summary>
public sealed record BridgeBoard(BridgeNode[] Nodes, int[][] Edges, int[] Reached, int[] Path, bool Connected, double Progress);

/// <summary>Word Bridge rules shared by the multiplayer engine, its bot and the solo endpoints.</summary>
public static class BridgeRules
{
    /// <summary>Two words link when their similarity is at least this (must match build_pairs.py).</summary>
    public const int LinkThreshold = 55;
    public const int MaxWords = 25;
    public const int Start = 0;
    public const int Target = 1;

    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    static SemanticSpace Space => SemanticSpace.Shared;

    public static IReadOnlyList<BridgePuzzle> Puzzles { get; } =
        JsonSerializer.Deserialize<BridgePuzzle[]>(Resource("word-bridge-pairs.json"), Json)
        ?? throw new InvalidOperationException("Word Bridge puzzles are missing.");

    /// <summary>Words so general they link to hundreds of others, which would make every puzzle trivial.</summary>
    public static IReadOnlySet<string> Blocked { get; } = Resource("word-bridge-blocked.txt").Split('\n')
        .Select(line => line.Trim()).Where(line => line.Length > 0 && !line.StartsWith('#')).ToHashSet(StringComparer.Ordinal);

    /// <summary>The same puzzle for everyone on a UTC date, cycling through the list in a scattered order.</summary>
    public static int Daily(DateOnly date) => (int)((long)date.DayNumber * 37 % Puzzles.Count);

    public static bool Links(int a, int b) => Space.AtLeast(a, b, LinkThreshold);

    /// <summary>Validates a word to add and returns it normalised, or throws a message safe to show the player.</summary>
    public static string Check(string? text, BridgePuzzle puzzle, IReadOnlyCollection<string> words)
    {
        if (words.Count >= MaxWords) throw new GameRuleException($"Your bridge already has {MaxWords} words.");
        if (CloseCall.Normalize(text) is not { } word) throw new GameRuleException("Enter a single word of up to 15 letters.");
        if (word == puzzle.Start || word == puzzle.Target) throw new GameRuleException($"“{word}” is already on the board.");
        if (words.Contains(word)) throw new GameRuleException($"You already added “{word}”.");
        if (Blocked.Contains(word)) throw new GameRuleException($"“{word}” is too general to count. Try a more specific word.");
        if (Space.Index(word) == null) throw new GameRuleException($"Word Bridge doesn't know “{word}”. Try another word.");
        return word;
    }

    /// <summary>Links every pair of words on the board and finds whether the start reaches the target.</summary>
    public static BridgeBoard Evaluate(BridgePuzzle puzzle, IReadOnlyList<string> words)
    {
        var ids = new[] { puzzle.Start, puzzle.Target }.Concat(words).Select(w => Space.Index(w)!.Value).ToArray();
        int start = ids[Start], target = ids[Target];
        var nodes = ids.Select((id, i) => new BridgeNode(Space.Word(id), Position(i, id, start, target), Round(Space.Similarity(id, target)))).ToArray();

        var neighbours = ids.Select(_ => new List<int>()).ToArray();
        var edges = new List<int[]>();
        for (int a = 0; a < ids.Length; a++)
        {
            for (int b = a + 1; b < ids.Length; b++)
            {
                if (!Links(ids[a], ids[b])) continue;
                edges.Add([a, b]);
                neighbours[a].Add(b);
                neighbours[b].Add(a);
            }
        }

        // Breadth-first from the start gives the reached set and a shortest path to the target.
        var parent = Enumerable.Repeat(-2, ids.Length).ToArray();
        parent[Start] = -1;
        var queue = new Queue<int>([Start]);
        while (queue.TryDequeue(out int node))
        {
            foreach (int next in neighbours[node].Where(next => parent[next] == -2))
            {
                parent[next] = node;
                queue.Enqueue(next);
            }
        }
        var reached = Enumerable.Range(0, ids.Length).Where(i => parent[i] != -2).ToArray();
        bool connected = parent[Target] != -2;
        var path = new List<int>();
        for (int node = connected ? Target : -1; node >= 0; node = parent[node]) path.Insert(0, node);
        double progress = connected ? 100 : reached.Max(i => nodes[i].ToTarget);
        return new(nodes, edges.ToArray(), reached, path.ToArray(), connected, progress);
    }

    /// <summary>Relative closeness: 0 at the start, 1 at the target, by similarity to each end.</summary>
    static double Position(int node, int id, int start, int target)
    {
        if (node == Start) return 0;
        if (node == Target) return 1;
        double toStart = Math.Max(Space.Similarity(id, start), 1), toTarget = Math.Max(Space.Similarity(id, target), 1);
        return Math.Round(toTarget / (toStart + toTarget), 3);
    }

    static double Round(double value) => Math.Round(value, 1);

    static string Resource(string name)
    {
        using var stream = typeof(BridgeRules).Assembly.GetManifestResourceStream("GameArena.Games." + name)
            ?? throw new InvalidOperationException($"Missing embedded resource {name}.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
