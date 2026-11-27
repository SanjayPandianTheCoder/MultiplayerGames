using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public class TicTacToeTests
{
    readonly TicTacToe engine = new();

    string Start(int bestOf = 1) => engine.InitializeGame(Two, new MatchSettings(BestOf: bestOf), Now);

    /// <summary>Plays the given cells, alternating players starting with whoever's turn it is.</summary>
    string Play(string state, params int[] cells)
    {
        foreach (var cell in cells) state = engine.Act(state, Two[engine.GetNextTurn(state)], "cell", cell);
        return state;
    }

    [Theory]
    [InlineData(new[] { 0, 3, 1, 4, 2 }, "horizontal")]
    [InlineData(new[] { 0, 1, 3, 2, 6 }, "vertical")]
    [InlineData(new[] { 0, 1, 4, 2, 8 }, "diagonal")]
    [InlineData(new[] { 2, 0, 4, 1, 6 }, "anti-diagonal")]
    public void ThreeInALineWins(int[] moves, string _)
    {
        var state = Play(Start(), moves);
        Assert.Equal(["a"], engine.CalculateResult(state)!.Winners);
        Assert.Equal(GameStatus.Completed, engine.CheckGameStatus(state));
    }

    [Fact]
    public void FullBoardWithoutLineIsADraw()
    {
        var state = Play(Start(), 0, 1, 2, 4, 3, 5, 7, 6, 8);
        Assert.Empty(engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void RejectsWrongTurnInvalidIndexAndOccupiedCell()
    {
        var state = Start();
        Assert.Throws<GameRuleException>(() => engine.Act(state, "b", "cell", 0));
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "cell", 9));
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "cell", -1));
        state = engine.Act(state, "a", "cell", 4);
        Assert.Throws<GameRuleException>(() => engine.Act(state, "b", "cell", 4));
    }

    [Fact]
    public void RejectsMovesAfterTheMatchEnds()
    {
        var state = Play(Start(), 0, 3, 1, 4, 2);
        Assert.Throws<GameRuleException>(() => engine.Act(state, "b", "cell", 5));
    }

    [Fact]
    public void ValidateActionDoesNotChangeState()
    {
        var state = Start();
        engine.ValidateAction(state, "a", new Move("cell", 0), Now);
        Assert.Equal(0, engine.GetNextTurn(state));
        Assert.Throws<GameRuleException>(() => engine.ValidateAction(state, "b", new Move("cell", 0), Now));
    }

    [Fact]
    public void SeriesAlternatesStarterAndCountsOnlyDecidedRounds()
    {
        var state = Play(Start(bestOf: 3), 0, 3, 1, 4, 2);
        var grid = State<GridState>(state);
        Assert.Equal([1, 0], grid.Scores);
        Assert.Equal(2, grid.Round);
        Assert.Equal(1, grid.Turn);
        Assert.Contains("\"symbols\":[\"O\",\"X\"]", Projection(engine, state, "a"));

        state = Play(state, 0, 1, 2, 4, 3, 5, 7, 6, 8);
        Assert.Equal([1, 0], State<GridState>(state).Scores);
        Assert.Null(engine.CalculateResult(state));
        Assert.Equal(0, engine.GetNextTurn(state));
    }

    [Fact]
    public void SeriesEndsWhenAMajorityIsReached()
    {
        var state = Play(Start(bestOf: 3), 0, 3, 1, 4, 2);
        state = Play(state, 3, 0, 4, 1, 8, 2);
        Assert.Equal(["a"], engine.CalculateResult(state)!.Winners);
        Assert.Equal([2, 0], engine.CalculateResult(state)!.Scores);
    }

    [Fact]
    public void TimeoutForfeitsTheRound()
    {
        var state = engine.HandleTimeout(Start(bestOf: 3), Later);
        Assert.Equal([0, 1], State<GridState>(state).Scores);
        Assert.Equal(1, engine.GetNextTurn(state));
        Assert.Throws<GameRuleException>(() => engine.HandleTimeout(state, Later));
    }

    [Fact]
    public void DisconnectedPlayerLosesTheMatch()
    {
        var state = engine.HandlePlayerDisconnected(Start(), "a", Now);
        Assert.Equal(["b"], engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void RejectsInvalidSettingsAndParticipants()
    {
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(Two, new MatchSettings(BestOf: 2), Now));
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(["a", "b", "c"], new MatchSettings(), Now));
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(["a", "a"], new MatchSettings(), Now));
    }
}
