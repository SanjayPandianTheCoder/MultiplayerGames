using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public class PenaltyShootoutTests
{
    const int TopLeft = 0;
    const int TopRight = 2;
    readonly PenaltyShootout engine = new();

    string Start(int attempts = 5, bool suddenDeath = true) =>
        engine.InitializeGame(Two, new MatchSettings(Seconds: 10, Attempts: attempts, SuddenDeath: suddenDeath), Now);

    /// <summary>Takes one kick. The shooter is always whoever's turn it is.</summary>
    string Kick(string state, int shot, int save)
    {
        int shooter = engine.GetNextTurn(state);
        state = engine.Act(state, Two[shooter], "zone", shot);
        return engine.Act(state, Two[1 - shooter], "zone", save);
    }

    static Kick Last(string state) => State<PitchState>(state).LastKick!;

    [Fact]
    public void DifferentZonesScoreAGoal()
    {
        var state = Kick(Start(), TopLeft, TopRight);
        Assert.True(Last(state).Goal);
        Assert.Equal([1, 0], State<PitchState>(state).Scores);
    }

    [Fact]
    public void MatchingZoneIsSaved()
    {
        var state = Kick(Start(), TopLeft, TopLeft);
        Assert.False(Last(state).Goal);
        Assert.Equal([0, 0], State<PitchState>(state).Scores);
    }

    /// <summary>No shooter choice = miss. No keeper choice = no save attempt. Neither = miss.</summary>
    [Theory]
    [InlineData(true, false, true)]
    [InlineData(false, true, false)]
    [InlineData(false, false, false)]
    public void TimeoutRules(bool shooterChose, bool keeperChose, bool goal)
    {
        var state = Start();
        if (shooterChose) state = engine.Act(state, "a", "zone", TopLeft);
        if (keeperChose) state = engine.Act(state, "b", "zone", TopRight);
        state = engine.HandleTimeout(state, Later);
        Assert.Equal(goal, Last(state).Goal);
        Assert.Equal(1, engine.GetNextTurn(state));
    }

    [Fact]
    public void ChoicesStayHiddenUntilBothLock()
    {
        var state = engine.Act(Start(), "a", "zone", TopRight);
        var keeperView = Projection(engine, state, "b");
        Assert.DoesNotContain("Choices", keeperView);
        Assert.DoesNotContain("\"shot\"", keeperView);
        Assert.Contains("\"opponentLocked\":true", keeperView);
        Assert.Null(State<PitchState>(state).LastKick);
        Assert.Throws<GameRuleException>(() => engine.Act(state, "a", "zone", TopLeft));
    }

    [Fact]
    public void RolesSwapAfterEveryKick()
    {
        var state = Start();
        Assert.Equal(0, engine.GetNextTurn(state));
        state = Kick(state, TopLeft, TopRight);
        Assert.Equal(1, engine.GetNextTurn(state));
        state = Kick(state, TopLeft, TopRight);
        Assert.Equal(0, engine.GetNextTurn(state));
    }

    [Fact]
    public void EndsEarlyWhenTheTrailerCannotEqualise()
    {
        var state = Start(attempts: 3);
        int kicks = 0;
        while (engine.CalculateResult(state) == null)
        {
            bool aShoots = engine.GetNextTurn(state) == 0;
            state = Kick(state, TopLeft, aShoots ? TopRight : TopLeft);
            kicks++;
        }
        Assert.Equal(4, kicks);
        Assert.Equal(["a"], engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void SuddenDeathGivesEqualAttempts()
    {
        var state = Start(attempts: 3);
        for (int i = 0; i < 6; i++) state = Kick(state, TopLeft, TopLeft);
        Assert.Null(engine.CalculateResult(state));
        Assert.Contains("\"suddenDeath\":true", Projection(engine, state, "a"));

        state = Kick(state, TopLeft, TopRight);
        Assert.Null(engine.CalculateResult(state));
        state = Kick(state, TopLeft, TopLeft);
        Assert.Equal(["a"], engine.CalculateResult(state)!.Winners);
        Assert.Equal([4, 4], State<PitchState>(state).Taken);
    }

    [Fact]
    public void TieWithoutSuddenDeathIsADraw()
    {
        var state = Start(attempts: 3, suddenDeath: false);
        for (int i = 0; i < 6; i++) state = Kick(state, TopLeft, TopLeft);
        Assert.Empty(engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void HistoryRecordsEveryResolvedKick()
    {
        var state = Kick(Kick(Start(), TopLeft, TopRight), TopLeft, TopLeft);
        var history = State<PitchState>(state).History;
        Assert.Equal(2, history.Count);
        Assert.Equal([true, false], history.Select(k => k.Goal));
    }

    [Fact]
    public void RejectsInvalidZonesAndSettings()
    {
        Assert.Throws<GameRuleException>(() => engine.Act(Start(), "a", "zone", 6));
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(Two, new MatchSettings(Seconds: 10, Attempts: 4), Now));
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(Two, new MatchSettings(Seconds: 20), Now));
    }
}
