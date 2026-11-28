using static GameArena.Games.HarborRules;

namespace GameArena.Games.Bots;

public sealed class HarborBot : Bot<HarborState>
{
    public override string Key => HarborHighlands.GameKey;

    protected override Move? Choose(HarborState state, int seat, BotMind mind)
    {
        if (state.Turn != seat) return null;
        var map = HarborMap.For(state);
        return state.Phase switch
        {
            "camp" => new("camp", ChooseSite(state, map, seat, Camps(state, map, seat, true), mind)),
            "trail" => new("trail", PickRoute(state, map, seat, Routes(state, map, seat, Trail, true), mind)),
            "roll" => new("roll"),
            "discard" => new("discard", Board: HarborHighlands.FallbackDiscard(state.Crews[seat].Hand)),
            "storm" => new("storm", StormTarget(state, map, seat, mind)),
            "steal" => new("steal", mind.Best(Victims(state, map, seat, state.Storm), other => state.Scores[other])),
            "offer" => AnswerOffer(state, map, seat, mind),
            "action" => TakeAction(state, map, seat, mind),
            _ => null,
        };
    }

    static int ChooseSite(HarborState state, HarborMap map, int seat, int[] sites, BotMind mind) =>
        mind.Slips(.32, .08) ? mind.Pick(sites) : mind.Best(sites, site => SiteValue(state, map, seat, site));

    static double SiteValue(HarborState state, HarborMap map, int seat, int site)
    {
        var nearby = map.Sites[site].Tiles.Select(tile => state.Terrain[tile]).Where(tile => tile.Resource >= 0).ToArray();
        var owned = state.Buildings.Select((piece, i) => (piece, i)).Where(x => x.piece?.Seat == seat)
            .SelectMany(x => map.Sites[x.i].Tiles).Select(tile => state.Terrain[tile].Resource).ToHashSet();
        double water = map.Sites[site].Island > 0 && !state.Crews[seat].Landfalls.Contains(map.Sites[site].Island) ? 9 : 0;
        double port = map.Ports.Any(p => PortSites(map, p).Contains(site)) ? 2.5 : 0;
        return nearby.Sum(tile => 6 - Math.Abs(tile.Number - 7)) + nearby.Select(tile => tile.Resource).Distinct().Count()
            + nearby.Count(tile => !owned.Contains(tile.Resource)) * 2 + water + port;
    }

    static int PickRoute(HarborState state, HarborMap map, int seat, int[] routes, BotMind mind) =>
        mind.Slips(.3, .09) ? mind.Pick(routes) : mind.Best(routes, edge => RouteValue(state, map, seat, edge));

    static double RouteValue(HarborState state, HarborMap map, int seat, int id)
    {
        var edge = map.Edges[id];
        double Approach(int site)
        {
            if (state.Buildings[site] != null || map.Sites[site].Routes.Any(i => state.Routes[i]?.Seat == seat)) return -1;
            double best = OpenSite(state, map, site) ? 3 + SiteValue(state, map, seat, site) : 0;
            foreach (int i in map.Sites[site].Routes)
            {
                if (id == i || state.Routes[i] != null) continue;
                int next = Other(map.Edges[i], site);
                if (OpenSite(state, map, next)) best = Math.Max(best, SiteValue(state, map, seat, next) * .68);
            }
            return best;
        }
        return Math.Max(Approach(edge.A), Approach(edge.B));
    }

    static int StormTarget(HarborState state, HarborMap map, int seat, BotMind mind) => mind.Best(StormTiles(state), tile =>
    {
        var terrain = state.Terrain[tile];
        int pips = terrain.Number == 0 ? 0 : 6 - Math.Abs(terrain.Number - 7);
        return map.Tiles[tile].Corners.Select(i => state.Buildings[i]).OfType<HarborPiece>()
            .Sum(piece => piece.Seat == seat ? -2.5 * pips * piece.Kind : (pips + state.Scores[piece.Seat] * .2) * piece.Kind)
            + Victims(state, map, seat, tile).Length;
    });

