namespace GameArena.Games;

public enum NightTravel { Street = 1, Tram, Express, Ferry }
public sealed record NightStation(int Id, string Name, int X, int Y);
public sealed record NightLink(int A, int B, NightTravel Mode);
public sealed record NightStep(int To, NightTravel Mode, bool Hidden = false);

public static class NightlineMap
{
    public static IReadOnlyList<NightStation> Stations { get; } =
    [
        new(1,"Glass Pier",63,57), new(2,"Beacon",173,42), new(3,"Northgate",283,65),
        new(4,"Juniper",442,48), new(5,"Foundry",563,62), new(6,"East Wharf",677,44),
        new(7,"Saltmarket",44,146), new(8,"Grove",161,134), new(9,"Museum",275,153),
        new(10,"Basin",464,143), new(11,"Cedar",551,162), new(12,"Red Mill",671,140),
        new(13,"Old Quays",69,243), new(14,"Orchard",176,219), new(15,"West Lock",294,242),
        new(16,"East Lock",438,234), new(17,"Clocktower",574,255), new(18,"Tinworks",687,229),
        new(19,"Low Bridge",54,332), new(20,"Lantern",164,342), new(21,"West Bank",277,331),
        new(22,"Aqueduct",453,337), new(23,"Southgate",558,319), new(24,"Marsh",670,351),
        new(25,"Rail Yard",58,426), new(26,"Sparrow",178,414), new(27,"Westhaven",291,438),
        new(28,"Tern",440,432), new(29,"Copper Park",571,440), new(30,"Signal Hill",683,420),
    ];

    public static IReadOnlyList<NightLink> Links { get; } = Build();
    static readonly Dictionary<int, NightStep[]> Departures = Stations.ToDictionary(station => station.Id, station =>
        Links.Where(link => link.A == station.Id || link.B == station.Id)
            .Select(link => new NightStep(link.A == station.Id ? link.B : link.A, link.Mode)).ToArray());

    public static IReadOnlyList<NightStep> From(int station) => Departures[station];

    static NightLink[] Build()
    {
        // Separate street grids along both banks with bridges at Northgate and the Locks.
        var links = new List<NightLink>();
        for (int row = 0; row < 5; row++)
        for (int col = 0; col < 6; col++)
        {
            int id = row * 6 + col + 1;
            if (col < 5 && (col != 2 || row is 0 or 2)) links.Add(new(id, id + 1, NightTravel.Street));
            if (row < 4 && id is not (7 or 11 or 14 or 22)) links.Add(new(id, id + 6, NightTravel.Street));
        }

        void AddLine(NightTravel type, params int[] line)
        {
            for (int i = 1; i < line.Length; i++) links.Add(new(line[i - 1], line[i], type));
        }
        AddLine(NightTravel.Tram, 1, 9, 14, 20, 27, 28, 23, 18, 11, 4);
        AddLine(NightTravel.Tram, 6, 10, 16, 21, 25);
        AddLine(NightTravel.Express, 3, 17, 30);
        AddLine(NightTravel.Express, 13, 8, 5, 22, 26);
        AddLine(NightTravel.Ferry, 15, 10, 21, 28);
        return links.ToArray();
    }
}
