using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>Room checks shared by the lobby, match and chat services.</summary>
public static class RoomRules
{
    public static async Task<Room> Load(Database db, string code) =>
        await db.Rooms.Find(x => x.Id == code).SingleOrDefaultAsync() ?? throw new ArenaException("Room not found.", 404);

    public static bool IsMember(Room room, string user) => room.Players.Exists(p => p.Id == user);

    public static void RequireMember(Room room, string user) =>
        Guard.Check(IsMember(room, user), "Join this room first.", 403);

    public static void RequireHost(Room room, string user) =>
        Guard.Check(room.Host == user, "Only the host can do that.", 403);

    public static void RequireWaiting(Room room) =>
        Guard.Check(room.Status == RoomStatus.Waiting, "The match has already started.", 409);

    public static Seat SeatFor(Account account, bool ready) => new(account.Id, account.Name, ready, account.Avatar);
}
