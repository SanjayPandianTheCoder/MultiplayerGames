using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>Derives rich presence (InLobby, InGame, Matchmaking, Away) from connections and room claims.</summary>
public sealed class PresenceService(Database db, PresenceTracker tracker)
{
    public async Task<Dictionary<string, string>> Statuses(IReadOnlyCollection<string> users)
    {
        var result = users.Distinct().ToDictionary(u => u, _ => PresenceStatus.Offline);
        var online = result.Keys.Where(tracker.IsOnline).ToArray();
        if (online.Length == 0) return result;

        var claims = await db.Claims.Find(x => online.Contains(x.Id)).ToListAsync();
        var roomIds = claims.Select(c => c.Room).Distinct().ToArray();
        var rooms = await db.Rooms.Find(x => roomIds.Contains(x.Id)).Project(x => new { x.Id, x.Status, x.Mode }).ToListAsync();

        foreach (var user in online)
        {
            var claim = claims.Find(c => c.Id == user);
            var room = claim == null ? null : rooms.Find(r => r.Id == claim.Room);
            result[user] = Describe(user, room?.Status, room?.Mode);
        }
        return result;
    }

    public async Task<string> Status(string user) => (await Statuses([user]))[user];

    string Describe(string user, string? roomStatus, string? mode)
    {
        if (roomStatus == RoomStatus.Playing) return PresenceStatus.InGame;
        if (roomStatus == RoomStatus.Waiting) return mode == RoomModes.Quick ? PresenceStatus.Matchmaking : PresenceStatus.InLobby;
        return tracker.IsAway(user) ? PresenceStatus.Away : PresenceStatus.Online;
    }
}
