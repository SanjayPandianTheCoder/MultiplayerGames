namespace GameArena.API.Infrastructure;

/// <summary>
/// Loads a dotenv file and maps its flat variable names (MONGODB_URI, JWT_KEY, ...) onto configuration keys.
/// Real environment variables always win over values from the file, so containers and CI can override it.
/// </summary>
public static class EnvFile
{
    const string FileName = ".env";
    const int MaxParentDepth = 6;

    /// <summary>Flat variable name → configuration key.</summary>
    static readonly Dictionary<string, string> Map = new(StringComparer.OrdinalIgnoreCase)
    {
        ["MONGODB_URI"] = "Mongo:Uri",
        ["MONGODB_DATABASE"] = "Mongo:Database",
        ["JWT_KEY"] = "Jwt:Key",
        ["JWT_ISSUER"] = "Jwt:Issuer",
        ["JWT_AUDIENCE"] = "Jwt:Audience",
        ["JWT_EXPIRE_MINUTES"] = "Jwt:ExpireMinutes",
        ["JWT_REFRESH_TOKEN_DAYS"] = "Jwt:RefreshTokenDays",
        ["SMTP_HOST"] = "Smtp:Host",
        ["SMTP_PORT"] = "Smtp:Port",
        ["SMTP_USER"] = "Smtp:User",
        ["SMTP_PASSWORD"] = "Smtp:Password",
        ["SMTP_FROM"] = "Smtp:From",
        ["SMTP_FROM_NAME"] = "Smtp:FromName",
        ["PUBLIC_ORIGIN"] = "PublicOrigin",
        ["BRAND"] = "Brand",
        ["REDIS_CONNECTION"] = "RedisConnection",
    };

    const string CorsVariable = "CORS_ORIGINS";
    public const string SkipVariable = "GAMEARENA_SKIP_ENV_FILE";

    /// <summary>
    /// Call before <c>WebApplication.CreateBuilder</c> so host settings such as ASPNETCORE_URLS apply.
    /// Searches the working directory and the application directory, then their parents.
    /// </summary>
    public static string? Load()
    {
        // Integration tests and some CI jobs must not pick up a developer's local .env.
        if (Environment.GetEnvironmentVariable(SkipVariable) == "1") return null;
        var path = Find(Directory.GetCurrentDirectory()) ?? Find(AppContext.BaseDirectory);
        if (path != null) LoadIntoEnvironment(path);
        return path;
    }

    /// <summary>Maps the flat variable names onto configuration sections (Mongo:Uri, Jwt:Key, ...).</summary>
    public static void AddEnvMappings(this ConfigurationManager configuration) =>
        configuration.AddInMemoryCollection(MappedValues());

    static string? Find(string start)
    {
        var directory = new DirectoryInfo(start);
        for (int depth = 0; directory != null && depth <= MaxParentDepth; depth++)
        {
            var candidate = Path.Combine(directory.FullName, FileName);
            if (File.Exists(candidate)) return candidate;
            directory = directory.Parent;
        }
        return null;
    }

    static void LoadIntoEnvironment(string path)
    {
        foreach (var (key, value) in Parse(File.ReadAllLines(path)))
        {
            if (Environment.GetEnvironmentVariable(key) == null) Environment.SetEnvironmentVariable(key, value);
        }
    }

    public static IEnumerable<(string Key, string Value)> Parse(IEnumerable<string> lines)
    {
        foreach (var raw in lines)
        {
            var line = raw.Trim();
            if (line.Length == 0 || line.StartsWith('#')) continue;
            if (line.StartsWith("export ", StringComparison.Ordinal)) line = line[7..];
            int separator = line.IndexOf('=');
            if (separator <= 0) continue;
            yield return (line[..separator].Trim(), Unquote(line[(separator + 1)..].Trim()));
        }
    }

    static string Unquote(string value)
    {
        bool quoted = value.Length >= 2 && (value[0] == '"' || value[0] == '\'') && value[^1] == value[0];
        return quoted ? value[1..^1] : value;
    }

    static IEnumerable<KeyValuePair<string, string?>> MappedValues()
    {
        foreach (var (variable, key) in Map)
        {
            var value = Environment.GetEnvironmentVariable(variable);
            if (!string.IsNullOrEmpty(value)) yield return new(key, value);
        }
        var origins = Environment.GetEnvironmentVariable(CorsVariable);
        if (string.IsNullOrWhiteSpace(origins)) yield break;
        var list = origins.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        for (int i = 0; i < list.Length; i++) yield return new($"CorsOrigins:{i}", list[i]);
    }
}
