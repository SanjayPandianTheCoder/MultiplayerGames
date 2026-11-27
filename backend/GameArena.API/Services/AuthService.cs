using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Mail;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>Registration, login, refresh-token rotation and password recovery.</summary>
public sealed class AuthService(
    Database db,
    ProgressionService progression,
    IOptions<JwtOptions> jwtOptions,
    IOptions<SmtpOptions> smtpOptions,
    IOptions<AppOptions> appOptions,
    ILogger<AuthService> log)
{
    public const string RefreshCookie = "arena_refresh";
    public const string RefreshCookiePath = "/api/auth";
    const string RefreshPurpose = "refresh";
    const string ResetPurpose = "reset";
    static readonly TimeSpan ResetLifetime = TimeSpan.FromMinutes(20);

    readonly PasswordHasher<Account> hasher = new();
    readonly JwtOptions jwt = jwtOptions.Value;
    readonly SmtpOptions smtp = smtpOptions.Value;

    public async Task<Account> Register(Registration input)
    {
        Guard.Check((await db.Settings()).Registration, "Registration is closed right now.", 403);
        Validation.Ensure(new RegistrationValidator(), input);
        var account = new Account
        {
            Email = Normalize(input.Email),
            Username = input.Username.ToLowerInvariant(),
            Name = input.Username,
        };
        account.Hash = hasher.HashPassword(account, input.Password);
        await db.Users.InsertOneAsync(account);
        return account;
    }

    public async Task<Account> Login(LoginRequest input)
    {
        var login = Normalize(input.Email);
        var account = await db.Users.Find(x => x.Email == login || x.Username == login).FirstOrDefaultAsync();
        bool valid = account is { Status: AccountStatus.Active }
            && hasher.VerifyHashedPassword(account, account.Hash, input.Password) != PasswordVerificationResult.Failed;
        Guard.Check(valid, "Incorrect credentials or inactive account.", 401);
        await Touch(account.Id);
        return account;
    }

    /// <summary>Issues a short-lived access token and rotates the HTTP-only refresh cookie.</summary>
    public async Task<object> Issue(Account account, HttpContext context)
    {
        var secret = NewSecret();
        var expiry = DateTime.UtcNow.AddDays(jwt.RefreshTokenDays);
        await db.Tokens.InsertOneAsync(
            new Token { Id = Hash(secret), User = account.Id, Purpose = RefreshPurpose, Expiry = expiry },
            cancellationToken: context.RequestAborted);
        context.Response.Cookies.Append(RefreshCookie, secret, new CookieOptions
        {
            HttpOnly = true,
            // Browsers accept Secure cookies on http://localhost, so this also works in development.
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = RefreshCookiePath,
            Expires = expiry,
        });
        var stats = await progression.StatsFor(account.Id, PlayerStats.Global);
        return new { accessToken = AccessToken(account), user = AccountViews.Self(account, stats) };
    }

    string AccessToken(Account account)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key));
        var token = new JwtSecurityToken(
            jwt.Issuer,
            jwt.Audience,
            [new Claim(ClaimTypes.NameIdentifier, account.Id), new Claim(ClaimTypes.Role, account.Role)],
            expires: DateTime.UtcNow.AddMinutes(jwt.ExpireMinutes),
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    /// <summary>Consumes a one-time token. A refresh token can therefore only be used once (rotation).</summary>
    public async Task<Account?> Consume(string? secret, string purpose = RefreshPurpose)
    {
        if (string.IsNullOrEmpty(secret)) return null;
        var hash = Hash(secret);
        var token = await db.Tokens.FindOneAndDeleteAsync(x => x.Id == hash && x.Purpose == purpose && x.Expiry > DateTime.UtcNow);
        if (token == null) return null;
        return await db.Users.Find(x => x.Id == token.User && x.Status == AccountStatus.Active).FirstOrDefaultAsync();
    }

    public async Task<Account> Refresh(string? secret)
    {
        var account = await Consume(secret) ?? throw new ArenaException("Sign in to continue.", 401);
        await Touch(account.Id);
        return account;
    }

    /// <summary>Sends a reset link. Always succeeds for unknown emails so accounts cannot be enumerated.</summary>
    public async Task Forgot(string email)
    {
        Guard.Check(smtp.Configured, "Password reset email delivery is unavailable.", 503);
        var account = await db.Users.Find(x => x.Email == Normalize(email)).FirstOrDefaultAsync();
        if (account == null) return;
        var secret = NewSecret();
        await db.Tokens.InsertOneAsync(new Token
        {
            Id = Hash(secret),
            User = account.Id,
            Purpose = ResetPurpose,
            Expiry = DateTime.UtcNow.Add(ResetLifetime),
        });
        await SendResetMail(account, secret);
    }

    async Task SendResetMail(Account account, string secret)
    {
        var app = appOptions.Value;
        using var client = new SmtpClient(smtp.Host, smtp.Port) { EnableSsl = true };
        if (!string.IsNullOrEmpty(smtp.User)) client.Credentials = new NetworkCredential(smtp.User, smtp.Password);
        using var mail = new MailMessage(new MailAddress(smtp.From, smtp.FromName), new MailAddress(account.Email))
        {
            Subject = $"Reset your {app.Brand} password",
            Body = $"Open {app.PublicOrigin}/reset#{secret} within {ResetLifetime.TotalMinutes} minutes to choose a new password.",
        };
        try
        {
            await client.SendMailAsync(mail);
        }
        catch (SmtpException e)
        {
            Log.ResetMailFailed(log, e);
            throw new ArenaException("Password reset email could not be sent. Try again later.", 503);
        }
    }

    public async Task Reset(string token, string password)
    {
        Guard.Check(password.Length is >= 10 and <= 128, "Choose a 10–128 character password.");
        var account = await Consume(token, ResetPurpose) ?? throw new ArenaException("This link has expired.");
        await SetPassword(account, password);
    }

    public async Task ChangePassword(string user, PasswordChange input)
    {
        Validation.Ensure(new PasswordChangeValidator(), input);
        var account = await db.Users.Find(x => x.Id == user).SingleAsync();
        bool valid = hasher.VerifyHashedPassword(account, account.Hash, input.Current) != PasswordVerificationResult.Failed;
        Guard.Check(valid, "Your current password is incorrect.");
        await SetPassword(account, input.Next);
    }

    /// <summary>Changing a password signs out every other device by revoking all refresh tokens.</summary>
    async Task SetPassword(Account account, string password)
    {
        await db.Users.UpdateOneAsync(x => x.Id == account.Id, Builders<Account>.Update.Set(x => x.Hash, hasher.HashPassword(account, password)));
        await db.Tokens.DeleteManyAsync(x => x.User == account.Id);
    }

    public Task Touch(string user) =>
        db.Users.UpdateOneAsync(x => x.Id == user, Builders<Account>.Update.Set(x => x.LastActive, DateTime.UtcNow));

    static string Normalize(string email) => email.Trim().ToLowerInvariant();
    static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    static string NewSecret() => Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
}
