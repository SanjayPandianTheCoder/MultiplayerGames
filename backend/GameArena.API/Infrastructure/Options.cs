namespace GameArena.API.Infrastructure;

public sealed class MongoOptions
{
    public const string Section = "Mongo";
    public string Uri { get; set; } = "mongodb://localhost:27017/?replicaSet=rs0";
    public string Database { get; set; } = "gamearena";
}

public sealed class JwtOptions
{
    public const string Section = "Jwt";
    public const int MinimumKeyBytes = 32;
    public string Key { get; set; } = "";
    public string Issuer { get; set; } = "GameArena";
    public string Audience { get; set; } = "GameArena";
    public int ExpireMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 14;
}

public sealed class SmtpOptions
{
    public const string Section = "Smtp";
    public string Host { get; set; } = "";
    public int Port { get; set; } = 587;
    public string User { get; set; } = "";
    public string Password { get; set; } = "";
    public string From { get; set; } = "";
    public string FromName { get; set; } = "GameArena";
    public bool Configured => !string.IsNullOrWhiteSpace(Host) && !string.IsNullOrWhiteSpace(From);
}

public sealed class AppOptions
{
    public string PublicOrigin { get; set; } = "http://localhost:8080";
    public string Brand { get; set; } = "GameArena";
    public string[] CorsOrigins { get; set; } = ["http://localhost:5173", "http://localhost:5174", "http://172.19.81.203:5173", "https://arenasite-sand.vercel.app"];
    public string RedisConnection { get; set; } = "";
}
