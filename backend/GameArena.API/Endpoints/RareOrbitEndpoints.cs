using System.Globalization;
using System.Security.Claims;
using System.Security.Cryptography;
using GameArena.API.Services;
using GameArena.Games;
using Microsoft.AspNetCore.DataProtection;

namespace GameArena.API.Endpoints;

/// <summary>
/// Solo Rare Orbit. Prompts are public; answers are not, so each prompt is started with a signed token that
/// carries the prompt and the start time. Answers arriving after the answer time (plus a little grace) are
/// rejected, which stops players from looking answers up. Daily answers from signed-in players feed live rarity.
/// </summary>
public static class RareOrbitEndpoints
{
    public const int Seconds = 25;
    static readonly TimeSpan Grace = TimeSpan.FromSeconds(5);

    sealed record StartRequest(string? Prompt, bool Daily);
    sealed record AnswerRequest(string? Token, string? Text);

    public static void MapRareOrbit(this RouteGroupBuilder games)
    {
        var orbit = games.MapGroup("/rare-orbit");
        orbit.MapGet("/daily", (HttpContext context) =>
        {
            context.Response.Headers.CacheControl = "no-store";
            return Round(PromptBank.Daily(Today()), Day(Today()));
        });
        orbit.MapPost("/practice", () => Round(PromptBank.Pick(PromptBank.DailyCount, RandomNumberGenerator.GetInt32), null));
        orbit.MapPost("/start", (StartRequest body, IDataProtectionProvider protection) =>
        {
            if (body.Prompt is null || PromptBank.Find(body.Prompt) is null) return Error("Unknown prompt.");
            string day = "";
            if (body.Daily)
            {
                day = Day(Today());
                if (!PromptBank.Daily(Today()).Contains(body.Prompt)) return Error("A new daily round is available. Reload it.");
            }
            var payload = string.Join('|', body.Prompt, day, DateTime.UtcNow.Ticks.ToString(CultureInfo.InvariantCulture));
            return Results.Ok(new { token = Protector(protection).Protect(payload), seconds = Seconds });
        });
        orbit.MapPost("/answer", async (AnswerRequest body, IDataProtectionProvider protection, RareOrbitStats stats, ClaimsPrincipal principal) =>
        {
            if (body.Token is null || body.Token.Length > 1024) return Error("Start the prompt again.");
            if (body.Text is { Length: > RareOrbit.MaxLength }) return Error($"Answers can be up to {RareOrbit.MaxLength} characters.");
            string[] parts;
            try
            {
                parts = Protector(protection).Unprotect(body.Token).Split('|');
            }
            catch (CryptographicException)
            {
                return Error("Start the prompt again.");
            }
            if (parts.Length != 3 || PromptBank.Find(parts[0]) is not { } prompt
                || !long.TryParse(parts[2], NumberStyles.None, CultureInfo.InvariantCulture, out long ticks))
            {
                return Error("Start the prompt again.");
            }
            if (DateTime.UtcNow - new DateTime(ticks, DateTimeKind.Utc) > TimeSpan.FromSeconds(Seconds) + Grace)
            {
                return Error("Time's up for this prompt.");
            }
            string? day = parts[1].Length > 0 ? parts[1] : null;
            return Results.Ok(await stats.Answer(prompt, body.Text, day, principal.OptionalUserId()));
        });
    }

    static DateOnly Today() => DateOnly.FromDateTime(DateTime.UtcNow);
    static string Day(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    static IDataProtector Protector(IDataProtectionProvider provider) => provider.CreateProtector("RareOrbit.Prompt.v1");
    static IResult Error(string message) => Results.BadRequest(new { error = message });

    static object Round(string[] ids, string? date) => new
    {
        date,
        seconds = Seconds,
        tiers = Rarity.Tiers,
        prompts = ids.Select(PromptBank.Get).Select(p => new { p.Id, p.Text, p.Category, answerCount = p.Answers.Length }),
    };
}
