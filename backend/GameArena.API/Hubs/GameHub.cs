using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.API.Services;
using GameArena.Games;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using MongoDB.Driver;

namespace GameArena.API.Hubs;

/// <summary>
/// The single realtime endpoint. Methods delegate to services; the caller's identity always comes from the
/// authenticated connection, never from arguments.
/// </summary>
[Authorize]
public sealed class GameHub(
    Database db,
    RoomService rooms,
    MatchService matches,
    ChatService chat,
    SocialService social,
    PresenceTracker tracker,
    AuthService auth) : Hub
{
    string UserId => Context.UserIdentifier ?? throw new HubException("Sign in to continue.");

    public override async Task OnConnectedAsync()
    {
        bool first = tracker.Connect(UserId, Context.ConnectionId);
        await auth.Touch(UserId);
        if (!first) return;
        await Clients.All.SendAsync(HubEvents.PresenceChanged, new { userId = UserId, status = PresenceStatus.Online });
        var room = await ActiveRoom(UserId);
        if (room != null) await Clients.Group(Notifier.RoomGroup(room)).SendAsync(HubEvents.PlayerReconnected, new { room, playerId = UserId });
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        if (!tracker.Disconnect(UserId, Context.ConnectionId)) return;
        await Clients.All.SendAsync(HubEvents.PresenceChanged, new { userId = UserId, status = PresenceStatus.Offline });
        var room = await ActiveRoom(UserId);
        if (room == null) return;
        var grace = (await db.Settings()).Grace;
        await Clients.Group(Notifier.RoomGroup(room)).SendAsync(HubEvents.PlayerDisconnected,
            new { room, playerId = UserId, graceUntil = DateTime.UtcNow.AddSeconds(grace) });
    }

    /// <summary>Joins a waiting room when needed, subscribes to its events and returns the snapshot.</summary>
    public async Task<object> JoinRoom(string code)
    {
        var room = await rooms.Get(code);
        if (!RoomRules.IsMember(room, UserId)) await rooms.Join(UserId, code);
        await Subscribe(code);
        return await rooms.Snapshot(UserId, code);
    }

    /// <summary>Re-subscribes after a refresh or reconnect and returns the authoritative snapshot.</summary>
    public async Task<object> RejoinGame(string code)
    {
        var snapshot = await rooms.Snapshot(UserId, code);
        await Subscribe(code);
        await Clients.OthersInGroup(Notifier.RoomGroup(code)).SendAsync(HubEvents.PlayerReconnected, new { room = code, playerId = UserId });
        return snapshot;
    }

    public Task<object> RequestGameState(string code) => rooms.Snapshot(UserId, code);

    public async Task LeaveRoom(string code)
    {
        await rooms.Leave(UserId, code);
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, Notifier.RoomGroup(code));
    }

    public Task SetReady(string code, bool ready) => rooms.SetReady(UserId, code, ready);
    public Task UpdateRoomSettings(string code, MatchSettings settings) => rooms.UpdateSettings(UserId, code, settings);
    public Task StartGame(string code) => rooms.Start(UserId, code);
    public Task KickPlayer(string code, string userId) => rooms.Kick(UserId, code, userId);
    public Task AddBot(string code, string level) => rooms.AddBot(UserId, code, level);
    public Task TransferHost(string code, string userId) => rooms.TransferHost(UserId, code, userId);
    public Task RequestRematch(string code) => rooms.Rematch(UserId, code);
    public Task AcceptRematch(string code) => rooms.Rematch(UserId, code);
    public Task Surrender(string code) => matches.Surrender(UserId, code);
    public Task SendChatMessage(string code, string message) => chat.Send(UserId, code, message);
    public Task SendReaction(string code, string emoji) => chat.React(UserId, code, emoji);
    public Task InvitePlayer(string code, string userId) => social.Invite(UserId, code, userId);

    public async Task SubmitGameAction(GameCommand command)
    {
        try
        {
            await matches.Act(UserId, command);
        }
        catch (Exception e) when (e is ArenaException or GameRuleException)
        {
            await Clients.Caller.SendAsync(HubEvents.GameActionRejected, new { room = command.Room, actionId = command.ActionId, reason = e.Message });
            throw;
        }
    }

    public async Task<DrawingReceipt> SubmitDrawingEdit(DrawingCommand command)
    {
        try
        {
            return new(await matches.EditDrawing(UserId, command));
        }
        catch (Exception e) when (e is ArenaException or GameRuleException)
        {
            return new(null, e.Message);
        }
    }

    /// <summary>
    /// Relays a move still in progress (e.g. the artist's pen while it moves) to the other players in the room.
    /// High frequency and best effort: clients send it without awaiting a result and the next submitted
    /// action remains authoritative.
    /// </summary>
    public async Task StreamMove(MovePreview preview)
    {
        var relay = await matches.Preview(UserId, preview);
        await Clients.OthersInGroup(Notifier.RoomGroup(preview.Room)).SendAsync(HubEvents.MovePreviewed, relay);
    }

    public async Task SetAway(bool away)
    {
        tracker.SetAway(UserId, away);
        var status = away ? PresenceStatus.Away : PresenceStatus.Online;
        await Clients.All.SendAsync(HubEvents.PresenceChanged, new { userId = UserId, status });
    }

    async Task Subscribe(string code) => await Groups.AddToGroupAsync(Context.ConnectionId, Notifier.RoomGroup(code));

    async Task<string?> ActiveRoom(string user)
    {
        var claim = await db.Claims.Find(x => x.Id == user).FirstOrDefaultAsync();
        return claim?.Room;
    }
}
