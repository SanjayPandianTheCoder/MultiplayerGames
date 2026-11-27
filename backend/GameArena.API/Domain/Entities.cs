using GameArena.Games;
using MongoDB.Bson.Serialization.Attributes;

namespace GameArena.API.Domain;

public sealed class Account
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Username { get; set; } = "";
    public string Email { get; set; } = "";
    public string Hash { get; set; } = "";
    public string Name { get; set; } = "";
    public string Avatar { get; set; } = "";
    public string Bio { get; set; } = "";
    public string Country { get; set; } = "";
    public string Role { get; set; } = Roles.Player;
    public string Status { get; set; } = AccountStatus.Active;
    public DateTime Created { get; set; } = DateTime.UtcNow;
    public DateTime LastActive { get; set; } = DateTime.UtcNow;
}

public sealed class Token
{
    public string Id { get; set; } = "";
    public string User { get; set; } = "";
    public string Purpose { get; set; } = "";
    public DateTime Expiry { get; set; }
}

/// <summary>Catalog entry. <see cref="Id"/> is both the game key and the slug.</summary>
public sealed class Catalog
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string ShortDescription { get; set; } = "";
    public string Description { get; set; } = "";
    public string Category { get; set; } = "";
    public string Rules { get; set; } = "";
    public string HowToPlay { get; set; } = "";
    public string Art { get; set; } = "";
    public string Banner { get; set; } = "";
    public int Min { get; set; } = 2;
    public int Max { get; set; } = 2;
    public int[] PlayerCounts { get; set; } = [];
    public int Minutes { get; set; }
    public int Order { get; set; }
    public List<string> Modes { get; set; } = [.. RoomModes.All];
    public bool Visible { get; set; } = true;
    public bool Enabled { get; set; } = true;
    public bool Featured { get; set; } = true;
    public bool ComingSoon { get; set; }
    public bool Maintenance { get; set; }
    /// <summary>Single-player game that runs entirely in the browser. It has no engine and never opens rooms.</summary>
    public bool Solo { get; set; }
    public MatchSettings Defaults { get; set; } = new();
    public int Version { get; set; } = 1;
    public DateTime Created { get; set; } = DateTime.UtcNow;
    public DateTime Updated { get; set; } = DateTime.UtcNow;

    [BsonIgnore]
    public bool Available => Enabled && !ComingSoon && !Maintenance;
}

/// <summary>A room seat. <see cref="Bot"/> is the difficulty of a computer player, or null for a person.</summary>
public sealed record Seat(string Id, string Name, bool Ready = false, string Avatar = "", string? Bot = null)
{
    [BsonIgnore, System.Text.Json.Serialization.JsonIgnore]
    public bool IsBot => Bot != null;
}

/// <summary>A computer player in a session and the difficulty it plays at.</summary>
public sealed record SessionBot(string Id, string Level);

public sealed class Room
{
    public string Id { get; set; } = "";
    public string Game { get; set; } = "";
    public string Host { get; set; } = "";
    public List<Seat> Players { get; set; } = [];
    public int Capacity { get; set; }
    public string Mode { get; set; } = "";
    public string Status { get; set; } = RoomStatus.Waiting;
    public MatchSettings Settings { get; set; } = new();
    public string? Session { get; set; }
    public long Version { get; set; }
    public DateTime Created { get; set; } = DateTime.UtcNow;
}

/// <summary>A single match. <see cref="State"/> is the engine-owned JSON state.</summary>
public sealed class Session
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Room { get; set; } = "";
    public string Game { get; set; } = "";
    public string State { get; set; } = "";
    public string Status { get; set; } = SessionStatus.InProgress;
    public string[] Participants { get; set; } = [];
    public MatchSettings Settings { get; set; } = new();
    public int Turn { get; set; }
    public int Round { get; set; } = 1;
    public string[] Winners { get; set; } = [];
    public DateTime Started { get; set; } = DateTime.UtcNow;
    public DateTime Updated { get; set; } = DateTime.UtcNow;
    public DateTime? Completed { get; set; }
    public DateTime Deadline { get; set; }
    public bool Finished { get; set; }
    public long Version { get; set; }
    /// <summary>Version at which the current turn or round began. Commands older than this are out of order.</summary>
    public long PhaseVersion { get; set; }
    public string? EndReason { get; set; }
    /// <summary>Computer players seated in this match. The bot driver only polls sessions that have some.</summary>
    public List<SessionBot> Bots { get; set; } = [];

    /// <summary>Transient: end the match now with these winners (empty = no winners) instead of asking the engine.</summary>
    [BsonIgnore]
    public string[]? ForceWinners { get; set; }
}

public sealed record MatchResult(
    string Id,
    string Game,
    string Mode,
    Seat[] Players,
    string[] Winners,
    int[] Scores,
    DateTime Started,
    DateTime Completed,
    string Reason,
    Dictionary<string, int>? Xp = null);

public sealed record AcceptedAction(string Id, string Session, string Actor, Move Action, long Version, DateTime Time);

/// <summary>A user's single active room. The unique _id prevents joining two rooms.</summary>
public sealed record RoomClaim(string Id, string Room);

/// <summary>What a player needs to find, reopen or leave the room their claim points at.</summary>
public sealed record CurrentRoom(
    string Code,
    string Game,
    string GameName,
    string Status,
    string Mode,
    int Players,
    int Capacity,
    bool IsHost);

public sealed record Relation(string Id, string From, string To, string Status);

public sealed record Notice(
    string Id,
    string User,
    string From,
    string Text,
    string? Room,
    DateTime Time,
    string Kind = "invite",
    bool Read = false);

public sealed record ChatMessage(string Id, string Room, string User, string Name, string Message, DateTime Time);

public sealed class Report
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Reporter { get; set; } = "";
    public string Subject { get; set; } = "";
    public string Reason { get; set; } = "";
    public string? Room { get; set; }
    public string Status { get; set; } = "Open";
    public DateTime Time { get; set; } = DateTime.UtcNow;
}

public sealed record AuditEntry(string Id, string Actor, string Action, string Subject, DateTime Time);

public sealed record PlatformSettings(
    string Id,
    bool Maintenance = false,
    bool Registration = true,
    int Grace = 60,
    int QueueSeconds = 120,
    int MaxRooms = 500,
    bool Chat = true,
    int WinXp = 30,
    int PlayXp = 10,
    string Announcement = "")
{
    public const string DefaultId = "default";
}

public sealed class PlayerStats
{
    public const string Global = "global";

    public string Id { get; set; } = "";
    public string User { get; set; } = "";
    public string Game { get; set; } = "";
    public int Played { get; set; }
    public int Wins { get; set; }
    public int Losses { get; set; }
    public int Draws { get; set; }
    public int Xp { get; set; }
    public int Streak { get; set; }
    public int BestStreak { get; set; }

    [BsonIgnore]
    public int Level => 1 + Xp / 100;

    public static string Key(string user, string game) => user + "/" + game;
}

public sealed record LeaderEntry(
    string Id,
    string User,
    string Name,
    string Game,
    DateTime Completed,
    int Xp,
    int Wins,
    int Draws,
    int Losses,
    string Mode = "");

public sealed record Achievement(string Id, string Name, string Description);

public sealed record Award(string Id, string User, string Achievement, DateTime Time);

public sealed class ArenaException(string message, int status = 400) : Exception(message)
{
    public int Status => status;
}

public static class Guard
{
    public static void Check(bool valid, string reason, int status = 400)
    {
        if (!valid) throw new ArenaException(reason, status);
    }
}
