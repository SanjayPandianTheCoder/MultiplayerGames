using GameArena.Games;

namespace GameArena.API.Domain;

public sealed record Registration(string Username, string Email, string Password);
public sealed record LoginRequest(string Email, string Password);
public sealed record EmailRequest(string Email);
public sealed record ResetRequest(string Token, string Password);
public sealed record PasswordChange(string Current, string Next);
public sealed record ProfileUpdate(string Name, string Bio, string Country, string Avatar);

public sealed record CreateRoomRequest(string Game, int Capacity, string Mode, MatchSettings? Settings);
public sealed record JoinRequest(string Code);

/// <summary>Seats a computer player. <see cref="Level"/> is Easy, Medium or Hard.</summary>
public sealed record AddBotRequest(string Level);

/// <summary>Starts a private match against bots at once: the caller takes one seat and bots fill the rest.</summary>
public sealed record PracticeRequest(string Game, int Capacity, string Level, MatchSettings? Settings);

/// <summary>A game action. <see cref="Version"/> is the snapshot version the client acted on.</summary>
public sealed record GameCommand(string Room, string Session, long Version, string ActionId, Move Move);

/// <summary>
/// A live, unpersisted preview of a move still in progress (e.g. a stroke being drawn). A null
/// <see cref="Move"/> withdraws the caller's current preview.
/// </summary>
public sealed record MovePreview(string Room, string Session, Move? Move, int? Round = null, string? Id = null);

public sealed record DrawingCommand(string Room, string Session, int Round, string ActionId, Move Move);
public sealed record DrawingEdit(string Room, string Session, int Round, int Revision, string Id, Move Move);
public sealed record DrawingReceipt(DrawingEdit? Edit, string? Rejected = null);

public sealed record FriendRequest(string User, string? Room = null, string? Message = null);
public sealed record ValueRequest(string Value);
public sealed record VisibilityUpdate(bool Visible, bool Featured, int Order);
public sealed record AvailabilityUpdate(bool Enabled, bool ComingSoon, bool Maintenance);

public sealed record HistoryQuery(string? Game, string? Result, string? Mode, DateTime? From, DateTime? To, int Page = 0);

public sealed record Paged<T>(IReadOnlyList<T> Items, int Page, int PageSize, long Total);
