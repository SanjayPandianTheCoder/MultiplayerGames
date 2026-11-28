namespace GameArena.API.Domain;

public static class Roles
{
    public const string Player = "Player";
    public const string Moderator = "Moderator";
    public const string Admin = "Admin";
    public const string SuperAdmin = "SuperAdmin";

    public static readonly string[] Assignable = [Player, Moderator, Admin];
}

public static class AccountStatus
{
    public const string Active = "Active";
    public const string Suspended = "Suspended";
    public const string Banned = "Banned";

    public static readonly string[] All = [Active, Suspended, Banned];
}

public static class RoomModes
{
    public const string Quick = "Quick";
    public const string Private = "Private";
    public const string Public = "Public";

    public static readonly string[] All = [Quick, Private, Public];
}

public static class RoomStatus
{
    public const string Waiting = "Waiting";
    public const string Playing = "Playing";
    public const string Completed = "Completed";
    public const string Closed = "Closed";
}

public static class SessionStatus
{
    public const string InProgress = "InProgress";
    public const string Completed = "Completed";
    public const string Abandoned = "Abandoned";
    public const string Cancelled = "Cancelled";
}

/// <summary>Why a match ended. Stored on <see cref="MatchResult.Reason"/>.</summary>
public static class EndReasons
{
    public const string Completed = "Completed";
    public const string Surrender = "Surrender";
    public const string Disconnected = "Disconnected";
    public const string Abandoned = "Abandoned";
    public const string Cancelled = "Cancelled";

    /// <summary>Ends that award no statistics or experience.</summary>
    public static bool IsVoid(string reason) => reason is Cancelled or Abandoned;
}

public static class PresenceStatus
{
    public const string Online = "Online";
    public const string Offline = "Offline";
    public const string InLobby = "InLobby";
    public const string InGame = "InGame";
    public const string Matchmaking = "Matchmaking";
    public const string Away = "Away";
}

public static class FriendStatus
{
    public const string Pending = "Pending";
    public const string Friends = "Friends";
    public const string Blocked = "Blocked";
}

public static class MatchOutcomes
{
    public const string Victory = "Victory";
    public const string Defeat = "Defeat";
    public const string Draw = "Draw";
    public const string Cancelled = "Cancelled";
}

public static class Collections
{
    public const string Users = "users";
    public const string RefreshTokens = "refreshTokens";
    public const string Games = "games";
    public const string Rooms = "gameRooms";
    public const string Sessions = "gameSessions";
    public const string Actions = "gameActions";
    public const string Results = "matchResults";
    public const string Claims = "playerClaims";
    public const string Stats = "playerGameStats";
    public const string Leaderboard = "leaderboardEntries";
    public const string Friendships = "friendships";
    public const string Notifications = "notifications";
    public const string Chat = "chatMessages";
    public const string Achievements = "achievements";
    public const string UserAchievements = "userAchievements";
    public const string Reports = "playerReports";
    public const string Audit = "adminAuditLogs";
    public const string Settings = "platformSettings";
    public const string RareOrbitCounts = "rareOrbitCounts";
    public const string RareOrbitPlays = "rareOrbitPlays";
}

/// <summary>Server-to-client SignalR event names. Mirrored in the frontend constants.</summary>
public static class HubEvents
{
    public const string RoomUpdated = "RoomUpdated";
    public const string PlayerJoined = "PlayerJoined";
    public const string PlayerLeft = "PlayerLeft";
    public const string PlayerReadyChanged = "PlayerReadyChanged";
    public const string HostChanged = "HostChanged";
    public const string GameStarted = "GameStarted";
    public const string GameStateUpdated = "GameStateUpdated";
    public const string TurnChanged = "TurnChanged";
    public const string TimerUpdated = "TimerUpdated";
    public const string GameActionRejected = "GameActionRejected";
    public const string MovePreviewed = "MovePreviewed";
    public const string DrawingEdited = "DrawingEdited";
    public const string PlayerDisconnected = "PlayerDisconnected";
    public const string PlayerReconnected = "PlayerReconnected";
    public const string GameEnded = "GameEnded";
    public const string MatchFound = "MatchFound";
    public const string InvitationReceived = "InvitationReceived";
    public const string RematchRequested = "RematchRequested";
    public const string RematchStarted = "RematchStarted";
    public const string ChatMessageReceived = "ChatMessageReceived";
    public const string ReactionReceived = "ReactionReceived";
    public const string NotificationReceived = "NotificationReceived";
    public const string PresenceChanged = "PresenceChanged";
    public const string CatalogUpdated = "CatalogUpdated";
}

/// <summary>Computer players. Their ids carry a prefix that generated account ids (32 hex digits) never have.</summary>
public static class BotPlayers
{
    public const string Prefix = "bot-";
    public const string Avatar = "🤖";

    /// <summary>Enough distinct names to fill the largest room.</summary>
    public static readonly string[] Names = ["Byte", "Pixel", "Gizmo", "Sprocket", "Widget", "Nova", "Bolt", "Echo", "Cog", "Glitch"];

    public static bool IsBot(string id) => id.StartsWith(Prefix, StringComparison.Ordinal);
}
