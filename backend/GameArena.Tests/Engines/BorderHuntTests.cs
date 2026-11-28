using System.Text.Json;
using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class BorderHuntTests
{
    readonly BorderHunt engine = new();
    static readonly string[] Players = ["a", "b", "c"];

    string Start()
    {
        var state = State<BorderHuntState>(engine.InitializeGame(Players, new(Seconds: 120), Now));
        state.Target = "FRA";
        return JsonSerializer.Serialize(state);
    }

    string Guess(string state, string player, string code) =>
        engine.ExecuteAction(state, player, new Move("guess", Text: code), Now);

    [Fact]
    public void BorderCluesAndCorrectAnswersAreDistinct()
    {
        Assert.Equal(197, CountryDistances.PlayableCodes.Count);
        var neighbor = Assert.IsType<CountryClue>(CountryDistances.Guess("FRA", "DEU"));
        Assert.True(neighbor.SharesBorder);
        Assert.False(neighbor.Solved);
        var answer = Assert.IsType<CountryClue>(CountryDistances.Guess("FRA", "FRA"));
        Assert.True(answer.Solved);
        Assert.False(answer.SharesBorder);
        Assert.InRange(CountryDistances.Guess("GBR", "FRA")!.DistanceKm, 20, 50);
        Assert.Null(CountryDistances.Guess("FRA", "XYZ"));
    }

    [Fact]
    public void RivalsGuessesStayPrivateAndFewestGuessesWinsWithSolveOrderAsTiebreak()
    {
        var state = Guess(Start(), "a", "DEU");
        Assert.DoesNotContain("DEU", Projection(engine, state, "b"));
        Assert.DoesNotContain("FRA", Projection(engine, state, "b"));
        Assert.Throws<GameRuleException>(() => Guess(state, "a", "DEU"));

        state = Guess(state, "a", "FRA");
        state = Guess(state, "b", "FRA");
        state = Guess(state, "c", "FRA");
        Assert.Equal("b", Assert.Single(engine.CalculateResult(state)!.Winners));
        Assert.Contains("FRA", Projection(engine, state, "b"));
        Assert.Contains("DEU", Projection(engine, state, "b"));
    }

    [Fact]
    public void AnUnsolvedTimeoutIsADraw()
    {
        var state = Guess(Start(), "a", "DEU");
        state = engine.HandleTimeout(state, engine.Read(state).Deadline);
        Assert.Empty(engine.CalculateResult(state)!.Winners);
    }
}
