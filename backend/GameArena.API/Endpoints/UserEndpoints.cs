using System.Security.Claims;
using System.Text.RegularExpressions;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.API.Services;
using MongoDB.Bson;
using MongoDB.Driver;

namespace GameArena.API.Endpoints;

public static class UserEndpoints
{
    const int SearchLimit = 25;
    const int MinimumSearchLength = 2;

    /// <summary>Prefix search with the user input escaped, so it cannot inject regex operators.</summary>
    public static FilterDefinition<Account> UsernamePrefix(string term) =>
        Builders<Account>.Filter.Regex(x => x.Username, new BsonRegularExpression("^" + Regex.Escape(term)));

    public static void MapUserEndpoints(this RouteGroupBuilder user)
    {
        var users = user.MapGroup("/users").WithTags("Users");

        users.MapGet("/me", async (ClaimsPrincipal principal, Database db, ProgressionService progression) =>
        {
            var id = principal.UserId();
            var account = await db.Users.Find(x => x.Id == id).SingleAsync();
            return AccountViews.Self(account, await progression.StatsFor(id, PlayerStats.Global));
        });

        users.MapPatch("/me", async (ProfileUpdate input, ClaimsPrincipal principal, Database db, ProgressionService progression) =>
        {
            Validation.Ensure(new ProfileValidator(), input);
            var id = principal.UserId();
            var update = Builders<Account>.Update
                .Set(x => x.Name, input.Name.Trim())
                .Set(x => x.Bio, input.Bio.Trim())
                .Set(x => x.Country, input.Country.Trim())
                .Set(x => x.Avatar, input.Avatar.Trim());
            var account = await db.Users.FindOneAndUpdateAsync<Account>(x => x.Id == id, update,
                new FindOneAndUpdateOptions<Account> { ReturnDocument = ReturnDocument.After });
            return AccountViews.Self(account, await progression.StatsFor(id, PlayerStats.Global));
        });

        users.MapPost("/me/password", async (PasswordChange input, ClaimsPrincipal principal, AuthService auth,
            Database db, HttpContext context) =>
        {
            var id = principal.UserId();
            await auth.ChangePassword(id, input);
            // Other devices were signed out; keep this one signed in with a fresh refresh token.
            var account = await db.Users.Find(x => x.Id == id).SingleAsync();
            return await auth.Issue(account, context);
        });

        users.MapGet("/me/achievements", (ClaimsPrincipal principal, ProgressionService progression) =>
            progression.Achievements(principal.UserId()));

        users.MapGet("/search", async (string q, ClaimsPrincipal principal, Database db) =>
        {
            var term = (q ?? "").Trim().ToLowerInvariant();
            if (term.Length < MinimumSearchLength) return new List<object>();
            var id = principal.UserId();
            var found = await db.Users
                .Find(UsernamePrefix(term)
                    & Builders<Account>.Filter.Eq(x => x.Status, AccountStatus.Active)
                    & Builders<Account>.Filter.Ne(x => x.Id, id))
                .Limit(SearchLimit)
                .ToListAsync();
            return found.ConvertAll(AccountViews.Public);
        });

        users.MapGet("/{id}", async (string id, Database db, ProgressionService progression, PresenceService presence) =>
        {
            var account = await db.Users.Find(x => x.Id == id && x.Status == AccountStatus.Active).SingleOrDefaultAsync()
                ?? throw new ArenaException("Player not found.", 404);
            return new
            {
                player = AccountViews.Public(account),
                stats = AccountViews.Stats(await progression.StatsFor(id, PlayerStats.Global)),
                status = await presence.Status(id),
            };
        });

        var friends = user.MapGroup("/friends").WithTags("Friends");
        friends.MapGet("/", (ClaimsPrincipal principal, SocialService social) => social.Friends(principal.UserId()));
        friends.MapPost("/{op}", async (string op, FriendRequest input, ClaimsPrincipal principal, SocialService social) =>
        {
            await social.Change(principal.UserId(), op, input);
            return Results.NoContent();
        });

        var notifications = user.MapGroup("/notifications").WithTags("Notifications");
        notifications.MapGet("/", (ClaimsPrincipal principal, SocialService social) => social.Notifications(principal.UserId()));
        notifications.MapPost("/read", async (ClaimsPrincipal principal, SocialService social) =>
        {
            await social.MarkRead(principal.UserId());
            return Results.NoContent();
        });
    }
}
