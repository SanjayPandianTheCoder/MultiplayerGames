using GameArena.API.Extensions;
using GameArena.API.Infrastructure;
using GameArena.Games;
using Serilog;

EnvFile.Load();
var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddEnvMappings();

builder.Host.UseSerilog((_, logger) => logger
    .MinimumLevel.Information()
    .MinimumLevel.Override("Microsoft.AspNetCore", Serilog.Events.LogEventLevel.Warning)
    .WriteTo.Console());

var jwt = ServiceRegistration.RequireJwt(builder.Configuration);
var app = builder.Configuration.Get<AppOptions>() ?? new AppOptions();

builder.Services
    .AddArenaOptions(builder.Configuration)
    .AddGameEngines()
    .AddArenaServices()
    .AddArenaRealtime(app)
    .AddArenaAuthentication(jwt)
    .AddArenaRateLimiting()
    .AddArenaCors(app)
    .AddArenaSwagger();

var web = builder.Build();
Seeder.EnsureEnginesInstalled(web.Services.GetRequiredService<GameRegistry>());

if (await web.TryPromoteAdmin(args)) return;

web.UseArenaPipeline();
web.MapArenaEndpoints();
await web.RunAsync();

/// <summary>Entry point marker used by integration tests (WebApplicationFactory).</summary>
public partial class Program
{
    protected Program()
    {
    }
}
