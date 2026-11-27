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

    static IEnumerable<Catalog> InitialGames() =>
    [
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
    public static IEnumerable<string> SeededKeys() => InitialGames().Select(g => g.Id);

    public static void EnsureEnginesInstalled(GameRegistry registry)
    {
        var missing = SeededKeys().Where(key => !registry.Contains(key)).ToArray();
        if (missing.Length > 0) throw new InvalidOperationException("Missing game engines: " + string.Join(", ", missing));
    }
}
