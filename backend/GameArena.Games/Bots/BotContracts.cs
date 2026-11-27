using System.Text.Json;

namespace GameArena.Games.Bots;

/// <summary>How strong a computer player is. Stored by name on the room seat.</summary>
public enum BotLevel { Easy, Medium, Hard }

/// <summary>
/// A computer player for one game. Bots decide from the same information their seat's view exposes: public
/// state plus their own private data, never an opponent's hidden board, secret or word.
/// </summary>
public interface IGameBot
{
    string Key { get; }

    /// <summary>The bot's next move, or null when it has nothing to do in the current phase.</summary>
    Move? Decide(string state, string bot, BotLevel level, Random random);
}

/// <summary>Per-decision context: the difficulty and the random source.</summary>
public sealed class BotMind(BotLevel level, Random random)
{
    public BotLevel Level { get; } = level;
    public Random Random { get; } = random;

    /// <summary>True when the bot should play a casual move instead of its best one.</summary>
    public bool Slips(double easy, double medium, double hard = 0) =>
        Random.NextDouble() < Level switch { BotLevel.Easy => easy, BotLevel.Medium => medium, _ => hard };

    public T Pick<T>(IReadOnlyList<T> items) => items[Random.Next(items.Count)];

    /// <summary>Picks one of the highest-scoring items, breaking ties at random so play is not predictable.</summary>
    public T Best<T>(IEnumerable<T> items, Func<T, double> score)
    {
        var scored = items.Select(item => (Item: item, Score: score(item))).ToList();
        double top = scored.Max(x => x.Score);
        return Pick(scored.Where(x => x.Score >= top - 1e-9).Select(x => x.Item).ToList());
    }
}

/// <summary>Deserialises the engine state and skips seats that are not in play.</summary>
public abstract class Bot<T> : IGameBot where T : GameState, new()
{
    public abstract string Key { get; }

    public Move? Decide(string state, string bot, BotLevel level, Random random)
    {
        var s = JsonSerializer.Deserialize<T>(state) ?? throw new GameRuleException("Corrupt game state.");
        int seat = Array.IndexOf(s.Players, bot);
        if (seat < 0 || s.Result != null || s.Eliminated.Contains(seat)) return null;
        return Choose(s, seat, new BotMind(level, random));
    }

    protected abstract Move? Choose(T state, int seat, BotMind mind);
}

/// <summary>Resolves bots by game key. Games without a bot cannot seat computer players.</summary>
public sealed class BotRegistry(IEnumerable<IGameBot> bots)
{
    readonly Dictionary<string, IGameBot> byKey = bots.ToDictionary(b => b.Key);

    public bool Supports(string game) => byKey.ContainsKey(game);

    public IGameBot Get(string game) =>
        byKey.TryGetValue(game, out var bot) ? bot : throw new GameRuleException("This game has no computer players.");
}
