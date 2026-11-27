using System.Text.Json;
using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public class GuessTheRankingTests
{
    readonly GuessTheRanking engine = new();
    static readonly string[] Players = ["a", "b", "c", "d"];
    static readonly int[] Answer = [2, 0, 3, 1];

    [Theory]
    [InlineData(4)]
    [InlineData(8)]
    public void EveryoneRanksOnceAndEveryPositionScores(int count)
    {
        var players = Enumerable.Range(0, count).Select(i => $"p{i}").ToArray();
        var time = Now;
        var raw = engine.InitializeGame(players, new(), time);
        var topics = new HashSet<string>();
        for (int round = 0; round < count; round++)
        {
            var state = State<RankingState>(raw);
            Assert.True(topics.Add(state.Prompts[round].Topic));
            Assert.Equal(round + 1, state.Round);
            foreach (var (id, seat) in players.Select((id, seat) => (id, seat)))
            {
                int[] order = seat == round || seat == 0 ? Answer : [0, 2, 3, 1];
                raw = engine.ExecuteAction(raw, id, new("order", Board: order), time);
            }
            if (round + 1 < count)
            {
                time = engine.Read(raw).Deadline;
                raw = engine.HandleTimeout(raw, time);
            }
        }
        var outcome = engine.CalculateResult(raw)!;
        Assert.Equal([players[0]], outcome.Winners);
        Assert.Equal((count - 1) * 4, outcome.Scores[0]);
        Assert.All(outcome.Scores.Skip(1), score => Assert.Equal((count - 1) * 2, score));
    }

    [Fact]
    public void LocksArePrivateAndInvalidOrdersCannotLock()
    {
        var raw = engine.InitializeGame(Players, new(), Now);
        Assert.Throws<GameRuleException>(() => engine.Act(raw, "a", "order", board: [0, 1, 1, 3]));
        raw = engine.Act(raw, "a", "order", board: Answer);
        Assert.Throws<GameRuleException>(() => engine.Act(raw, "a", "order", board: [0, 1, 2, 3]));
        var owner = JsonSerializer.SerializeToElement(engine.GetPlayerGameState(raw, "a")).GetProperty("board");
        Assert.Equal(Answer, owner.GetProperty("own").Deserialize<int[]>());
        var other = JsonSerializer.SerializeToElement(engine.GetPlayerGameState(raw, "b")).GetProperty("board");
        Assert.Equal(JsonValueKind.Null, other.GetProperty("own").ValueKind);
        Assert.Empty(other.GetProperty("history").EnumerateArray());
        Assert.DoesNotContain("[2,0,3,1]", other.ToString());
        Assert.False(engine.IsPreviewable(new("order", Board: Answer)));
    }

    [Fact]
    public void MissingRankerAwardsZeroAndDepartedFutureRankerIsSkipped()
    {
        var raw = engine.InitializeGame(Players, new(), Now);
        raw = engine.Act(raw, "c", "order", board: Answer);
        raw = engine.HandlePlayerDisconnected(raw, "b", Now);
        raw = engine.HandleTimeout(raw, engine.Read(raw).Deadline);
        var reveal = Assert.Single(State<RankingState>(raw).History);
        Assert.Null(reveal.Orders[0]);
        Assert.All(reveal.Points, value => Assert.Equal(0,value));
        raw = engine.HandleTimeout(raw, engine.Read(raw).Deadline);
        Assert.Equal(3, engine.Read(raw).Round);
    }
}
