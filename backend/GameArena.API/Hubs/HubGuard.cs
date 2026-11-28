using System.Collections.Concurrent;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.API.Middleware;
using Microsoft.AspNetCore.SignalR;
using MongoDB.Driver;

namespace GameArena.API.Hubs;

/// <summary>
/// Runs before every hub invocation: per-user rate limiting, rejecting suspended accounts and turning
/// domain errors into safe client messages. Unexpected exceptions are logged, never exposed.
/// </summary>
public sealed class HubGuard(Database db, ILogger<HubGuard> log) : IHubFilter
{
    const int MaxCallsPerWindow = 75;
    // Live move previews (a stroke streamed while drawing) arrive ~15 times a second, so they get their own budget.
    const int MaxPreviewsPerWindow = 250;
    const int MaxDrawingEditsPerWindow = 180;
    static readonly TimeSpan Window = TimeSpan.FromSeconds(10);

    readonly ConcurrentDictionary<string, (DateTime Start, int Count)> windows = new();

    public async ValueTask<object?> InvokeMethodAsync(
        HubInvocationContext invocationContext,
        Func<HubInvocationContext, ValueTask<object?>> next)
    {
        var user = invocationContext.Context.UserIdentifier ?? throw new HubException("Sign in to continue.");
        bool preview = invocationContext.HubMethodName == nameof(GameHub.StreamMove);
        bool drawing = invocationContext.HubMethodName == nameof(GameHub.SubmitDrawingEdit);
        var key = preview ? "preview:" + user : drawing ? "drawing:" + user : user;
        int limit = preview ? MaxPreviewsPerWindow : drawing ? MaxDrawingEditsPerWindow : MaxCallsPerWindow;
        if (IsRateLimited(key, limit))
            throw new HubException("Too many requests. Try again shortly.");
        bool active = await db.Users.Find(x => x.Id == user && x.Status == AccountStatus.Active).AnyAsync();
        if (!active) throw new HubException("Account unavailable.");

        try
        {
            return await next(invocationContext);
        }
        catch (Exception e) when (e is not HubException)
        {
            var known = ErrorTranslator.Translate(e);
            if (known == null) Log.HubMethodFailed(log, e, invocationContext.HubMethodName);
            throw new HubException(known?.Message ?? ErrorTranslator.GenericMessage);
        }
    }

    bool IsRateLimited(string key, int limit)
    {
        var now = DateTime.UtcNow;
        var window = windows.AddOrUpdate(
            key,
            (now, 1),
            (_, current) => current.Start < now - Window ? (now, 1) : (current.Start, current.Count + 1));
        return window.Count > limit;
    }
}
