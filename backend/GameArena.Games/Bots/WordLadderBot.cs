namespace GameArena.Games.Bots;

/// <summary>
/// A cooperative partner: plays the next word on a shortest path to the target. Lower levels sometimes wander
/// to another valid neighbour instead.
/// </summary>
public sealed class WordLadderBot : Bot<LadderState>
{
    public override string Key => "word-ladder";

    protected override Move? Choose(LadderState state, int seat, BotMind mind)
    {
        if (state.Turn != seat) return null;
        string current = state.Chain[^1];
        var neighbours = WordLadder.Dictionary.Where(w => WordLadder.OneLetterApart(current, w)).ToList();
        if (neighbours.Count == 0) return state.Chain.Count > 1 ? new("undo") : null;

        if (mind.Slips(easy: 0.4, medium: 0.15))
        {
            var fresh = neighbours.Where(w => !state.Chain.Contains(w)).ToList();
            return Word(mind.Pick(fresh.Count > 0 ? fresh : neighbours));
        }
        return Word(NextStep(current, state.Target) ?? mind.Pick(neighbours));
    }

    static Move Word(string word) => new("word", Text: word);

    /// <summary>Breadth-first search; returns the first word of a shortest ladder, or null if unreachable.</summary>
    static string? NextStep(string from, string target)
    {
        var parent = new Dictionary<string, string> { [from] = from };
        var queue = new Queue<string>([from]);
        while (queue.TryDequeue(out var word))
        {
            if (word == target)
            {
                while (parent[word] != from) word = parent[word];
                return word == from ? null : word;
            }
            foreach (var next in WordLadder.Dictionary)
            {
                if (parent.ContainsKey(next) || !WordLadder.OneLetterApart(word, next)) continue;
                parent[next] = word;
                queue.Enqueue(next);
            }
        }
        return null;
    }
}
