using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using GameArena.API.BackgroundServices;
using GameArena.API.Domain;
using GameArena.API.Endpoints;
using GameArena.API.Hubs;
using GameArena.API.Infrastructure;
using GameArena.API.Services;
using GameArena.Games;
using GameArena.Games.Bots;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.SignalR;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using MongoDB.Driver;

namespace GameArena.API.Extensions;

public static class ServiceRegistration
{
    public const string CorsPolicy = "configured-origins";
    public const string HubPath = "/hub";
    const int ApiRequestsPerMinute = 300;
    const int AuthRequestsPerMinute = 30;

    public static IServiceCollection AddArenaOptions(this IServiceCollection services, IConfiguration config)
    {
        services.Configure<MongoOptions>(config.GetSection(MongoOptions.Section));
        services.Configure<JwtOptions>(config.GetSection(JwtOptions.Section));
        services.Configure<SmtpOptions>(config.GetSection(SmtpOptions.Section));
        services.Configure<AppOptions>(config);
        return services;
    }

    /// <summary>Games are registered here and resolved by key. Adding a game = one line plus its catalog seed.</summary>
    public static IServiceCollection AddGameEngines(this IServiceCollection services)
    {
        services.AddSingleton<IGameEngine, TicTacToe>();
        services.AddSingleton<IGameEngine, Bingo>();
        services.AddSingleton<IGameEngine, WordLadder>();
        services.AddSingleton<IGameEngine, NumberGuessing>();
        services.AddSingleton<IGameEngine, PenaltyShootout>();
        services.AddSingleton<IGameEngine, Scribble>();
        services.AddSingleton<IGameEngine, DropFour>();
        services.AddSingleton<IGameEngine, Hangman>();
        services.AddSingleton<IGameEngine, HiddenFleet>();
        services.AddSingleton<IGameEngine, GuessTheRanking>();
        services.AddSingleton<IGameEngine, CloseCall>();
        services.AddSingleton<IGameEngine, WordBridge>();
        services.AddSingleton<IGameEngine, RareOrbit>();
        services.AddSingleton<IGameEngine, LastWord>();
        services.AddSingleton<IGameEngine, BorderHunt>();
        services.AddSingleton<IGameEngine, GlobeChase>();
        services.AddSingleton<IGameEngine, DailyFive>();
        services.AddSingleton<IGameEngine, Nightline>();
        services.AddSingleton<IGameEngine, HarborHighlands>();
        services.AddDataProtection();
        services.AddSingleton<GameRegistry>();
        return services.AddGameBots();
    }

    /// <summary>Computer players. A game without a bot here simply can't seat bots (Scribble.IO needs a real artist).</summary>
    public static IServiceCollection AddGameBots(this IServiceCollection services)
    {
        services.AddSingleton<IGameBot, TicTacToeBot>();
        services.AddSingleton<IGameBot, BingoBot>();
        services.AddSingleton<IGameBot, WordLadderBot>();
        services.AddSingleton<IGameBot, NumberGuessingBot>();
        services.AddSingleton<IGameBot, PenaltyShootoutBot>();
        services.AddSingleton<IGameBot, DropFourBot>();
        services.AddSingleton<IGameBot, HangmanBot>();
        services.AddSingleton<IGameBot, HiddenFleetBot>();
        services.AddSingleton<IGameBot, GuessTheRankingBot>();
        services.AddSingleton<IGameBot, CloseCallBot>();
        services.AddSingleton<IGameBot, WordBridgeBot>();
        services.AddSingleton<IGameBot, RareOrbitBot>();
        services.AddSingleton<IGameBot, LastWordBot>();
        services.AddSingleton<IGameBot, HarborBot>();
        services.AddSingleton<BotRegistry>();
        return services;
    }

    public static IServiceCollection AddArenaServices(this IServiceCollection services)
    {
        services.AddSingleton<Database>();
        services.AddSingleton<Seeder>();
        services.AddSingleton<PresenceTracker>();
        services.AddSingleton<PresenceService>();
        services.AddSingleton<Notifier>();
        services.AddSingleton<CatalogService>();
        services.AddSingleton<RareOrbitStats>();
        services.AddSingleton<ProgressionService>();
        services.AddSingleton<MatchService>();
        services.AddSingleton<BotService>();
        services.AddSingleton<RoomService>();
        services.AddSingleton<ChatService>();
        services.AddSingleton<SocialService>();
        services.AddSingleton<AuthService>();
        services.AddHostedService<DeadlineService>();
        return services;
    }

