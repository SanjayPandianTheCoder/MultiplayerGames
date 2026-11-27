using System.Security.Claims;
using GameArena.API.Domain;

namespace GameArena.API.Endpoints;

public static class Policies
{
    public const string Admin = "Admin";
    public const string Staff = "Staff";
    public const string AuthRateLimit = "auth";
}

public static class PrincipalExtensions
{
    /// <summary>The authenticated user id. Endpoints never accept the caller's id from the request.</summary>
    public static string UserId(this ClaimsPrincipal principal) =>
        principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? throw new ArenaException("Sign in to continue.", 401);

    public static string? OptionalUserId(this ClaimsPrincipal principal) =>
        principal.FindFirstValue(ClaimTypes.NameIdentifier);
}

public static class Paging
{
    public const int DefaultSize = 20;
    public const int MaxPage = 10_000;

    public static int Clamp(int? page) => Math.Clamp(page ?? 0, 0, MaxPage);
}
