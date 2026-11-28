namespace GameArena.Games;

public sealed record ChaseLink(string Country, string Mode)
{
    public bool Transit => Mode != ChaseRoutes.Road;
}

public static class ChaseRoutes
{
    public const string Road = "road";
    public const string Ship = "ship";
    public const string Plane = "plane";
    static readonly Lazy<Dictionary<string, ChaseLink[]>> Routes = new(Build);
    public static IReadOnlyList<ChaseLink> From(string country) => Routes.Value[country];

    static Dictionary<string, ChaseLink[]> Build()
    {
        var codes = CountryDistances.PlayableCodes;
        var links = codes.ToDictionary(code => code, _ => new List<ChaseLink>(), StringComparer.Ordinal);
        var components = codes.ToDictionary(code => code, code => code, StringComparer.Ordinal);
        var gaps = new List<(string A, string B, int Distance)>();

        string Root(string code)
        {
            while (components[code] != code) code = components[code];
            return code;
        }

        void Link(string a, string b, string mode)
        {
            if (links[a].Exists(link => link.Country == b && link.Mode == mode)) return;
            links[a].Add(new(b, mode));
            links[b].Add(new(a, mode));
            components[Root(a)] = Root(b);
        }

        for (int i = 0; i < codes.Count; i++)
        {
            for (int j = i + 1; j < codes.Count; j++)
            {
                var a = codes[i];
                var b = codes[j];
                var clue = CountryDistances.Guess(a, b)!;
                if (clue.SharesBorder) Link(a, b, Road);
                else gaps.Add((a, b, clue.DistanceKm));
            }
        }

        (string A, string B)[] ships =
        [
            ("ESP", "MAR"), ("GBR", "FRA"), ("GBR", "IRL"), ("JPN", "KOR"), ("GRC", "EGY"),
            ("IND", "LKA"), ("MEX", "CUB"), ("IDN", "SGP"), ("ITA", "MLT"), ("SWE", "FIN"),
        ];
        (string A, string B)[] planes =
        [
            ("GBR", "USA"), ("PRT", "BRA"), ("PRT", "CPV"), ("KOR", "USA"),
            ("AUS", "NZL"), ("AUS", "IDN"), ("AUS", "ZAF"), ("FRA", "GBR"),
            ("USA", "JPN"), ("ARE", "IND"), ("SGP", "AUS"), ("BRA", "ZAF"),
        ];
        foreach (var (a, b) in ships) Link(a, b, Ship);
        foreach (var (a, b) in planes) Link(a, b, Plane);
        // Give any disconnected country a short flight into the shared network.
        foreach (var (a, b, _) in gaps.OrderBy(pair => pair.Distance))
            if (Root(a) != Root(b)) Link(a, b, Plane);

        return links.ToDictionary(pair => pair.Key, pair => pair.Value.ToArray(), StringComparer.Ordinal);
    }
}
