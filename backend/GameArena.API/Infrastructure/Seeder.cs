using GameArena.API.Domain;
using GameArena.API.Services;
using GameArena.Games;
using MongoDB.Driver;

namespace GameArena.API.Infrastructure;

/// <summary>Creates indexes and seeds the catalog, achievements and platform settings. Safe to run on every start.</summary>
public sealed class Seeder(Database db)
{
    static readonly TimeSpan ChatRetention = TimeSpan.FromDays(7);

    public async Task Run()
    {
        await CreateIndexes();
        await SeedGames();
        await SeedAchievements();
        await SeedSettings();
    }

    async Task CreateIndexes()
    {
        await db.Users.Indexes.CreateManyAsync([
            new(Builders<Account>.IndexKeys.Ascending(x => x.Email), new() { Unique = true }),
            new(Builders<Account>.IndexKeys.Ascending(x => x.Username), new() { Unique = true }),
        ]);
        await db.Tokens.Indexes.CreateOneAsync(
            new CreateIndexModel<Token>(Builders<Token>.IndexKeys.Ascending(x => x.Expiry), new() { ExpireAfter = TimeSpan.Zero }));
        await db.Sessions.Indexes.CreateManyAsync([
            new(Builders<Session>.IndexKeys.Ascending(x => x.Finished).Ascending(x => x.Deadline)),
            new(Builders<Session>.IndexKeys.Ascending(x => x.Room)),
        ]);
        await db.Rooms.Indexes.CreateOneAsync(
            new CreateIndexModel<Room>(Builders<Room>.IndexKeys.Ascending(x => x.Mode).Ascending(x => x.Status).Ascending(x => x.Game)));
        await db.Results.Indexes.CreateManyAsync([
            new(Builders<MatchResult>.IndexKeys.Ascending("Players._id").Descending(x => x.Completed)),
            new(Builders<MatchResult>.IndexKeys.Ascending(x => x.Game).Descending(x => x.Completed)),
        ]);
        await db.Actions.Indexes.CreateOneAsync(
            new CreateIndexModel<AcceptedAction>(Builders<AcceptedAction>.IndexKeys.Ascending(x => x.Session).Ascending(x => x.Version)));
        await db.Stats.Indexes.CreateOneAsync(
            new CreateIndexModel<PlayerStats>(Builders<PlayerStats>.IndexKeys.Ascending(x => x.Game).Descending(x => x.Xp)));
        await db.Leaderboard.Indexes.CreateManyAsync([
            new(Builders<LeaderEntry>.IndexKeys.Ascending(x => x.Game).Ascending(x => x.Completed)),
            new(Builders<LeaderEntry>.IndexKeys.Ascending(x => x.User)),
        ]);
        await db.Friendships.Indexes.CreateManyAsync([
            new(Builders<Relation>.IndexKeys.Ascending(x => x.From)),
            new(Builders<Relation>.IndexKeys.Ascending(x => x.To)),
        ]);
        await db.Notifications.Indexes.CreateOneAsync(
            new CreateIndexModel<Notice>(Builders<Notice>.IndexKeys.Ascending(x => x.User).Descending(x => x.Time)));
        await db.Chat.Indexes.CreateManyAsync([
            new(Builders<ChatMessage>.IndexKeys.Ascending(x => x.Room).Descending(x => x.Time)),
            new(Builders<ChatMessage>.IndexKeys.Ascending(x => x.Time), new() { ExpireAfter = ChatRetention, Name = "chat_ttl" }),
        ]);
        await db.Reports.Indexes.CreateOneAsync(new CreateIndexModel<Report>(Builders<Report>.IndexKeys.Descending(x => x.Time)));
        await db.Audit.Indexes.CreateOneAsync(new CreateIndexModel<AuditEntry>(Builders<AuditEntry>.IndexKeys.Descending(x => x.Time)));
    }

    static IEnumerable<Catalog> InitialGames() => [.. MultiplayerGames(), .. SoloGames()];

