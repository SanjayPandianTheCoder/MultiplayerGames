namespace GameArena.Games;

internal static class HarborRules
{
    public const int ResourceCount = 5;
    public const int Trail = 0, Ferry = 1, Camp = 1, Town = 2;
    public const int Grant = 0, Works = 1, Beacon = 2, Deed = 3;
    public const int MaxRounds = 24;
    public static readonly int[] TrailCost = [1, 1, 0, 0, 0];
    public static readonly int[] FerryCost = [1, 0, 0, 1, 0];
    public static readonly int[] CampCost = [1, 1, 1, 1, 0];
    public static readonly int[] TownCost = [0, 0, 2, 0, 3];
    public static readonly int[] CharterCost = [0, 0, 1, 1, 1];
    public static readonly HarborContract[] Contracts =
    [
        new([3, 0, 1, 0, 0], 2), new([0, 3, 0, 0, 1], 2), new([0, 0, 3, 1, 0], 2),
        new([0, 0, 0, 3, 1], 2), new([1, 0, 0, 0, 3], 2), new([1, 1, 1, 1, 1], 2),
    ];

    public static bool Active(HarborState state, int seat) => seat >= 0 && seat < state.Players.Length
        && !state.Eliminated.Contains(seat);

    public static bool Has(int[] hand, int[] cost) => !hand.Where((count, i) => count < cost[i]).Any();

    public static int Other(HarborEdge edge, int site) => edge.A == site ? edge.B : edge.A;

    public static bool OpenSite(HarborState state, HarborMap map, int site) => map.Sites[site].Island >= 0
        && state.Buildings[site] == null && map.Sites[site].Routes.All(i => state.Buildings[Other(map.Edges[i], site)] == null);

    public static int[] Camps(HarborState state, HarborMap map, int seat, bool setup)
    {
        if (!setup && (state.Buildings.Count(piece => piece is { Kind: Camp } && piece.Seat == seat) >= 5
            || !Has(state.Crews[seat].Hand, CampCost))) return [];

        return Enumerable.Range(0, map.Sites.Length).Where(i => OpenSite(state, map, i) && (setup
            ? map.Sites[i].Island == 0
            : map.Sites[i].Routes.Any(edge => state.Routes[edge]?.Seat == seat))).ToArray();
    }

    public static int[] Towns(HarborState state, int seat) => Has(state.Crews[seat].Hand, TownCost)
        && state.Buildings.Count(piece => piece is { Kind: Town } && piece.Seat == seat) < 4
            ? Enumerable.Range(0, state.Buildings.Length).Where(i => state.Buildings[i] is { Kind: Camp } piece && piece.Seat == seat).ToArray()
            : [];

    public static int[] Routes(HarborState state, HarborMap map, int seat, int kind, bool setup, bool checkCost = true)
    {
        int limit = kind == Trail ? 15 : 12;
        if (state.Routes.Count(piece => piece?.Seat == seat && piece.Kind == kind) >= limit) return [];
        if (!setup && checkCost && state.FreeRoutes == 0 && !Has(state.Crews[seat].Hand, kind == Trail ? TrailCost : FerryCost)) return [];

        bool Connected(int site)
        {
            if (state.Buildings[site] is { } building) return building.Seat == seat;
            return map.Sites[site].Routes.Any(id => state.Routes[id]?.Seat == seat && state.Routes[id]?.Kind == kind);
        }

        return Enumerable.Range(0, map.Edges.Length).Where(i =>
        {
            var edge = map.Edges[i];
            return state.Routes[i] == null && (kind == Trail ? edge.Trail : edge.Ferry)
                && (setup ? edge.A == state.Camp || edge.B == state.Camp : Connected(edge.A) || Connected(edge.B));
        }).ToArray();
    }

    public static int[] PortSites(HarborMap map, HarborPort port)
    {
        var edge = map.Edges[port.Edge];
        return [edge.A, edge.B];
    }

    public static int Rate(HarborState state, HarborMap map, int seat, int give) => map.Ports
        .Where(port => PortSites(map, port).Any(i => state.Buildings[i]?.Seat == seat))
        .Select(port => port.Resource switch { -1 => 3, _ when port.Resource == give => 2, _ => 4 }).DefaultIfEmpty(4).Min();

    public static int[] Deliveries(HarborState state, HarborMap map, int seat)
    {
        if (!state.Guild || (!state.Buildings.Any(p => p is { Kind: Town } && p.Seat == seat)
            && !map.Ports.Any(port => PortSites(map, port).Any(site => state.Buildings[site]?.Seat == seat)))) return [];
        return Enumerable.Range(0, Contracts.Length)
            .Where(i => !state.FilledContracts[i] && Has(state.Crews[seat].Hand, Contracts[i].Cost)).ToArray();
    }

    public static int[] StormTiles(HarborState state) => Enumerable.Range(0, state.Terrain.Length)
        .Where(i => i != state.Storm && state.Terrain[i].Resource != -2).ToArray();

    public static int[] Victims(HarborState state, HarborMap map, int seat, int tile) => map.Tiles[tile].Corners
        .Select(i => state.Buildings[i]?.Seat ?? -1).Distinct()
        .Where(other => other != seat && Active(state, other) && state.Crews[other].Hand.Sum() > 0).ToArray();

    public static int Longest(HarborState state, HarborMap map, int seat)
    {
        var owned = Enumerable.Range(0, state.Routes.Length).Where(i => state.Routes[i]?.Seat == seat).ToArray();
        if (owned.Length == 0) return 0;
        var bit = owned.Select((edge, i) => (edge, mask: 1 << i)).ToDictionary(x => x.edge, x => x.mask);

        int Walk(int site, int kind, int used)
        {
            var building = state.Buildings[site];
            if (building != null && building.Seat != seat) return 0;
            int best = 0;
            foreach (int edge in map.Sites[site].Routes)
            {
                if (!bit.TryGetValue(edge, out var mask) || (used & mask) != 0) continue;
                int nextKind = state.Routes[edge]!.Kind;
                if (building == null && nextKind != kind) continue;
                best = Math.Max(best, 1 + Walk(Other(map.Edges[edge], site), nextKind, used | mask));
            }
            return best;
        }

        return owned.Max(i => 1 + Math.Max(Walk(map.Edges[i].A, state.Routes[i]!.Kind, bit[i]),
            Walk(map.Edges[i].B, state.Routes[i]!.Kind, bit[i])));
    }

    public static int Score(HarborState state, int seat) => state.Scores[seat]
        + state.Crews[seat].Cards.Count(card => card.Kind == Deed);
}
