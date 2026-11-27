using System.Text.Json;
using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class HangmanTests
{
    static readonly string[] Three = ["a", "b", "c"];
    static readonly MatchSettings Settings = new(Seconds: 20, Attempts: 5);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    readonly Hangman engine = new();

    [Fact]
    public void OnlyTheSetterSeesTheChoicesAndTheWordUntilTheReveal()
    {
        var choosing = Start(Three);
        Assert.Equal("choose", Board(choosing, "a").GetProperty("phase").GetString());
        Assert.Equal(3, Board(choosing, "a").GetProperty("choices").GetArrayLength());
        Assert.Empty(Board(choosing, "b").GetProperty("choices").EnumerateArray());
        Assert.Throws<GameRuleException>(() => engine.Act(choosing, "b", "choose", 0));

        var guessing = engine.Act(choosing, "a", "choose", 1);
        var word = State<HangmanState>(guessing).Word;
        Assert.Equal(word, Board(guessing, "a").GetProperty("word").GetString());
        Assert.Equal(JsonValueKind.Null, Board(guessing, "b").GetProperty("word").ValueKind);
        Assert.DoesNotContain(word, Projection(engine, guessing, "b"));
        Assert.Equal(word.Length, Board(guessing, "b").GetProperty("pattern").GetString()!.Length);
        Assert.Equal(1, engine.GetNextTurn(guessing));
    }

    [Fact]
    public void SpacesArePreRevealed()
    {
        var state = WithWord(Chosen(Three), "ICE CREAM");
        Assert.Equal("___ _____", Board(state, "b").GetProperty("pattern").GetString());
        state = Letter(state, "b", "e");
        Assert.Equal("__E __E__", Board(state, "c").GetProperty("pattern").GetString());
    }

    [Fact]
    public void LettersScorePerOccurrenceCostLivesAndRotateGuessers()
    {
        var state = WithWord(Chosen(Three), "PUZZLE");
        Assert.Throws<GameRuleException>(() => Letter(state, "a", "Z"));
        Assert.Throws<GameRuleException>(() => Letter(state, "c", "Z"));
        Assert.Throws<GameRuleException>(() => Letter(state, "b", "ZZ"));
        Assert.Throws<GameRuleException>(() => Letter(state, "b", "7"));

        state = Letter(state, "b", "z");
        Assert.Equal(20, engine.Read(state).Scores[1]);
        Assert.Equal(2, engine.GetNextTurn(state));
        Assert.Throws<GameRuleException>(() => Letter(state, "c", "Z"));

        state = Letter(state, "c", "q");
        var hangman = State<HangmanState>(state);
        Assert.Equal("Q", hangman.Wrong);
        Assert.Equal(4, hangman.LivesLeft);
        Assert.Equal(1, hangman.Turn);
    }

    [Fact]
    public void RevealingEveryLetterEndsTheWord()
    {
        var state = WithWord(Chosen(Three), "ZIGZAG");
        state = Letter(Letter(Letter(Letter(state, "b", "Z"), "c", "I"), "b", "G"), "c", "A");
        Assert.Equal("reveal", Board(state, "b").GetProperty("phase").GetString());
        Assert.Equal("solved", Board(state, "b").GetProperty("ending").GetString());
        Assert.Equal("ZIGZAG", Board(state, "b").GetProperty("word").GetString());
        Assert.Equal([0, 40, 20], engine.Read(state).Scores);
    }

    [Fact]
    public void SolvingScoresABonusForHiddenLetters()
    {
        var state = Letter(WithWord(Chosen(Three), "PUZZLE"), "b", "Z");
        state = Solve(state, "c", " puzzle ");
        Assert.Equal(90, engine.Read(state).Scores[2]);
        Assert.Equal("reveal", Board(state, "b").GetProperty("phase").GetString());
        Assert.Equal("PUZZLE", Board(state, "b").GetProperty("word").GetString());
    }

    [Fact]
    public void AWrongSolveCostsALifeAndCannotBeRetried()
    {
        var state = Solve(WithWord(Chosen(Three), "PUZZLE"), "b", "PICKLE");
        Assert.Equal(4, State<HangmanState>(state).LivesLeft);
        Assert.False(Board(state, "b").GetProperty("canSolve").GetBoolean());
        Assert.True(Board(state, "c").GetProperty("canSolve").GetBoolean());

        state = Letter(state, "c", "X");
        Assert.Throws<GameRuleException>(() => Solve(state, "b", "PUZZLE"));
        Assert.Throws<GameRuleException>(() => Solve(Letter(state, "b", "X"), "c", "PUZ-ZLE"));
    }

    [Fact]
    public void LosingEveryLifeRewardsTheSetter()
    {
        var state = WithWord(Chosen(Two), "PUZZLE");
        foreach (var letter in new[] { "A", "B", "C", "D" }) state = Letter(state, "b", letter);
        Assert.Equal("guess", Board(state, "b").GetProperty("phase").GetString());
        state = Letter(state, "b", "F");
        Assert.Equal("failed", Board(state, "a").GetProperty("ending").GetString());
        Assert.Equal([40, 0], engine.Read(state).Scores);
    }

    [Fact]
    public void EachGuessRestartsTheTimerEvenForTheOnlyGuesser()
    {
        var state = WithWord(Chosen(Two), "PUZZLE");
        var later = Now.AddSeconds(15);
        state = engine.ExecuteAction(state, "b", new("letter", Text: "Z"), later);
        Assert.Equal(1, engine.GetNextTurn(state));
        Assert.Equal(later.AddSeconds(20), engine.Read(state).Deadline);
    }

    [Fact]
    public void TimeoutsPassTheTurnAndEveryThirdInARowCostsALife()
    {
        var state = WithWord(Chosen(Two), "PUZZLE");
        state = Expire(Expire(state));
        Assert.Equal(5, State<HangmanState>(state).LivesLeft);
        state = Expire(state);
        Assert.Equal(4, State<HangmanState>(state).LivesLeft);
        Assert.Equal(1, engine.GetNextTurn(state));
        Assert.Equal("timeout", Board(state, "a").GetProperty("log")[0].GetProperty("kind").GetString());

        // A real guess resets the streak.
        state = Expire(Expire(Letter(Expire(Expire(state)), "b", "Z")));
        Assert.Equal(4, State<HangmanState>(state).LivesLeft);
    }

    [Fact]
    public void SettersRotateAndGuessersSkipTheSetter()
    {
        var state = ToNextTurn(Start(Three));
        Assert.Equal(2, engine.Read(state).Round);
        Assert.Equal(1, Board(state, "a").GetProperty("setter").GetInt32());
        state = Expire(state);
        Assert.Equal(2, engine.GetNextTurn(state));
        state = Letter(WithWord(state, "PUZZLE"), "c", "Q");
        Assert.Equal(0, engine.GetNextTurn(state));
        state = Letter(state, "a", "X");
        Assert.Equal(2, engine.GetNextTurn(state));
    }

    [Fact]
    public void TheHighestScoreAfterTheLastCycleWins()
    {
        var state = Solve(WithWord(Chosen(Two), "PUZZLE"), "b", "PUZZLE");
        state = ToNextTurn(state);
        Assert.Null(engine.CalculateResult(state));
        state = ToNextTurn(state);
        Assert.Equal(["b"], engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void ASetterWhoLeavesSkipsTheWordAndALoneGuesserWins()
    {
        var state = WithWord(Chosen(Three), "PUZZLE");
        var skipped = engine.HandlePlayerDisconnected(state, "a", Now);
        Assert.Equal("skipped", Board(skipped, "b").GetProperty("ending").GetString());
        Assert.Equal("PUZZLE", Board(skipped, "b").GetProperty("word").GetString());

        var guesserLeft = engine.HandlePlayerDisconnected(state, "b", Now);
        Assert.Equal(2, engine.GetNextTurn(guesserLeft));

        var alone = engine.HandlePlayerDisconnected(WithWord(Chosen(Two), "PUZZLE"), "a", Now);
        Assert.Equal(["b"], engine.CalculateResult(alone)!.Winners);
    }

    [Fact]
    public void WordListIsCleanAndDistinct()
    {
        Assert.Equal(Hangman.Words.Length, Hangman.Words.Distinct().Count());
        Assert.All(Hangman.Words, word =>
        {
            Assert.InRange(word.Replace(" ", "").Length, 4, 13);
            Assert.All(word, c => Assert.True(c == ' ' || c is >= 'A' and <= 'Z', word));
        });
    }

    [Fact]
    public void RejectsInvalidSettings()
    {
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(Two, Settings with { Attempts = 3 }, Now));
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(Two, Settings with { Seconds = 10 }, Now));
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(Two, Settings with { BestOf = 4 }, Now));
        Assert.Throws<GameRuleException>(() => engine.InitializeGame(["a", "b", "c", "d", "e", "f", "g"], Settings, Now));
    }

    string Start(string[] players) => engine.InitializeGame(players, Settings, Now);
    string Chosen(string[] players) => engine.Act(Start(players), "a", "choose", 0);
    string Expire(string state) => engine.HandleTimeout(state, engine.Read(state).Deadline);
    string Letter(string state, string player, string letter) => engine.ExecuteAction(state, player, new("letter", Text: letter), Now);
    string Solve(string state, string player, string text) => engine.ExecuteAction(state, player, new("solve", Text: text), Now);

    /// <summary>Expires phases until the next word's choosing phase (or the end of the match).</summary>
    string ToNextTurn(string state)
    {
        int round = engine.Read(state).Round;
        while (engine.CalculateResult(state) == null && engine.Read(state).Round == round) state = Expire(state);
        return state;
    }

    static string WithWord(string state, string word)
    {
        var hangman = State<HangmanState>(state);
        hangman.Word = word;
        return JsonSerializer.Serialize(hangman);
    }

    JsonElement Board(string state, string player) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, player), Json).GetProperty("board");
}
