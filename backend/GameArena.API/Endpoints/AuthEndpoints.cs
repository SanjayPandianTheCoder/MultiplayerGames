using GameArena.API.Domain;
using GameArena.API.Services;

namespace GameArena.API.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this RouteGroupBuilder api)
    {
        var auth = api.MapGroup("/auth").WithTags("Authentication").RequireRateLimiting(Policies.AuthRateLimit);

        auth.MapPost("/register", async (Registration input, AuthService service, HttpContext context) =>
            await service.Issue(await service.Register(input), context));

        auth.MapPost("/login", async (LoginRequest input, AuthService service, HttpContext context) =>
            await service.Issue(await service.Login(input), context));

        auth.MapPost("/refresh", async (AuthService service, HttpContext context) =>
            await service.Issue(await service.Refresh(context.Request.Cookies[AuthService.RefreshCookie]), context));

        auth.MapPost("/logout", async (AuthService service, HttpContext context) =>
        {
            await service.Consume(context.Request.Cookies[AuthService.RefreshCookie]);
            context.Response.Cookies.Delete(AuthService.RefreshCookie, new CookieOptions
            {
                Path = AuthService.RefreshCookiePath,
                HttpOnly = true,
                Secure = true,
                SameSite = SameSiteMode.Strict,
            });
            return Results.NoContent();
        });

        auth.MapPost("/forgot-password", async (EmailRequest input, AuthService service) =>
        {
            await service.Forgot(input.Email);
            return Results.NoContent();
        });

        auth.MapPost("/reset-password", async (ResetRequest input, AuthService service) =>
        {
            await service.Reset(input.Token, input.Password);
            return Results.NoContent();
        });
    }
}
