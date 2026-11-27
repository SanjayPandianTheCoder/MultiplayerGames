using GameArena.API.Domain;
using Microsoft.Extensions.Options;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Conventions;
using MongoDB.Driver;

namespace GameArena.API.Infrastructure;

/// <summary>Typed access to every collection plus a transaction helper. Registered as a singleton.</summary>
public sealed class Database : IDisposable
{
    readonly MongoClient client;

    static Database()
    {
        // Tolerate fields written by older or newer versions of a document.
        ConventionRegistry.Register("gamearena", new ConventionPack { new IgnoreExtraElementsConvention(true) }, _ => true);
    }

    public Database(IOptions<MongoOptions> options)
    {
        client = new MongoClient(options.Value.Uri);
        Db = client.GetDatabase(options.Value.Database);
    }

    public IMongoDatabase Db { get; }

    public void Dispose() => client.Dispose();

    public IMongoCollection<T> Table<T>(string name) => Db.GetCollection<T>(name);

    public IMongoCollection<Account> Users => Table<Account>(Collections.Users);
    public IMongoCollection<Token> Tokens => Table<Token>(Collections.RefreshTokens);
    public IMongoCollection<Catalog> Games => Table<Catalog>(Collections.Games);
    public IMongoCollection<Room> Rooms => Table<Room>(Collections.Rooms);
    public IMongoCollection<Session> Sessions => Table<Session>(Collections.Sessions);
    public IMongoCollection<AcceptedAction> Actions => Table<AcceptedAction>(Collections.Actions);
    public IMongoCollection<MatchResult> Results => Table<MatchResult>(Collections.Results);
    public IMongoCollection<RoomClaim> Claims => Table<RoomClaim>(Collections.Claims);
    public IMongoCollection<PlayerStats> Stats => Table<PlayerStats>(Collections.Stats);
    public IMongoCollection<LeaderEntry> Leaderboard => Table<LeaderEntry>(Collections.Leaderboard);
    public IMongoCollection<Relation> Friendships => Table<Relation>(Collections.Friendships);
    public IMongoCollection<Notice> Notifications => Table<Notice>(Collections.Notifications);
    public IMongoCollection<ChatMessage> Chat => Table<ChatMessage>(Collections.Chat);
    public IMongoCollection<Achievement> Achievements => Table<Achievement>(Collections.Achievements);
    public IMongoCollection<Award> Awards => Table<Award>(Collections.UserAchievements);
    public IMongoCollection<Report> Reports => Table<Report>(Collections.Reports);
    public IMongoCollection<AuditEntry> Audit => Table<AuditEntry>(Collections.Audit);
    public IMongoCollection<PlatformSettings> SettingsTable => Table<PlatformSettings>(Collections.Settings);

    public Task<PlatformSettings> Settings() =>
        SettingsTable.Find(x => x.Id == PlatformSettings.DefaultId).SingleAsync();

    public async Task<T> Transaction<T>(Func<IClientSessionHandle, Task<T>> work)
    {
        using var session = await client.StartSessionAsync();
        return await session.WithTransactionAsync((tx, _) => work(tx));
    }

    public Task Transaction(Func<IClientSessionHandle, Task> work) =>
        Transaction(async tx =>
        {
            await work(tx);
            return true;
        });

    public async Task<double> PingMilliseconds()
    {
        var started = DateTime.UtcNow;
        await Db.RunCommandAsync<BsonDocument>(new BsonDocument("ping", 1));
        return (DateTime.UtcNow - started).TotalMilliseconds;
    }

    public Task Audited(string actor, string action, string subject) =>
        Audit.InsertOneAsync(new(Guid.NewGuid().ToString("N"), actor, action, subject, DateTime.UtcNow));
}
