using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.Games;
using MongoDB.Driver;

namespace GameArena.API.Middleware;

/// <summary>Maps exceptions to a status code and a message that is safe to show users.</summary>
public static class ErrorTranslator
{
    public const string GenericMessage = "Request failed. Please try again.";

    /// <summary>Returns null for unexpected errors, which must be logged and reported generically.</summary>
    public static (int Status, string Message)? Translate(Exception error) => error switch
    {
        ArenaException arena => (arena.Status, arena.Message),
        GameRuleException rule => (StatusCodes.Status400BadRequest, rule.Message),
        MongoWriteException write when write.WriteError.Category == ServerErrorCategory.DuplicateKey =>
            (StatusCodes.Status409Conflict, "That already exists, or you are already in another room."),
        BadHttpRequestException => (StatusCodes.Status400BadRequest, "Invalid request."),
        FluentValidation.ValidationException validation => (StatusCodes.Status400BadRequest, validation.Errors.FirstOrDefault()?.ErrorMessage ?? "Invalid request."),
        _ => null,
    };
}

/// <summary>Returns <c>{ error }</c> JSON for every failure and never leaks stack traces.</summary>
public sealed class ErrorHandlingMiddleware(RequestDelegate next, ILogger<ErrorHandlingMiddleware> log)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (Exception error) when (!context.Response.HasStarted)
        {
            var known = ErrorTranslator.Translate(error);
            if (known == null) Log.RequestFailed(log, error, context.Request.Method, context.Request.Path);
            var (status, message) = known ?? (StatusCodes.Status500InternalServerError, ErrorTranslator.GenericMessage);
            context.Response.StatusCode = status;
            await context.Response.WriteAsJsonAsync(new { error = message }, context.RequestAborted);
        }
    }
}
