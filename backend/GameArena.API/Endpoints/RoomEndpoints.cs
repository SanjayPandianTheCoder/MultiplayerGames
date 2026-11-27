using System.Security.Claims;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.API.Services;
using GameArena.Games;
using MongoDB.Driver;

namespace GameArena.API.Endpoints;

public static class RoomEndpoints
{
    const int PublicRoomLimit = 100;

    public static void MapRoomEndpoints(this RouteGroupBuilder api, RouteGroupBuilder user)
    {
        api.MapGet("/rooms/public", PublicRooms).WithTags("Rooms");

        var rooms = user.MapGroup("/rooms").WithTags("Rooms");
        rooms.MapPost("/", (CreateRoomRequest input, ClaimsPrincipal principal, RoomService service) =>
        {
            Validation.Ensure(new CreateRoomValidator(), input);
            return service.Create(principal.UserId(), input);
        });
        rooms.MapPost("/practice", (PracticeRequest input, ClaimsPrincipal principal, RoomService service) =>
            service.Practice(principal.UserId(), input));
        rooms.MapPost("/join", (JoinRequest input, ClaimsPrincipal principal, RoomService service) =>
            service.Join(principal.UserId(), input.Code.Trim().ToUpperInvariant()));
        // Literal segment, so it takes precedence over /{code}.
        rooms.MapGet("/current", async (ClaimsPrincipal principal, RoomService service) =>
            Results.Ok(await service.Current(principal.UserId())));
        rooms.MapGet("/{code}", (string code, ClaimsPrincipal principal, RoomService service) =>
            service.Snapshot(principal.UserId(), code));
        rooms.MapGet("/{code}/chat", (string code, ClaimsPrincipal principal, ChatService chat) =>
            chat.Recent(principal.UserId(), code));
        rooms.MapPatch("/{code}/settings", async (string code, MatchSettings settings, ClaimsPrincipal principal, RoomService service) =>
        {
            await service.UpdateSettings(principal.UserId(), code, settings);
            return Results.NoContent();
        });
        // Literal segment, so it takes precedence over /{code}/{op}. Remove a bot with the kick operation.
        rooms.MapPost("/{code}/bots", async (string code, AddBotRequest input, ClaimsPrincipal principal, RoomService service) =>
            await service.AddBot(principal.UserId(), code, input.Level));
        rooms.MapPost("/{code}/{op}", async (string code, string op, string? target, ClaimsPrincipal principal,
            RoomService service, MatchService matches) =>
        {
            await RunOperation(principal.UserId(), code, op, target ?? "", service, matches);
            return Results.NoContent();
        });
    }

    static Task RunOperation(string user, string code, string op, string target, RoomService rooms, MatchService matches) =>
        op switch
        {
            "leave" => rooms.Leave(user, code),
            "ready" => rooms.SetReady(user, code, true),
            "unready" => rooms.SetReady(user, code, false),
            "start" => rooms.Start(user, code),
            "transfer" => rooms.TransferHost(user, code, target),
            "kick" => rooms.Kick(user, code, target),
            "rematch" => rooms.Rematch(user, code),
            "surrender" => matches.Surrender(user, code),
            _ => throw new ArenaException("Unknown room operation.", 404),
        };

    static async Task<List<Room>> PublicRooms(Database db)
    {
        var rooms = await db.Rooms
            .Find(x => x.Status == RoomStatus.Waiting && x.Mode == RoomModes.Public)
            .SortByDescending(x => x.Created)
            .Limit(PublicRoomLimit)
            .ToListAsync();
        return rooms.FindAll(x => x.Players.Count < x.Capacity);
    }
}
