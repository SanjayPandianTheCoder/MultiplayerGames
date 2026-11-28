using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GameArena.API.Domain;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using MongoDB.Driver;
using Xunit;

namespace GameArena.Tests.Integration;

[Collection(ArenaTestGroup.Name)]
public class MultiplayerTests(ArenaFactory factory)
{
    const string TicTacToe = "tic-tac-toe";

    static object Command(JsonElement snapshot, string code, string kind, int value, long? version = null, string? actionId = null) => new
    {
        room = code,
        session = snapshot.GetProperty("room").GetProperty("session").GetString(),
        version = version ?? snapshot.GetProperty("version").GetInt64(),
        actionId = actionId ?? Guid.NewGuid().ToString(),
        move = new { kind, value },
    };

    /// <summary>Creates a private two-player room, readies both players and starts the match.</summary>
    async Task<(Player Host, Player Guest, string Code)> StartedMatch(string game = TicTacToe)
    {
        var host = await factory.Register();
        var guest = await factory.Register();
        var code = await host.CreateRoom(game);
        (await guest.Post("/api/rooms/join", new { code })).EnsureSuccessStatusCode();
        (await guest.Post($"/api/rooms/{code}/ready")).EnsureSuccessStatusCode();
        (await host.Post($"/api/rooms/{code}/ready")).EnsureSuccessStatusCode();
        (await host.Post($"/api/rooms/{code}/start")).EnsureSuccessStatusCode();
        return (host, guest, code);
    }

    [MongoFact]
    public async Task RoomsEnforceCapacityReadinessAndHostRights()
    {
        var host = await factory.Register();
        var guest = await factory.Register();
        var late = await factory.Register();
        var code = await host.CreateRoom(TicTacToe);

        (await guest.Post("/api/rooms/join", new { code })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await late.Post("/api/rooms/join", new { code })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await guest.Post($"/api/rooms/{code}/start")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await host.Post($"/api/rooms/{code}/start")).StatusCode);

        (await guest.Post($"/api/rooms/{code}/ready")).EnsureSuccessStatusCode();
        (await host.Post($"/api/rooms/{code}/ready")).EnsureSuccessStatusCode();
        (await host.Post($"/api/rooms/{code}/start")).EnsureSuccessStatusCode();

