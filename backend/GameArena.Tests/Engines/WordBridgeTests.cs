using System.Text.Json;
using GameArena.Games;
using GameArena.Games.Bots;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class WordBridgeTests
{
    static readonly string[] Three = ["a", "b", "c"];
    static readonly MatchSettings Settings = new(Seconds: 180, BestOf: 3);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    readonly WordBridge engine = new();

    /// <summary>A puzzle whose stored bridge has exactly two words.</summary>
    static readonly int TwoStep = Enumerable.Range(0, BridgeRules.Puzzles.Count).First(i => BridgeRules.Puzzles[i].Bridge.Length == 2);
    static BridgePuzzle Puzzle => BridgeRules.Puzzles[TwoStep];

    string Start(string[] players, MatchSettings? settings = null)
    {
        var state = State<WordBridgeState>(engine.InitializeGame(players, settings ?? Settings, Now));
        state.Puzzle = TwoStep;
        state.UsedPuzzles = [TwoStep];
        return JsonSerializer.Serialize(state);
    }

    string Add(string state, string player, string text) => engine.ExecuteAction(state, player, new Move("add", Text: text), Now);

    string Bridge(string state, string player) => Puzzle.Bridge.Aggregate(state, (s, word) => Add(s, player, word));

    JsonElement Board(string state, string player) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, player), Json).GetProperty("board");

    string Expire(string state) => engine.HandleTimeout(state, engine.Read(state).Deadline);

    /// <summary>A playable word that links to nothing on the given puzzle's board.</summary>
    static string Floating(BridgePuzzle puzzle) =>
        new[] { "violin", "glacier", "pepper", "tractor", "galaxy" }.First(word =>
            BridgeRules.Evaluate(puzzle, [word]).Edges.Length == 0 && !puzzle.Bridge.Contains(word));

    [Fact]
    public void EveryPuzzleIsSolvableWithItsStoredBridge()
    {
        Assert.Equal(400, BridgeRules.Puzzles.Count);
        Assert.All(BridgeRules.Puzzles, puzzle =>
        {
            Assert.InRange(puzzle.Bridge.Length, 2, 4);
            Assert.False(BridgeRules.Evaluate(puzzle, []).Connected);
            var board = BridgeRules.Evaluate(puzzle, puzzle.Bridge);
            Assert.True(board.Connected, $"{puzzle.Start} → {puzzle.Target} doesn't connect");
            Assert.Equal(puzzle.Bridge.Length + 2, board.Path.Length);
            Assert.All(puzzle.Bridge.Append(puzzle.Start).Append(puzzle.Target), word => Assert.DoesNotContain(word, BridgeRules.Blocked));
        });
    }

    [Fact]
    public void BoardsLinkCloseWordsAndTrackWhatTheStartReaches()
    {
        var puzzle = new BridgePuzzle("ocean", "guitar", []);
        var board = BridgeRules.Evaluate(puzzle, ["sea", "violin"]);
        Assert.Equal(["ocean", "guitar", "sea", "violin"], board.Nodes.Select(n => n.Word));
        Assert.Contains(board.Edges, e => e[0] == 0 && e[1] == 2);     // ocean–sea
        Assert.Contains(board.Edges, e => e[0] == 1 && e[1] == 3);     // guitar–violin
        Assert.Equal([0, 2], board.Reached.Order());
        Assert.False(board.Connected);
        Assert.Empty(board.Path);
        Assert.Equal(0, board.Nodes[0].Position);
        Assert.Equal(1, board.Nodes[1].Position);
        Assert.True(board.Nodes[3].Position > board.Nodes[2].Position);
        Assert.Equal(Math.Max(board.Nodes[0].ToTarget, board.Nodes[2].ToTarget), board.Progress); // violin isn't reached
    }

    [Fact]
    public void InvalidWordsAreRejectedWithoutBeingPlaced()
    {
        var state = Start(Three);
        Assert.Throws<GameRuleException>(() => Add(state, "a", "because"));          // too general
        Assert.Throws<GameRuleException>(() => Add(state, "a", "zzqxv"));            // unknown
        Assert.Throws<GameRuleException>(() => Add(state, "a", "two words"));
        Assert.Throws<GameRuleException>(() => Add(state, "a", Puzzle.Start));
        Assert.Throws<GameRuleException>(() => Add(state, "a", Puzzle.Target.ToUpperInvariant()));
        Assert.Throws<GameRuleException>(() => engine.ExecuteAction(state, "a", new Move("undo"), Now));

        state = Add(state, "a", " " + Puzzle.Bridge[0].ToUpperInvariant() + " ");
        Assert.Throws<GameRuleException>(() => Add(state, "a", Puzzle.Bridge[0]));
        Assert.Equal([Puzzle.Bridge[0]], State<WordBridgeState>(state).Boards[0]);
        Assert.Empty(State<WordBridgeState>(state).Boards[1]);
    }

    [Fact]
    public void WordsThatLinkToNothingStillCount()
    {
        var floating = Floating(Puzzle);
        var state = Add(Start(Three), "a", floating);
        var board = Board(state, "a").GetProperty("board");
        Assert.Equal(3, board.GetProperty("nodes").GetArrayLength());
        Assert.DoesNotContain(2, board.GetProperty("reached").EnumerateArray().Select(x => x.GetInt32()));

        state = Bridge(state, "a");
        Assert.Equal(1, State<WordBridgeState>(state).Place[0]);
        Assert.Equal(100 + WordBridge.EfficiencyBonus(3), engine.Read(state).Scores[0]);
    }

    [Fact]
    public void BoardsStayPrivateUntilTheReveal()
    {
        var state = Add(Start(Three), "a", Puzzle.Bridge[0]);
        var theirs = Projection(engine, state, "b");
        Assert.DoesNotContain($"\"{Puzzle.Bridge[0]}\"", theirs);
        var rivals = Board(state, "b").GetProperty("rivals");
        Assert.Equal(1, rivals[0].GetProperty("wordCount").GetInt32());
        Assert.True(rivals[0].GetProperty("progress").GetDouble() >= rivals[1].GetProperty("progress").GetDouble());
        Assert.Empty(Board(state, "b").GetProperty("boards").EnumerateArray());
        Assert.Empty(Board(state, "b").GetProperty("bridge").EnumerateArray());
        Assert.Equal(Puzzle.Start, Board(state, "b").GetProperty("start").GetString());
    }

    [Fact]
    public void FinishersScoreByPlaceAndTheRoundEndsWhenEveryoneConnects()
    {
        var state = Bridge(Start(Three), "b");
        Assert.True(Board(state, "b").GetProperty("board").GetProperty("connected").GetBoolean());
        Assert.Throws<GameRuleException>(() => Add(state, "b", "violin"));
        Assert.Equal(WordBridge.Building, engine.GetNextTurn(state));

        state = Bridge(Add(state, "a", Floating(Puzzle)), "a");
        state = Bridge(state, "c");
        var s = State<WordBridgeState>(state);
        Assert.Equal([2, 1, 3], s.Place);
        Assert.Equal([75 + WordBridge.EfficiencyBonus(3), 100 + WordBridge.EfficiencyBonus(2), 60 + WordBridge.EfficiencyBonus(2)], s.Scores);
        Assert.Equal(WordBridge.Revealing, s.Turn);

        var reveal = Board(state, "a");
        Assert.Equal("reveal", reveal.GetProperty("phase").GetString());
        Assert.Equal(3, reveal.GetProperty("boards").GetArrayLength());
        Assert.Equal(Puzzle.Bridge, reveal.GetProperty("bridge").EnumerateArray().Select(x => x.GetString()));
        Assert.Equal(s.Scores, reveal.GetProperty("roundPoints").EnumerateArray().Select(x => x.GetInt32()));
    }

    [Fact]
    public void TimeoutScoresUnfinishedChainsThenStartsANewPuzzle()
    {
        var state = Add(Start(Three), "a", Puzzle.Bridge[0]);
        state = Bridge(state, "c");
        double progress = BridgeRules.Evaluate(Puzzle, [Puzzle.Bridge[0]]).Progress;
        state = Expire(state);

        var s = State<WordBridgeState>(state);
        Assert.Equal(WordBridge.Revealing, s.Turn);
        Assert.Equal(WordBridge.ProgressPoints(progress), s.Scores[0]);
        Assert.Equal(WordBridge.ProgressPoints(BridgeRules.Evaluate(Puzzle, []).Progress), s.Scores[1]);
        var revealEnds = s.Deadline;

        state = Expire(state);
        s = State<WordBridgeState>(state);
        Assert.Equal(2, s.Round);
        Assert.NotEqual(TwoStep, s.Puzzle);
        Assert.All(s.Boards, Assert.Empty);
        Assert.Equal([0, 0, 0], s.Place);
        Assert.Equal(revealEnds.AddSeconds(Settings.Seconds), s.Deadline);
    }

    [Theory]
    [InlineData(54.9, 20)]
    [InlineData(45, 20)]
    [InlineData(44.9, 10)]
    [InlineData(35, 10)]
    [InlineData(34.9, 0)]
    public void ProgressPointsRewardGettingClose(double progress, int points) =>
        Assert.Equal(points, WordBridge.ProgressPoints(progress));

    [Fact]
    public void TheHighestTotalWinsAndLeavingIsHandled()
    {
        var one = new MatchSettings(Seconds: 180, BestOf: 1);
        var state = Expire(Expire(Bridge(Start(Three, one), "c")));
        Assert.Equal(["c"], engine.CalculateResult(state)!.Winners);

        var duel = engine.HandlePlayerDisconnected(Start(Two, one), "a", Now);
        Assert.Equal(["b"], engine.CalculateResult(duel)!.Winners);

        var trio = Bridge(Bridge(Start(Three), "a"), "b");
        trio = engine.HandlePlayerDisconnected(trio, "c", Now);
        Assert.Equal(WordBridge.Revealing, engine.GetNextTurn(trio));
    }

    [Fact]
    public void SettingsAreValidated()
    {
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(9, Settings));
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(2, new MatchSettings(Seconds: 60, BestOf: 3)));
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(2, new MatchSettings(Seconds: 180, BestOf: 4)));
        engine.ValidateSettings(8, new MatchSettings(Seconds: 300, BestOf: 5));
    }

    [Fact]
    public void BotIgnoresRivalBoards()
    {
        var bot = new WordBridgeBot();
        string Decide(List<string> rival)
        {
            var state = new WordBridgeState
            {
                Players = Two, Scores = [0, 0], Turn = WordBridge.Building, Puzzle = TwoStep, Place = [0, 0],
                Settings = Settings, Boards = [[], rival],
            };
            for (int seed = 0; seed < 100; seed++)
            {
                var move = bot.Decide(JsonSerializer.Serialize(state), "a", BotLevel.Medium, new Random(seed));
                if (move != null) return seed + ":" + move.Text;
            }
            throw new InvalidOperationException("The bot never moved.");
        }
        Assert.Equal(Decide([]), Decide([.. Puzzle.Bridge]));
    }

    [Fact]
    public void HardBotConnectsPuzzlesInAFewWords()
    {
        var bot = new WordBridgeBot();
        var random = new Random(9);
        foreach (int puzzle in new[] { 0, 57, 123, 250, 399 })
        {
            var s = State<WordBridgeState>(engine.InitializeGame(Two, Settings, Now));
            s.Puzzle = puzzle;
            var state = JsonSerializer.Serialize(s);
            while (State<WordBridgeState>(state).Place[0] == 0)
            {
                var move = bot.Decide(state, "a", BotLevel.Hard, random);
                if (move == null) continue;
                state = engine.ExecuteAction(state, "a", move, Now);
                Assert.True(State<WordBridgeState>(state).Boards[0].Count <= 15, $"Hard bot needed over 15 words on puzzle {puzzle}.");
            }
        }
    }
}
