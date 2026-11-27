using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public class BingoTests
{
    static readonly int[] Ordered = Enumerable.Range(1, 25).ToArray();
    static readonly int[] Reversed = Ordered.Reverse().ToArray();
    readonly Bingo engine = new();

    string Start(params string[] players) =>
        engine.InitializeGame(players.Length == 0 ? Two : players, new MatchSettings(), Now);

    string Confirmed(int[] boardA, int[] boardB)
    {
        var state = engine.Act(Start(), "a", "confirm", board: boardA);
        return engine.Act(state, "b", "confirm", board: boardB);
    }

    string Call(string state, int number) => engine.Act(state, Two[engine.GetNextTurn(state)], "call", number);

    /// <summary>Calls 1, 2, 3, ... until the engine reports a result.</summary>
    string CallUntilFinished(string state)
    {
        int number = 1;
        while (engine.CalculateResult(state) == null)
        {
            state = Call(state, number);
            number++;
        }
        return state;
    }

    [Fact]
    public void DealsValidDistinctBoardsAndStartsInSetup()
    {
        var bingo = State<BingoState>(Start("a", "b", "c", "d"));
        Assert.All(bingo.Boards, board => Assert.True(Bingo.IsValidBoard(board)));
        Assert.Equal(4, bingo.Boards.Select(b => string.Join(",", b)).Distinct().Count());
        Assert.Equal(Bingo.SetupPhase, bingo.Turn);
    }

    [Fact]
    public void RejectsBoardsWithDuplicatesOrMissingNumbers()
    {
        var state = Start();
        var duplicate = Ordered.ToArray();
        duplicate[24] = 1;
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "confirm", board: duplicate));
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "confirm", board: new int[25]));
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "confirm", board: Ordered[..24]));
    }

    [Fact]
    public void ConfirmedBoardIsLockedAndArrangementsMustBeUnique()
    {
        var state = engine.Act(Start(), "a", "confirm", board: Ordered);
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "shuffle"));
        Assert.Throws<GameRuleException>(() => engine.Act(state, "b", "confirm", board: Ordered));
    }

    [Fact]
    public void OpponentBoardsAreNeverProjected()
    {
        var state = Confirmed(Ordered, Reversed);
        var view = Projection(engine, state, "a");
        Assert.DoesNotContain("Boards", view);
        Assert.Contains("\"cells\":[1,2,3", view);
        Assert.DoesNotContain("\"cells\":[25,24", view);
    }

    [Fact]
    public void CallsMustBeUncalledNumbersOnYourTurn()
    {
        var state = Confirmed(Ordered, Reversed);
        int turn = engine.GetNextTurn(state);
        string current = Two[turn], other = Two[1 - turn];
        Assert.Throws<GameRuleException>(() => engine.Act(state, other, "call", 5));
        Assert.Throws<GameRuleException>(() => engine.Act(state, current, "call", 26));
        state = engine.Act(state, current, "call", 5);
        Assert.Equal(1 - turn, engine.GetNextTurn(state));
        Assert.Throws<GameRuleException>(() => engine.Act(state, other, "call", 5));
    }

    [Fact]
    public void DetectsRowsColumnsAndBothDiagonals()
    {
        Assert.Equal(12, Bingo.Lines(Ordered, Ordered));
        Assert.Single(Bingo.CompletedLines(Ordered, [1, 2, 3, 4, 5]));
        Assert.Single(Bingo.CompletedLines(Ordered, [1, 6, 11, 16, 21]));
        Assert.Single(Bingo.CompletedLines(Ordered, [1, 7, 13, 19, 25]));
        Assert.Single(Bingo.CompletedLines(Ordered, [5, 9, 13, 17, 21]));
        Assert.Empty(Bingo.CompletedLines(Ordered, [1, 2, 3, 4, 6]));
    }

    /// <summary>21–25 sit on a permutation that covers both diagonals, so every line needs one of them.</summary>
    static int[] SlowBoard()
    {
        int[] specialCells = [1, 8, 12, 15, 24];
        int low = 1, high = 21;
        return Enumerable.Range(0, 25).Select(i => specialCells.Contains(i) ? high++ : low++).ToArray();
    }

    [Fact]
    public void FirstToFiveLinesWins()
    {
        var state = Confirmed(Ordered, SlowBoard());
        state = CallUntilFinished(state);
        var result = engine.CalculateResult(state)!;
        Assert.Equal(["a"], result.Winners);
        Assert.True(result.Scores[0] >= Bingo.RequiredLines);
        Assert.True(result.Scores[1] < Bingo.RequiredLines);
    }

    [Fact]
    public void SimultaneousFinishersShareTheWin()
    {
        var state = Confirmed(Ordered, Reversed);
        state = CallUntilFinished(state);
        Assert.Equal(Two, engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void TurnsRotateThroughEveryPlayer()
    {
        string[] players = ["a", "b", "c"];
        var state = engine.HandleTimeout(Start(players), Later);
        int first = engine.GetNextTurn(state);
        for (int i = 1; i <= 3; i++)
        {
            int turn = engine.GetNextTurn(state);
            state = engine.ExecuteAction(state, players[turn], new Move("call", i), Later);
            Assert.Equal((first + i) % 3, engine.GetNextTurn(state));
        }
    }

    [Fact]
    public void SetupTimeoutLocksDealtBoardsAndTurnTimeoutCallsANumber()
    {
        var state = engine.HandleTimeout(Start(), Later);
        var bingo = State<BingoState>(state);
        Assert.All(bingo.Confirmed, Assert.True);
        Assert.True(bingo.Turn >= 0);

        state = engine.HandleTimeout(state, Later.AddMinutes(1));
        Assert.Single(State<BingoState>(state).Called);
        Assert.NotEqual(bingo.Turn, engine.GetNextTurn(state));
    }

    [Fact]
    public void RemainingPlayersContinueAfterADisconnect()
    {
        string[] players = ["a", "b", "c"];
        var state = engine.HandleTimeout(Start(players), Later);
        var leaving = players[engine.GetNextTurn(state)];
        state = engine.HandlePlayerDisconnected(state, leaving, Later);
        Assert.Null(engine.CalculateResult(state));
        Assert.NotEqual(leaving, players[engine.GetNextTurn(state)]);

        var second = players.First(p => p != leaving);
        state = engine.HandlePlayerDisconnected(state, second, Later);
        Assert.Equal(players.Except([leaving, second]), engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void RejectsMoreThanFourPlayers() =>
        Assert.Throws<GameRuleException>(() => Start("a", "b", "c", "d", "e"));
}
