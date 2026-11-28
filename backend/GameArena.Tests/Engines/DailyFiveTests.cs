using System.Text.Json;
using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class DailyFiveTests
{
    static readonly string[] Three = ["a", "b", "c"];
    static readonly MatchSettings Race = new(Seconds: 180);
    static readonly MatchSettings Duel = new(Seconds: 180) { WordDuel = true };
    static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    readonly DailyFive engine = new();

    string Place(string state, string seat, string word) => Act(state, seat, "set-word", word);
    string Guess(string state, string seat, string word) => Act(state, seat, "guess", word);
    string Act(string state, string seat, string kind, string word) =>
        engine.ExecuteAction(state, seat, new Move(kind, Text: word), Now);

    string SetUpDuel() => Place(Place(engine.InitializeGame(Two, Duel, Now), "a", "APPLE"), "b", "CRANE");

    string SetUpRace()
    {
        var state = State<DailyFiveState>(engine.InitializeGame(Three, Race, Now));
        state.Secrets[0] = "APPLE";
        return JsonSerializer.Serialize(state);
    }

    JsonElement Board(string state, string viewer) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, viewer), Web).GetProperty("board");

    [Fact]
    public void RepeatedLettersUseOnlyUnmatchedCopiesInTheAnswer()
    {
        var result = FiveLetterWords.Score("ALLEY", "APPLE");
        Assert.Equal(["correct", "present", "absent", "present", "absent"], result.Marks);
        Assert.Contains("APPLE", FiveLetterWords.Answers);
        Assert.Equal("ABACK", FiveLetterWords.ValidWord("  aback "));
        Assert.Null(FiveLetterWords.ValidWord("QQQQQ"));
    }

    [Fact]
    public void RaceFirstSolveWinsAndOnlyCountsAreVisibleBeforeItEnds()
    {
        var state = Guess(SetUpRace(), "a", "CRANE");
        Assert.Throws<GameRuleException>(() => Guess(state, "b", "XXXXX"));
        var other = Board(state, "b");
        Assert.Equal(1, other.GetProperty("players")[0].GetProperty("count").GetInt32());
        Assert.DoesNotContain("CRANE", other.GetRawText());
        Assert.DoesNotContain("APPLE", other.GetRawText());

        state = Guess(state, "b", "APPLE");
        Assert.Equal("b", Assert.Single(engine.CalculateResult(state)!.Winners));
        Assert.Equal("APPLE", Board(state, "a").GetProperty("answer").GetString());
    }

    [Fact]
    public void DuelExchangesSecretsPrivatelyAndFewestGuessesWins()
    {
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(Three, Duel, Now));
        var state = engine.InitializeGame(Two, Duel, Now);
        Assert.Equal(60, (engine.Read(state).Deadline - Now).TotalSeconds);
        state = Place(state, "a", "APPLE");
        Assert.DoesNotContain("APPLE", Board(state, "b").GetRawText());
        Assert.Throws<GameRuleException>(() => Place(state, "a", "GRAPE"));
        Assert.Throws<GameRuleException>(() => Guess(state, "b", "APPLE"));
        state = Place(state, "b", "CRANE");
        Assert.Equal(180, (engine.Read(state).Deadline - Now).TotalSeconds);
        Assert.DoesNotContain("CRANE", Board(state, "a").GetRawText());
        Assert.DoesNotContain("APPLE", Board(state, "b").GetRawText());

        state = Guess(Guess(state, "a", "SLATE"), "a", "CRANE");
        Assert.Null(engine.CalculateResult(state));
        state = Guess(state, "b", "APPLE");
        Assert.Equal("b", Assert.Single(engine.CalculateResult(state)!.Winners));
        Assert.Equal("CRANE", Board(state, "a").GetProperty("answer").GetString());
        Assert.Equal("APPLE", Board(state, "b").GetProperty("answer").GetString());
    }

    [Fact]
    public void DuelEqualAttemptsGoToTheEarlierSolve()
    {
        var state = Guess(Guess(SetUpDuel(), "b", "APPLE"), "a", "CRANE");
        Assert.Equal("b", Assert.Single(engine.CalculateResult(state)!.Winners));
    }

    [Fact]
    public void SixAttemptsAreEnforcedAndAnUnsolvedRoundIsADraw()
    {
        var state = SetUpDuel();
        string[] misses = ["ABOUT", "ALARM", "ATLAS", "LIGHT", "RIGHT", "SHINE"];
        foreach (var word in misses) state = Guess(state, "a", word);
        Assert.Throws<GameRuleException>(() => Guess(state, "a", "CRANE"));
        foreach (var word in misses) state = Guess(state, "b", word);
        Assert.Empty(engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void SetupTimeoutAwardsTheOnlyPlayerWhoLockedAWord()
    {
        var state = Place(engine.InitializeGame(Two, Duel, Now), "a", "APPLE");
        state = engine.HandleTimeout(state, engine.Read(state).Deadline);
        Assert.Equal("a", Assert.Single(engine.CalculateResult(state)!.Winners));
    }

    [Fact]
    public void GuessingTimeoutAwardsTheOnlySolverOrDrawsWhenNobodySolves()
    {
        var state = Guess(SetUpDuel(), "a", "CRANE");
        state = engine.HandleTimeout(state, engine.Read(state).Deadline);
        Assert.Equal("a", Assert.Single(engine.CalculateResult(state)!.Winners));

        state = SetUpRace();
        state = engine.HandleTimeout(state, engine.Read(state).Deadline);
        Assert.Empty(engine.CalculateResult(state)!.Winners);
    }
}
