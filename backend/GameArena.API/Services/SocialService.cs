using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>
/// Friendships are stored as one edge per pair with a canonical id, so a request, a friendship and a block
/// can never coexist for the same two players.
/// </summary>
public sealed class SocialService(Database db, PresenceService presence, Notifier notify)
{
    const int MaxFriends = 200;
    const int MaxReportLength = 280;

    static string PairId(string a, string b) => string.CompareOrdinal(a, b) < 0 ? a + "/" + b : b + "/" + a;

    public async Task<IEnumerable<object>> Friends(string user)
    {
        var edges = await db.Friendships.Find(x => x.From == user || x.To == user).Limit(MaxFriends).ToListAsync();
        // Hide blocks placed by the other player.
        edges = edges.FindAll(x => x.Status != FriendStatus.Blocked || x.From == user);
        var ids = edges.ConvertAll(x => Other(x, user));
        var accounts = await db.Users.Find(x => ids.Contains(x.Id)).ToListAsync();
        var statuses = await presence.Statuses(ids);
        return edges
            .Where(edge => accounts.Exists(a => a.Id == Other(edge, user)))
            .Select(edge =>
            {
                var other = Other(edge, user);
                var status = edge.Status == FriendStatus.Friends ? statuses[other] : PresenceStatus.Offline;
                return (object)new
                {
                    edge = new { edge.From, edge.To, edge.Status },
                    player = AccountViews.Public(accounts.First(a => a.Id == other)),
                    status,
                    online = status != PresenceStatus.Offline,
                };
            });
    }

    public async Task Change(string user, string op, FriendRequest input)
    {
        Guard.Check(user != input.User && await db.Users.Find(x => x.Id == input.User).AnyAsync(), "Choose another player.");
        switch (op)
        {
            case "invite":
                await Invite(user, input.Room ?? "", input.User);
                return;
            case "report":
                await Report(user, input.User, input.Message, input.Room);
                return;
            default:
                await ChangeEdge(user, op, input.User);
                break;
        }
        await notify.ToUser(input.User, HubEvents.NotificationReceived, new { kind = "friends", text = "" });
    }

    async Task ChangeEdge(string user, string op, string other)
    {
        string key = PairId(user, other);
        await db.Transaction(async tx =>
        {
            var edge = await db.Friendships.Find(tx, x => x.Id == key).SingleOrDefaultAsync();
            switch (op)
            {
                case "request":
                    Guard.Check(edge == null, "You already have a relationship with this player.");
                    await db.Friendships.InsertOneAsync(tx, new(key, user, other, FriendStatus.Pending));
                    break;
                case "accept":
                    Guard.Check(edge is { Status: FriendStatus.Pending } && edge.To == user, "There is no request to accept.");
                    await db.Friendships.ReplaceOneAsync(tx, x => x.Id == key, edge with { Status = FriendStatus.Friends });
                    break;
                case "block":
                    Guard.Check(edge?.Status != FriendStatus.Blocked || edge.From == user, "Player unavailable.");
                    await db.Friendships.ReplaceOneAsync(tx, x => x.Id == key, new(key, user, other, FriendStatus.Blocked),
                        new ReplaceOptions { IsUpsert = true });
                    break;
                default:
                    Guard.Check(CanDelete(op, edge, user), "That change is not possible.");
                    await db.Friendships.DeleteOneAsync(tx, x => x.Id == key);
                    break;
            }
        });
    }

    static bool CanDelete(string op, Relation? edge, string user) => op switch
    {
        "unblock" => edge is { Status: FriendStatus.Blocked } && edge.From == user,
        "remove" => edge is { Status: FriendStatus.Friends },
        "cancel" => edge is { Status: FriendStatus.Pending } && edge.From == user,
        "reject" => edge is { Status: FriendStatus.Pending } && edge.To == user,
        _ => false,
    };

    public async Task Invite(string user, string code, string invitee)
    {
        var edge = await db.Friendships.Find(x => x.Id == PairId(user, invitee)).SingleOrDefaultAsync();
        Guard.Check(edge?.Status == FriendStatus.Friends, "You can only invite friends.");
        var room = await RoomRules.Load(db, code);
        RoomRules.RequireMember(room, user);
        Guard.Check(room.Status == RoomStatus.Waiting && room.Players.Count < room.Capacity, "This room is not accepting players.");
        var sender = await db.Users.Find(x => x.Id == user).SingleAsync();
        var text = $"{sender.Name} invited you to play";
        await db.Notifications.InsertOneAsync(new(Guid.NewGuid().ToString("N"), invitee, user, text, room.Id, DateTime.UtcNow));
        await notify.ToUser(invitee, HubEvents.InvitationReceived,
            new { room = room.Id, game = room.Game, from = new { id = sender.Id, name = sender.Name } });
    }

    async Task Report(string user, string subject, string? reason, string? room)
    {
        var text = reason?.Trim() ?? "";
        Guard.Check(text.Length is > 0 and <= MaxReportLength, "Describe the problem in up to 280 characters.");
        await db.Reports.InsertOneAsync(new Report { Reporter = user, Subject = subject, Reason = text, Room = room });
    }

    public Task<List<Notice>> Notifications(string user) =>
        db.Notifications.Find(x => x.User == user).SortByDescending(x => x.Time).Limit(50).ToListAsync();

    public Task MarkRead(string user) =>
        db.Notifications.UpdateManyAsync(x => x.User == user && !x.Read, Builders<Notice>.Update.Set(x => x.Read, true));

    public async Task<List<string>> FriendIds(string user)
    {
        var edges = await db.Friendships
            .Find(x => x.Status == FriendStatus.Friends && (x.From == user || x.To == user))
            .ToListAsync();
        return edges.ConvertAll(x => Other(x, user));
    }

    static string Other(Relation edge, string user) => edge.From == user ? edge.To : edge.From;
}