    /// <summary>Single-player games. They run in the browser, so they have no engine, modes or rooms.</summary>
    static IEnumerable<Catalog> SoloGames() =>
    [
        Solo("daily-five", "Daily Five", "Words", 4, 11, featured: true,
            "Crack today's five-letter word in six tries.",
            "One hidden five-letter word a day, the same for everyone. Every guess tells you which letters are right.",
            "Guess a real five-letter word. Green tiles are the right letter in the right place, yellow tiles are in "
                + "the word but somewhere else, and grey tiles are not in the word. You have six guesses. Practice "
                + "mode deals a fresh word whenever you like.",
            "Type or tap letters, then press Enter to guess. Use the on-screen keyboard colours to track letters."),
        Solo("word-scramble", "Word Scramble", "Words", 3, 12, featured: false,
            "Unscramble as many words as you can.",
            "Letters tumble out of order. Put them back before the clock runs out and keep your streak alive.",
            "Each round shows a scrambled word. Type the original word to score: longer words score more and a quick "
                + "answer earns a time bonus. A skip costs a life and ends your streak. The run ends when the timer "
                + "or your lives run out.",
            "Type your answer and press Enter, or tap the letters in order. Shuffle the letters if you're stuck."),
        Solo("number-merge", "Number Merge", "Puzzle", 6, 13, featured: true,
            "Slide, merge and chase the big tile.",
            "Slide numbered tiles around a four-by-four board and merge matching pairs into ever bigger numbers.",
            "Every slide moves all tiles as far as they go. Two equal tiles that meet merge into their sum, which is "
                + "added to your score, and a new small tile appears. The game ends when no slide can change the board.",
            "Use the arrow keys or WASD, or swipe on a touch screen. Undo takes back your last slide once."),
        Solo("grid-logic", "Grid Logic", "Puzzle", 10, 14, featured: false,
            "Fill the grid so no digit repeats.",
            "A nine-by-nine number puzzle with one solution. Daily puzzles and three difficulty levels.",
            "Fill every empty cell with a digit from 1 to 9 so that each row, each column and each three-by-three box "
                + "contains every digit exactly once. Givens can't be changed. Your time is your score.",
            "Select a cell, then type or tap a digit. Pencil mode adds small notes. Conflicting digits are highlighted."),
        Solo("mine-field", "Mine Field", "Puzzle", 5, 15, featured: false,
            "Clear the field without stepping on a mine.",
            "Reveal every safe cell using the number clues. One wrong step and it's over.",
            "Each revealed number tells how many mines touch that cell, including diagonals. Reveal every safe cell to "
                + "win. Your first reveal is always safe. Flag cells you're sure hide a mine.",
            "Click or tap to reveal. Right-click, long-press or switch to flag mode to place a flag. Revealing a "
                + "number whose flags are complete opens its other neighbours."),
        Solo("memory-match", "Memory Match", "Puzzle", 3, 16, featured: false,
            "Flip cards and find every pair.",
            "A grid of face-down cards hides matching pairs. Remember where they were and clear the board.",
            "Flip two cards per turn. A matching pair stays face up; otherwise both flip back. Clear every pair to "
                + "finish. Fewer moves and a faster time make a better score.",
            "Click or tap a card to flip it. With a keyboard, use the arrow keys and Enter."),
        Solo("sequence-recall", "Sequence Recall", "Arcade", 3, 17, featured: false,
            "Watch the pattern. Repeat it. It grows.",
            "Four coloured pads light up in a sequence that gets one step longer every round.",
            "Watch the pads light up, then repeat the sequence in the same order. Each correct round adds one step. "
                + "One mistake ends the run, and your longest sequence is your score.",
            "Click or tap the pads, or use the keys 1-4. Turn on sound in Settings to hear each pad."),
        Solo("toggle-grid", "Toggle Grid", "Puzzle", 4, 18, featured: false,
            "Switch every light off.",
            "Tapping a light flips it and its neighbours. Find the taps that leave the whole grid dark.",
            "Each tap toggles the chosen cell and the cells directly above, below, left and right of it. Turn every "
                + "light off to solve the puzzle. Every puzzle can be solved; fewer taps is better.",
            "Click or tap a cell, or move with the arrow keys and press Enter. A hint shows one tap that's part of a solution."),
    ];

    static Catalog Solo(string id, string name, string category, int minutes, int order, bool featured,
        string shortDescription, string description, string rules, string howToPlay) => new()
    {
        Id = id, Name = name, Category = category, Minutes = minutes, Order = order, Featured = featured,
        ShortDescription = shortDescription, Description = description, Rules = rules, HowToPlay = howToPlay,
        Min = 1, Max = 1, Modes = [], Solo = true,
    };

