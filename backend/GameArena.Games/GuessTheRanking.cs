namespace GameArena.Games;

public sealed record RankingPrompt(string Topic, string[] Items);
public sealed record RankingReveal(int Ranker, RankingPrompt Prompt, IReadOnlyList<int[]?> Orders, int[] Points);

public sealed class RankingState : GameState
{
    public RankingPrompt[] Prompts { get; set; } = [];
    public int[]?[] Orders { get; set; } = [];
    public List<RankingReveal> History { get; set; } = [];
}

public sealed class GuessTheRanking : Engine<RankingState>
{
    public const string GameKey = "guess-the-ranking";
    const int Collecting = -1;
    const int Revealing = -2;
    const int ItemCount = 4;
    static readonly RankingPrompt[] Topics = [
        new("Dinner picks", ["Pizza", "Biryani", "Dosa", "Noodles"]),
        new("A day off", ["Hiking", "Gaming", "Cooking", "Reading"]),
        new("Movie night", ["Comedy", "Thriller", "Adventure", "Romance"]),
        new("Holiday destinations", ["Beach", "Mountains", "City", "Countryside"]),
        new("Desserts", ["Ice cream", "Brownies", "Cheesecake", "Fruit salad"]),
        new("Superpowers", ["Flight", "Teleportation", "Invisibility", "Time travel"]),
        new("Weekend plans", ["Concert", "Road trip", "Board games", "Picnic"]),
        new("Sports to play", ["Cricket", "Football", "Badminton", "Basketball"]),
        new("Breakfast drinks", ["Coffee", "Tea", "Juice", "Smoothie"]),
        new("Pets", ["Dog", "Cat", "Rabbit", "Parrot"]),
        new("Creative hobbies", ["Photography", "Drawing", "Music", "Writing"]),
        new("Places to explore", ["Space", "Ocean", "Rainforest", "Desert"]),
    ];

    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options { get; } =
        [new("seconds", "Ranking time", Values(30, 45, 60, 90), "seconds")];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 4 and <= 8, "Guess the Ranking needs 4–8 players.");
        Require(settings.Seconds is >= 10 and <= 120, "Choose a ranking time between 10 and 120 seconds.");
    }

    protected override void Setup(RankingState s)
    {
        var deck = Topics.ToList();
        s.Prompts = new RankingPrompt[s.Players.Length];
        for (int i = 0; i < s.Prompts.Length; i++)
        {
            int index = RandomIndex(deck.Count);
            s.Prompts[i] = deck[index];
            deck.RemoveAt(index);
        }
        StartRound(s);
    }

    static void StartRound(RankingState s)
    {
        s.Orders = new int[s.Players.Length][];
        s.Turn = Collecting;
    }

    protected override void Play(RankingState s, int seat, Move move)
    {
        Require(s.Turn == Collecting && move.Kind == "order", "Rankings are closed.");
        Require(s.Orders[seat] == null, "Your order is already locked.");
        Require(move.Board is { Length: ItemCount } && move.Board.Order().SequenceEqual(Enumerable.Range(0, ItemCount)),
            "Use each of the four items exactly once.");
        s.Orders[seat] = move.Board;
        if (AllLocked(s)) Reveal(s);
    }

    static bool AllLocked(RankingState s) =>
        s.Orders.Select((order, seat) => order != null || s.Eliminated.Contains(seat)).All(locked => locked);

    static void Reveal(RankingState s)
    {
        int ranker = s.Round - 1;
        var points = new int[s.Players.Length];
        if (s.Orders[ranker] is { } answer)
        {
            for (int i = 0; i < points.Length; i++)
            {
                if (i == ranker || s.Orders[i] is not { } guess || s.Eliminated.Contains(i)) continue;
                points[i] = answer.Zip(guess).Count(pair => pair.First == pair.Second);
                s.Scores[i] += points[i];
            }
        }
        s.History.Add(new(ranker, s.Prompts[ranker], s.Orders, points));
        s.Turn = Revealing;
        if (!Enumerable.Range(s.Round, s.Players.Length - s.Round).Any(i => !s.Eliminated.Contains(i))) Finish(s);
    }

    static void Finish(RankingState s)
    {
        var active = Enumerable.Range(0, s.Players.Length).Except(s.Eliminated).ToArray();
        int best = active.Max(i => s.Scores[i]);
        var leaders = active.Where(i => s.Scores[i] == best).Select(i => s.Players[i]).ToArray();
        s.Result = new(leaders.Length == s.Players.Length ? [] : leaders, s.Scores);
    }

    protected override int Seconds(RankingState s) => s.Turn == Revealing ? 10 : s.Settings.Seconds;
    protected override void Expire(RankingState s)
    {
        if (s.Turn == Collecting) { Reveal(s); return; }
        int next = s.Round;
        while (next < s.Players.Length && s.Eliminated.Contains(next)) next++;
        if (next == s.Players.Length) { Finish(s); return; }
        s.Round = next + 1;
        StartRound(s);
    }

    protected override void OnForfeit(RankingState s, int seat)
    {
        if (s.Players.Length - s.Eliminated.Count == 1) { Finish(s); return; }
        if (s.Turn == Collecting && (AllLocked(s) || (seat == s.Round - 1 && s.Orders[seat] == null))) Reveal(s);
    }

    protected override object View(RankingState s, int seat) => new {
        ranker = s.Round - 1, prompt = s.Prompts[s.Round - 1], revealing = s.Turn == Revealing,
        own = s.Orders[seat], locked = s.Orders.Select(order => order != null), history = s.History
    };
}
