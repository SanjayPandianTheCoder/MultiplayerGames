using System.Text.Json;
using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class DropFourTests
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    readonly DropFour engine = new();

    string Start(int bestOf = 1) => engine.InitializeGame(Two, new MatchSettings(BestOf: bestOf), Now);

    /// <summary>Drops into the given columns, alternating players starting with whoever's turn it is.</summary>
    string Play(string state, params int[] columns)
    {
        foreach (var column in columns) state = engine.Act(state, Two[engine.GetNextTurn(state)], "drop", column);
        return state;
    }

    [Fact]
    public void DiscsFallToTheLowestFreeRow()
    {
        var state = Play(Start(), 3, 3);
        var drop = State<DropState>(state);
        Assert.Equal(1, drop.Cells[5 * 7 + 3]);
        Assert.Equal(2, drop.Cells[4 * 7 + 3]);
        Assert.Equal(4 * 7 + 3, drop.LastCell);
        Assert.Equal(0, drop.Turn);
    }

    [Fact]
    public void RejectsWrongTurnMissingAndFullColumns()
    {
        var state = Start();
        Assert.Throws<GameRuleException>(() => engine.Act(state, "b", "drop", 0));
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "drop", -1));
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "drop", 7));
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "cell", 0));

        var full = Play(state, 0, 0, 0, 0, 0, 0);
        Assert.Equal([true, false, false, false, false, false, false],
            Board(full, "a").GetProperty("columnsFull").Deserialize<bool[]>()!);
        Assert.Throws<GameRuleException>(() => engine.Act(full, "a", "drop", 0));
    }

    [Theory]
    [InlineData(new[] { 0, 0, 1, 1, 2, 2, 3 }, new[] { 35, 36, 37, 38 })]
    [InlineData(new[] { 0, 1, 0, 1, 0, 1, 0 }, new[] { 14, 21, 28, 35 })]
    [InlineData(new[] { 0, 1, 1, 2, 3, 2, 2, 3, 6, 3, 3 }, new[] { 17, 23, 29, 35 })]
    [InlineData(new[] { 6, 5, 5, 4, 3, 4, 4, 3, 0, 3, 3 }, new[] { 17, 25, 33, 41 })]
    public void FourInALineWinsAndIsHighlighted(int[] columns, int[] line)
    {
        var state = Play(Start(), columns);
        Assert.Equal(["a"], engine.CalculateResult(state)!.Winners);
        Assert.Equal(line, State<DropState>(state).Line);
    }

    [Fact]
    public void FullGridWithoutALineIsADraw()
    {
        // Rows alternate in pairs, so no four match in any direction. The top-left cell is left for seat 0.
        string[] rows = ["1212121", "1212121", "2121212", "2121212", "1212121", "1212121"];
        var drop = State<DropState>(Start());
        drop.Cells = rows.SelectMany(row => row.Select(c => c - '0')).ToArray();
        drop.Cells[0] = 0;
        var state = Play(JsonSerializer.Serialize(drop), 0);
        Assert.Empty(engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void SeriesAlternatesStartersAndResetsTheGrid()
    {
        var state = Play(Start(bestOf: 3), 0, 1, 0, 1, 0, 1, 0);
        var drop = State<DropState>(state);
        Assert.Null(engine.CalculateResult(state));
        Assert.Equal([1, 0], drop.Scores);
        Assert.Equal(2, drop.Round);
        Assert.Equal(1, drop.Turn);
        Assert.All(drop.Cells, c => Assert.Equal(0, c));
        Assert.Equal(-1, drop.LastCell);
        Assert.Empty(drop.Line);

        state = Play(state, 6, 0, 6, 0, 6, 0, 6);
        drop = State<DropState>(state);
        Assert.Equal([1, 1], drop.Scores);
        Assert.Equal(3, drop.Round);
        Assert.Equal(0, drop.Turn);
    }

    [Fact]
    public void SeriesEndsWhenAMajorityIsReached()
    {
        var state = Play(Start(bestOf: 3), 0, 1, 0, 1, 0, 1, 0);
        state = Play(state, 6, 0, 5, 0, 4, 0, 2, 0);
        Assert.Equal(["a"], engine.CalculateResult(state)!.Winners);
        Assert.Equal([2, 0], engine.CalculateResult(state)!.Scores);
    }

    [Fact]
    public void TimeoutForfeitsTheRound()
    {
        var state = engine.HandleTimeout(Start(bestOf: 3), Later);
        Assert.Equal([0, 1], State<DropState>(state).Scores);
        Assert.Equal(1, engine.GetNextTurn(state));
    }

    [Fact]
    public void OnlyDropsCanBeStreamedLive()
    {
        Assert.True(engine.IsPreviewable(new("drop", 3)));
        Assert.False(engine.IsPreviewable(new("cell", 3)));
        // A preview is validated like the real move, so aiming out of turn is rejected.
        Assert.Throws<GameRuleException>(() => engine.ValidateAction(Start(), "b", new("drop", 3), Now));
    }

    [Fact]
    public void RejectsInvalidSettingsAndParticipants()
    {
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(Two, new MatchSettings(BestOf: 2), Now));
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(Two, new MatchSettings(Seconds: 7), Now));
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(["a", "b", "c"], new MatchSettings(), Now));
    }

    JsonElement Board(string state, string player) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, player), Json).GetProperty("board");
}
