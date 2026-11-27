using GameArena.API.Domain;
using GameArena.API.Endpoints;
using GameArena.API.Hubs;
using GameArena.API.Infrastructure;
using GameArena.API.Middleware;
using Microsoft.AspNetCore.HttpOverrides;
using MongoDB.Driver;

namespace GameArena.API.Extensions;

public static class PipelineExtensions
{
    public static WebApplication UseArenaPipeline(this WebApplication app)
    {
        app.UseMiddleware<ErrorHandlingMiddleware>();
        if (app.Configuration.GetValue<bool>("ForwardedHeaders"))
        {
            // Only enable behind a trusted reverse proxy that sets these headers.
            app.UseForwardedHeaders(new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto });
        }
        if (!app.Environment.IsDevelopment()) app.UseHsts();
        app.Use(async (context, next) =>
        {
            context.Response.Headers.XContentTypeOptions = "nosniff";
            context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            context.Response.Headers.XFrameOptions = "DENY";
            await next();
        });
        app.UseCors(ServiceRegistration.CorsPolicy);
        app.UseRateLimiter();
        app.UseAuthentication();
        app.UseAuthorization();
        app.UseDefaultFiles();
        app.UseStaticFiles();
        app.UseSwagger();
        app.UseSwaggerUI();
        return app;
    }

    public static WebApplication MapArenaEndpoints(this WebApplication app)
    {
        app.MapHub<GameHub>(ServiceRegistration.HubPath).RequireAuthorization();
        var api = app.MapGroup("/api");
        var user = api.MapGroup("").RequireAuthorization();
        api.MapAuthEndpoints();
        api.MapGameEndpoints(user);
        api.MapRoomEndpoints(user);
        user.MapMatchEndpoints();
        user.MapUserEndpoints();
        api.MapLeaderboardEndpoints();
        api.MapAdminEndpoints();
        // Unknown /api routes must 404 as JSON rather than fall through to the SPA.
        api.MapFallback(() => Results.NotFound(new { error = "Endpoint not found." }));
        app.MapFallbackToFile("index.html");
        return app;
    }

    /// <summary>
    /// Operator bootstrap: promotes an already registered account to SuperAdmin. No default admin is ever seeded.
    /// Usage: ADMIN_EMAIL=you@example.com dotnet run -- --promote-admin
    /// </summary>
    public static async Task<bool> TryPromoteAdmin(this WebApplication app, string[] args)
    {
        if (!args.Contains("--promote-admin")) return false;
        var email = Environment.GetEnvironmentVariable("ADMIN_EMAIL") ?? Environment.GetEnvironmentVariable("ARENA_ADMIN_EMAIL")
            ?? throw new InvalidOperationException("Set ADMIN_EMAIL to the registered account's email.");
        var db = app.Services.GetRequiredService<Database>();
        var normalized = email.Trim().ToLowerInvariant();
        var result = await db.Users.UpdateOneAsync(x => x.Email == normalized, Builders<Account>.Update.Set(x => x.Role, Roles.SuperAdmin));
        if (result.MatchedCount != 1) throw new InvalidOperationException("Register the account first, then promote it.");
        await db.Audited("operator", "promote-admin", normalized);
        Log.AdminPromoted(app.Logger, normalized);
        return true;
    }
}
