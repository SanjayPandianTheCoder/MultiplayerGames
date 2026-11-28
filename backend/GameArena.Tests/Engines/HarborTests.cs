using System.Text.Json;
using GameArena.Games;
using GameArena.Games.Bots;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class HarborTests
{
    readonly HarborHighlands engine = new();
    readonly HarborBot bot = new();

    string Start(int players, int expansion = 0) => engine.InitializeGame(
        Enumerable.Range(1, players).Select(i => $"s{i}").ToArray(),
        new MatchSettings(Seconds: 75) { HarborExpansion = expansion }, Now);

    string PlayBot(string raw, Random random)
    {
        var state = State<HarborState>(raw);
        string actor = state.Players[state.Turn];
        Move? move = bot.Decide(raw, actor, BotLevel.Hard, random);
        Assert.NotNull(move);
        return engine.ExecuteAction(raw, actor, move, Now);
    }

    [Theory]
    [InlineData(4, 0)]
    [InlineData(4, 1)]
    [InlineData(5, 2)]
    [InlineData(6, 3)]
    public void BotsCompleteMatchesAndPreserveTheResourceSupply(int seats, int expansion)
    {
        string raw = Start(seats, expansion);
        var initial = State<HarborState>(raw);
        for (int i = 0; i < 2 * seats * 2; i++) raw = PlayBot(raw, new Random(i));
        var setup = State<HarborState>(raw);
        Assert.Equal("roll", setup.Phase);
        Assert.Equal(initial.Starter, setup.Turn);
        Assert.All(setup.Scores, score => Assert.Equal(2, score));
        Assert.All(Enumerable.Range(0, seats), seat => Assert.Equal(2, setup.Routes.Count(route => route?.Seat == seat)));

        var random = new Random(417);
        var state = setup;
        for (int i = 0; state.Result == null && i < 1700; i++)
        {
            raw = PlayBot(raw, random);
            state = State<HarborState>(raw);
            Assert.All(state.Crews, crew => Assert.All(crew.Hand, count => Assert.True(count >= 0)));
            for (int good = 0; good < state.Supply.Length; good++)
                Assert.Equal(initial.Supply[good], state.Supply[good] + state.Crews.Sum(crew => crew.Hand[good]));
        }
        Assert.NotNull(state.Result);
        Assert.NotEmpty(state.Result.Winners);
        Assert.True(state.Round <= 24);
    }

    [Fact]
    public void TradeTransfersGoodsOnceAndPairedTurnCannotOffer()
    {
        var state = State<HarborState>(Start(6, 3));
        state.Phase = "action";
        int sender = state.Primary, recipient = (sender + 1) % state.Players.Length;
        string maker = state.Players[sender], taker = state.Players[recipient];
        state.Crews[sender].Hand[0] = 2;
        state.Crews[recipient].Hand[2] = 1;
        string offer = engine.Act(JsonSerializer.Serialize(state), maker, "offer", recipient, [2, 0, 0, 0, 0, 0, 0, 1, 0, 0]);
        Assert.Throws<GameRuleException>(() => engine.Act(offer, maker, "accept"));
        string traded = engine.Act(offer, taker, "accept");
        Assert.Throws<GameRuleException>(() => engine.Act(traded, taker, "accept"));
        state = State<HarborState>(traded);
        Assert.Equal(new[] { 0, 0, 1, 0, 0 }, state.Crews[sender].Hand);
        Assert.Equal(new[] { 2, 0, 0, 0, 0 }, state.Crews[recipient].Hand);

        string paired = engine.Act(traded, maker, "end");
        state = State<HarborState>(paired);
        Assert.True(state.Paired);
        Assert.Equal((sender + 3) % state.Players.Length, state.Turn);
        Assert.Throws<GameRuleException>(() => engine.Act(paired, state.Players[state.Turn], "offer", recipient));
        Assert.Equal(recipient, State<HarborState>(engine.Act(paired, state.Players[state.Turn], "end")).Turn);
    }

    [Fact]
    public void ProjectionKeepsPrivateGoodsAndDeedsOutOfOtherSeats()
    {
        var state = State<HarborState>(Start(4));
        state.Crews[0].Hand = [2, 0, 3, 0, 0];
        state.Crews[0].Cards.Add(new(3, 0));
        string raw = JsonSerializer.Serialize(state);
        using var owner = JsonDocument.Parse(Projection(engine, raw, state.Players[0]));
        using var rival = JsonDocument.Parse(Projection(engine, raw, state.Players[1]));
        var ownerBoard = owner.RootElement.GetProperty("board");
        var rivalBoard = rival.RootElement.GetProperty("board");
        Assert.Equal(1, ownerBoard.GetProperty("ownScore").GetInt32());
        Assert.Equal(3, ownerBoard.GetProperty("charters")[0].GetInt32());
        Assert.Equal(0, rival.RootElement.GetProperty("Scores")[0].GetInt32());
        Assert.Equal(0, rivalBoard.GetProperty("charters").GetArrayLength());
        Assert.Equal(5, rivalBoard.GetProperty("players")[0].GetProperty("Goods").GetInt32());
        Assert.False(rivalBoard.GetProperty("players")[0].TryGetProperty("Hand", out _));
    }

    [Fact]
    public void CombinedExpansionAwardsLandfallAndConsumesAContract()
    {
        string raw = Start(6, 3);
        var state = State<HarborState>(raw);
        int seat = state.Turn;
        string actor = state.Players[seat];
        using var projection = JsonDocument.Parse(Projection(engine, raw, actor));
        var board = projection.RootElement.GetProperty("board");
        var edges = board.GetProperty("Edges").EnumerateArray()
            .Select(edge => edge.Deserialize<HarborEdge>()!).ToArray();
        int[] islands = board.GetProperty("sites").EnumerateArray().Select(site => site.GetProperty("Island").GetInt32()).ToArray();
        int home = edges[board.GetProperty("Ports")[0].GetProperty("Edge").GetInt32()].A;
        var frontier = new Queue<(int Site, int[] Path)>();
        var visited = new HashSet<int> { home };
        frontier.Enqueue((home, []));
        var arrival = frontier.Peek();
        while (frontier.TryDequeue(out var node))
        {
            if (islands[node.Site] > 0)
            {
                arrival = node;
                break;
            }
            for (int i = 0; i < edges.Length; i++)
            {
                var edge = edges[i];
                if (!edge.Ferry || (edge.A != node.Site && edge.B != node.Site)) continue;
                int next = edge.A == node.Site ? edge.B : edge.A;
                if (visited.Add(next)) frontier.Enqueue((next, [.. node.Path, i]));
            }
        }
        Assert.NotEmpty(arrival.Path);

        state.Phase = "action";
        state.Buildings[home] = new(seat, 1);
        state.Crews[seat].Hand = [arrival.Path.Length + 4, 1, 2, arrival.Path.Length + 1, 0];
        for (int i = 0; i < state.Supply.Length; i++) state.Supply[i] -= state.Crews[seat].Hand[i];
        raw = JsonSerializer.Serialize(state);
        Assert.Throws<GameRuleException>(() => engine.Act(raw, actor, "camp", arrival.Site));
        foreach (int edge in arrival.Path) raw = engine.Act(raw, actor, "ferry", edge);
        raw = engine.Act(raw, actor, "camp", arrival.Site);
        state = State<HarborState>(raw);
        Assert.Equal(new[] { islands[arrival.Site] }, state.Crews[seat].Landfalls);

        raw = engine.Act(raw, actor, "deliver", 0);
        state = State<HarborState>(raw);
        Assert.True(state.FilledContracts[0]);
        Assert.Equal(2, state.Crews[seat].GuildPoints);
        Assert.Throws<GameRuleException>(() => engine.Act(raw, actor, "deliver", 0));
    }

    [Fact]
    public void LeavingDuringAStormUnblocksTheRemainingTurn()
    {
        var state = State<HarborState>(Start(5));
        int other = (state.Primary + 1) % 5;
        state.Phase = "discard";
        state.Discards = [other];
        state.Turn = other;
        state.Crews[other].Hand = [0, 9, 0, 0, 0];
        string raw = JsonSerializer.Serialize(state);
        string next = engine.HandlePlayerDisconnected(raw, state.Players[other], Now);
        var after = State<HarborState>(next);
        Assert.Equal("storm", after.Phase);
        Assert.Equal(state.Primary, after.Turn);
        Assert.Equal(state.Supply[1] + 9, after.Supply[1]);
        var expired = State<HarborState>(engine.HandleTimeout(next, after.Deadline));
        Assert.Equal("action", expired.Phase);
        Assert.NotEqual(state.Storm, expired.Storm);
    }
}
