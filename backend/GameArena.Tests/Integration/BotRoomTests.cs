using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GameArena.API.Domain;
using Microsoft.AspNetCore.SignalR.Client;
using MongoDB.Driver;
using Xunit;

namespace GameArena.Tests.Integration;

[Collection(ArenaTestGroup.Name)]
public class BotRoomTests(ArenaFactory factory)
{
    static readonly TimeSpan BotPatience = TimeSpan.FromSeconds(15);

    static Task<HttpResponseMessage> AddBot(Player host, string code, string level = "Medium") =>
        host.Post($"/api/rooms/{code}/bots", new { level });

    static JsonElement Players(JsonElement snapshot) => snapshot.GetProperty("room").GetProperty("players");

    static int Marks(JsonElement snapshot) =>
        snapshot.GetProperty("game").GetProperty("board").GetProperty("cells").EnumerateArray().Count(c => c.GetInt32() != 0);

    [MongoFact]
    public async Task HostSeatsABotThatPlaysItsTurnsInAnUnrankedMatch()
    {
        var host = await factory.Register();
        var code = await host.CreateRoom("tic-tac-toe");
        (await AddBot(host, code, "Hard")).EnsureSuccessStatusCode();

        var lobby = await host.Snapshot(code);
        var bot = Players(lobby)[1];
        var botId = bot.GetProperty("id").GetString()!;
        Assert.StartsWith(BotPlayers.Prefix, botId);
        Assert.Equal("Hard", bot.GetProperty("bot").GetString());
        Assert.True(bot.GetProperty("ready").GetBoolean());
        Assert.Equal(PresenceStatus.Online, lobby.GetProperty("presence").GetProperty(botId).GetString());

        (await host.Post($"/api/rooms/{code}/ready")).EnsureSuccessStatusCode();
        (await host.Post($"/api/rooms/{code}/start")).EnsureSuccessStatusCode();
        await using var hub = await host.Connect();
        var started = await host.Snapshot(code);
        await hub.InvokeAsync("SubmitGameAction", new
        {
            room = code,
            session = started.GetProperty("room").GetProperty("session").GetString(),
            version = started.GetProperty("version").GetInt64(),
            actionId = Guid.NewGuid().ToString(),
            move = new { kind = "cell", value = 0 },
        });

        // The bot replies on its own after a short thinking pause.
        var deadline = DateTime.UtcNow + BotPatience;
        var snapshot = await host.Snapshot(code);
        while (Marks(snapshot) < 2 && DateTime.UtcNow < deadline)
        {
            await Task.Delay(250);
            snapshot = await host.Snapshot(code);
        }
        Assert.Equal(2, Marks(snapshot));
        Assert.Equal(0, snapshot.GetProperty("game").GetProperty("turn").GetInt32());

        (await host.Post($"/api/rooms/{code}/surrender")).EnsureSuccessStatusCode();
        var result = (await host.Snapshot(code)).GetProperty("result");
        Assert.Equal(new[] { botId }, result.GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).ToArray());
        Assert.Empty(result.GetProperty("xp").EnumerateObject());
        var me = await host.Get("/api/users/me");
        Assert.Equal(0, me.GetProperty("stats").GetProperty("played").GetInt32());

        // Bots are always up for a rematch, so the host's request starts it straight away.
        (await host.Post($"/api/rooms/{code}/rematch")).EnsureSuccessStatusCode();
        Assert.Equal(RoomStatus.Playing, (await host.Snapshot(code)).GetProperty("room").GetProperty("status").GetString());
    }

    [MongoFact]
    public async Task OnlyHostsOfSupportedGamesCanAddBotsOutsideQuickPlay()
    {
        var host = await factory.Register();
        var guest = await factory.Register();
        var code = await host.CreateRoom("bingo", capacity: 4);
        (await guest.Post("/api/rooms/join", new { code })).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.Forbidden, (await AddBot(guest, code)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await AddBot(host, code, "Impossible")).StatusCode);
        (await AddBot(host, code, "easy")).EnsureSuccessStatusCode();
        (await AddBot(host, code)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await AddBot(host, code)).StatusCode);

        var names = Players(await host.Snapshot(code)).EnumerateArray().Select(p => p.GetProperty("name").GetString()).ToList();
        Assert.Equal(names.Count, names.Distinct().Count());

        var artist = await factory.Register();
        var scribble = await artist.CreateRoom("scribble-io");
        Assert.Equal(HttpStatusCode.BadRequest, (await AddBot(artist, scribble)).StatusCode);
        (await artist.Post($"/api/rooms/{scribble}/leave")).EnsureSuccessStatusCode();

        var quick = await artist.CreateRoom("drop-four", RoomModes.Quick);
        Assert.Equal(HttpStatusCode.BadRequest, (await AddBot(artist, quick)).StatusCode);
    }

    [MongoFact]
    public async Task PlayVsComputerStartsAPrivateMatchWithBotsInEveryOtherSeat()
    {
        var host = await factory.Register();
        var response = await host.Post("/api/rooms/practice", new { game = "bingo", capacity = 3, level = "easy" });
        response.EnsureSuccessStatusCode();
        var room = await response.Content.ReadFromJsonAsync<JsonElement>(ArenaFactory.Json);

        Assert.Equal(RoomStatus.Playing, room.GetProperty("status").GetString());
        Assert.Equal(RoomModes.Private, room.GetProperty("mode").GetString());
        var seats = room.GetProperty("players").EnumerateArray().ToList();
        Assert.Equal(3, seats.Count);
        Assert.Equal(host.Id, seats[0].GetProperty("id").GetString());
        Assert.All(seats.Skip(1), seat => Assert.Equal("Easy", seat.GetProperty("bot").GetString()));

        var scribble = await factory.Register();
        var refused = await scribble.Post("/api/rooms/practice", new { game = "scribble-io", capacity = 2, level = "Easy" });
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
    }

    [MongoFact]
    public async Task SoloGamesAreListedAsPlayableButNeverOpenRooms()
    {
        var player = await factory.Register();
        var game = await player.Get("/api/games/daily-five");
        Assert.True(game.GetProperty("solo").GetBoolean());
        Assert.True(game.GetProperty("available").GetBoolean());
        Assert.Empty(game.GetProperty("modes").EnumerateArray());

        var response = await player.Post("/api/rooms", new { game = "daily-five", capacity = 1, mode = RoomModes.Private });
        Assert.False(response.IsSuccessStatusCode);
    }

    [MongoFact]
    public async Task BotsCanBeRemovedButNeverHostOrKeepARoomOpen()
    {
        var host = await factory.Register();
        var code = await host.CreateRoom("hangman", capacity: 3);
        (await AddBot(host, code)).EnsureSuccessStatusCode();
        var botId = Players(await host.Snapshot(code))[1].GetProperty("id").GetString();

        Assert.Equal(HttpStatusCode.BadRequest, (await host.Post($"/api/rooms/{code}/transfer?target={botId}")).StatusCode);
        (await host.Post($"/api/rooms/{code}/kick?target={botId}")).EnsureSuccessStatusCode();
        Assert.Equal(1, Players(await host.Snapshot(code)).GetArrayLength());

        (await AddBot(host, code)).EnsureSuccessStatusCode();
        (await AddBot(host, code)).EnsureSuccessStatusCode();
        (await host.Post($"/api/rooms/{code}/leave")).EnsureSuccessStatusCode();
        var room = await factory.Db.Rooms.Find(x => x.Id == code).SingleAsync();
        Assert.Equal(RoomStatus.Closed, room.Status);

        // The host's claim was released, so they can open another room at once.
        await host.CreateRoom("tic-tac-toe");
    }
}
