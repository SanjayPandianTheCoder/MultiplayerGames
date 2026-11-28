namespace GameArena.Games;

public sealed record HarborPoint(int X, int Y);
public sealed record HarborTile(int Id, HarborPoint Center, int Island, int[] Corners);
public sealed record HarborSite(HarborPoint Point, int Island, int[] Tiles, int[] Routes);
public sealed record HarborEdge(int A, int B, bool Trail, bool Ferry);
public sealed record HarborPort(int Edge, int Resource);

internal sealed record HarborMap(HarborTile[] Tiles, HarborSite[] Sites, HarborEdge[] Edges, HarborPort[] Ports)
{
    const int Sea = -1;
    static readonly HarborPoint[] Corners = [new(0, -2), new(1, -1), new(1, 1), new(0, 2), new(-1, 1), new(-1, -1)];
    static readonly HarborPoint[] Neighbors = [new(2, 0), new(1, 3), new(-1, 3), new(-2, 0), new(-1, -3), new(1, -3)];
    static readonly HarborMap Small = Create(false, false);
    static readonly HarborMap Large = Create(true, false);
    static readonly HarborMap SmallShoals = Create(false, true);
    static readonly HarborMap LargeShoals = Create(true, true);

    public static HarborMap For(HarborState state) => (state.Players.Length > 4, state.Shoals) switch
    {
        (true, true) => LargeShoals,
        (true, false) => Large,
        (false, true) => SmallShoals,
        _ => Small,
    };

    static HarborMap Create(bool large, bool shoals)
    {
        int[] widths = large ? [4, 5, 6, 6, 5, 4] : [3, 5, 5, 4, 3];
        var land = new Dictionary<HarborPoint, int>();
        for (int row = 0; row < widths.Length; row++)
        {
            int width = widths[row];
            int offset = (row + width) % 2 == 0 ? 1 : 0;
            for (int col = 0; col < width; col++) land.Add(new(2 * col - width + 1 + offset, 3 * row), 0);
        }

        if (shoals)
        {
            int east = land.Keys.Where(p => p.Y == 6).Max(p => p.X) + 6;
            int west = land.Keys.Where(p => p.Y == 9).Min(p => p.X) - 6;
            land.Add(new(east, 6), 1);
            land.Add(new(east + 1, 9), 1);
            land.Add(new(west, 9), 2);
            land.Add(new(west - 1, 6), 2);
        }

        var cells = new Dictionary<HarborPoint, int>(land);
        if (shoals)
            foreach (var point in land.Keys)
                foreach (var delta in Neighbors) cells.TryAdd(Add(point, delta), Sea);

        var points = new Dictionary<HarborPoint, int>();
        var adjacency = new List<List<int>>();
        var edgeTiles = new Dictionary<(int A, int B), List<int>>();
        var tiles = new List<HarborTile>();
        foreach (var (center, island) in cells)
        {
            int tile = tiles.Count;
            var corners = new int[Corners.Length];
            for (int i = 0; i < Corners.Length; i++)
            {
                var point = Add(center, Corners[i]);
                if (points.TryAdd(point, points.Count)) adjacency.Add([]);
                corners[i] = points[point];
                adjacency[corners[i]].Add(tile);
            }
            for (int i = 0; i < corners.Length; i++)
            {
                int a = corners[i], b = corners[(i + 1) % corners.Length];
                var pair = (Math.Min(a, b), Math.Max(a, b));
                if (!edgeTiles.TryGetValue(pair, out var sides)) edgeTiles[pair] = sides = [];
                sides.Add(tile);
            }
            tiles.Add(new(tile, center, island, corners));
        }

        var edges = edgeTiles.Select(pair => new HarborEdge(pair.Key.A, pair.Key.B,
            pair.Value.Any(i => tiles[i].Island != Sea), pair.Value.Any(i => tiles[i].Island == Sea))).ToArray();
        var siteEdges = adjacency.Select(_ => new List<int>()).ToArray();
        for (int i = 0; i < edges.Length; i++)
        {
            siteEdges[edges[i].A].Add(i);
            siteEdges[edges[i].B].Add(i);
        }
        var sites = points.Select(pair => new HarborSite(pair.Key,
            adjacency[pair.Value].Select(i => tiles[i].Island).Max(),
            adjacency[pair.Value].ToArray(), siteEdges[pair.Value].ToArray())).ToArray();

        var coast = edgeTiles.Select((pair, i) => (pair, i))
            .Where(x => x.pair.Value.Count(tile => tiles[tile].Island == 0) == 1
                && x.pair.Value.All(tile => tiles[tile].Island <= 0)
                && sites[x.pair.Key.A].Island == 0 && sites[x.pair.Key.B].Island == 0)
            .Select(x => x.i)
            .OrderBy(i => CoastAngle(sites[edges[i].A].Point, sites[edges[i].B].Point, widths.Length))
            .ToArray();
        int[] markets = large ? [-1, 0, -1, 1, -1, 2, -1, 3, -1, 4] : [-1, 0, -1, 1, 2, -1, 3, 4];
        var ports = markets.Select((resource, i) => new HarborPort(coast[i * coast.Length / markets.Length], resource)).ToArray();
        return new(tiles.ToArray(), sites, edges, ports);
    }

    static HarborPoint Add(HarborPoint a, HarborPoint b) => new(a.X + b.X, a.Y + b.Y);

    static double CoastAngle(HarborPoint a, HarborPoint b, int rows) =>
        Math.Atan2(a.Y + b.Y - 3 * (rows - 1), (a.X + b.X) * Math.Sqrt(3));
}
