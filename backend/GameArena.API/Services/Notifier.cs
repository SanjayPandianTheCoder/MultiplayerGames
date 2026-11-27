using GameArena.API.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace GameArena.API.Services;

/// <summary>Sends SignalR events from services. Payloads must never contain private game state.</summary>
public sealed class Notifier(IHubContext<GameHub> hub)
{
    public static string RoomGroup(string room) => "room:" + room;

    public Task ToRoom(string room, string eventName, object payload) =>
        hub.Clients.Group(RoomGroup(room)).SendAsync(eventName, payload);

    public Task ToUser(string user, string eventName, object payload) =>
        hub.Clients.User(user).SendAsync(eventName, payload);

    public Task ToUsers(IEnumerable<string> users, string eventName, object payload) =>
        hub.Clients.Users(users.ToList()).SendAsync(eventName, payload);

    public Task ToAll(string eventName, object? payload = null) =>
        payload == null ? hub.Clients.All.SendAsync(eventName) : hub.Clients.All.SendAsync(eventName, payload);
}
