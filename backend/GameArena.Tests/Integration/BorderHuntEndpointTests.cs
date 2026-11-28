using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GameArena.API.Endpoints;
using GameArena.API.Infrastructure;
using GameArena.Games;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace GameArena.Tests.Integration;

public sealed class BorderHuntEndpointTests
{
    [Fact]
    public async Task DailyAndPracticeServeCluesWithoutExposingTheTarget()
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Services.AddDataProtection().UseEphemeralDataProtectionProvider();
        builder.Services.Configure<JwtOptions>(options => options.Key = new string('a', 48));
        await using var app = builder.Build();
        app.MapGroup("/api/games").MapBorderHunt();
        await app.StartAsync();
        using var client = app.GetTestClient();
        const string path = "/api/games/border-hunt";

        var daily = await client.GetFromJsonAsync<JsonElement>(path + "/daily");
        var date = daily.GetProperty("round").GetString();
        Assert.Single(daily.EnumerateObject());
        var dailyClue = await Guess("daily", date);
        Assert.Equal(dailyClue, await Guess("daily", date));

        using var practiceResponse = await client.PostAsync(path + "/practice", null);
        practiceResponse.EnsureSuccessStatusCode();
        var practice = await practiceResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Single(practice.EnumerateObject());
        var token = practice.GetProperty("round").GetString();
        Assert.Equal("IND", (await Guess("practice", token)).Code);

        using var badToken = await client.PostAsJsonAsync(path + "/practice/guess", new { code = "IND", round = "bad" });
        Assert.Equal(HttpStatusCode.BadRequest, badToken.StatusCode);

        async Task<CountryClue> Guess(string mode, string? round)
        {
            using var response = await client.PostAsJsonAsync(path + "/" + mode + "/guess", new { code = "IND", round });
            response.EnsureSuccessStatusCode();
            return Assert.IsType<CountryClue>(await response.Content.ReadFromJsonAsync<CountryClue>());
        }
    }
}
