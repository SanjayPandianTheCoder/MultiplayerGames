using System.Text.Json;
using GameArena.Games;
using GameArena.Games.Bots;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class LastWordTests
{
    static readonly string[] Three = ["a", "b", "c"];
    static readonly string[] Four = ["a", "b", "c", "d"];
    static readonly MatchSettings Settings = new(Seconds: 20);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    readonly LastWord engine = new();

    string Start(string[] players) => engine.InitializeGame(players, Settings, Now);

    /// <summary>Jumps straight to the finding phase with the given letters, one per seat.</summary>
    string Finding(string[] players, params string[] letters)
    {
        var state = State<LastWordState>(Start(players));
        state.Picks = letters;
        state.Turn = LastWord.Finding;
        return JsonSerializer.Serialize(state);
    }

    string Pick(string state, string player, string letter) => engine.ExecuteAction(state, player, new Move("letter", Text: letter), Now);
    string Word(string state, string player, string word) => engine.ExecuteAction(state, player, new Move("word", Text: word), Now);

    JsonElement Board(string state, string player) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, player), Json).GetProperty("board");

    string Expire(string state) => engine.HandleTimeout(state, engine.Read(state).Deadline);

    static int[] Lives(string state) => State<LastWordState>(state).Lives;

    // ---- Dictionary ------------------------------------------------------------------------------------------

    [Fact]
    public void TheDictionaryIsLargeAndChecksLettersWithRepeats()
    {
        Assert.True(WordList.All.Count > 150_000);
        Assert.True(WordList.Common.Count > 10_000);
        Assert.True(WordList.IsWord("star"));
        Assert.False(WordList.IsWord("strx"));
        Assert.True(WordList.HasLetters("star", ["r", "a", "t"]));
        Assert.True(WordList.HasLetters("letter", ["t", "t", "e"]));
        Assert.False(WordList.HasLetters("tea", ["t", "t"]));
        Assert.Equal('e', WordList.ByFrequency[0]);
    }

    [Fact]
    public void UnfairLetterSetsAreRepairedByReplacingTheRarestLetter()
    {
        var fair = new[] { "r", "a", "t", "s" };
        Assert.Empty(WordList.MakeFair(fair, _ => 0));
        Assert.Equal(["r", "a", "t", "s"], fair);

        var awful = new[] { "q", "x", "z", "j" };
        var swaps = WordList.MakeFair(awful, _ => 0);
        Assert.NotEmpty(swaps);
        Assert.True(WordList.IsFair(awful));
        Assert.All(swaps, swap => Assert.NotEqual(swap.From, swap.To));
    }

    // ---- Picking ---------------------------------------------------------------------------------------------

    [Fact]
    public void LettersStayHiddenUntilEveryoneHasPicked()
    {
        var state = Start(Three);
        Assert.Equal(LastWord.Picking, engine.GetNextTurn(state));
        Assert.Throws<GameRuleException>(() => Pick(state, "a", "ab"));
        Assert.Throws<GameRuleException>(() => Pick(state, "a", "7"));
        Assert.Throws<GameRuleException>(() => Word(state, "a", "star"));

        state = Pick(state, "a", "Q");
        Assert.Throws<GameRuleException>(() => Pick(state, "a", "r"));
        Assert.Equal("q", Board(state, "a").GetProperty("myLetter").GetString());
        Assert.Equal(JsonValueKind.Null, Board(state, "b").GetProperty("myLetter").ValueKind);
        Assert.Empty(Board(state, "b").GetProperty("letters").EnumerateArray());
        Assert.Equal([true, false, false], Board(state, "b").GetProperty("picked").EnumerateArray().Select(x => x.GetBoolean()));

        state = Pick(Pick(state, "b", "a"), "c", "t");
        Assert.Equal(LastWord.Finding, engine.GetNextTurn(state));
        var letters = Board(state, "b").GetProperty("letters").EnumerateArray().Select(x => x.GetString()).ToArray();
        Assert.Equal(3, letters.Length);
        Assert.True(WordList.IsFair(letters!));
    }

    [Fact]
    public void PlayersWhoDontPickGetALetterWhenTimeRunsOut()
    {
        var picked = Pick(Start(Three), "a", "r");
        var pickingEnds = engine.Read(picked).Deadline;
        var s = State<LastWordState>(Expire(picked));
        Assert.Equal(LastWord.Finding, s.Turn);
        Assert.Equal("r", s.Picks[0]);
        Assert.All(s.Picks, pick => Assert.Equal(1, pick.Length));
        Assert.Equal(pickingEnds.AddSeconds(Settings.Seconds), s.Deadline);
    }

    // ---- Finding ---------------------------------------------------------------------------------------------

    [Fact]
    public void OnlyRealUnusedWordsWithEveryLetterCount()
    {
        var state = Finding(Three, "r", "a", "t");
        Assert.Throws<GameRuleException>(() => Word(state, "a", "rag"));      // no T
        Assert.Throws<GameRuleException>(() => Word(state, "a", "trax"));     // not a word
        Assert.Throws<GameRuleException>(() => Word(state, "a", "two words"));
        Assert.Throws<GameRuleException>(() => Word(state, "a", "at"));       // too short and missing R
        Assert.Throws<GameRuleException>(() => Pick(state, "a", "e"));

        state = Word(state, "a", " STAR ");
        Assert.Throws<GameRuleException>(() => Word(state, "a", "rat"));      // one word per round
        Assert.Equal("star", Board(state, "a").GetProperty("myWord").GetString());
        Assert.DoesNotContain("\"star\"", Projection(engine, state, "b"));
        Assert.Equal([true, false, false], Board(state, "c").GetProperty("answered").EnumerateArray().Select(x => x.GetBoolean()));

        // Finding the same word as a rival in the same round is fine: rejecting it would reveal their word.
        state = Word(state, "b", "star");
        Assert.Equal([3, 3, 2], Lives(state));
        Assert.Equal(["star"], State<LastWordState>(state).Used);
    }

    [Fact]
    public void TheLastPlayerWithoutAWordLosesALife()
    {
        // Four players: three find words, so the fourth loses a life straight away.
        var state = Finding(Four, "r", "a", "t", "s");
        state = Word(Word(state, "a", "star"), "b", "arts");
        Assert.Equal(LastWord.Finding, engine.GetNextTurn(state));
        state = Word(state, "c", "rats");

        Assert.Equal(LastWord.Revealing, engine.GetNextTurn(state));
        Assert.Equal([3, 3, 3, 2], Lives(state));
        Assert.Equal([3, 3, 3, 2], engine.Read(state).Scores);
        var reveal = Board(state, "d");
        Assert.Equal([false, false, false, true], reveal.GetProperty("lostLife").EnumerateArray().Select(x => x.GetBoolean()));
        Assert.Equal("arts", reveal.GetProperty("words")[1].GetString());
        Assert.NotEmpty(reveal.GetProperty("examples").EnumerateArray());
    }

    [Fact]
    public void WithTwoPlayersTheFirstWordDecidesTheRound()
    {
        var state = Word(Finding(Two, "o", "n"), "b", "noon");
        Assert.Equal(LastWord.Revealing, engine.GetNextTurn(state));
        Assert.Equal([2, 3], Lives(state));
    }

    [Fact]
    public void WhenTimeRunsOutEveryoneWithoutAWordLosesALife()
    {
        // Four players and nobody finds anything: all four lose a life.
        var nobody = Expire(Finding(Four, "r", "a", "t", "s"));
        Assert.Equal([2, 2, 2, 2], Lives(nobody));

        var one = Expire(Word(Finding(Four, "r", "a", "t", "s"), "c", "stare"));
        Assert.Equal([2, 2, 3, 2], Lives(one));
    }

    [Fact]
    public void RoundsContinueWordsCannotBeReusedAndTheOutPlayerSitsOut()
    {
        var state = Finding(Three, "r", "a", "t");
        var s = State<LastWordState>(state);
        s.Lives = [3, 3, 1];
        state = JsonSerializer.Serialize(s);

        state = Word(Word(state, "a", "star"), "b", "rate");     // c is last: loses their final life
        Assert.Equal([3, 3, 0], Lives(state));
        state = Expire(state);                                   // next round
        Assert.Equal(2, engine.Read(state).Round);
        Assert.Equal(LastWord.Picking, engine.GetNextTurn(state));
        Assert.Throws<GameRuleException>(() => Pick(state, "c", "e"));
        Assert.False(Board(state, "a").GetProperty("alive")[2].GetBoolean());

        state = Pick(Pick(state, "a", "r"), "b", "t");           // only the alive players need to pick
        Assert.Equal(LastWord.Finding, engine.GetNextTurn(state));
        s = State<LastWordState>(state);
        s.Picks = ["r", "t", ""];
        state = JsonSerializer.Serialize(s);
        Assert.Throws<GameRuleException>(() => Word(state, "a", "star"));   // used in round 1
        state = Word(state, "a", "tree");
        Assert.Equal([3, 2, 0], Lives(state));
    }

    [Fact]
    public void TheLastPlayerStandingWins()
    {
        var state = Finding(Two, "o", "n");
        var s = State<LastWordState>(state);
        s.Lives = [1, 2];
        state = Expire(Word(JsonSerializer.Serialize(s), "b", "none"));
        Assert.Equal(GameStatus.Completed, engine.CheckGameStatus(state));
        Assert.Equal(["b"], engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void PlayersWhoLoseTheirLastLivesTogetherShareTheWin()
    {
        var state = Finding(Three, "r", "a", "t");
        var s = State<LastWordState>(state);
        s.Lives = [0, 1, 1];
        state = Expire(Expire(JsonSerializer.Serialize(s)));
        Assert.Equal(["b", "c"], engine.CalculateResult(state)!.Winners);
    }

    [Fact]
    public void LeavingIsHandled()
    {
        var duel = engine.HandlePlayerDisconnected(Start(Two), "a", Now);
        Assert.Equal(["b"], engine.CalculateResult(duel)!.Winners);

        // c leaves while a has a word and b doesn't: b is now the last one without a word.
        var trio = Word(Finding(Three, "r", "a", "t"), "a", "star");
        trio = engine.HandlePlayerDisconnected(trio, "c", Now);
        Assert.Equal(LastWord.Revealing, engine.GetNextTurn(trio));
        Assert.Equal(2, Lives(trio)[1]);

        var picking = Pick(Pick(Start(Three), "a", "r"), "b", "e");
        picking = engine.HandlePlayerDisconnected(picking, "c", Now);
        Assert.Equal(LastWord.Finding, engine.GetNextTurn(picking));
    }

    [Fact]
    public void SettingsAreValidated()
    {
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(5, Settings));
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(2, new MatchSettings(Seconds: 25)));
        engine.ValidateSettings(4, new MatchSettings(Seconds: 30));
    }

    [Fact]
    public void BotIgnoresHiddenLettersAndFindsValidWords()
    {
        var bot = new LastWordBot();
        string Decide(string rivalPick)
        {
            var state = State<LastWordState>(Start(Two));
            state.Picks = ["", rivalPick];
            for (int seed = 0; seed < 100; seed++)
            {
                var move = bot.Decide(JsonSerializer.Serialize(state), "a", BotLevel.Hard, new Random(seed));
                if (move != null) return seed + ":" + move.Text;
            }
            throw new InvalidOperationException("The bot never picked.");
        }
        Assert.Equal(Decide(""), Decide("q"));

        var finding = Finding(Two, "r", "t");
        var random = new Random(3);
        Move? word = null;
        while (word == null) word = bot.Decide(finding, "a", BotLevel.Easy, random);
        Assert.Equal(LastWord.Revealing, engine.GetNextTurn(engine.ExecuteAction(finding, "a", word, Now)));
    }
}