    public static IServiceCollection AddArenaRealtime(this IServiceCollection services, AppOptions app)
    {
        services.AddSingleton<HubGuard>();
        var signalR = services.AddSignalR(o => o.AddFilter<HubGuard>());
        // Redis is only the message backplane. See ARCHITECTURE.md before running more than one instance.
        if (!string.IsNullOrWhiteSpace(app.RedisConnection)) signalR.AddStackExchangeRedis(app.RedisConnection);
        return services;
    }

    public static IServiceCollection AddArenaAuthentication(this IServiceCollection services, JwtOptions jwt)
    {
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
        {
            o.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = jwt.Issuer,
                ValidateAudience = true,
                ValidAudience = jwt.Audience,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key)),
                ClockSkew = TimeSpan.FromSeconds(10),
            };
            o.Events = new JwtBearerEvents
            {
                // Browsers cannot set headers on WebSocket requests, so the hub reads the token from the query string.
                OnMessageReceived = context =>
                {
                    if (context.Request.Path.StartsWithSegments(HubPath)) context.Token = context.Request.Query["access_token"];
                    return Task.CompletedTask;
                },
                // Reject tokens for suspended accounts or stale roles immediately, not at expiry.
                OnTokenValidated = async context =>
                {
                    var id = context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
                    var role = context.Principal?.FindFirstValue(ClaimTypes.Role);
                    var db = context.HttpContext.RequestServices.GetRequiredService<Database>();
                    bool valid = await db.Users.Find(x => x.Id == id && x.Role == role && x.Status == AccountStatus.Active).AnyAsync();
                    if (!valid) context.Fail("Account unavailable.");
                },
            };
        });
        services.AddAuthorizationBuilder()
            .AddPolicy(Policies.Admin, p => p.RequireRole(Roles.Admin, Roles.SuperAdmin))
            .AddPolicy(Policies.Staff, p => p.RequireRole(Roles.Moderator, Roles.Admin, Roles.SuperAdmin));
        return services;
    }

    public static IServiceCollection AddArenaRateLimiting(this IServiceCollection services)
    {
        services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
                RateLimitPartition.GetFixedWindowLimiter(
                    context.Connection.RemoteIpAddress?.ToString() ?? "local",
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = ApiRequestsPerMinute, Window = TimeSpan.FromMinutes(1) }));
            o.AddPolicy(Policies.AuthRateLimit, context =>
                RateLimitPartition.GetFixedWindowLimiter(
                    context.Connection.RemoteIpAddress?.ToString() ?? "local",
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = AuthRequestsPerMinute, Window = TimeSpan.FromMinutes(1) }));
        });
        return services;
    }

    public static IServiceCollection AddArenaCors(this IServiceCollection services, AppOptions app)
    {
        services.AddCors(o => o.AddPolicy(CorsPolicy, policy =>
        {
            // Same-origin deployments need no CORS. Only explicitly configured origins are allowed.
            if (app.CorsOrigins.Length > 0) policy.WithOrigins(app.CorsOrigins).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
        }));
        return services;
    }

    public static IServiceCollection AddArenaSwagger(this IServiceCollection services)
    {
        services.AddEndpointsApiExplorer();
        services.AddSwaggerGen(o =>
        {
            o.SwaggerDoc("v1", new OpenApiInfo { Title = "GameArena API", Version = "v1" });
            var scheme = new OpenApiSecurityScheme
            {
                Name = "Authorization",
                Type = SecuritySchemeType.Http,
                Scheme = "bearer",
                BearerFormat = "JWT",
                In = ParameterLocation.Header,
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" },
            };
            o.AddSecurityDefinition("Bearer", scheme);
            o.AddSecurityRequirement(new OpenApiSecurityRequirement { [scheme] = [] });
        });
        return services;
    }

    /// <summary>Fails fast with a clear message instead of starting with an insecure signing key.</summary>
    public static JwtOptions RequireJwt(IConfiguration config)
    {
        var jwt = config.GetSection(JwtOptions.Section).Get<JwtOptions>() ?? new JwtOptions();
        if (string.IsNullOrWhiteSpace(jwt.Key) || Encoding.UTF8.GetByteCount(jwt.Key) < JwtOptions.MinimumKeyBytes)
        {
            throw new InvalidOperationException("Set JWT_KEY in .env (or Jwt__Key) to a random secret of at least 32 bytes.");
        }
        return jwt;
    }
}
