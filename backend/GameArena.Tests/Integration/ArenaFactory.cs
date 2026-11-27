using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;
using Xunit;

namespace GameArena.Tests.Integration;

/// <summary>Skips integration tests unless ARENA_TEST_MONGO_URI points at a replica set (transactions required).</summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class MongoFactAttribute : FactAttribute
{
    public MongoFactAttribute()
    {
        if (string.IsNullOrEmpty(ArenaFactory.MongoUri)) Skip = "Set ARENA_TEST_MONGO_URI to a replica-set MongoDB to run integration tests.";
    }
}

/// <summary>Hosts the real API in memory against a throwaway database that is dropped afterwards.</summary>
public sealed class ArenaFactory : WebApplicationFactory<Program>
{
    public static string? MongoUri => Environment.GetEnvironmentVariable("ARENA_TEST_MONGO_URI");

    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    readonly string database = "gamearena_test_" + Guid.NewGuid().ToString("N")[..10];

    public ArenaFactory()
    {
        // Process environment beats .env, and the skip flag keeps a developer's .env out entirely.
        Environment.SetEnvironmentVariable(EnvFile.SkipVariable, "1");
        Environment.SetEnvironmentVariable("Mongo__Uri", MongoUri);
        Environment.SetEnvironmentVariable("Mongo__Database", database);
        Environment.SetEnvironmentVariable("Jwt__Key", Convert.ToHexString(RandomNumberGenerator.GetBytes(48)));
        Environment.SetEnvironmentVariable("ASPNETCORE_ENVIRONMENT", "Development");
    }

    public Database Db => Services.GetRequiredService<Database>();

    public async Task<Player> Register(string? prefix = null)
    {
        var client = CreateClient();
        var name = (prefix ?? "p") + Guid.NewGuid().ToString("N")[..10];
        var response = await client.PostAsJsonAsync("/api/auth/register",
            new { username = name, email = name + "@example.test", password = "correct-horse-battery" });
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Json);
        var token = body.GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return new Player(this, client, body.GetProperty("user").GetProperty("id").GetString()!, name, token);
    }

    public HubConnection Hub(string? token)
    {
        var url = new Uri(Server.BaseAddress, "/hub");
        return new HubConnectionBuilder()
            .WithUrl(url, options =>
            {
                options.HttpMessageHandlerFactory = _ => Server.CreateHandler();
                options.Transports = HttpTransportType.LongPolling;
                if (token != null) options.AccessTokenProvider = () => Task.FromResult<string?>(token);
            })
            .Build();
    }

    public async Task Promote(Player player, string role)
    {
        await Db.Users.UpdateOneAsync(x => x.Id == player.Id, Builders<Account>.Update.Set(x => x.Role, role));
    }

    public override async ValueTask DisposeAsync()
    {
        if (!string.IsNullOrEmpty(MongoUri)) await new MongoClient(MongoUri).DropDatabaseAsync(database);
        await base.DisposeAsync();
    }
}

public sealed record Player(ArenaFactory Factory, HttpClient Http, string Id, string Name, string Token)
{
    public async Task<JsonElement> Get(string path)
    {
        var response = await Http.GetAsync(path);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<JsonElement>(ArenaFactory.Json);
    }

    public Task<HttpResponseMessage> Post(string path, object? body = null) => Http.PostAsJsonAsync(path, body ?? new { });

    public async Task<string> CreateRoom(string game, string mode = RoomModes.Private, int capacity = 2, object? settings = null)
    {
        var response = await Post("/api/rooms", new { game, capacity, mode, settings });
        response.EnsureSuccessStatusCode();
        var room = await response.Content.ReadFromJsonAsync<JsonElement>(ArenaFactory.Json);
        return room.GetProperty("id").GetString()!;
    }

    public Task<JsonElement> Snapshot(string code) => Get("/api/rooms/" + code);

    public async Task<HubConnection> Connect()
    {
        var hub = Factory.Hub(Token);
        await hub.StartAsync();
        return hub;
    }
}

[CollectionDefinition(Name)]
public sealed class ArenaTestGroup : ICollectionFixture<ArenaFactory>
{
    public const string Name = "arena";
}