    static Move TakeAction(HarborState state, HarborMap map, int seat, BotMind mind)
    {
        int[] hand = state.Crews[seat].Hand;
        int[] camps = Camps(state, map, seat, false);
        int[] towns = Towns(state, seat);
        int[] trails = Routes(state, map, seat, Trail, false);
        int[] ferries = state.Shoals ? Routes(state, map, seat, Ferry, false) : [];
        int[] deliveries = Deliveries(state, map, seat);
        var goal = Goal(state, map, seat, hand);

        if (deliveries.Length > 0) return new("deliver", mind.Pick(deliveries));
        if (camps.Length > 0) return new("camp", ChooseSite(state, map, seat, camps, mind));
        if (towns.Length > 0) return new("town", ChooseSite(state, map, seat, towns, mind));

        var cards = state.Crews[seat].Cards.Where(card => card.BoughtOn < state.ActionWindow).Select(card => card.Kind).ToHashSet();
        if (!state.CardPlayed)
        {
            int[] supply = Enumerable.Range(0, ResourceCount).Where(resource => state.Supply[resource] > 0)
                .OrderByDescending(resource => goal[resource] - hand[resource]).ThenBy(resource => hand[resource]).ToArray();
            if (cards.Contains(Grant) && supply.Length >= 2) return new("grant", Board: supply[..2]);
            if (cards.Contains(Works) && (Routes(state, map, seat, Trail, false, false).Length > 0
                || (state.Shoals && Routes(state, map, seat, Ferry, false, false).Length > 0))) return new("works");
            if (cards.Contains(Beacon) && map.Tiles[state.Storm].Corners.Any(site => state.Buildings[site]?.Seat == seat))
                return new("beacon", StormTarget(state, map, seat, mind));
        }

        int trail = trails.Length > 0 ? PickRoute(state, map, seat, trails, mind) : -1;
        int ferry = ferries.Length > 0 ? PickRoute(state, map, seat, ferries, mind) : -1;
        bool buildRoute = state.FreeRoutes > 0 || goal == TrailCost || goal == FerryCost || hand.Sum() >= 7;
        if (buildRoute && ferry >= 0 && (trail < 0 || RouteValue(state, map, seat, ferry) > RouteValue(state, map, seat, trail)))
            return new("ferry", ferry);
        if (buildRoute && trail >= 0) return new("trail", trail);
        if (state.Deck.Length > 0 && Has(hand, CharterCost) && (goal == CharterCost || hand.Sum() >= 7)) return new("charter");

        foreach (int want in Enumerable.Range(0, ResourceCount).Where(i => hand[i] < goal[i]))
        {
            var surplus = Enumerable.Range(0, ResourceCount).Where(i => hand[i] > goal[i]).OrderByDescending(i => hand[i] - goal[i]);
            foreach (int give in surplus)
            {
                int rate = Rate(state, map, seat, give);
                if (state.Supply[want] > 0 && hand[give] - goal[give] >= rate) return new("market", give, [want]);
            }
            if (state.Paired || state.OffersLeft != 2 || mind.Slips(.8, .55, .38)) continue;
            int other = Enumerable.Range(0, state.Players.Length)
                .Where(i => i != seat && Active(state, i) && state.Crews[i].Hand.Sum() >= 3)
                .OrderBy(i => state.Scores[i]).FirstOrDefault(-1);
            int offered = surplus.FirstOrDefault(-1);
            if (other < 0 || offered < 0) continue;
            var goods = new int[2 * ResourceCount];
            goods[offered] = goods[want + ResourceCount] = 1;
            return new("offer", other, goods);
        }
        return new("end");
    }

    static int[] Goal(HarborState state, HarborMap map, int seat, int[] hand)
    {
        var options = new List<(int[] Cost, double Value)>();
        if (state.Buildings.Count(p => p?.Seat == seat && p.Kind == Camp) < 5
            && map.Sites.Select((site, i) => (site, i)).Any(x => OpenSite(state, map, x.i)
                && x.site.Routes.Any(edge => state.Routes[edge]?.Seat == seat))) options.Add((CampCost, 2.6));
        if (state.Buildings.Any(p => p?.Seat == seat && p.Kind == Camp)
            && state.Buildings.Count(p => p?.Seat == seat && p.Kind == Town) < 4) options.Add((TownCost, 2.7));
        if (Routes(state, map, seat, Trail, false, false).Length > 0) options.Add((TrailCost, 1.3));
        if (state.Shoals && Routes(state, map, seat, Ferry, false, false).Length > 0) options.Add((FerryCost, 1.35));
        if (state.Deck.Length > 0) options.Add((CharterCost, 1.5));
        return options.OrderByDescending(option => option.Value - Missing(hand, option.Cost) * .65)
            .Select(option => option.Cost).FirstOrDefault() ?? new int[ResourceCount];
    }

    static int Missing(int[] hand, int[] cost) => hand.Select((count, i) => Math.Max(0, cost[i] - count)).Sum();

    static Move AnswerOffer(HarborState state, HarborMap map, int seat, BotMind mind)
    {
        var offer = state.Offer!;
        int[] hand = state.Crews[seat].Hand;
        if (!Has(hand, offer.Want)) return new("decline");
        var after = hand.Select((amount, i) => amount + offer.Give[i] - offer.Want[i]).ToArray();
        int[] goal = Goal(state, map, seat, hand);
        int improvement = Missing(hand, goal) - Missing(after, goal);
        bool accept = improvement > 0 || (improvement >= 0 && after.Sum() > hand.Sum())
            || (improvement == 0 && after.Sum() == hand.Sum() && mind.Slips(.25, .08));
        return new(accept ? "accept" : "decline");
    }
}