    static IEnumerable<Catalog> MultiplayerGames() =>
    [
        new()
        {
            Id = DropFour.GameKey, Name = "Drop Four", Category = "Strategy", Minutes = 4, Order = 8, Min = 2, Max = 2,
            ShortDescription = "Stack four in a row before your rival.",
            Description = "Drop discs into a seven-column grid and line up four before your rival does.",
            Rules = "Players take turns dropping a disc into a column, where it falls to the lowest free space. "
                + "Four of your discs in a row horizontally, vertically or diagonally wins the round, and a full grid "
                + "is a draw. Starters alternate each round, and running out of time forfeits the round.",
            HowToPlay = "Hover or tap a column to aim, then click or tap again to drop. With a keyboard, use the "
                + "arrow keys to pick a column and Enter to drop. Your rival sees where you are aiming.",
            Defaults = new(Seconds: 20),
        },
        new()
        {
            Id = Hangman.GameKey, Name = "Hangman", Category = "Words", Minutes = 5, Order = 9, Min = 2, Max = 6,
            ShortDescription = "Pick a secret word. Pop their balloons.",
            Description = "Take turns setting a secret word while everyone else races to crack it letter by letter.",
            Rules = "Each turn one player picks a secret word and the others take turns guessing letters. Correct "
                + "letters score 10 points each time they appear, and every wrong letter pops one of the shared balloons. "
                + "Solving the whole word scores 50 plus 10 per hidden letter, but a wrong solve pops a balloon and "
                + "can't be retried. If every balloon pops, the setter scores 40. Highest total wins.",
            HowToPlay = "When it's your turn, tap a letter or type it on your keyboard, or open Solve to guess the "
                + "whole word. When you're the setter, pick one of three words and watch the others guess.",
            Defaults = new(Seconds: 20, Attempts: 6),
        },
        new()
        {
            Id = HiddenFleet.GameKey, Name = "Hidden Fleet", Category = "Strategy", Minutes = 6, Order = 10, Min = 2, Max = 2,
            ShortDescription = "Find five ships hidden in enemy waters.",
            Description = "Place your fleet in secret and trade shots across an eight-by-eight sea.",
            Rules = "Sink all five enemy ships to win the round. Turns alternate after every shot. Three consecutive missed turns by one player forfeit the round.",
            HowToPlay = "Move, rotate or shuffle your ships, then confirm. Your layout locks when setup time expires. Fire at a fresh cell on your turn.",
            Defaults = new(Seconds: 20, SetupSeconds: 60, BestOf: 1),
        },
        new()
        {
            Id = GuessTheRanking.GameKey, Name = "Guess the Ranking", Category = "Party", Minutes = 6, Order = 7, Min = 4, Max = 8,
            ShortDescription = "How well do you know your friends?",
            Description = "Rank four favorites in secret. Predict how your friends will order theirs.",
            Rules = "Everyone locks an order at the same time. Each exact position earns a predictor one point. "
                + "Everyone ranks once. Missing predictions earn zero and a missing ranker skips scoring for the round. Highest total wins.",
            HowToPlay = "Move items up or down, favorite first, then lock your order. Compare the rankings after the reveal.",
            Defaults = new(Seconds: 45),
        },
        new()
        {
            Id = Scribble.GameKey, Name = "Scribble.IO", Category = "Party", Minutes = 5, Order = 6, Min = 2, Max = 6,
            ShortDescription = "Draw the prompt. Guess the picture.",
            Description = "Take turns sketching secret words and racing to guess what your friends are drawing.",
            Rules = "Each player draws once per cycle. The first correct guess earns 100 points, later guesses earn "
                + "10 fewer per place, and the artist earns 25 per correct guess. The highest score wins.",
            HowToPlay = "Pick a secret word and draw it using the palette and brush tools. On other turns, "
                + "enter guesses under the drawing before time runs out.",
            Defaults = new(Seconds: 60),
        },
        new()
        {
            Id = "penalty-shootout", Name = "Penalty Shootout", Category = "Sports", Minutes = 4, Order = 1,
            ShortDescription = "Pick your corner. Read your rival.",
            Description = "Pick your corner. Read your rival. Own the shootout.",
            Rules = "Players alternate between shooter and goalkeeper. The shooter picks one of six zones and the "
                + "keeper picks a zone to dive to. Matching zones are saved, different zones are goals and a shooter "
                + "who runs out of time misses. After the regulation kicks, a tie goes to sudden death.",
            HowToPlay = "Tap a target zone before the decision timer ends. Your choice stays hidden until both "
                + "players lock in.",
            Defaults = new(Seconds: 10), Min = 2, Max = 2,
        },
        new()
        {
            Id = "word-ladder", Name = "Word Ladder", Category = "Words", Minutes = 4, Order = 4, Min = 2, Max = 2,
            ShortDescription = "Reach the target word together.", Description = "Build a shared chain of four-letter words.",
            Rules = "Change one letter per turn using the puzzle dictionary. Reach the target together before a turn expires.",
            HowToPlay = "Enter a word or undo the last step.", Defaults = new(Seconds: 90),
        },
        new()
        {
            Id = "number-guessing", Name = "Number Guessing", Category = "Strategy", Minutes = 5, Order = 5, Min = 2, Max = 2,
            ShortDescription = "Deduce a secret four-digit number.", Description = "Use exact-position clues to solve the secret.",
            Rules = "Choose 1000-9999. Each clue counts digits in the correct place. Both players get equal guesses. A missed turn forfeits.",
            HowToPlay = "Lock your secret and take turns guessing.", Defaults = new(Seconds: 60),
        },
        new()
        {
            Id = "bingo", Name = "Bingo", Category = "Board Games", Minutes = 5, Order = 2,
            ShortDescription = "Race your rivals to five lines.",
            Description = "Race your rivals to five lines on a board of your own.",
            Rules = "Every player arranges the numbers 1–25 on a private 5×5 board. Players take turns calling "
                + "numbers, which are marked on every board. Each completed row, column or diagonal earns a letter "
                + "of BINGO. Five lines win, and simultaneous finishers share the victory.",
            HowToPlay = "Tap two squares to swap them or shuffle, then confirm your board. On your turn tap an "
                + "uncalled number.",
            Min = 2, Max = 4,
        },
        new()
        {
            Id = "tic-tac-toe", Name = "Tic Tac Toe", Category = "Strategy", Minutes = 2, Order = 3,
            ShortDescription = "Three in a row. One move ahead.",
            Description = "Three in a row. One move ahead. Make every square count.",
            Rules = "X moves first and players alternate. Three matching symbols in a row, column or diagonal win "
                + "the round. A full board is a draw. In a series the starting player alternates each round and "
                + "a player who runs out of time loses the round.",
            HowToPlay = "Tap an empty square on your turn.",
            Min = 2, Max = 2,
        },
    ];

