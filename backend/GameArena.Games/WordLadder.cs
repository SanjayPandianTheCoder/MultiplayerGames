namespace GameArena.Games;

public sealed record DailyLadder(DateOnly Date, string Start, string Target, int Minimum, string[] Words);

public sealed class LadderState : GameState
{
    public List<string> Chain { get; set; } = ["cold"];
    public string Target { get; set; } = "warm";
}
public sealed class WordLadder : Engine<LadderState>
{
    static readonly string[] Words = "cold cord card ward warm word worm wood good gold sold fold bold told toll tall wall fall ball bell belt melt malt salt sale sage page pale pole poll pool cool fool food mood moon noon soon soot boot boat coat coal goal goat moat load road roam foam".Split(' ');
    // Traverse the dictionary once to collect solvable daily puzzles and their minimum move counts.
    static readonly List<(string Start, string Target, int Minimum)> DailyPairs = BuildDailyPairs();

    static List<(string, string, int)> BuildDailyPairs()
    {
        var pairs = new List<(string, string, int)>();
        foreach (var start in Words)
        {
            var seen = new HashSet<string> { start };
            var queue = new Queue<(string Word, int Moves)>();
            queue.Enqueue((start, 0));
            while (queue.TryDequeue(out var step))
            {
                foreach (var next in Words)
                {
                    if (seen.Contains(next) || !OneLetterApart(step.Word, next)) continue;
                    seen.Add(next);
                    int moves = step.Moves + 1;
                    queue.Enqueue((next, moves));
                    if (moves is >= 3 and <= 7) pairs.Add((start, next, moves));
                }
            }
        }
        // Interleave different starting words across consecutive days.
        return pairs.OrderBy(pair => pair.Item2, StringComparer.Ordinal)
                    .ThenBy(pair => pair.Item1, StringComparer.Ordinal).ToList();
    }

    internal static IReadOnlyList<string> Dictionary => Words;

    internal static bool OneLetterApart(string from, string to) =>
        from.Length == to.Length && from.Zip(to).Count(p => p.First != p.Second) == 1;

    public static DailyLadder DailyPuzzle(DateOnly date)
    {
        var pair = DailyPairs[(int)((long)date.DayNumber * 31 % DailyPairs.Count)];
        return new(date, pair.Start, pair.Target, pair.Minimum, Words.Order(StringComparer.Ordinal).ToArray());
    }

    public override string Key => "word-ladder";
    public override IReadOnlyList<SettingOption> Options => [];
    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players == 2, "Two players required.");
        Require(settings.Seconds is >= 5 and <= 120, "Turn duration must be 5-120 seconds.");
    }
    protected override void Setup(LadderState s)
    {
        var pairs = new[] { ("cold","warm"), ("good","goal"), ("pool","bell") };
        var pair = pairs[RandomIndex(pairs.Length)];
        s.Chain = [pair.Item1];
        s.Target = pair.Item2;
    }
    protected override void Play(LadderState s, int seat, Move move)
    {
        Require(seat == s.Turn, "Wait for your turn.");
        if (move.Kind == "undo")
        {
            Require(s.Chain.Count > 1, "Already at the start.");
            s.Chain.RemoveAt(s.Chain.Count - 1);
        }
        else
        {
            var word = move.Text?.Trim().ToLowerInvariant() ?? "";
            Require(move.Kind == "word" && Words.Contains(word), "Choose a word from the puzzle dictionary.");
            Require(OneLetterApart(word, s.Chain[^1]), "Change exactly one letter.");
            s.Chain.Add(word);
            if (word == s.Target)
            {
                Array.Fill(s.Scores, s.Chain.Count - 1);
                s.Result = new([], s.Scores);
            }
        }
        s.Turn = 1 - seat;
    }
    protected override void Expire(LadderState s) => s.Result = new([], s.Scores);
    protected override void OnForfeit(LadderState s, int seat) => s.Result = new([], s.Scores);
    protected override object View(LadderState s, int seat) => new { s.Chain, s.Target, words = Words.Order() };
}
