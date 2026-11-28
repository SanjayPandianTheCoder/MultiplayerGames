using System.Text.Json;
using GameArena.API.Services;
using GameArena.Games;
using GameArena.Games.Bots;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class RareOrbitTests
{
    static readonly string[] Three = ["a", "b", "c"];
    static readonly MatchSettings Settings = new(Seconds: 25, BestOf: 5);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    static readonly string[] Fixed = ["planets", "zodiac", "moonwalkers", "oceans", "chess-pieces"];
    readonly RareOrbit engine = new();

    static OrbitPrompt Planets => PromptBank.Get("planets");

    string Start(string[] players, MatchSettings? settings = null)
    {
        var state = State<RareOrbitState>(engine.InitializeGame(players, settings ?? Settings, Now));
        state.Prompts = Fixed[..state.Prompts.Length];
        return JsonSerializer.Serialize(state);
    }

    string Answer(string state, string player, string text) =>
        engine.ExecuteAction(state, player, new Move("answer", Text: text), Now);

    JsonElement Board(string state, string player) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, player), Json).GetProperty("board");

    string Expire(string state) => engine.HandleTimeout(state, engine.Read(state).Deadline);

    static int Points(string prompt, string answer)
    {
        var p = PromptBank.Get(prompt);
        return Rarity.For(p.Answers[PromptBank.Match(p, answer)].Prior).Points;
    }

    // ---- Prompt data ----------------------------------------------------------------------------------------

    [Fact]
    public void TheBankHasPlentyOfWellFormedPrompts()
    {
        var prompts = PromptBank.Prompts;
        Assert.True(prompts.Count >= 150, $"Only {prompts.Count} prompts.");
        Assert.True(prompts.Sum(p => p.Answers.Length) >= 15000, "Expected a large answer bank.");
        Assert.Equal(prompts.Count, prompts.Select(p => p.Id).Distinct().Count());
        Assert.Contains(prompts, p => p.Category == PromptBank.SpaceCategory);
        Assert.All(prompts, prompt =>
        {
            Assert.False(string.IsNullOrWhiteSpace(prompt.Text));
            Assert.InRange(prompt.Answers.Length, 4, 600);
            Assert.InRange(prompt.Answers.Sum(a => a.Prior), 0.99, 1.01);
            for (int i = 1; i < prompt.Answers.Length; i++) Assert.True(prompt.Answers[i].Prior <= prompt.Answers[i - 1].Prior);
            Assert.Equal(prompt.Answers.Length, prompt.Answers.Select(a => PromptBank.Normalize(a.Name)).Distinct().Count());
        });
    }

    [Fact]
    public void EveryAnswerAndAliasMatchesItself()
    {
        foreach (var prompt in PromptBank.Prompts)
        {
            for (int i = 0; i < prompt.Answers.Length; i++)
            {
                var answer = prompt.Answers[i];
                Assert.True(PromptBank.Match(prompt, answer.Name) == i, $"{prompt.Id}: “{answer.Name}” doesn't match itself");
                foreach (var alias in answer.Aliases)
                {
                    Assert.True(PromptBank.Match(prompt, alias) == i, $"{prompt.Id}: alias “{alias}” of “{answer.Name}” doesn't match it");
                }
            }
        }
    }

    [Fact]
    public void LargeSetsHaveALongTailWorthRealPoints()
    {
        // Smaller sets top out lower (an 8-planet prompt can't be very rare); big ones always reach Lone Star.
        foreach (var prompt in PromptBank.Prompts.Where(p => p.Answers.Length >= 60))
        {
            var tiers = prompt.Answers.Select(a => Rarity.For(a.Prior).Points).ToArray();
            Assert.Contains(100, tiers);
            Assert.True(tiers[0] <= 40, $"{prompt.Id}: the most common answer should be cheap");
        }
    }

    [Theory]
    [InlineData("  The Pacific Ocean ", "pacific ocean")]
    [InlineData("Côte d'Ivoire", "cote d ivoire")]
    [InlineData("Rock & Roll", "rock and roll")]
    [InlineData("X-ray", "x ray")]
    [InlineData("", "")]
    public void NormalizationMatchesTheBuilder(string text, string expected) => Assert.Equal(expected, PromptBank.Normalize(text));

    [Theory]
    [InlineData("planets", "JUPITER", "Jupiter")]
    [InlineData("planets", "Jupitr", "Jupiter")]          // one typo
    [InlineData("planets", "the earth", "Earth")]
    [InlineData("moonwalkers", "armstrong", "Neil Armstrong")]
    [InlineData("moonwalkers", "Edwin Aldrin", "Buzz Aldrin")]
    [InlineData("nato-alphabet", "xray", "X-ray")]
    [InlineData("oceans", "Antarctic Ocean", "Southern")]
    [InlineData("isro-missions", "Chandrayaan 3", "Chandrayaan-3")]
    public void AnswersAreRecognisedGenerously(string prompt, string text, string expected)
    {
        var p = PromptBank.Get(prompt);
        Assert.Equal(expected, p.Answers[PromptBank.Match(p, text)].Name);
    }

    [Theory]
    [InlineData("planets", "Pluto")]
    [InlineData("planets", "Sun")]
    [InlineData("planets", "")]
    [InlineData("planets", "Mrs")]          // too short for typo tolerance
    [InlineData("zodiac", "Ophiuchus")]
    public void WrongAnswersDontMatch(string prompt, string text) => Assert.Equal(-1, PromptBank.Match(PromptBank.Get(prompt), text));

    // ---- Rarity and daily selection -------------------------------------------------------------------------

    [Theory]
    [InlineData(0.4, 10)]
    [InlineData(0.25, 10)]
    [InlineData(0.2, 25)]
    [InlineData(0.05, 40)]
    [InlineData(0.02, 60)]
    [InlineData(0.006, 80)]
    [InlineData(0.004, 100)]
    [InlineData(0, 100)]
    public void SharesMapToTiers(double share, int points) => Assert.Equal(points, Rarity.For(share).Points);

    [Fact]
    public void LiveCountsTakeOverFromThePrior()
    {
        Assert.Equal(0.3, Rarity.Blend(0.3, 0, 0), 6);
        Assert.Equal(0.3 * 200 / 1200, Rarity.Blend(0.3, 0, 1000), 6);
        Assert.True(Rarity.Blend(0.001, 900, 1000) > 0.7);

        var prompt = Planets;
        int saturn = PromptBank.Match(prompt, "Saturn");
        var prior = RareOrbitStats.Score(prompt, saturn, new Dictionary<int, long>());
        // Everyone today said Saturn: it becomes common and cheap.
        var crowded = RareOrbitStats.Score(prompt, saturn, new Dictionary<int, long> { [-1] = 1000, [saturn] = 900 });
        Assert.True(crowded.Points < prior.Points);
        Assert.Equal("Saturn", crowded.Top[0].Answer);
        Assert.False(RareOrbitStats.Score(prompt, -1, new Dictionary<int, long>()).Valid);
    }

    [Fact]
    public void DailyPromptsAreStableVariedAndIncludeSpace()
    {
        var day = new DateOnly(2026, 11, 28);
        Assert.Equal(PromptBank.Daily(day), PromptBank.Daily(day));
        Assert.NotEqual(PromptBank.Daily(day), PromptBank.Daily(day.AddDays(1)));
        for (int offset = 0; offset < 60; offset++)
        {
            var ids = PromptBank.Daily(day.AddDays(offset));
            Assert.Equal(PromptBank.DailyCount, ids.Distinct().Count());
            var categories = ids.Select(id => PromptBank.Get(id).Category).ToList();
            Assert.Contains(PromptBank.SpaceCategory, categories);
            Assert.True(categories.Distinct().Count() >= 6, "Daily prompts should span categories.");
        }
    }

    // ---- Multiplayer engine ---------------------------------------------------------------------------------

    [Fact]
    public void AnswersStayHiddenUntilEveryoneHasAnswered()
    {
        var state = Answer(Start(Three), "a", "Neptune");
        var mine = Board(state, "a");
        Assert.Equal("answer", mine.GetProperty("phase").GetString());
        Assert.Equal("Neptune", mine.GetProperty("mine").GetProperty("answer").GetString());
        Assert.Equal(Points("planets", "Neptune"), mine.GetProperty("mine").GetProperty("points").GetInt32());
        Assert.DoesNotContain("Neptune", Projection(engine, state, "b"));
        Assert.Equal([true, false, false], Board(state, "b").GetProperty("answered").EnumerateArray().Select(x => x.GetBoolean()));
        Assert.Throws<GameRuleException>(() => Answer(state, "a", "Mars"));
        Assert.Throws<GameRuleException>(() => Answer(state, "b", "   "));
        Assert.Throws<GameRuleException>(() => engine.ExecuteAction(state, "b", new Move("skip"), Now));
    }

    [Fact]
    public void TheRevealAddsTheSoloBonusOnlyForUnsharedCorrectAnswers()
    {
        var state = Answer(Answer(Start(Three), "a", "Earth"), "b", "earth");
        state = Answer(state, "c", "Uranus");
        var s = State<RareOrbitState>(state);
        Assert.Equal(RareOrbit.Revealing, s.Turn);
        int earth = Points("planets", "Earth"), uranus = Points("planets", "Uranus");
        Assert.Equal([earth, earth, uranus + RareOrbit.SoloBonus], s.Scores);

        var reveal = Board(state, "a");
        Assert.Equal("reveal", reveal.GetProperty("phase").GetString());
        Assert.Equal(RareOrbit.SoloBonus, reveal.GetProperty("picks")[2].GetProperty("bonus").GetInt32());
        Assert.Equal(0, reveal.GetProperty("picks")[0].GetProperty("bonus").GetInt32());
        Assert.Equal("Earth", reveal.GetProperty("top")[0].GetProperty("answer").GetString());
    }

    [Fact]
    public void WrongAndMissingAnswersScoreNothingAndTimeoutsReveal()
    {
        var state = Answer(Start(Three), "a", "Pluto");
        state = Answer(state, "b", "Mars");
        state = Expire(state);
        var s = State<RareOrbitState>(state);
        Assert.Equal(RareOrbit.Revealing, s.Turn);
        Assert.Equal([0, Points("planets", "Mars") + RareOrbit.SoloBonus, 0], s.Scores);
        var picks = Board(state, "c").GetProperty("picks");
        Assert.False(picks[0].GetProperty("valid").GetBoolean());
        Assert.Equal(JsonValueKind.Null, picks[2].ValueKind);

        state = Expire(state);
        s = State<RareOrbitState>(state);
        Assert.Equal(2, s.Round);
        Assert.Equal(RareOrbit.Answering, s.Turn);
        Assert.All(s.Picks, Assert.Null);
        Assert.Equal("zodiac", Board(state, "a").GetProperty("prompt").GetProperty("id").GetString());
    }

    [Fact]
    public void TheHighestClimbAfterEveryPromptWins()
    {
        var state = Start(Two);
        for (int round = 0; round < Settings.BestOf; round++)
        {
            var prompt = PromptBank.Get(Fixed[round]);
            state = Answer(state, "b", prompt.Answers[^1].Name);
            state = Expire(Expire(state));
        }
        Assert.Equal(GameStatus.Completed, engine.CheckGameStatus(state));
        Assert.Equal(["b"], engine.CalculateResult(state)!.Winners);
        Assert.Equal(5, State<RareOrbitState>(state).History.Count);
    }

    [Fact]
    public void LeavingIsHandled()
    {
        var duel = engine.HandlePlayerDisconnected(Start(Two), "a", Now);
        Assert.Equal(["b"], engine.CalculateResult(duel)!.Winners);

        var trio = Answer(Answer(Start(Three), "a", "Mars"), "b", "Venus");
        trio = engine.HandlePlayerDisconnected(trio, "c", Now);
        Assert.Equal(RareOrbit.Revealing, engine.GetNextTurn(trio));
    }

    [Fact]
    public void SettingsAreValidated()
    {
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(9, Settings));
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(2, new MatchSettings(Seconds: 30, BestOf: 7)));
        Assert.Throws<GameRuleException>(() => engine.ValidateSettings(2, new MatchSettings(Seconds: 25, BestOf: 6)));
        engine.ValidateSettings(8, new MatchSettings(Seconds: 40, BestOf: 10));
    }

    [Fact]
    public void BotIgnoresOtherPlayersAnswers()
    {
        var bot = new RareOrbitBot();
        string Decide(OrbitPick? rival)
        {
            var state = new RareOrbitState
            {
                Players = Two, Scores = [0, 0], Turn = RareOrbit.Answering, Prompts = Fixed, Settings = Settings,
                Picks = [null, rival],
            };
            for (int seed = 0; seed < 100; seed++)
            {
                var move = bot.Decide(JsonSerializer.Serialize(state), "a", BotLevel.Hard, new Random(seed));
                if (move != null) return seed + ":" + move.Text;
            }
            throw new InvalidOperationException("The bot never answered.");
        }
        Assert.Equal(Decide(null), Decide(new OrbitPick("Neptune", 7, 60, 0)));
    }

    [Fact]
    public void HarderBotsClimbHigher()
    {
        var bot = new RareOrbitBot();
        double Average(BotLevel level)
        {
            var random = new Random(4);
            int total = 0, rounds = 0;
            foreach (var prompt in PromptBank.Prompts.Where((_, i) => i % 3 == 0))
            {
                var state = new RareOrbitState
                {
                    Players = Two, Scores = [0, 0], Turn = RareOrbit.Answering, Prompts = [prompt.Id], Settings = Settings,
                    Picks = [null, null],
                };
                Move? move = null;
                while (move == null) move = bot.Decide(JsonSerializer.Serialize(state), "a", level, random);
                total += RareOrbit.Score(prompt, move.Text!).Points;
                rounds++;
            }
            return (double)total / rounds;
        }
        double easy = Average(BotLevel.Easy), medium = Average(BotLevel.Medium), hard = Average(BotLevel.Hard);
        Assert.True(easy < medium && medium < hard, $"easy {easy:F1}, medium {medium:F1}, hard {hard:F1}");
    }
}
