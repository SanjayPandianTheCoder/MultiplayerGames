using System.Globalization;
using System.Text.Json;
using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class GlobeChaseTests
{
    static readonly string[] Players = ["a", "b"];
    static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    readonly GlobeChase engine = new();

    string Setup(MatchSettings? settings = null, string[]? players = null)
    {
        var state = State<GlobeChaseState>(engine.InitializeGame(players ?? Players, settings ?? new(), Now));
        state.Thieves = state.Thieves.Select((_, index) => index == 0).ToArray();
        return JsonSerializer.Serialize(state);
    }

    string Apply(string state, string player, string kind, string? country = null) =>
        engine.ExecuteAction(state, player, new Move(kind, Text: country), Now);

    string Start(string thief, string police, MatchSettings? settings = null) =>
        Apply(Apply(Setup(settings), "a", "place", thief), "b", "place", police);

    JsonElement Board(string state, string player) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, player), Web).GetProperty("board");

    [Theory]
    [InlineData(2, 2, 1)]
    [InlineData(3, 2, 1)]
    [InlineData(4, 2, 2)]
    [InlineData(6, 1, 1)]
    public void AssignsTheCorrectNumberOfThieves(int count, int requested, int expected)
    {
        string[] players = Enumerable.Range(0, count).Select(i => i.ToString(CultureInfo.InvariantCulture)).ToArray();
        var state = State<GlobeChaseState>(engine.InitializeGame(players, new() { ThiefCount = requested }, Now));
        Assert.Equal(expected, state.Thieves.Count(role => role));
    }

    [Fact]
    public void SecretStartsAreHiddenAndAnOpeningCollisionCatchesTheThief()
    {
        var state = Apply(Setup(), "a", "place", "FRA");
        var other = Board(state, "b").GetProperty("players")[0];
        Assert.True(other.GetProperty("chosen").GetBoolean());
        Assert.Equal(JsonValueKind.Null, other.GetProperty("role").ValueKind);
        Assert.Equal(JsonValueKind.Null, other.GetProperty("position").ValueKind);
        state = Apply(state, "b", "place", "FRA");
        Assert.Equal("b", Assert.Single(engine.CalculateResult(state)!.Winners));
    }

    [Theory]
    [InlineData(3)]
    [InlineData(4)]
    [InlineData(5)]
    public void PoliceSeeOnlyTheMostRecentReveal(int interval)
    {
        var state = Start("FRA", "AUS", new() { RevealInterval = interval });
        for (int round = 1; round <= interval; round++)
        {
            state = Apply(Apply(state, "a", "pass"), "b", "pass");
            var disclosed = Board(state, "b").GetProperty("players")[0];
            Assert.Equal(JsonValueKind.Null, disclosed.GetProperty("position").ValueKind);
            if (round < interval) Assert.Equal(JsonValueKind.Null, disclosed.GetProperty("lastSeen").ValueKind);
            else Assert.Equal("FRA", disclosed.GetProperty("lastSeen").GetString());
        }
        state = Apply(state, "a", "move", "DEU");
        var board = Board(state, "b");
        Assert.Equal(interval, board.GetProperty("lastRevealRound").GetInt32());
        Assert.Equal("FRA", board.GetProperty("players")[0].GetProperty("lastSeen").GetString());
        Assert.DoesNotContain("DEU", board.GetProperty("players")[0].GetRawText());
    }

    [Fact]
    public void PoliceCatchAtIntermediateStopsAndThievesMayOnlyTakeOneStep()
    {
        var state = Start("BEL", "CHE");
        Assert.Throws<GameRuleException>(() => Apply(state, "a", "move", "FRA>ESP"));
        Assert.Throws<GameRuleException>(() => Apply(state, "a", "move", "AUS"));
        state = Apply(state, "a", "pass");
        state = Apply(state, "b", "move", "FRA>BEL");
        Assert.Equal("b", Assert.Single(engine.CalculateResult(state)!.Winners));

        state = Start("FRA", "CHE");
        state = Apply(Apply(state, "a", "pass"), "b", "move", "FRA>ESP");
        Assert.Equal("FRA", State<GlobeChaseState>(state).Positions[1]);
        Assert.Equal("b", Assert.Single(engine.CalculateResult(state)!.Winners));
    }

    [Fact]
    public void VisitsAreUniqueAndCaptureTakesPriorityOverTheGoal()
    {
        var state = Start("FRA", "AUS", new() { CountryGoal = 3 });
        state = Apply(Apply(state, "a", "move", "DEU"), "b", "pass");
        state = Apply(Apply(state, "a", "move", "FRA"), "b", "pass");
        Assert.Equal(2, State<GlobeChaseState>(state).Visited[0].Count);
        state = Apply(state, "a", "move", "CHE");
        Assert.Equal("a", Assert.Single(engine.CalculateResult(state)!.Winners));

        state = Start("FRA", "DEU", new() { CountryGoal = 2 });
        state = Apply(state, "a", "move", "DEU");
        Assert.Equal("b", Assert.Single(engine.CalculateResult(state)!.Winners));
    }

    [Fact]
    public void TransitCountsAsAStepAndContinentGoalsCountDistinctRegions()
    {
        var state = Start("ESP", "AUS", new() { VisitContinents = true, ContinentGoal = 2 });
        state = Apply(Apply(state, "a", "move", "PRT:road"), "b", "pass");
        Assert.Equal(GameStatus.InProgress, engine.CheckGameStatus(state));
        state = Apply(state, "a", "move", "BRA:plane");
        Assert.Equal("a", Assert.Single(engine.CalculateResult(state)!.Winners));
        Assert.Equal(0, State<GlobeChaseState>(state).TransitSeat);
        Assert.Equal("plane", State<GlobeChaseState>(state).TransitMode);
    }

    [Fact]
    public void OnlyListedTravelModesCanReachEachDestination()
    {
        var state = Start("GBR", "AUS");
        Assert.Throws<GameRuleException>(() => Apply(state, "a", "move", "FRA:road"));
        Assert.Throws<GameRuleException>(() => Apply(state, "a", "move", "FRA:ship>BEL:road"));
        var ship = State<GlobeChaseState>(Apply(state, "a", "move", "FRA:ship"));
        var plane = State<GlobeChaseState>(Apply(state, "a", "move", "FRA:plane"));
        Assert.Equal("FRA", ship.Positions[0]);
        Assert.Equal("FRA", plane.Positions[0]);
        Assert.Equal("ship", ship.TransitMode);
        Assert.Equal("plane", plane.TransitMode);
    }

    [Fact]
    public void TransitNetworkReachesEveryCountryAndOnlySixContinentsCount()
    {
        var countries = CountryDistances.PlayableCodes;
        var visited = new HashSet<string>(StringComparer.Ordinal) { "FRA" };
        var queue = new Queue<string>();
        queue.Enqueue("FRA");
        while (queue.TryDequeue(out var from))
            foreach (var exit in ChaseRoutes.From(from))
                if (visited.Add(exit.Country)) queue.Enqueue(exit.Country);
        Assert.Equal(countries.Count, visited.Count);
        Assert.Equal(6, countries.Select(CountryDistances.Continent).Distinct().Count());
    }
}
