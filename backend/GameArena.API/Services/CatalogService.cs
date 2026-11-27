using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.Games;
using GameArena.Games.Bots;
using MongoDB.Driver;

namespace GameArena.API.Services;

public sealed record GameView(
    string Id,
    string Slug,
    string Name,
    string ShortDescription,
    string Description,
    string Category,
    string Rules,
    string HowToPlay,
    string Art,
    string Banner,
    int Min,
    int Max,
    int[] PlayerCounts,
    int Minutes,
    int Order,
    IReadOnlyList<string> Modes,
    MatchSettings Defaults,
    IReadOnlyList<SettingOption> Options,
    bool Visible,
    bool Enabled,
    bool Featured,
    bool ComingSoon,
    bool Maintenance,
    bool Available,
    bool Installed,
    bool Bots,
    bool Solo,
    int Version,
    DateTime Created,
    DateTime Updated);

/// <summary>Catalog queries and the backend-enforced availability rules for new rooms and matches.</summary>
public sealed class CatalogService(Database db, GameRegistry registry, BotRegistry bots)
{
    public GameView View(Catalog game)
    {
        // Solo games run in the browser, so they count as installed without a server engine.
        bool installed = registry.Contains(game.Id) || game.Solo;
        return new(
            game.Id, game.Id, game.Name, game.ShortDescription, game.Description, game.Category, game.Rules,
            game.HowToPlay, game.Art, game.Banner, game.Min, game.Max, game.PlayerCounts, game.Minutes, game.Order,
            game.Modes, game.Defaults, registry.OptionsFor(game.Id), game.Visible, game.Enabled, game.Featured,
            game.ComingSoon, game.Maintenance, game.Available && installed, installed, bots.Supports(game.Id), game.Solo, game.Version, game.Created,
            game.Updated);
    }

    public async Task<List<GameView>> Visible(bool featuredOnly = false)
    {
        var filter = Builders<Catalog>.Filter.Eq(x => x.Visible, true);
        if (featuredOnly) filter &= Builders<Catalog>.Filter.Eq(x => x.Featured, true);
        var games = await db.Games.Find(filter).SortBy(x => x.Order).ToListAsync();
        return games.ConvertAll(View);
    }

    public async Task<List<GameView>> All()
    {
        var games = await db.Games.Find(FilterDefinition<Catalog>.Empty).SortBy(x => x.Order).ToListAsync();
        return games.ConvertAll(View);
    }

    public async Task<GameView> VisibleBySlug(string slug)
    {
        var game = await db.Games.Find(x => x.Id == slug && x.Visible).SingleOrDefaultAsync();
        return game == null ? throw new ArenaException("Game unavailable.", 404) : View(game);
    }

    public async Task<Catalog> Find(string id) =>
        await db.Games.Find(x => x.Id == id).SingleOrDefaultAsync() ?? throw new ArenaException("Game not found.", 404);

    /// <summary>Throws unless the game may start new rooms and matches right now.</summary>
    public async Task<Catalog> RequireAvailable(string id)
    {
        var game = await db.Games.Find(x => x.Id == id).SingleOrDefaultAsync();
        var platform = await db.Settings();
        Guard.Check(!platform.Maintenance, "The arena is in maintenance. Try again soon.", 503);
        bool available = game is { Available: true } && registry.Contains(id);
        Guard.Check(available, "This game is unavailable for new matches.", 409);
        return game;
    }

    public async Task<bool> IsAvailable(string id)
    {
        try
        {
            await RequireAvailable(id);
            return true;
        }
        catch (ArenaException)
        {
            return false;
        }
    }
}
