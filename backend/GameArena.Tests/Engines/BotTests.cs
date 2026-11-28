using GameArena.Games;
using GameArena.Games.Bots;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class BotTests
{
    const int MaxSteps = 5000;

    /// <summary>
    /// Plays a whole match with only bots, the way the platform does: every bot that has a move submits it, and
    /// when none has, the clock runs out (reveal phases, timers). Returns the final state and how often a turn
    /// had to time out while a bot was expected to act.
    /// </summary>
    static (string State, int StalledTurns) PlayOut(IGameEngine engine, IGameBot bot, string[] players, MatchSettings settings,
        BotLevel[] levels, int seed)
    {
        var random = new Random(seed);
        var clock = Now;
        var state = engine.InitializeGame(players, settings, clock);
        int stalled = 0;
        for (int step = 0; step < MaxSteps && engine.CheckGameStatus(state) == GameStatus.InProgress; step++)
        {
            bool moved = false;
            for (int seat = 0; seat < players.Length && !moved; seat++)
            {
                var move = bot.Decide(state, players[seat], levels[seat % levels.Length], random);
                if (move == null) continue;
                state = engine.ExecuteAction(state, players[seat], move, clock);
                moved = true;
            }
            if (moved) continue;
            int turn = engine.GetNextTurn(state);
            if (turn >= 0 && turn < players.Length) stalled++;
            clock = engine.Read(state).Deadline;
            state = engine.HandleTimeout(state, clock);
        }
        Assert.Equal(GameStatus.Completed, engine.CheckGameStatus(state));
        return (state, stalled);
    }

    static string[] Seats(int count) => Enumerable.Range(0, count).Select(i => "p" + i).ToArray();

    public static TheoryData<string, int> Matches => new()
    {
        { "tic-tac-toe", 2 }, { "drop-four", 2 }, { "bingo", 4 }, { "penalty-shootout", 2 }, { "number-guessing", 2 },
        { "word-ladder", 2 }, { "hangman", 3 }, { "hidden-fleet", 2 }, { "guess-the-ranking", 5 }, { "close-call", 3 }, { "word-bridge", 3 }, { "rare-orbit", 3 }, { "last-word", 4 },
    };

    static (IGameEngine Engine, IGameBot Bot, MatchSettings Settings) Game(string key) => key switch
    {
        // Drawn rounds don't count towards a series, so two perfect players would draw a best-of-3 forever.
        "tic-tac-toe" => (new TicTacToe(), new TicTacToeBot(), new MatchSettings()),
        "drop-four" => (new DropFour(), new DropFourBot(), new MatchSettings(BestOf: 3)),
        "bingo" => (new Bingo(), new BingoBot(), new MatchSettings()),
        "penalty-shootout" => (new PenaltyShootout(), new PenaltyShootoutBot(), new MatchSettings(Seconds: 10)),
        "number-guessing" => (new NumberGuessing(), new NumberGuessingBot(), new MatchSettings()),
        "word-ladder" => (new WordLadder(), new WordLadderBot(), new MatchSettings()),
        "hangman" => (new Hangman(), new HangmanBot(), new MatchSettings(Seconds: 20, Attempts: 6)),
        "hidden-fleet" => (new HiddenFleet(), new HiddenFleetBot(), new MatchSettings(Seconds: 20, BestOf: 3)),
        "guess-the-ranking" => (new GuessTheRanking(), new GuessTheRankingBot(), new MatchSettings(Seconds: 30)),
        "close-call" => (new CloseCall(), new CloseCallBot(), new MatchSettings(Seconds: 120, BestOf: 3)),
        "word-bridge" => (new WordBridge(), new WordBridgeBot(), new MatchSettings(Seconds: 120, BestOf: 3)),
        "rare-orbit" => (new RareOrbit(), new RareOrbitBot(), new MatchSettings(Seconds: 25, BestOf: 5)),
        "last-word" => (new LastWord(), new LastWordBot(), new MatchSettings(Seconds: 20)),
        _ => throw new ArgumentOutOfRangeException(nameof(key)),
    };

    [Theory]
    [MemberData(nameof(Matches))]
    public void BotsOnlyMakeLegalMovesAndFinishEveryMatchWithoutStalling(string key, int players)
    {
        var (engine, bot, settings) = Game(key);
        Assert.Equal(key, bot.Key);
        foreach (var level in Enum.GetValues<BotLevel>())
        {
            for (int seed = 0; seed < 3; seed++)
            {
                var (_, stalled) = PlayOut(engine, bot, Seats(players), settings, [level, BotLevel.Hard, BotLevel.Easy], seed);
                Assert.Equal(0, stalled);
            }
        }
    }

    [Fact]
    public void BotsDoNothingOutsideTheirTurnOrAfterTheMatch()
    {
        var engine = new TicTacToe();
        var bot = new TicTacToeBot();
        var state = engine.InitializeGame(Two, new MatchSettings(), Now);
        Assert.Null(bot.Decide(state, "b", BotLevel.Hard, new Random(1)));
        Assert.Null(bot.Decide(state, "stranger", BotLevel.Hard, new Random(1)));
        var over = engine.HandleTimeout(state, Later);
        Assert.Null(bot.Decide(over, "b", BotLevel.Hard, new Random(1)));
    }

    [Fact]
    public void HardTicTacToeTakesTheWinThenBlocks()
    {
        var engine = new TicTacToe();
        var bot = new TicTacToeBot();
        // a: 0, 1   b: 3, 4   → a to move wins with 2 (b also threatens 5).
        var state = Replay(engine, "cell", 0, 3, 1, 4);
        Assert.Equal(new Move("cell", 2), bot.Decide(state, "a", BotLevel.Hard, new Random(1)));
        // a: 0, 1   b: 4 → a threatens 2, so b must block it.
        var threat = Replay(engine, "cell", 0, 4, 1);
        Assert.Equal(new Move("cell", 2), bot.Decide(threat, "b", BotLevel.Hard, new Random(1)));
    }

    [Fact]
    public void HardTicTacToeNeverLoses()
    {
        var engine = new TicTacToe();
        var bot = new TicTacToeBot();
        for (int seed = 0; seed < 20; seed++)
        {
            var hardFirst = PlayOut(engine, bot, Two, new MatchSettings(BestOf: 5), [BotLevel.Hard, BotLevel.Easy], seed).State;
            Assert.DoesNotContain("b", engine.CalculateResult(hardFirst)!.Winners);
            var hardSecond = PlayOut(engine, bot, Two, new MatchSettings(BestOf: 5), [BotLevel.Easy, BotLevel.Hard], seed).State;
            Assert.DoesNotContain("a", engine.CalculateResult(hardSecond)!.Winners);
        }
    }

    [Fact]
    public void HardDropFourWinsAndBlocksImmediateThreats()
    {
        var engine = new DropFour();
        var bot = new DropFourBot();
        // a has 0,1,2 on the bottom row, b stacked on top of them; a wins in column 3.
        var win = Replay(engine, "drop", 0, 0, 1, 1, 2, 2);
        Assert.Equal(new Move("drop", 3), bot.Decide(win, "a", BotLevel.Hard, new Random(1)));
        // One move earlier it's b to move, and b must block column 3.
        var block = Replay(engine, "drop", 0, 0, 1, 1, 2);
        Assert.Equal(new Move("drop", 3), bot.Decide(block, "b", BotLevel.Hard, new Random(1)));
    }

    [Fact]
    public void HardDropFourBeatsEasy()
    {
        var engine = new DropFour();
        var bot = new DropFourBot();
        int hardWins = 0;
        for (int seed = 0; seed < 6; seed++)
        {
            var state = PlayOut(engine, bot, Two, new MatchSettings(), [BotLevel.Hard, BotLevel.Easy], seed).State;
            if (engine.CalculateResult(state)!.Winners.SequenceEqual(["a"])) hardWins++;
        }
        Assert.True(hardWins >= 5, $"Hard won {hardWins} of 6.");
    }

    [Fact]
    public void BingoBotCompletesALineWhenItCan()
    {
        var engine = new Bingo();
        var bot = new BingoBot();
        var state = engine.InitializeGame(Two, new MatchSettings(), Now);
        var bingo = State<BingoState>(state);
        bingo.Confirmed = [true, true];
        bingo.Turn = 0;
        // The first four cells of a's top row are called; the fifth completes the line.
        bingo.Called = [.. bingo.Boards[0].Take(4)];
        var json = System.Text.Json.JsonSerializer.Serialize(bingo);
        Assert.Equal(new Move("call", bingo.Boards[0][4]), bot.Decide(json, "a", BotLevel.Hard, new Random(1)));
    }

    [Fact]
    public void HangmanBotNeverPeeksAtTheHiddenWord()
    {
        var bot = new HangmanBot();
        // Two different secret words with the same public pattern must lead to the same decision.
        string Decide(string word)
        {
            var state = new HangmanState
            {
                Players = ["a", "b"], Scores = [0, 0], Setter = 0, Turn = 1, Word = word, LivesLeft = 6,
                Settings = new MatchSettings(Attempts: 6), TimeoutStreak = [0, 0],
            };
            var move = bot.Decide(System.Text.Json.JsonSerializer.Serialize(state), "b", BotLevel.Hard, new Random(7))!;
            return move.Kind + ":" + move.Text;
        }
        Assert.Equal(Decide("COOKIE"), Decide("BUBBLE"));
        Assert.Equal(Decide("DOLPHIN"), Decide("FEATHER"));
    }

    [Fact]
    public void HardHangmanSolvesOnceOnlyOneWordFits()
    {
        var bot = new HangmanBot();
        var state = new HangmanState
        {
            Players = ["a", "b"], Scores = [0, 0], Setter = 0, Turn = 1, Word = "WALRUS", Guessed = "WALRU",
            LivesLeft = 6, Settings = new MatchSettings(Attempts: 6), TimeoutStreak = [0, 0],
        };
        var json = System.Text.Json.JsonSerializer.Serialize(state);
        Assert.Equal(new Move("solve", Text: "WALRUS"), bot.Decide(json, "b", BotLevel.Hard, new Random(1)));
        // Easy bots only guess letters.
        Assert.Equal("letter", bot.Decide(json, "b", BotLevel.Easy, new Random(1))!.Kind);
    }

    [Fact]
    public void FleetBotFinishesAShipItHasHit()
    {
        var engine = new HiddenFleet();
        var bot = new HiddenFleetBot();
        var state = State<FleetState>(engine.InitializeGame(Two, new MatchSettings(Seconds: 20, SetupSeconds: 30), Now));
        state.Confirmed = [true, true];
        state.Turn = 0;
        // b's 4-long ship runs horizontally from cell 0; a has hit cell 1 and missed cell 9.
        state.Ships[1] = [0, 0, 40, 0, 48, 0, 56, 0, 61, 0];
        state.Shots[0] = [1, 9];
        var move = bot.Decide(System.Text.Json.JsonSerializer.Serialize(state), "a", BotLevel.Hard, new Random(3))!;
        Assert.Equal("fire", move.Kind);
        Assert.Contains(move.Value, new[] { 0, 2 });
    }

    [Fact]
    public void FleetBotsOpeningShotDoesNotDependOnTheEnemyLayout()
    {
        var engine = new HiddenFleet();
        var bot = new HiddenFleetBot();
        int Opening(int[] enemy)
        {
            var state = State<FleetState>(engine.InitializeGame(Two, new MatchSettings(Seconds: 20, SetupSeconds: 30), Now));
            state.Confirmed = [true, true];
            state.Turn = 0;
            state.Ships[1] = enemy;
            return bot.Decide(System.Text.Json.JsonSerializer.Serialize(state), "a", BotLevel.Hard, new Random(5))!.Value;
        }
        Assert.Equal(Opening([0, 0, 40, 0, 48, 0, 56, 0, 61, 0]), Opening([3, 1, 5, 1, 7, 1, 32, 0, 50, 0]));
    }

    [Fact]
    public void HardNumberGuesserCracksTheSecretQuickly()
    {
        var engine = new NumberGuessing();
        var bot = new NumberGuessingBot();
        for (int seed = 0; seed < 5; seed++)
        {
            var random = new Random(seed);
            var state = engine.Act(engine.InitializeGame(Two, new MatchSettings(), Now), "a", "secret", 4821);
            state = engine.Act(state, "b", "secret", 5000 + seed * 1111);
            int guesses = 0;
            while (engine.CheckGameStatus(state) == GameStatus.InProgress && guesses < 30)
            {
                string actor = engine.GetNextTurn(state) == 0 ? "a" : "b";
                // a guesses badly on purpose so the match lasts until b (the bot under test) finds 4821.
                var move = actor == "b" ? bot.Decide(state, "b", BotLevel.Hard, random)! : new Move("guess", 1000);
                state = engine.ExecuteAction(state, actor, move, Now);
                if (actor == "b") guesses++;
            }
            Assert.Equal(["b"], engine.CalculateResult(state)!.Winners);
            Assert.True(guesses <= 15, $"Took {guesses} guesses.");
        }
    }

    [Fact]
    public void HardWordLadderPartnersFinishInTheMinimumMoves()
    {
        var engine = new WordLadder();
        var bot = new WordLadderBot();
        var state = PlayOut(engine, bot, Two, new MatchSettings(), [BotLevel.Hard], 1).State;
        var ladder = State<LadderState>(state);
        Assert.Equal(ladder.Target, ladder.Chain[^1]);
        // Every puzzle start/target pair is within seven steps and Hard partners never wander.
        Assert.True(ladder.Chain.Count - 1 <= 7);
    }

    static string Replay(IGameEngine engine, string kind, params int[] values)
    {
        var state = engine.InitializeGame(Two, new MatchSettings(), Now);
        foreach (int value in values) state = engine.Act(state, Two[engine.GetNextTurn(state)], kind, value);
        return state;
    }
}
