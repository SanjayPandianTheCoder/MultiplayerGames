namespace GameArena.Games.Bots;

/// <summary>
/// Plays from its own guesses and their scores only, never the secret. It also sits out some ticks so it guesses
/// at a human pace. Easy bots wander among the neighbours of their better guesses. Medium bots follow the
/// neighbours of their best guess. Hard bots triangulate: they guess the word whose similarity to each of their
/// best guesses matches the scores those guesses received.
/// </summary>
public sealed class CloseCallBot : Bot<CloseCallState>
{
    /// <summary>The most frequent words are mostly function words, so openings skip them.</summary>
    const int OpeningFrom = 150;
    const int OpeningTo = 5000;
    /// <summary>Hard bots search the most frequent words, where every secret lives.</summary>
    const int SearchLimit = 20000;
    const int Neighbours = 40;

    static SemanticSpace Space => SemanticSpace.Shared;

    public override string Key => CloseCall.GameKey;

    protected override Move? Choose(CloseCallState state, int seat, BotMind mind)
    {
        if (state.Turn != CloseCall.Guessing || state.Place[seat] > 0) return null;
        if (mind.Slips(0.75, 0.55, 0.4)) return null; // thinking
        var mine = state.Guesses[seat];
        if (mine.Count >= CloseCall.MaxGuesses) return null;
        var tried = mine.Select(g => Space.Index(g.Word)).OfType<int>().ToHashSet();
        var ranked = mine.Where(g => Space.Index(g.Word) != null).OrderByDescending(g => g.Score).ToList();

        int? next = ranked.Count == 0 ? null : Search(ranked, tried, mind);
        next ??= Opening(tried, mind);
        return next == null ? null : new Move("guess", Text: Space.Word(next.Value));
    }

    /// <summary>
    /// How sharply a level reads the scores: noise added to each observed score, how many anchors it compares
    /// and how many of the best-fitting words it chooses between. Exact triangulation would find any word in a
    /// handful of guesses, so even Hard bots reason with some fuzz.
    /// </summary>
    sealed record Sharpness(double Noise, int Anchors, int Choices);

    static readonly Dictionary<BotLevel, Sharpness> Levels = new()
    {
        [BotLevel.Easy] = new(Noise: 14, Anchors: 3, Choices: 40),
        [BotLevel.Medium] = new(Noise: 9, Anchors: 5, Choices: 15),
        [BotLevel.Hard] = new(Noise: 5, Anchors: 8, Choices: 6),
    };

    static int? Search(List<CloseGuess> ranked, HashSet<int> tried, BotMind mind)
    {
        if (ranked.Count < 2 || mind.Slips(0.4, 0.2, 0.1)) return Wander(ranked, tried, mind);
        return Triangulate(ranked, tried, Levels[mind.Level], mind);
    }

    static int? Opening(HashSet<int> tried, BotMind mind)
    {
        for (int attempt = 0; attempt < 20; attempt++)
        {
            int word = mind.Random.Next(OpeningFrom, Math.Min(OpeningTo, Space.Count));
            if (!tried.Contains(word) && CloseCall.Normalize(Space.Word(word)) != null) return word;
        }
        return null;
    }

    /// <summary>A random untried neighbour of one of the three best guesses.</summary>
    static int? Wander(List<CloseGuess> ranked, HashSet<int> tried, BotMind mind)
    {
        var anchor = mind.Pick(ranked.Take(3).ToList());
        var options = Space.Nearest(Space.Index(anchor.Word)!.Value, Neighbours, SearchLimit).Where(w => !tried.Contains(w)).ToList();
        return options.Count == 0 ? null : mind.Pick(options);
    }

    /// <summary>
    /// One of the untried words whose similarities to the best guesses best match the (noisily read) scores those
    /// guesses received.
    /// </summary>
    static int? Triangulate(List<CloseGuess> ranked, HashSet<int> tried, Sharpness sharpness, BotMind mind)
    {
        var anchors = ranked.Take(sharpness.Anchors)
            .Select(g => (Word: Space.Index(g.Word)!.Value, Score: g.Score + Gaussian(mind.Random) * sharpness.Noise))
            .ToArray();
        int limit = Math.Min(SearchLimit, Space.Count);
        // Max-heap of the best fits so far (largest error on top), so the worst can be dropped.
        var fits = new PriorityQueue<int, double>(Comparer<double>.Create((x, y) => y.CompareTo(x)));
        double worst = double.MaxValue;
        for (int word = 0; word < limit; word++)
        {
            if (tried.Contains(word)) continue;
            double error = 0;
            foreach (var (anchor, score) in anchors)
            {
                double gap = Space.Similarity(word, anchor) - score;
                error += gap * gap;
                if (error >= worst) break;
            }
            if (error >= worst) continue;
            fits.Enqueue(word, error);
            if (fits.Count > sharpness.Choices) fits.Dequeue();
            if (fits.Count == sharpness.Choices) fits.TryPeek(out _, out worst);
        }
        if (fits.Count == 0) return null;
        var options = new List<int>(fits.Count);
        while (fits.TryDequeue(out var word, out _)) options.Add(word);
        return mind.Pick(options);
    }

    /// <summary>A standard normal sample (Box–Muller).</summary>
    static double Gaussian(Random random) =>
        Math.Sqrt(-2 * Math.Log(1 - random.NextDouble())) * Math.Cos(2 * Math.PI * random.NextDouble());
}
