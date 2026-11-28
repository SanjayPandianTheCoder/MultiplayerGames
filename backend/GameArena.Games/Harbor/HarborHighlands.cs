using static GameArena.Games.HarborRules;

namespace GameArena.Games;

public sealed class HarborHighlands : Engine<HarborState>
{
    public const string GameKey = "harbor-highlands";
    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options { get; } =
    [
        new("seconds", "Action time", Values(45, 75, 120), "s"),
        new("harborExpansion", "Expansion", Values(0, 1, 2, 3),
            Labels: ["Mainland", "Outer Shoals", "Guild Fair", "Outer Shoals + Guild Fair"]),
    ];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 4 and <= 6, "Harbor & Highlands supports 4–6 players.");
        Require(settings.Seconds is 45 or 75 or 120, "Choose 45, 75 or 120 seconds.");
        Require(settings.HarborExpansion is >= 0 and <= 3, "Choose an available expansion.");
    }

    protected override void Setup(HarborState state)
    {
        var map = HarborMap.For(state);
        state.Terrain = DealTerrain(map);
        state.Storm = Array.FindIndex(state.Terrain, tile => tile.Resource == -1);
        state.Starter = state.Primary = state.Turn = RandomIndex(state.Players.Length);
        state.Buildings = new HarborPiece?[map.Sites.Length];
        state.Routes = new HarborPiece?[map.Edges.Length];
        state.Crews = state.Players.Select(_ => new HarborPlayer()).ToArray();
        state.Supply = Enumerable.Repeat(state.Players.Length == 4 ? 20 : 27, ResourceCount).ToArray();
        int copies = state.Players.Length == 4 ? 5 : 7;
        state.Deck = Shuffle(Enumerable.Range(0, 4).SelectMany(kind => Enumerable.Repeat(kind, copies)));
        state.FilledContracts = new bool[Contracts.Length];
    }

    static T[] Shuffle<T>(IEnumerable<T> items)
    {
        var result = items.ToArray();
        for (int i = result.Length - 1; i > 0; i--)
        {
            int other = RandomIndex(i + 1);
            (result[i], result[other]) = (result[other], result[i]);
        }
        return result;
    }

    static HarborTerrain[] DealTerrain(HarborMap map)
    {
        var result = map.Tiles.Select(_ => new HarborTerrain(-2, 0)).ToArray();
        int[] mainland = map.Tiles.Where(tile => tile.Island == 0).Select(tile => tile.Id).ToArray();
        int[] shuffled = Shuffle(mainland);
        int barrens = mainland.Length > 20 ? 2 : 1;
        foreach (int tile in shuffled.Take(barrens)) result[tile] = new(-1, 0);
        var producing = shuffled[barrens..];
        int[] resources = Shuffle(Enumerable.Range(0, producing.Length).Select(i => i % ResourceCount));
        int[] commonNumbers = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12, 4];
        int[] extraNumbers = [2, 3, 4, 5, 6, 8, 9, 10, 12];
        int[] numbers = producing.Length > commonNumbers.Length ? [.. commonNumbers, .. extraNumbers] : commonNumbers;
        int[] hot = numbers.Where(n => n is 6 or 8).ToArray();
        var hotSites = new List<int>();
        foreach (int tile in producing)
        {
            if (hotSites.Count == hot.Length) break;
            if (!hotSites.Any(other => map.Tiles[other].Corners.Intersect(map.Tiles[tile].Corners).Count() >= 2))
                hotSites.Add(tile);
        }
        var hotNumbers = new Queue<int>(Shuffle(hot.Take(hotSites.Count)));
        var mildNumbers = new Queue<int>(Shuffle(numbers.Where(n => n is not (6 or 8)).Concat(hot.Skip(hotSites.Count))));
        for (int i = 0; i < producing.Length; i++)
        {
            int tile = producing[i];
            result[tile] = new(resources[i], hotSites.Contains(tile) ? hotNumbers.Dequeue() : mildNumbers.Dequeue());
        }

        int[] islandNumbers = Shuffle<int>([3, 5, 9, 11]);
        int[] islandResources = Shuffle<int>([0, 1, 3, 4]);
        int islandIndex = 0;
        foreach (var tile in map.Tiles.Where(tile => tile.Island > 0))
        {
            result[tile.Id] = new(islandResources[islandIndex], islandNumbers[islandIndex]);
            islandIndex++;
        }
        return result;
    }

    protected override int Seconds(HarborState state) => state.Phase == "offer" ? 25 : state.Settings.Seconds;

    protected override bool RestartsTimer(HarborState state, Move move) => move.Kind is
        "camp" or "trail" or "roll" or "discard" or "storm" or "steal"
        && (state.Phase != "action" || move.Kind is "roll" or "storm" or "steal");

    protected override void Play(HarborState state, int seat, Move move)
    {
        Require(seat == state.Turn, "Wait for your turn.");
        var map = HarborMap.For(state);
        switch (state.Phase)
        {
            case "camp":
                Require(move.Kind == "camp", "Place your starting camp.");
                PlaceCamp(state, map, seat, move.Value, true);
                break;
            case "trail":
                Require(move.Kind == "trail", "Place a trail next to your camp.");
                PlaceRoute(state, map, seat, move.Value, Trail, true);
                NextSetup(state, map);
                break;
            case "roll":
                Require(move.Kind == "roll", "Roll the dice to begin.");
                Roll(state, map);
                break;
            case "discard":
                Require(move.Kind == "discard", "Choose which goods to discard.");
                Discard(state, seat, move.Board);
                break;
            case "storm":
                Require(move.Kind == "storm", "Move the storm to another tile.");
                MoveStorm(state, map, seat, move.Value);
                break;
            case "steal":
                Require(move.Kind == "steal", "Choose an adjacent rival.");
                TakeFromRival(state, map, seat, move.Value);
                break;
            case "offer":
                Require(move.Kind is "accept" or "decline", "Respond to the trade offer.");
                Reply(state, move.Kind == "accept");
                break;
            case "action":
                Act(state, map, seat, move);
                break;
            default: throw new GameRuleException("The match is over.");
        }
        CheckVictory(state);
    }

    static void PlaceCamp(HarborState state, HarborMap map, int seat, int site, bool setup)
    {
        Require(Camps(state, map, seat, setup).Contains(site), "Choose a highlighted camp site.");
        if (!setup) Pay(state, seat, CampCost);
        state.Buildings[site] = new(seat, Camp);
        Record(state, seat, "camp");
        if (setup)
        {
            state.Camp = site;
            state.Phase = "trail";
            if (state.Sequence >= state.Players.Length)
                foreach (int tile in map.Sites[site].Tiles)
                {
                    int resource = state.Terrain[tile].Resource;
                    if (resource >= 0 && state.Supply[resource] > 0) GrantResource(state, seat, resource);
                }
        }
        else
        {
            int island = map.Sites[site].Island;
            if (island > 0 && !state.Crews[seat].Landfalls.Contains(island))
            {
                state.Crews[seat].Landfalls.Add(island);
                Record(state, seat, "landfall", island);
            }
        }
        UpdateScores(state, map);
    }

    static void PlaceRoute(HarborState state, HarborMap map, int seat, int edge, int kind, bool setup)
    {
        Require(Routes(state, map, seat, kind, setup).Contains(edge), "Choose a highlighted route.");
        if (!setup && state.FreeRoutes > 0) state.FreeRoutes--;
        else if (!setup) Pay(state, seat, kind == Trail ? TrailCost : FerryCost);
        state.Routes[edge] = new(seat, kind);
        Record(state, seat, kind == Trail ? "trail" : "ferry");
        UpdateScores(state, map);
    }

    static void NextSetup(HarborState state, HarborMap map)
    {
        int count = state.Players.Length;
        state.Camp = -1;
        while (++state.Sequence < 2 * count)
        {
            int offset = state.Sequence < count ? state.Sequence : 2 * count - 1 - state.Sequence;
            int seat = (state.Starter + offset) % count;
            if (!Active(state, seat) || Camps(state, map, seat, true).Length == 0) continue;
            state.Turn = seat;
            state.Phase = "camp";
            return;
        }
        StartPrimary(state, Active(state, state.Starter) ? state.Starter : NextActive(state, state.Starter));
    }

    static void StartPrimary(HarborState state, int seat)
    {
        state.Primary = state.Turn = seat;
        state.Paired = false;
        state.Phase = "roll";
        state.Dice = [];
        NewWindow(state);
    }

    static void NewWindow(HarborState state)
    {
        state.ActionWindow++;
        state.CardPlayed = false;
        state.FreeRoutes = 0;
        state.OffersLeft = 2;
    }

    static int NextActive(HarborState state, int seat)
    {
        int count = state.Players.Length;
        return Enumerable.Range(1, count).Select(i => (seat + i) % count).First(i => Active(state, i));
    }

    static void Advance(HarborState state)
    {
        int count = state.Players.Length;
        int partner = (state.Primary + 3) % count;
        if (count > 4 && !state.Paired && Active(state, partner))
        {
            state.Paired = true;
            state.Turn = partner;
            state.Phase = "action";
            NewWindow(state);
            return;
        }

        int next = NextActive(state, state.Primary);
        if ((next - state.Starter + count) % count <= (state.Primary - state.Starter + count) % count)
        {
            if (state.Round >= MaxRounds)
            {
                int[] eligible = Enumerable.Range(0, count).Where(i => Active(state, i)).ToArray();
                int best = eligible.Max(i => Score(state, i));
                Finish(state, eligible.Where(i => Score(state, i) == best).ToArray());
                return;
            }
            state.Round++;
        }
        StartPrimary(state, next);
    }

    static void Roll(HarborState state, HarborMap map)
    {
        state.Dice = [RandomIndex(6) + 1, RandomIndex(6) + 1];
        int total = state.Dice.Sum();
        Record(state, state.Primary, "roll", total);
        if (total != 7)
        {
            Produce(state, map, total);
            state.Phase = "action";
            return;
        }

        state.Discards = Enumerable.Range(0, state.Players.Length)
            .Select(i => (i + state.Primary) % state.Players.Length)
            .Where(seat => Active(state, seat) && state.Crews[seat].Hand.Sum() > 8).ToList();
        NextDiscard(state);
    }

    static void Produce(HarborState state, HarborMap map, int number)
    {
        var claims = state.Players.Select(_ => new int[ResourceCount]).ToArray();
        for (int tile = 0; tile < state.Terrain.Length; tile++)
        {
            var terrain = state.Terrain[tile];
            if (tile == state.Storm || terrain.Resource < 0 || terrain.Number != number) continue;
            foreach (int site in map.Tiles[tile].Corners)
                if (state.Buildings[site] is { } piece) claims[piece.Seat][terrain.Resource] += piece.Kind;
        }
        for (int resource = 0; resource < ResourceCount; resource++)
        {
            int total = claims.Sum(hand => hand[resource]);
            if (state.Supply[resource] < total && claims.Count(hand => hand[resource] > 0) > 1) continue;
            for (int seat = 0; seat < claims.Length; seat++)
                for (int i = 0; i < claims[seat][resource] && state.Supply[resource] > 0; i++)
                    GrantResource(state, seat, resource);
        }
    }

    static void NextDiscard(HarborState state)
    {
        state.Phase = state.Discards.Count > 0 ? "discard" : "storm";
        state.Turn = state.Discards.Count > 0 ? state.Discards[0] : state.Primary;
    }

    static void Discard(HarborState state, int seat, int[]? goods)
    {
        int[] hand = state.Crews[seat].Hand;
        Require(goods is { Length: ResourceCount } && goods.All(x => x >= 0 && x <= 30)
            && Has(hand, goods) && goods.Sum() == hand.Sum() / 2, "Return exactly half your goods, rounded down.");
        Pay(state, seat, goods!);
        Record(state, seat, "discard", goods!.Sum());
        state.Discards.RemoveAt(0);
        NextDiscard(state);
    }

    static void MoveStorm(HarborState state, HarborMap map, int seat, int tile)
    {
        Require(StormTiles(state).Contains(tile), "Choose another land tile for the storm.");
        state.Storm = tile;
        Record(state, seat, "storm");
        state.Phase = Victims(state, map, seat, tile).Length == 0 ? "action" : "steal";
    }

    static void TakeFromRival(HarborState state, HarborMap map, int seat, int rival)
    {
        Require(Victims(state, map, seat, state.Storm).Contains(rival), "Choose an adjacent rival with goods.");
        int[] hand = state.Crews[rival].Hand;
        int ticket = RandomIndex(hand.Sum());
        int resource = 0;
        while (ticket >= hand[resource]) ticket -= hand[resource++];
        hand[resource]--;
        state.Crews[seat].Hand[resource]++;
        Record(state, seat, "steal", rival);
        state.Phase = "action";
    }

    static void Act(HarborState state, HarborMap map, int seat, Move move)
    {
        switch (move.Kind)
        {
            case "trail": PlaceRoute(state, map, seat, move.Value, Trail, false); break;
            case "ferry": PlaceRoute(state, map, seat, move.Value, Ferry, false); break;
            case "camp": PlaceCamp(state, map, seat, move.Value, false); break;
            case "town":
                Require(Towns(state, seat).Contains(move.Value), "Choose one of your camps to upgrade.");
                Pay(state, seat, TownCost);
                state.Buildings[move.Value] = new(seat, Town);
                Record(state, seat, "town");
                UpdateScores(state, map);
                break;
            case "market": Market(state, map, seat, move.Value, move.Board); break;
            case "offer": OfferTrade(state, seat, move.Value, move.Board); break;
            case "charter": BuyCharter(state, seat); break;
            case "grant": PlayCharter(state, seat, Grant, move); break;
            case "works": PlayCharter(state, seat, Works, move); break;
            case "beacon": PlayCharter(state, seat, Beacon, move); break;
            case "deliver":
                Require(Deliveries(state, map, seat).Contains(move.Value), "Choose an available contract you can fill.");
                Pay(state, seat, Contracts[move.Value].Cost);
                state.FilledContracts[move.Value] = true;
                state.Crews[seat].GuildPoints += Contracts[move.Value].Points;
                Record(state, seat, "deliver", Contracts[move.Value].Points);
                UpdateScores(state, map);
                break;
            case "end": Advance(state); break;
            default: throw new GameRuleException("Choose an available action.");
        }
    }

    static bool Resource(int resource) => resource is >= 0 and < ResourceCount;

    static void Market(HarborState state, HarborMap map, int seat, int give, int[]? request)
    {
        Require(request is { Length: 1 } && Resource(give) && Resource(request[0]) && give != request[0],
            "Choose two different goods to exchange.");
        int want = request![0];
        int rate = Rate(state, map, seat, give);
        Require(state.Crews[seat].Hand[give] >= rate && state.Supply[want] > 0, "This market exchange is unavailable.");
        state.Crews[seat].Hand[give] -= rate;
        state.Supply[give] += rate;
        GrantResource(state, seat, want);
        Record(state, seat, "market");
    }

    static void OfferTrade(HarborState state, int seat, int to, int[]? goods)
    {
        Require(!state.Paired && Active(state, to) && to != seat, "Choose a rival to trade with on your main turn.");
        Require(state.OffersLeft > 0, "You've used both offers for this turn.");
        Require(goods is { Length: 2 * ResourceCount } && goods.All(x => x is >= 0 and <= 8),
            "Enter the goods you offer and request.");
        int[] give = goods![..ResourceCount], want = goods[ResourceCount..];
        Require(give.Sum() is > 0 and <= 8 && want.Sum() is > 0 and <= 8
            && !give.Where((amount, i) => amount > 0 && want[i] > 0).Any() && Has(state.Crews[seat].Hand, give),
            "Offer goods you hold and ask for different goods in return, up to eight per side.");
        state.Offer = new(seat, to, give, want);
        state.OffersLeft--;
        state.Phase = "offer";
        state.Turn = to;
    }

    static void Reply(HarborState state, bool accept)
    {
        var offer = state.Offer!;
        if (accept)
        {
            int[] from = state.Crews[offer.From].Hand, to = state.Crews[offer.To].Hand;
            Require(Has(from, offer.Give) && Has(to, offer.Want), "You don't have all the requested goods.");
            for (int i = 0; i < ResourceCount; i++)
            {
                int sent = offer.Give[i] - offer.Want[i];
                from[i] -= sent;
                to[i] += sent;
            }
            Record(state, offer.From, "trade", offer.To);
        }
        state.Offer = null;
        state.Phase = "action";
        state.Turn = offer.From;
    }

    static void BuyCharter(HarborState state, int seat)
    {
        Require(state.Deck.Length > 0 && Has(state.Crews[seat].Hand, CharterCost), "You can't buy a charter now.");
        Pay(state, seat, CharterCost);
        state.Crews[seat].Cards.Add(new(state.Deck[^1], state.ActionWindow));
        state.Deck = state.Deck[..^1];
        Record(state, seat, "charter");
    }

    static int[] PlayableCharters(HarborState state, int seat) => state.CardPlayed ? [] : state.Crews[seat].Cards
        .Where(card => card.Kind != Deed && card.BoughtOn < state.ActionWindow)
        .Where(card => card.Kind != Grant || state.Supply.Count(count => count > 0) >= 2)
        .Select(card => card.Kind).Distinct().ToArray();

    static void PlayCharter(HarborState state, int seat, int kind, Move move)
    {
        Require(PlayableCharters(state, seat).Contains(kind), "Choose an older charter. You can play one per turn.");
        var cards = state.Crews[seat].Cards;
        int index = cards.FindIndex(card => card.Kind == kind && card.BoughtOn < state.ActionWindow);
        switch (kind)
        {
            case Grant:
                Require(move.Board is { Length: 2 } && move.Board.All(Resource) && move.Board[0] != move.Board[1]
                    && move.Board.All(resource => state.Supply[resource] > 0), "Pick two different goods in stock.");
                foreach (int resource in move.Board!) GrantResource(state, seat, resource);
                break;
            case Works: state.FreeRoutes = 2; break;
            case Beacon:
                Require(StormTiles(state).Contains(move.Value), "Choose another land tile for the storm.");
                state.Storm = move.Value;
                break;
        }
        cards.RemoveAt(index);
        state.CardPlayed = true;
        Record(state, seat, move.Kind);
    }

    static void Pay(HarborState state, int seat, int[] cost)
    {
        for (int i = 0; i < ResourceCount; i++)
        {
            state.Crews[seat].Hand[i] -= cost[i];
            state.Supply[i] += cost[i];
        }
    }

    static void GrantResource(HarborState state, int seat, int resource)
    {
        state.Supply[resource]--;
        state.Crews[seat].Hand[resource]++;
    }

    static void UpdateScores(HarborState state, HarborMap map)
    {
        int[] lengths = state.Players.Select((_, seat) => Active(state, seat) ? Longest(state, map, seat) : 0).ToArray();
        int best = lengths.Max();
        int[] leaders = Enumerable.Range(0, lengths.Length).Where(i => lengths[i] == best).ToArray();
        if (best < 5 || (leaders.Length > 1 && !leaders.Contains(state.RouteLeader))) state.RouteLeader = -1;
        else if (leaders.Length == 1) state.RouteLeader = leaders[0];
        for (int seat = 0; seat < state.Players.Length; seat++)
        {
            state.Scores[seat] = state.Buildings.Where(piece => piece?.Seat == seat).Sum(piece => piece!.Kind)
                + state.Crews[seat].Landfalls.Count * 2 + state.Crews[seat].GuildPoints + (seat == state.RouteLeader ? 2 : 0);
        }
        foreach (int seat in state.Eliminated) state.Scores[seat] = 0;
    }

    static void CheckVictory(HarborState state)
    {
        if (state.Result == null && state.Phase == "action" && Score(state, state.Turn) >= state.Target)
            Finish(state, [state.Turn]);
    }

    static void Finish(HarborState state, int[] winners)
    {
        var scores = state.Players.Select((_, seat) => Active(state, seat) ? Score(state, seat) : 0).ToArray();
        state.Scores = scores;
        state.Result = new(winners.Select(i => state.Players[i]).ToArray(), scores);
        state.Phase = "finished";
        state.Offer = null;
        state.Turn = winners[0];
    }

    static void Record(HarborState state, int seat, string kind, int value = 0)
    {
        state.Log.Add(new(seat, kind, value));
        if (state.Log.Count > 14) state.Log.RemoveAt(0);
    }

    internal static int[] FallbackDiscard(int[] hand)
    {
        int[] keep = (int[])hand.Clone();
        var discard = new int[ResourceCount];
        for (int i = 0; i < hand.Sum() / 2; i++)
        {
            int resource = Array.IndexOf(keep, keep.Max());
            discard[resource]++;
            keep[resource]--;
        }
        return discard;
    }

    protected override void Expire(HarborState state)
    {
        var map = HarborMap.For(state);
        int seat = state.Turn;
        Move move = state.Phase switch
        {
            "camp" => new("camp", Pick(Camps(state, map, seat, true))),
            "trail" => new("trail", Pick(Routes(state, map, seat, Trail, true))),
            "roll" => new("roll"),
            "discard" => new("discard", Board: FallbackDiscard(state.Crews[seat].Hand)),
            "storm" => new("storm", Pick(StormTiles(state))),
            "steal" => new("steal", Pick(Victims(state, map, seat, state.Storm))),
            "offer" => new("decline"),
            _ => new("end"),
        };
        Play(state, seat, move);
    }

    static int Pick(int[] choices) => choices[RandomIndex(choices.Length)];

    protected override void OnForfeit(HarborState state, int seat)
    {
        var map = HarborMap.For(state);
        Pay(state, seat, (int[])state.Crews[seat].Hand.Clone());
        for (int i = 0; i < state.Buildings.Length; i++)
            if (state.Buildings[i]?.Seat == seat) state.Buildings[i] = null;
        for (int i = 0; i < state.Routes.Length; i++)
            if (state.Routes[i]?.Seat == seat) state.Routes[i] = null;
        state.Discards.Remove(seat);
        Record(state, seat, "leave");
        UpdateScores(state, map);
        int[] survivors = Enumerable.Range(0, state.Players.Length).Where(i => Active(state, i)).ToArray();
        if (survivors.Length == 1)
        {
            Finish(state, survivors);
            return;
        }

        if (state.Offer?.From == seat)
        {
            Reply(state, false);
            Advance(state);
        }
        else if (state.Offer?.To == seat) Reply(state, false);
        else if (state.Turn == seat)
        {
            if (state.Phase is "camp" or "trail") NextSetup(state, map);
            else if (state.Phase == "discard" && state.Primary != seat) NextDiscard(state);
            else
            {
                state.Discards.Clear();
                Advance(state);
            }
        }
        else if (state.Phase == "discard" && state.Primary == seat)
        {
            state.Discards.Clear();
            Advance(state);
        }
        else if (state.Phase == "steal" && Victims(state, map, state.Turn, state.Storm).Length == 0)
            state.Phase = "action";
        CheckVictory(state);
    }

    protected override object View(HarborState state, int seat)
    {
        var map = HarborMap.For(state);
        bool acting = state.Result == null && state.Turn == seat && Active(state, seat);
        bool action = acting && state.Phase == "action";
        return new
        {
            state.Phase, state.Primary, state.Paired, state.Target, maxRounds = MaxRounds, state.Storm, state.Dice,
            state.RouteLeader, state.FreeRoutes, state.Supply, state.Log, state.Offer, state.Shoals, state.Guild, state.OffersLeft,
            tiles = map.Tiles.Select(tile => new { tile.Id, tile.Center, tile.Island, Terrain = state.Terrain[tile.Id] }),
            sites = map.Sites.Select(site => new { site.Point, site.Island }), map.Edges, map.Ports,
            state.Buildings, state.Routes,
            contracts = state.Guild ? Contracts.Select((contract, i) => new { contract.Cost, contract.Points, Filled = state.FilledContracts[i] }).ToArray() : [],
            players = state.Crews.Select((crew, i) => new { Goods = crew.Hand.Sum(), Charters = crew.Cards.Count,
                Routes = Longest(state, map, i), crew.GuildPoints, Landfalls = crew.Landfalls.Count }),
            hand = state.Crews[seat].Hand,
            charters = state.Crews[seat].Cards.Select(card => card.Kind).ToArray(),
            ownScore = state.Result == null ? Score(state, seat) : state.Scores[seat],
            chartersLeft = state.Deck.Length,
            rates = Enumerable.Range(0, ResourceCount).Select(resource => Rate(state, map, seat, resource)).ToArray(),
            legal = new
            {
                camps = action || (acting && state.Phase == "camp") ? Camps(state, map, seat, !action) : [],
                trails = action || (acting && state.Phase == "trail") ? Routes(state, map, seat, Trail, !action) : [],
                ferries = action && state.Shoals ? Routes(state, map, seat, Ferry, false) : [],
                towns = action ? Towns(state, seat) : [],
                storm = acting && state.Phase == "storm" ? StormTiles(state) : [],
                steal = acting && state.Phase == "steal" ? Victims(state, map, seat, state.Storm) : [],
                deliveries = action ? Deliveries(state, map, seat) : [],
                charters = action ? PlayableCharters(state, seat) : [],
                beacon = action && PlayableCharters(state, seat).Contains(Beacon) ? StormTiles(state) : [],
                buy = action && state.Deck.Length > 0 && Has(state.Crews[seat].Hand, CharterCost),
                accept = acting && state.Offer is { } offer && Has(state.Crews[seat].Hand, offer.Want),
                discard = acting && state.Phase == "discard" ? state.Crews[seat].Hand.Sum() / 2 : 0,
            },
        };
    }
}
