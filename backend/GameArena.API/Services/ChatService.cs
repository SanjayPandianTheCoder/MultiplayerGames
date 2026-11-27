using System.Text;
using System.Text.RegularExpressions;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>Lobby and in-game chat with length limits, rate limiting, duplicate suppression and word filtering.</summary>
public sealed partial class ChatService(Database db, Notifier notify, IConfiguration config)
{
    public const int MaxLength = 280;
    const int BurstLimit = 5;
    static readonly TimeSpan BurstWindow = TimeSpan.FromSeconds(10);
    const int HistorySize = 50;

    public static readonly string[] Reactions = ["👍", "👏", "😂", "😮", "🔥", "😢", "🎉", "❤️"];

    readonly string[] blockedWords = config.GetSection("Chat:BlockedWords").Get<string[]>() ?? ["idiot", "stupid", "loser"];

    public async Task<ChatMessage> Send(string user, string code, string message)
    {
        var room = await RoomRules.Load(db, code);
        RoomRules.RequireMember(room, user);
        Guard.Check((await db.Settings()).Chat, "Chat is turned off right now.", 403);
        var text = Clean(message);
        Guard.Check(text.Length is > 0 and <= MaxLength, "Messages need 1–280 characters.");

        var since = DateTime.UtcNow - BurstWindow;
        var recent = await db.Chat.Find(x => x.User == user && x.Time > since).SortByDescending(x => x.Time).Limit(BurstLimit).ToListAsync();
        Guard.Check(recent.Count < BurstLimit, "Please slow down.", 429);
        Guard.Check(recent.Count == 0 || recent[0].Message != text || recent[0].Room != code, "You just sent that.", 429);

        var name = room.Players.First(p => p.Id == user).Name;
        var chat = new ChatMessage(Guid.NewGuid().ToString("N"), code, user, name, Moderate(text), DateTime.UtcNow);
        await db.Chat.InsertOneAsync(chat);
        await notify.ToUsers(room.Players.Select(p => p.Id), HubEvents.ChatMessageReceived, chat);
        return chat;
    }

    public async Task React(string user, string code, string emoji)
    {
        Guard.Check(Reactions.Contains(emoji), "Choose one of the available reactions.");
        var room = await RoomRules.Load(db, code);
        RoomRules.RequireMember(room, user);
        var name = room.Players.First(p => p.Id == user).Name;
        await notify.ToRoom(code, HubEvents.ReactionReceived, new { room = code, user, name, emoji });
    }

    public async Task<List<ChatMessage>> Recent(string user, string code)
    {
        var room = await RoomRules.Load(db, code);
        RoomRules.RequireMember(room, user);
        var latest = await db.Chat.Find(x => x.Room == code).SortByDescending(x => x.Time).Limit(HistorySize).ToListAsync();
        latest.Reverse();
        return latest;
    }

    /// <summary>Removes control characters and collapses whitespace. React escapes output, so no HTML encoding here.</summary>
    static string Clean(string? message)
    {
        if (string.IsNullOrWhiteSpace(message)) return "";
        var builder = new StringBuilder(message.Length);
        foreach (var c in message.Where(c => !char.IsControl(c))) builder.Append(c);
        return Whitespace().Replace(builder.ToString(), " ").Trim();
    }

    string Moderate(string text) =>
        blockedWords.Aggregate(text, (current, word) =>
            Regex.Replace(current, $@"\b{Regex.Escape(word)}\b", new string('*', word.Length), RegexOptions.IgnoreCase, TimeSpan.FromMilliseconds(50)));

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();
}
