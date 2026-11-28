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
        await new RareOrbitStats(db).CreateIndexes();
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
            Id = HarborHighlands.GameKey, Name = "Harbor & Highlands", Category = "Strategy", Minutes = 60,
            Order = 26, Min = 4, Max = 6, Art = "/art/harbor-highlands.jpg",
            ShortDescription = "Settle a changing island, trade goods, and chart routes with up to six players.",
            Description = "A multiplayer island economy with private or public rooms and computer seats. Sail to outlying islands in Outer Shoals, "
                + "deliver public cargo contracts in Guild Fair, or combine both expansions.",
            Rules = "Start with two camps and two trails. Roll to collect goods from adjacent terrain, spend them on buildings and charters, "
                + "and build the longest route. A seven brings the storm and hands above eight goods discard half. In five- and six-player games "
                + "a paired player can build and use the market after each main turn. The first player to reach the scenario's point goal wins. "
                + "If no one reaches it by round 24, the highest score wins and ties are shared.",
            HowToPlay = "Choose four, five, or six seats and an expansion. Try Practice to fill seats with bots. During setup tap a highlighted site "
                + "and a nearby edge. Then roll, choose actions from the sidebar, and select highlighted locations on the map.",
            Defaults = new(Seconds: 75),
        },
        new()
        {
            Id = Nightline.GameKey, Name = "Nightline", Category = "Strategy", Minutes = 20,
            Order = 25, Min = 2, Max = 6, Featured = false,
            ShortDescription = "Track a fugitive through a city after dark.",
            Description = "A fugitive slips through a fictional waterfront transit network while patrols work together to close in.",
            Rules = "Patrols win by reaching the fugitive's station or trapping them. The fugitive wins by surviving the last round "
                + "or when all patrols run out of legal moves. Every fourth travel leg after leg two reveals the fugitive's station.",
            HowToPlay = "Choose a linked station and its travel mode. Patrols spend tickets. The fugitive can veil a travel clue "
                + "or ride a ferry with a veil, and can spend a burst to take a second leg.",
            Defaults = new(Seconds: 45),
        },
        new()
        {
            Id = DailyFive.GameKey, Name = "Daily Five", Category = "Words", Minutes = 4,
            Order = 11, Min = 2, Max = 8,
            ShortDescription = "Find a five-letter word in six guesses, alone or against friends.",
            Description = "Try the daily puzzle, play unlimited practice, race for a shared word, or exchange secret words in a two-player duel.",
            Rules = "Green marks the right letter in the right place, yellow marks a letter in a different place, and gray marks an unmatched letter. "
                + "The first player to solve wins a race. In a duel, both players lock a secret word and guess the other player's word. "
                + "The fewer guesses among players who solve wins, with the earlier solve breaking a tie.",
            HowToPlay = "Type or tap five letters and submit a guess. For a secret-word duel, select 2 players and choose Secret-word duel.",
            Defaults = new(Seconds: 180),
        },
        new()
        {
            Id = GlobeChase.GameKey, Name = "Globe Chase", Category = "Geography", Minutes = 20,
            Order = 22, Min = 2, Max = 6,
            ShortDescription = "Track hidden thieves across the globe.",
            Description = "Start anywhere, cross borders or take transit, and race to catch the thieves before they reach their travel goal.",
            Rules = "Roles are assigned randomly. Up to three players get one thief. With four to six players the host can choose two. "
                + "Thieves move one step per turn and police can move up to two. Police catch thieves in any country they enter. "
                + "Police win when every thief is caught. The thief team wins when a surviving thief reaches the host's goal.",
            HowToPlay = "Lock in a secret starting country. Thieves move first each round. Watch the globe for countries last seen "
                + "at the host's chosen reveal interval. Use roads across land borders and marked ship and plane routes.",
        },
        new()
        {
            Id = BorderHunt.GameKey, Name = "Border Hunt", Category = "Geography", Minutes = 3,
            Order = 20, Min = 2, Max = 8,
            ShortDescription = "Find the mystery country, one border at a time.",
            Description = "Guess countries and use the distance clues to find your target. Play the daily puzzle, practise, or race friends.",
            Rules = "Each guess shows the approximate distance between the countries. A shared land border is 0 km. "
                + "In multiplayer, the fewest guesses among players who solve before time runs out wins. The earlier solve breaks ties.",
            HowToPlay = "Search for a country, submit your guess and use the closest clues to narrow your search.",
            Defaults = new(Seconds: 180),
        },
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
            Id = CloseCall.GameKey, Name = "Close Call", Category = "Words", Minutes = 8, Order = 19, Min = 2, Max = 8,
            ShortDescription = "Hunt the secret word by meaning.",
            Description = "Everyone races to find the same secret word, guided by how close in meaning each guess is.",
            Rules = "Every guess gets a closeness score from 0 to 100 based on meaning, not spelling. Words among the "
                + "1,000 nearest to the secret also show their rank, where 1 is the closest. Your guesses are private; "
                + "rivals only see your best closeness. Finding the word scores 100 for first place, 75 for second and "
                + "60 after that. When time runs out, players who didn't find it score 30 for a top-10 guess, 20 for "
                + "top 100 and 10 for top 1,000. Highest total after every word wins.",
            HowToPlay = "Type any English word and press Enter. Use the hottest guesses to steer toward related words "
                + "until you hit the secret.",
            Defaults = new(Seconds: 180, BestOf: 3),
        },
        new()
        {
            Id = WordBridge.GameKey, Name = "Word Bridge", Category = "Words", Minutes = 8, Order = 21, Min = 2, Max = 8,
            ShortDescription = "Link two distant words with a chain of meaning.",
            Description = "Join two unrelated words by adding words that bridge the gap in their meanings. "
                + "Race friends or play the daily puzzle.",
            Rules = "Every word you add links to each word on your board that is close enough in meaning. Join the start "
                + "word to the target through any chain of links to finish. There's no single right path, but every word "
                + "counts, even ones that don't link yet. Very general words such as \"because\" can't be used. Finishing "
                + "scores 100 for first place, 75 for second and 60 after that, plus 5 for every word under ten. When time "
                + "runs out, unfinished chains score up to 20 for getting close to the target.",
            HowToPlay = "Type a word related to one already on your board and press Enter. Build out from the start, back "
                + "from the target, or both, until the two sides meet.",
            Defaults = new(Seconds: 180, BestOf: 3),
        },
        new()
        {
            Id = RareOrbit.GameKey, Name = "Rare Orbit", Category = "Trivia", Minutes = 6, Order = 22, Min = 2, Max = 8,
            ShortDescription = "Give the answer nobody else thinks of.",
            Description = "Open trivia prompts where any correct answer counts, but rarer answers launch you higher. "
                + "Race friends or play the daily seven.",
            Rules = "Each prompt names a category, such as a moon of Jupiter. Any correct answer scores, by how rarely "
                + "players give it: Cloud Layer 10, Low Orbit 25, Moonshot 40, Red Planet 60, Ring World 80 and Lone Star "
                + "100. In multiplayer, a correct answer nobody else in the room gave earns 20 more. Wrong or missing "
                + "answers score nothing. Points are altitude, and the highest climb wins.",
            HowToPlay = "Read the prompt, type one answer and press Enter before the timer runs out. You get one answer "
                + "per prompt, so skip the obvious one if you dare.",
            Defaults = new(Seconds: 25, BestOf: 7),
        },
        new()
        {
            Id = LastWord.GameKey, Name = "Last Word Standing", Category = "Words", Minutes = 5, Order = 23, Min = 2, Max = 4,
            ShortDescription = "Everyone adds a letter. Don't be the last to find a word.",
            Description = "Each player secretly picks a letter, then everyone races to find a word that uses all of them. "
                + "The slowest player loses a life.",
            Rules = "Every round each player picks a letter. Then everyone races to type a real word containing every "
                + "letter, in any order (a letter picked twice must appear twice). When all but one player have found a "
                + "word, that last player loses a life. If time runs out first, everyone without a word loses a life. "
                + "A word found in an earlier round can't be used again. Each player has three lives, and the last one standing wins. "
                + "If a letter set has too few common words, its rarest letter is swapped and the swap is shown.",
            HowToPlay = "Tap or type a letter to pick it. When the letters appear, type a word that contains them all and "
                + "press Enter. Wrong words don't cost anything, so keep trying until one counts.",
            Defaults = new(Seconds: 20),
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
            if (game.Art.Length == 0) game.Art = "/art/" + game.Id + ".svg";
            game.Banner = game.Art;
            game.PlayerCounts = Enumerable.Range(game.Min, game.Max - game.Min + 1).ToArray();
            var existing = await db.Games.Find(x => x.Id == game.Id).AnyAsync();
            if (!existing) await InsertIgnoringDuplicates(game);
            else
            {
                await BackfillNewFields(game);
                if (game.Id == DailyFive.GameKey) await EnableDailyFiveRooms(game);
            }
        }
    }

    /// <summary>Promotes existing solo catalog entries while keeping their identity and administrator edits.</summary>
    async Task EnableDailyFiveRooms(Catalog game)
    {
        var filter = Builders<Catalog>.Filter;
        var legacy = filter.Eq(x => x.Id, game.Id) & filter.Eq(x => x.Solo, true);
        var current = await db.Games.Find(legacy).FirstOrDefaultAsync();
        if (current is null) return;

        var set = Builders<Catalog>.Update;
        var updates = new List<UpdateDefinition<Catalog>>
        {
            set.Set(x => x.Solo, false),
            set.Set(x => x.Min, game.Min),
            set.Set(x => x.Max, game.Max),
            set.Set(x => x.PlayerCounts, game.PlayerCounts),
            set.Set(x => x.Defaults.Seconds, game.Defaults.Seconds),
            set.Set(x => x.Updated, DateTime.UtcNow),
            set.Inc(x => x.Version, 1),
        };
        if (current.Modes.Count == 0) updates.Add(set.Set(x => x.Modes, game.Modes));
        if (current.ShortDescription == "Crack today's five-letter word in six tries.")
            updates.Add(set.Set(x => x.ShortDescription, game.ShortDescription));
        if (current.Description == "One hidden five-letter word a day, the same for everyone. Every guess tells you which letters are right.")
            updates.Add(set.Set(x => x.Description, game.Description));
        if (current.Rules.StartsWith("Guess a real five-letter word. Green tiles are the right letter in the right place,", StringComparison.Ordinal)
            && current.Rules.EndsWith("mode deals a fresh word whenever you like.", StringComparison.Ordinal))
            updates.Add(set.Set(x => x.Rules, game.Rules));
        if (current.HowToPlay == "Type or tap letters, then press Enter to guess. Use the on-screen keyboard colours to track letters.")
            updates.Add(set.Set(x => x.HowToPlay, game.HowToPlay));
        await db.Games.UpdateOneAsync(legacy & filter.Eq(x => x.Version, current.Version), set.Combine(updates));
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
