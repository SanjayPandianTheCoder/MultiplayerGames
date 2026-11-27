namespace GameArena.API.Infrastructure;

/// <summary>Source-generated, allocation-free log messages.</summary>
public static partial class Log
{
    [LoggerMessage(EventId = 1000, Level = LogLevel.Error, Message = "Request {Method} {Path} failed")]
    public static partial void RequestFailed(ILogger logger, Exception error, string method, string path);

    [LoggerMessage(EventId = 1001, Level = LogLevel.Error, Message = "Hub method {Method} failed")]
    public static partial void HubMethodFailed(ILogger logger, Exception error, string method);

    [LoggerMessage(EventId = 1100, Level = LogLevel.Information, Message = "Recovered {Count} active room claims")]
    public static partial void ClaimsRecovered(ILogger logger, int count);

    [LoggerMessage(EventId = 1101, Level = LogLevel.Warning, Message = "Deadline processing failed and will retry")]
    public static partial void DeadlineLoopFailed(ILogger logger, Exception error);

    [LoggerMessage(EventId = 1102, Level = LogLevel.Debug, Message = "Skipped scheduled operation: {Reason}")]
    public static partial void ScheduledOperationSkipped(ILogger logger, Exception error, string reason);

    [LoggerMessage(EventId = 1103, Level = LogLevel.Debug, Message = "Bot {Bot} move in session {Session} was not applied: {Reason}")]
    public static partial void BotMoveSkipped(ILogger logger, string bot, string session, string reason);

    [LoggerMessage(EventId = 1104, Level = LogLevel.Warning, Message = "Bot {Bot} failed to choose a move in session {Session}")]
    public static partial void BotFailed(ILogger logger, Exception error, string bot, string session);

    [LoggerMessage(EventId = 1200, Level = LogLevel.Error, Message = "Password reset email could not be sent")]
    public static partial void ResetMailFailed(ILogger logger, Exception error);

    [LoggerMessage(EventId = 1300, Level = LogLevel.Information, Message = "Promoted {Email} to SuperAdmin")]
    public static partial void AdminPromoted(ILogger logger, string email);
}
