using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public class LadderAndDuelTests
{
    [Theory]
    [InlineData("cold cord card ward warm")]
    [InlineData("good wood word cord cold gold good food fool cool coal goal")]
    [InlineData("pool poll toll tall ball bell")]
    public void LadderAcceptsACompleteRoute(string route)
    {
        var engine = new WordLadder();
        var words = route.Split(' ');
        var state = System.Text.Json.JsonSerializer.Serialize(new LadderState {
            Players = Two, Scores = [0, 0], Chain = [words[0]], Target = words[^1], Deadline = Later
        });
        Assert.Throws<GameRuleException>(() => engine.ExecuteAction(state, "a", new("word", Text: "zzzz"), Now));
        foreach (var word in words.Skip(1))
            state = engine.ExecuteAction(state, Two[engine.GetNextTurn(state)], new("word", Text: word), Now);
        Assert.Empty(engine.CalculateResult(state)!.Winners);
        Assert.Equal(words.Length - 1, engine.CalculateResult(state)!.Scores[0]);
    }

    [Fact]
    public void DuelHidesSecretsAndAllowsAnEqualizingReply()
    {
        var engine = new NumberGuessing();
        var state = engine.InitializeGame(Two, new(), Now);
        state = engine.Act(state, "a", "secret", 1234);
        Assert.DoesNotContain("1234", Projection(engine, state, "b"));
        state = engine.Act(state, "b", "secret", 5824);
        state = engine.Act(state, "a", "guess", 5129);
        Assert.Equal(2, State<DuelState>(state).History[0].Correct);
        state = engine.Act(state, "b", "guess", 1111);
        state = engine.Act(state, "a", "guess", 5824);
        Assert.Null(engine.CalculateResult(state));
        state = engine.Act(state, "b", "guess", 1234);
        Assert.Empty(engine.CalculateResult(state)!.Winners);
    }
}

