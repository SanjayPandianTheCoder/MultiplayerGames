using System.Text.Json;
using GameArena.Games;
using GameArena.Games.Bots;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class CloseCallTests
{
    static readonly string[] Three = ["a", "b", "c"];
    static readonly MatchSettings Settings = new(Seconds: 120, BestOf: 3);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    static SemanticSpace Space => SemanticSpace.Shared;
    readonly CloseCall engine = new();

    string Start(string[] players, string secret = "ocean", MatchSettings? settings = null)
    {
        var state = State<CloseCallState>(engine.InitializeGame(players, settings ?? Settings, Now));
        state.Secret = secret;
        state.UsedSecrets = [secret];
        return JsonSerializer.Serialize(state);
    }

    string Guess(string state, string player, string text) =>
        engine.ExecuteAction(state, player, new Move("guess", Text: text), Now);

    JsonElement Board(string state, string player) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, player), Json).GetProperty("board");

    string Expire(string state) => engine.HandleTimeout(state, engine.Read(state).Deadline);

    [Fact]
    public void VectorsLoadAndEverySecretIsInTheVocabulary()
    {
        Assert.True(Space.Count > 30000);
        Assert.NotEmpty(CloseCall.Secrets);
        Assert.All(CloseCall.Secrets, word => Assert.NotNull(Space.Index(word)));
        Assert.Equal(CloseCall.Secrets.Count, CloseCall.Secrets.Distinct().Count());
    }

    [Fact]
    public void SimilarityFollowsMeaning()
    {
        int king = Space.Index("king")!.Value, queen = Space.Index("queen")!.Value, banana = Space.Index("banana")!.Value;
        Assert.True(Space.Similarity(king, queen) > Space.Similarity(king, banana) + 30);
        Assert.Equal(Space.Similarity(king, queen), Space.Similarity(queen, king));
        Assert.InRange(Space.Similarity(king, king), 99, 101);

        var around = Space.Around(Space.Index("ocean")!.Value);
        Assert.Equal(SemanticSpace.RankedNeighbours, around.Nearest.Count);
        Assert.Equal(1, around.Rank(around.Nearest[0]));
        Assert.Equal(1000, around.Rank(around.Nearest[^1]));
        Assert.Null(around.Rank(banana));
        Assert.True(around.Top >= around.Tenth && around.Tenth >= around.Thousandth);
    }

    [Fact]
    public void EveryoneGuessesAtOnceAndRejectedGuessesDontCount()
    {
        var state = Start(Three);
        Assert.Equal(CloseCall.Guessing, engine.GetNextTurn(state));
        Assert.Throws<GameRuleException>(() => Guess(state, "a", "zzqxv"));
        Assert.Throws<GameRuleException>(() => Guess(state, "a", "two words"));
        Assert.Throws<GameRuleException>(() => Guess(state, "a", "sea7"));
        Assert.Throws<GameRuleException>(() => Guess(state, "a", ""));
        Assert.Throws<GameRuleException>(() => engine.ExecuteAction(state, "a", new Move("hint"), Now));

        state = Guess(state, "a", "  Sea ");
        state = Guess(state, "b", "banana");
        state = Guess(state, "a", "table");
        Assert.Throws<GameRuleException>(() => Guess(state, "a", "SEA"));

        var guesses = State<CloseCallState>(state).Guesses;
        Assert.Equal(["sea", "table"], guesses[0].Select(g => g.Word));
        Assert.Single(guesses[1]);
        Assert.Empty(guesses[2]);
        var sea = guesses[0][0];
        Assert.Equal(1, sea.Order);
        Assert.Equal(1, sea.Rank);
        Assert.True(sea.Score > guesses[1][0].Score);
        Assert.Equal(Math.Round(sea.Score, 1), sea.Score);
        Assert.Equal(CloseCall.Guessing, engine.GetNextTurn(state));
    }

    [Fact]
    public void GuessesStayPrivateAndTheSecretIsHiddenUntilTheReveal()
    {
        var state = Guess(Guess(Start(Three), "a", "sea"), "b", "mountain");

        var mine = Board(state, "a");
        Assert.Equal("guess", mine.GetProperty("phase").GetString());
        Assert.Equal(JsonValueKind.Null, mine.GetProperty("secret").ValueKind);
        Assert.Equal("sea", mine.GetProperty("guesses")[0].GetProperty("word").GetString());
        Assert.Empty(mine.GetProperty("nearest").EnumerateArray());

        var theirs = Projection(engine, state, "c");
        Assert.DoesNotContain("\"ocean\"", theirs);
        Assert.DoesNotContain("\"sea\"", theirs);
        Assert.DoesNotContain("\"mountain\"", theirs);
        var rivals = Board(state, "c").GetProperty("rivals");
        Assert.Equal(1, rivals[0].GetProperty("guessCount").GetInt32());
        Assert.Equal(1, rivals[0].GetProperty("bestRank").GetInt32());
        Assert.Equal(JsonValueKind.Null, rivals[2].GetProperty("bestScore").ValueKind);
        Assert.True(Board(state, "c").GetProperty("scale").GetProperty("top").GetDouble() > 50);
    }

    [Fact]
    public void FindersScoreByPlaceAndTheRoundEndsWhenEveryoneHasFoundIt()
    {
        var state = Guess(Start(Three), "b", "Ocean");
        Assert.True(Board(state, "b").GetProperty("found").GetBoolean());
        Assert.Equal(0, State<CloseCallState>(state).Guesses[1][0].Rank);
        Assert.Throws<GameRuleException>(() => Guess(state, "b", "sea"));

        state = Guess(Guess(state, "a", "sea"), "a", "ocean");
        Assert.Equal(CloseCall.Guessing, engine.GetNextTurn(state));
        state = Guess(state, "c", "ocean");

        var s = State<CloseCallState>(state);
        Assert.Equal([2, 1, 3], s.Place);
        Assert.Equal([75, 100, 60], s.Scores);
        Assert.Equal(CloseCall.Revealing, s.Turn);
        Assert.Throws<GameRuleException>(() => Guess(state, "a", "sea"));

        var reveal = Board(state, "c");
        Assert.Equal("reveal", reveal.GetProperty("phase").GetString());
        Assert.Equal("ocean", reveal.GetProperty("secret").GetString());
        Assert.Equal(10, reveal.GetProperty("nearest").GetArrayLength());
        Assert.Equal("ocean", reveal.GetProperty("best")[0].GetString());
        Assert.Equal([75, 100, 60], reveal.GetProperty("roundPoints").EnumerateArray().Select(x => x.GetInt32()));
    }

    [Fact]
    public void TimeoutAwardsClosenessPointsThenStartsTheNextWord()
    {
        var state = Start(Three);
        state = Guess(state, "a", "sea");      // rank 1
        state = Guess(state, "b", "banana");   // far away
        state = Guess(state, "c", "ocean");    // found
        state = Expire(state);

        var s = State<CloseCallState>(state);
        Assert.Equal(CloseCall.Revealing, s.Turn);
        Assert.Equal([30, 0, 100], s.Scores);
        var revealEnds = s.Deadline;

        state = Expire(state);
        s = State<CloseCallState>(state);
        Assert.Equal(2, s.Round);
        Assert.Equal(CloseCall.Guessing, s.Turn);
        Assert.NotEqual("ocean", s.Secret);
        Assert.All(s.Guesses, Assert.Empty);
        Assert.Equal([0, 0, 0], s.Place);
        Assert.Equal([0, 0, 0], s.RoundPoints);
        Assert.Equal(revealEnds.AddSeconds(Settings.Seconds), s.Deadline);
    }

    [Theory]
    [InlineData(null, 0)]
    [InlineData(1, 30)]
    [InlineData(10, 30)]
    [InlineData(11, 20)]
    [InlineData(100, 20)]
    [InlineData(101, 10)]
    [InlineData(1000, 10)]
    public void ClosenessPointsDependOnTheBestRank(int? rank, int points) =>
        Assert.Equal(points, CloseCall.ClosenessPoints(rank));

    [Fact]
    public void TheHighestTotalAfterEveryWordWins()
    {
        var state = Start(Three, settings: new MatchSettings(Seconds: 120, BestOf: 1));
        state = Guess(state, "c", "ocean");
        state = Expire(Expire(state));
        Assert.Equal(GameStatus.Completed, engine.CheckGameStatus(state));
        Assert.Equal(["c"], engine.CalculateResult(state)!.Winners);

        var tie = Start(Two, settings: new MatchSettings(Seconds: 120, BestOf: 1));
        tie = Expire(Expire(tie));
        Assert.Empty(engine.CalculateResult(tie)!.Winners);
    }

    [Fact]
    public void LeavingEndsTheRoundIfEveryoneLeftHasFoundIt()
    {
        var state = Guess(Start(Three), "a", "ocean");
        state = Guess(state, "b", "ocean");
        state = engine.HandlePlayerDisconnected(state, "c", Now);
        Assert.Equal(CloseCall.Revealing, engine.GetNextTurn(state));

        var duel = engine.HandlePlayerDisconnected(Start(Two), "a", Now);
        Assert.Equal(["b"], engine.CalculateResult(duel)!.Winners);
    }

    [Fact]
    public void SettingsAreValidated()
    {
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(9, Settings));
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(2, new MatchSettings(Seconds: 20, BestOf: 3)));
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(2, new MatchSettings(Seconds: 180, BestOf: 2)));
        engine.ValidateSettings(8, new MatchSettings(Seconds: 300, BestOf: 5));
    }

    [Fact]
    public void BotNeverPeeksAtTheSecret()
    {
        var bot = new CloseCallBot();
        // Same guesses and scores, different secrets: the decision must not change.
        string Decide(string secret, BotLevel level)
        {
            var state = new CloseCallState
            {
                Players = Two, Scores = [0, 0], Turn = CloseCall.Guessing, Secret = secret, Place = [0, 0],
                Settings = Settings,
                Guesses = [[new("river", 41.2, null, 1), new("lake", 55.0, 300, 2), new("coast", 62.3, 40, 3)], []],
            };
            for (int seed = 0; seed < 100; seed++)
            {
                var move = bot.Decide(JsonSerializer.Serialize(state), "a", level, new Random(seed));
                if (move != null) return seed + ":" + move.Text;
            }
            throw new InvalidOperationException("The bot never guessed.");
        }
        foreach (var level in Enum.GetValues<BotLevel>())
        {
            Assert.Equal(Decide("ocean", level), Decide("piano", level));
        }
    }

    [Fact]
    public void BotDoesNothingAfterFindingTheWordOrDuringTheReveal()
    {
        var bot = new CloseCallBot();
        var found = Guess(Start(Two), "a", "ocean");
        Assert.All(Enumerable.Range(0, 20), seed => Assert.Null(bot.Decide(found, "a", BotLevel.Hard, new Random(seed))));
        var reveal = Expire(found);
        Assert.All(Enumerable.Range(0, 20), seed => Assert.Null(bot.Decide(reveal, "b", BotLevel.Hard, new Random(seed))));
    }

    [Theory]
    [InlineData("ocean")]
    [InlineData("guitar")]
    [InlineData("doctor")]
    [InlineData("winter")]
    public void HardBotHomesInOnTheSecret(string secret)
    {
        var bot = new CloseCallBot();
        var random = new Random(11);
        var state = Start(Two, secret);
        int guesses = 0;
        while (State<CloseCallState>(state).Place[0] == 0)
        {
            var move = bot.Decide(state, "a", BotLevel.Hard, random);
            if (move == null) continue;
            state = engine.ExecuteAction(state, "a", move, Now);
            Assert.True(++guesses <= HardBotBudget, $"Hard bot needed more than {HardBotBudget} guesses for {secret}.");
        }
    }

    const int HardBotBudget = 60;
}