    async Task SeedGames()
    {
        foreach (var game in InitialGames())
        {
            game.Art = "/art/" + game.Id + ".svg";
            game.Banner = game.Art;
            game.PlayerCounts = Enumerable.Range(game.Min, game.Max - game.Min + 1).ToArray();
            var existing = await db.Games.Find(x => x.Id == game.Id).AnyAsync();
            if (!existing) await InsertIgnoringDuplicates(game);
            else await BackfillNewFields(game);
        }
    }

    async Task InsertIgnoringDuplicates(Catalog game)
    {
        try
        {
            await db.Games.InsertOneAsync(game);
        }
        catch (MongoWriteException e) when (e.WriteError.Category == ServerErrorCategory.DuplicateKey)
        {
            // Another instance seeded it first.
        }
    }

    /// <summary>Fills fields added after the first release without overwriting administrator edits.</summary>
    async Task BackfillNewFields(Catalog game)
    {
        var filter = Builders<Catalog>.Filter;
        async Task SetIfMissing<T>(string field, System.Linq.Expressions.Expression<Func<Catalog, T>> member, T value)
        {
            await db.Games.UpdateOneAsync(
                filter.Eq(x => x.Id, game.Id) & filter.Exists(field, false),
                Builders<Catalog>.Update.Set(member, value));
        }
        await SetIfMissing(nameof(Catalog.ShortDescription), x => x.ShortDescription, game.ShortDescription);
        await SetIfMissing(nameof(Catalog.HowToPlay), x => x.HowToPlay, game.HowToPlay);
        await SetIfMissing(nameof(Catalog.Banner), x => x.Banner, game.Banner);
        await SetIfMissing(nameof(Catalog.PlayerCounts), x => x.PlayerCounts, game.PlayerCounts);
        await SetIfMissing(nameof(Catalog.Modes), x => x.Modes, game.Modes);
        await SetIfMissing(nameof(Catalog.Version), x => x.Version, game.Version);
        await SetIfMissing(nameof(Catalog.Updated), x => x.Updated, game.Updated);
        await SetIfMissing(nameof(Catalog.Solo), x => x.Solo, game.Solo);
    }

    async Task SeedAchievements()
    {
        foreach (var definition in ProgressionService.Definitions)
        {
            await db.Achievements.ReplaceOneAsync(x => x.Id == definition.Id, definition, new ReplaceOptions { IsUpsert = true });
        }
    }

    async Task SeedSettings()
    {
        var exists = await db.SettingsTable.Find(x => x.Id == PlatformSettings.DefaultId).AnyAsync();
        if (!exists) await db.SettingsTable.InsertOneAsync(new(PlatformSettings.DefaultId));
    }

    /// <summary>Used by tests and tools to validate that every seeded game has an installed engine.</summary>
    /// <summary>Games that need a server engine (solo games run in the browser).</summary>
    public static IEnumerable<string> SeededKeys() => InitialGames().Where(g => !g.Solo).Select(g => g.Id);

    public static void EnsureEnginesInstalled(GameRegistry registry)
    {
        var missing = SeededKeys().Where(key => !registry.Contains(key)).ToArray();
        if (missing.Length > 0) throw new InvalidOperationException("Missing game engines: " + string.Join(", ", missing));
    }
}
