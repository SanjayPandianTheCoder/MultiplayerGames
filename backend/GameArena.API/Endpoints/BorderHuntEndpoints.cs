using System.Buffers.Binary;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using GameArena.API.Infrastructure;
using GameArena.Games;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Options;

namespace GameArena.API.Endpoints;

public static class BorderHuntEndpoints
{
    sealed record GuessRequest(string? Code, string? Round);

    public static void MapBorderHunt(this RouteGroupBuilder games)
    {
        var hunt = games.MapGroup("/border-hunt");
        hunt.MapGet("/daily", (HttpContext context) =>
        {
            context.Response.Headers.CacheControl = "no-store";
            return new { round = Today() };
        });
        hunt.MapPost("/daily/guess", (GuessRequest body, IOptions<JwtOptions> options) =>
        {
            string today = Today();
            if (body.Round != today) return Results.BadRequest(new { error = "A new daily puzzle is available. Reload the round." });
            var hash = HMACSHA256.HashData(Encoding.UTF8.GetBytes(options.Value.Key), Encoding.UTF8.GetBytes("border-hunt:" + today));
            var codes = CountryDistances.PlayableCodes;
            return Clue(codes[(int)(BinaryPrimitives.ReadUInt32LittleEndian(hash) % codes.Count)], body.Code);
        });
        hunt.MapPost("/practice", (IDataProtectionProvider protection) =>
        {
            var codes = CountryDistances.PlayableCodes;
            return new { round = Protector(protection).Protect(codes[RandomNumberGenerator.GetInt32(codes.Count)]) };
        });
        hunt.MapPost("/practice/guess", (GuessRequest body, IDataProtectionProvider protection) =>
        {
            if (body.Round is null || body.Round.Length > 512) return InvalidPractice();
            try
            {
                var target = Protector(protection).Unprotect(body.Round);
                return Clue(target, body.Code);
            }
            catch (CryptographicException)
            {
                return InvalidPractice();
            }
        });
    }

    static string Today() => DateTime.UtcNow.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    static IDataProtector Protector(IDataProtectionProvider provider) => provider.CreateProtector("BorderHunt.Practice.v1");
    static IResult InvalidPractice() => Results.BadRequest(new { error = "Start a new practice round." });

    static IResult Clue(string target, string? guess) => CountryDistances.Guess(target, guess) is { } clue
        ? Results.Ok(clue)
        : Results.BadRequest(new { error = "Choose a country from the list." });
}
