using System.IO.Compression;
using System.Text.Json;

namespace GameArena.Games;

public sealed record CountryClue(string Code, int DistanceKm, bool Solved)
{
    public bool SharesBorder => DistanceKm == 0 && !Solved;
}

public static class CountryDistances
{
    sealed record Data(string[] Codes, string[] Continents, int[][] Matrix);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    static readonly Lazy<Data> Source = new(Load);
    static readonly Lazy<Dictionary<string, int>> Index = new(() => Source.Value.Codes
        .Select((code, i) => (code, i)).ToDictionary(entry => entry.code, entry => entry.i, StringComparer.Ordinal));

    public static IReadOnlyList<string> PlayableCodes => Source.Value.Codes;
    public static bool Contains(string? code) => code is not null && Index.Value.ContainsKey(code);
    public static string Continent(string code) => Source.Value.Continents[Index.Value[code]];

    public static CountryClue? Guess(string target, string? guess)
    {
        if (guess is null || !Index.Value.TryGetValue(guess, out int index)) return null;
        return new(guess, Source.Value.Matrix[Index.Value[target]][index], target == guess);
    }

    static Data Load()
    {
        using var stream = typeof(CountryDistances).Assembly.GetManifestResourceStream("GameArena.Games.border-hunt.distances")
            ?? throw new InvalidOperationException("Missing Border Hunt distances.");
        using var gzip = new GZipStream(stream, CompressionMode.Decompress);
        return JsonSerializer.Deserialize<Data>(gzip, Json)
            ?? throw new InvalidDataException("Invalid Border Hunt distances.");
    }
}
