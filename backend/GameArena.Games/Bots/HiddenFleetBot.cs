namespace GameArena.Games.Bots;

/// <summary>
/// Keeps its dealt fleet and fires where the most remaining enemy ships could still fit, weighting placements
/// that cover unsunk hits heavily so it finishes ships it has found. It reads the enemy layout only to learn
/// what its own view reports (hit, miss, which ships are sunk); lower levels sometimes fire at random.
/// </summary>
public sealed class HiddenFleetBot : Bot<FleetState>
{
    const int Size = HiddenFleet.Size;
    const int HitWeight = 25;

    public override string Key => HiddenFleet.GameKey;

    protected override Move? Choose(FleetState state, int seat, BotMind mind)
    {
        if (state.Turn == HiddenFleet.SetupPhase) return state.Confirmed[seat] ? null : new("confirm");
        if (state.Turn != seat) return null;

        var shots = state.Shots[seat];
        var open = Enumerable.Range(0, Size * Size).Except(shots).ToList();
        if (open.Count == 0) return null;
        if (mind.Slips(easy: 0.55, medium: 0.15)) return new("fire", mind.Pick(open));

        var fleet = HiddenFleet.FleetSizes;
        var enemy = Enumerable.Range(0, fleet.Count).Select(i => HiddenFleet.ShipCells(state.Ships[1 - seat], i)).ToArray();
        var fired = shots.ToHashSet();
        var sunk = enemy.Select(ship => ship.All(fired.Contains)).ToArray();
        var sunkCells = enemy.Where((_, i) => sunk[i]).SelectMany(ship => ship).ToHashSet();
        var openHits = shots.Where(cell => !sunkCells.Contains(cell) && enemy.Any(ship => ship.Contains(cell))).ToHashSet();
        var blocked = shots.Where(cell => !openHits.Contains(cell)).ToHashSet();

        var density = new double[Size * Size];
        for (int ship = 0; ship < fleet.Count; ship++)
        {
            if (sunk[ship]) continue;
            foreach (var cells in Placements(fleet[ship]))
            {
                if (cells.Any(blocked.Contains)) continue;
                int covered = cells.Count(openHits.Contains);
                double weight = 1 + covered * HitWeight;
                foreach (int cell in cells.Where(c => !fired.Contains(c))) density[cell] += weight;
            }
        }
        return new("fire", mind.Best(open, cell => density[cell]));
    }

    static IEnumerable<int[]> Placements(int length)
    {
        for (int row = 0; row < Size; row++)
        {
            for (int column = 0; column < Size; column++)
            {
                if (column + length <= Size) yield return Enumerable.Range(0, length).Select(i => row * Size + column + i).ToArray();
                if (row + length <= Size) yield return Enumerable.Range(0, length).Select(i => (row + i) * Size + column).ToArray();
            }
        }
    }
}