        var snapshot = await guest.Snapshot(code);
        Assert.Equal(RoomStatus.Playing, snapshot.GetProperty("room").GetProperty("status").GetString());
        Assert.Equal(1, snapshot.GetProperty("game").GetProperty("seat").GetInt32());
        Assert.Equal(HttpStatusCode.Forbidden, (await late.Http.GetAsync("/api/rooms/" + code)).StatusCode);
    }

    [MongoFact]
    public async Task PlayersCannotHoldTwoRooms()
    {
        var player = await factory.Register();
        await player.CreateRoom(TicTacToe);
        var second = await player.Post("/api/rooms", new { game = "bingo", capacity = 2, mode = RoomModes.Private });
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
    }

    [MongoFact]
    public async Task QuickPlayPairsPlayersAndStartsAutomatically()
    {
        var settings = new { seconds = 15, bestOf = 1, attempts = 5, setupSeconds = 45, suddenDeath = true };
        var a = await factory.Register();
        var b = await factory.Register();
        var first = await a.CreateRoom(TicTacToe, RoomModes.Quick, settings: settings);
        var second = await b.CreateRoom(TicTacToe, RoomModes.Quick, settings: settings);
        Assert.Equal(first, second);
        var snapshot = await a.Snapshot(first);
        Assert.Equal(RoomStatus.Playing, snapshot.GetProperty("room").GetProperty("status").GetString());
    }

    [MongoFact]
    public async Task HubRejectsAnonymousConnectionsAndNonMembers()
    {
        await Assert.ThrowsAnyAsync<HttpRequestException>(() => factory.Hub(null).StartAsync());

        var (_, _, code) = await StartedMatch();
        var outsider = await factory.Register();
        await using var hub = await outsider.Connect();
        var error = await Assert.ThrowsAsync<HubException>(() => hub.InvokeAsync<JsonElement>("RequestGameState", code));
        Assert.Contains("Join this room first", error.Message);
    }

    [MongoFact]
    public async Task DuplicateActionIdsAreAppliedOnce()
    {
        var (host, _, code) = await StartedMatch();
        await using var hub = await host.Connect();
        var snapshot = await host.Snapshot(code);
        var actionId = Guid.NewGuid().ToString();

        await hub.InvokeAsync("SubmitGameAction", Command(snapshot, code, "cell", 0, actionId: actionId));
        await hub.InvokeAsync("SubmitGameAction", Command(snapshot, code, "cell", 0, actionId: actionId));

        var after = await host.Snapshot(code);
        Assert.Equal(snapshot.GetProperty("version").GetInt64() + 1, after.GetProperty("version").GetInt64());
    }

    [MongoFact]
    public async Task ArtistStrokesStreamToOtherPlayersWithoutChangingTheMatch()
    {
        var (host, guest, code) = await StartedMatch("scribble-io");
        await using var hostHub = await host.Connect();
        await using var guestHub = await guest.Connect();
        await guestHub.InvokeAsync<JsonElement>("RejoinGame", code);
        var received = new TaskCompletionSource<JsonElement>(TaskCreationOptions.RunContinuationsAsynchronously);
        guestHub.On<JsonElement>("MovePreviewed", e => received.TrySetResult(e));

        var choosing = await host.Snapshot(code);
        await hostHub.InvokeAsync("SubmitGameAction", Command(choosing, code, "choose", 0));
        var drawing = await host.Snapshot(code);
        string session = drawing.GetProperty("room").GetProperty("session").GetString()!;
        object Preview(object? move) => new { room = code, session, move };
        var stroke = new { kind = "stroke", value = 0, board = new[] { 10, 20, 30, 40 } };

        await Assert.ThrowsAsync<HubException>(() => guestHub.InvokeAsync("StreamMove", Preview(stroke)));
        await Assert.ThrowsAsync<HubException>(() => hostHub.InvokeAsync("StreamMove", Preview(new { kind = "undo" })));
        await hostHub.InvokeAsync("StreamMove", Preview(stroke));

        var relayed = await received.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal(0, relayed.GetProperty("seat").GetInt32());
        Assert.Equal(1, relayed.GetProperty("round").GetInt32());
        Assert.Equal([10, 20, 30, 40], relayed.GetProperty("move").GetProperty("board").Deserialize<int[]>()!);
        var after = await guest.Snapshot(code);
        Assert.Equal(drawing.GetProperty("version").GetInt64(), after.GetProperty("version").GetInt64());
        Assert.Equal(0, after.GetProperty("game").GetProperty("board").GetProperty("strokes").GetArrayLength());
    }

    [MongoFact]
    public async Task ScribbleDrawingEditsCommitInOrderAndRetryWithoutDuplicates()
    {
        var (host, guest, code) = await StartedMatch("scribble-io");
        await using var hostHub = await host.Connect();
        await using var guestHub = await guest.Connect();
        await guestHub.InvokeAsync<JsonElement>("RejoinGame", code);
        var received = new TaskCompletionSource<JsonElement>(TaskCreationOptions.RunContinuationsAsynchronously);
        guestHub.On<JsonElement>(HubEvents.DrawingEdited, e => received.TrySetResult(e));

        var choosing = await host.Snapshot(code);
        await hostHub.InvokeAsync("SubmitGameAction", Command(choosing, code, "choose", 0));
        var drawing = await host.Snapshot(code);
        string session = drawing.GetProperty("room").GetProperty("session").GetString()!;
        string id = Guid.NewGuid().ToString();
        var stroke = new { kind = "stroke", value = 0, board = new[] { 10, 20, 30, 40 } };
        object Edit(string actionId, object move, int round = 1) => new { room = code, session, round, actionId, move };

        var rejected = await guestHub.InvokeAsync<JsonElement>("SubmitDrawingEdit", Edit(Guid.NewGuid().ToString(), stroke));
        Assert.Contains("artist", rejected.GetProperty("rejected").GetString());
        var wrongRound = await hostHub.InvokeAsync<JsonElement>("SubmitDrawingEdit", Edit(Guid.NewGuid().ToString(), stroke, 2));
        Assert.Contains("ended", wrongRound.GetProperty("rejected").GetString());

        var receipt = await hostHub.InvokeAsync<JsonElement>("SubmitDrawingEdit", Edit(id, stroke));
        Assert.Equal(1, receipt.GetProperty("edit").GetProperty("revision").GetInt32());
        var delta = await received.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal(id, delta.GetProperty("id").GetString());
        Assert.Equal("stroke", delta.GetProperty("move").GetProperty("kind").GetString());

        var duplicate = await hostHub.InvokeAsync<JsonElement>("SubmitDrawingEdit", Edit(id, stroke));
        Assert.Equal(JsonValueKind.Null, duplicate.GetProperty("edit").ValueKind);
        var undoId = Guid.NewGuid().ToString();
        var undo = await hostHub.InvokeAsync<JsonElement>("SubmitDrawingEdit", Edit(undoId, new { kind = "undo" }));
        Assert.Equal(2, undo.GetProperty("edit").GetProperty("revision").GetInt32());
        var final = (await guest.Snapshot(code)).GetProperty("game").GetProperty("board");
        Assert.Equal(2, final.GetProperty("drawingRevision").GetInt32());
        Assert.Empty(final.GetProperty("strokes").EnumerateArray());
        Assert.Equal([id, undoId], final.GetProperty("drawingEdits").Deserialize<string[]>()!);
    }

    [MongoFact]
    public async Task StaleAndOutOfTurnActionsAreRejected()
    {
        var (host, guest, code) = await StartedMatch();
        await using var hostHub = await host.Connect();
        await using var guestHub = await guest.Connect();
        var start = await host.Snapshot(code);

        await Assert.ThrowsAsync<HubException>(() => guestHub.InvokeAsync("SubmitGameAction", Command(start, code, "cell", 4)));
        await hostHub.InvokeAsync("SubmitGameAction", Command(start, code, "cell", 0));
        // The guest's view is from before the turn changed, so its version is out of order.
        await Assert.ThrowsAsync<HubException>(() => guestHub.InvokeAsync("SubmitGameAction", Command(start, code, "cell", 4)));
    }

    [MongoFact]
    public async Task ConcurrentActionsProduceExactlyOneMove()
    {
        var (host, _, code) = await StartedMatch();
        await using var first = await host.Connect();
        await using var second = await host.Connect();
        var snapshot = await host.Snapshot(code);

        var attempts = new[] { first, second, first, second }
            .Select((hub, i) => Swallow(hub.InvokeAsync("SubmitGameAction", Command(snapshot, code, "cell", i))))
            .ToArray();
        await Task.WhenAll(attempts);

        var after = await host.Snapshot(code);
        var cells = after.GetProperty("game").GetProperty("board").GetProperty("cells").EnumerateArray().Count(c => c.GetInt32() != 0);
        Assert.Equal(1, cells);
        Assert.Equal(snapshot.GetProperty("version").GetInt64() + 1, after.GetProperty("version").GetInt64());
    }

    static async Task Swallow(Task task)
    {
        try
        {
            await task;
        }
        catch (HubException)
        {
            // Losing a race is the expected outcome for all but one attempt.
        }
    }

    [MongoFact]
    public async Task CompletedMatchIsPersistedWithHistoryStatsAndActionLog()
    {
        var (host, guest, code) = await StartedMatch();
        await using var hostHub = await host.Connect();
        await using var guestHub = await guest.Connect();
        int[] hostCells = [0, 1, 2];
        int[] guestCells = [3, 4];
        for (int i = 0; i < 3; i++)
        {
            await hostHub.InvokeAsync("SubmitGameAction", Command(await host.Snapshot(code), code, "cell", hostCells[i]));
            if (i < 2) await guestHub.InvokeAsync("SubmitGameAction", Command(await guest.Snapshot(code), code, "cell", guestCells[i]));
        }

        var final = await host.Snapshot(code);
        Assert.Equal(RoomStatus.Completed, final.GetProperty("room").GetProperty("status").GetString());
        var result = final.GetProperty("result");
        Assert.Equal(host.Id, result.GetProperty("winners")[0].GetString());
        Assert.True(result.GetProperty("xp").GetProperty(host.Id).GetInt32() > result.GetProperty("xp").GetProperty(guest.Id).GetInt32());

        var victories = await host.Get("/api/matches/history?result=Victory");
        Assert.Equal(1, victories.GetProperty("total").GetInt64());
        var defeats = await guest.Get("/api/matches/history?result=Defeat&game=tic-tac-toe");
        Assert.Equal(1, defeats.GetProperty("total").GetInt64());

        var id = result.GetProperty("id").GetString();
        // The history index is declared on "Players._id"; make sure that is the stored shape.
        var raw = await factory.Db.Db.GetCollection<MongoDB.Bson.BsonDocument>("matchResults")
            .Find(new MongoDB.Bson.BsonDocument("_id", id)).SingleAsync();
        Assert.True(raw["Players"][0].AsBsonDocument.Contains("_id"));

        var details = await guest.Get("/api/matches/" + id);
        Assert.Equal(5, details.GetProperty("actions").GetArrayLength());

        var stats = await host.Get("/api/games/tic-tac-toe/stats");
        Assert.Equal(1, stats.GetProperty("wins").GetInt32());
        var me = await host.Get("/api/users/me");
        Assert.Equal(1, me.GetProperty("stats").GetProperty("played").GetInt32());
    }

    [MongoFact]
    public async Task BingoSnapshotsNeverContainOpponentBoards()
    {
        var (host, guest, code) = await StartedMatch("bingo");
        var hostView = (await host.Snapshot(code)).GetProperty("game").GetProperty("board");
        var guestView = (await guest.Snapshot(code)).GetProperty("game").GetProperty("board");
        Assert.False(hostView.TryGetProperty("boards", out _));
        Assert.NotEqual(hostView.GetProperty("cells").ToString(), guestView.GetProperty("cells").ToString());
    }

    [MongoFact]
    public async Task SurrenderEndsTheMatchForTheOpponent()
    {
        var (host, guest, code) = await StartedMatch("penalty-shootout");
        (await guest.Post($"/api/rooms/{code}/surrender")).EnsureSuccessStatusCode();
        var result = (await host.Snapshot(code)).GetProperty("result");
        Assert.Equal(EndReasons.Surrender, result.GetProperty("reason").GetString());
        Assert.Equal(host.Id, result.GetProperty("winners")[0].GetString());
    }

    [MongoFact]
    public async Task RematchCreatesANewSessionAndKeepsTheOldResult()
    {
        var (host, guest, code) = await StartedMatch();
        var firstSession = (await host.Snapshot(code)).GetProperty("room").GetProperty("session").GetString();
        (await guest.Post($"/api/rooms/{code}/surrender")).EnsureSuccessStatusCode();
        (await host.Post($"/api/rooms/{code}/rematch")).EnsureSuccessStatusCode();
        (await guest.Post($"/api/rooms/{code}/rematch")).EnsureSuccessStatusCode();

        var snapshot = await host.Snapshot(code);
        Assert.Equal(RoomStatus.Playing, snapshot.GetProperty("room").GetProperty("status").GetString());
        Assert.NotEqual(firstSession, snapshot.GetProperty("room").GetProperty("session").GetString());
        (await host.Http.GetAsync("/api/matches/" + firstSession)).EnsureSuccessStatusCode();
    }

    [MongoFact]
    public async Task AdminVisibilityAndAvailabilityAreEnforcedByTheBackend()
    {
        var (host, _, code) = await StartedMatch("penalty-shootout");
        var admin = await factory.Register("admin");
        await factory.Promote(admin, Roles.Admin);
        var login = await factory.CreateClient().PostAsJsonAsync("/api/auth/login",
            new { email = admin.Name + "@example.test", password = "correct-horse-battery" });
        var token = (await login.Content.ReadFromJsonAsync<JsonElement>(ArenaFactory.Json)).GetProperty("accessToken").GetString();
        admin.Http.DefaultRequestHeaders.Authorization = new("Bearer", token);

        Assert.Equal(HttpStatusCode.Forbidden, (await host.Http.GetAsync("/api/admin/dashboard")).StatusCode);
        try
        {
            var hide = await admin.Http.PatchAsJsonAsync("/api/admin/games/penalty-shootout/visibility", new { visible = false, featured = false, order = 1 });
            hide.EnsureSuccessStatusCode();
            var games = await host.Get("/api/games");
            Assert.DoesNotContain(games.EnumerateArray(), g => g.GetProperty("id").GetString() == "penalty-shootout");

            var disable = await admin.Http.PatchAsJsonAsync("/api/admin/games/penalty-shootout/availability", new { enabled = false, comingSoon = false, maintenance = false });
            disable.EnsureSuccessStatusCode();
            var newcomer = await factory.Register();
            var blocked = await newcomer.Post("/api/rooms", new { game = "penalty-shootout", capacity = 2, mode = RoomModes.Private });
            Assert.Equal(HttpStatusCode.Conflict, blocked.StatusCode);

            // The match that was already running is not terminated.
            var running = await host.Snapshot(code);
            Assert.Equal(RoomStatus.Playing, running.GetProperty("room").GetProperty("status").GetString());
        }
        finally
        {
            await admin.Http.PatchAsJsonAsync("/api/admin/games/penalty-shootout/visibility", new { visible = true, featured = true, order = 1 });
            await admin.Http.PatchAsJsonAsync("/api/admin/games/penalty-shootout/availability", new { enabled = true, comingSoon = false, maintenance = false });
        }
    }
}
