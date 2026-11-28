namespace GameArena.Games.Bots;

/// <summary>
/// Builds from public information only: the puzzle's two words and its own board. Like a person working from
/// both ends, it grows the chain reached from the start and the chain reached from the target, each move adding
/// a word that links to one side and is as close as possible to the other. Difficulty sets how many anchors it
/// considers, how carefully it picks among the candidates and how often it pauses to think.
/// </summary>
public sealed class WordBridgeBot : Bot<WordBridgeState>
{
    /// <summary>Bots only use the most frequent words, like a person would.</summary>
    const int Vocabulary = 20000;
    const int Neighbours = 150;

    /// <summary>Anchors per side it extends from; Choices: how many top candidates it picks between; Noise: misjudgement.</summary>
    sealed record Care(int Anchors, int Choices, double Noise);

    static readonly Dictionary<BotLevel, Care> Levels = new()
    {
        [BotLevel.Easy] = new(Anchors: 1, Choices: 20, Noise: 8),
        [BotLevel.Medium] = new(Anchors: 2, Choices: 8, Noise: 5),
        [BotLevel.Hard] = new(Anchors: 3, Choices: 3, Noise: 2),
    };

    static SemanticSpace Space => SemanticSpace.Shared;

    public override string Key => WordBridge.GameKey;

    protected override Move? Choose(WordBridgeState state, int seat, BotMind mind)
    {
        if (state.Turn != WordBridge.Building || state.Place[seat] > 0) return null;
        var words = state.Boards[seat];
        if (words.Count >= BridgeRules.MaxWords) return null;
        if (mind.Slips(0.8, 0.75, 0.7)) return null; // thinking: keeps bots at a human pace

        var board = BridgeRules.Evaluate(WordBridge.PuzzleOf(state), words);
        var care = Levels[mind.Level];
        var ids = board.Nodes.Select(n => Space.Index(n.Word)!.Value).ToArray();
        var used = ids.ToHashSet();
        var fromStart = Reach(board, BridgeRules.Start).Select(i => ids[i]).ToList();
        var fromTarget = Reach(board, BridgeRules.Target).Select(i => ids[i]).ToList();

        var candidates = Candidates(fromStart, fromTarget, used, care)
            .Concat(Candidates(fromTarget, fromStart, used, care))
            .GroupBy(c => c.Word)
            .Select(g => (Word: g.Key, Score: g.Max(c => c.Score) + Gaussian(mind.Random) * care.Noise))
            .OrderByDescending(c => c.Score)
            .Take(care.Choices)
            .Select(c => c.Word)
            .ToList();
        return candidates.Count == 0 ? null : new Move("add", Text: Space.Word(mind.Pick(candidates)));
    }

    /// <summary>Words that link to one side's best anchors, scored by their closeness to the other side.</summary>
    static IEnumerable<(int Word, double Score)> Candidates(List<int> side, List<int> other, HashSet<int> used, Care care)
    {
        var anchors = side.OrderByDescending(word => Closeness(word, other)).Take(care.Anchors);
        foreach (int anchor in anchors)
        {
            foreach (int word in Space.Nearest(anchor, Neighbours, Vocabulary))
            {
                if (used.Contains(word) || !BridgeRules.Links(anchor, word) || BridgeRules.Blocked.Contains(Space.Word(word))) continue;
                yield return (word, Closeness(word, other));
            }
        }
    }

    static double Closeness(int word, List<int> side) => side.Max(other => Space.Similarity(word, other));

    /// <summary>Board nodes connected to <paramref name="from"/> through any chain of links.</summary>
    static List<int> Reach(BridgeBoard board, int from)
    {
        var seen = new HashSet<int> { from };
        var queue = new Queue<int>([from]);
        while (queue.TryDequeue(out int node))
        {
            foreach (var edge in board.Edges.Where(edge => edge[0] == node || edge[1] == node))
            {
                int next = edge[0] == node ? edge[1] : edge[0];
                if (seen.Add(next)) queue.Enqueue(next);
            }
        }
        return [.. seen];
    }

    /// <summary>A standard normal sample (Box–Muller).</summary>
    static double Gaussian(Random random) =>
        Math.Sqrt(-2 * Math.Log(1 - random.NextDouble())) * Math.Cos(2 * Math.PI * random.NextDouble());
}
