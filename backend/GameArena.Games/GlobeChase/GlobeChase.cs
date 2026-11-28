namespace GameArena.Games;

public sealed class GlobeChaseState : GameState
{
    public bool Placing { get; set; } = true;
    public bool[] Thieves { get; set; } = [];
    public string?[] Positions { get; set; } = [];
    public string?[] LastSeen { get; set; } = [];
    public int? LastRevealRound { get; set; }
    public HashSet<string>[] Visited { get; set; } = [];
    public bool[] Caught { get; set; } = [];
    public int? TransitRound { get; set; }
    public int? TransitSeat { get; set; }
    public string? TransitMode { get; set; }
}

public sealed class GlobeChase : Engine<GlobeChaseState>
{
    public const string GameKey = "globe-chase";
    const int Selecting = -1;

    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options =>
    [
        new("thiefCount", "Thieves", Values(1, 2), MinPlayersForChoices: [2, 4]),
        new("revealInterval", "Thief reveal interval", Values(3, 4, 5), "rounds"),
        new("visitContinents", "Thief goal", [false, true], Labels: ["Unique countries", "Unique continents"]),
        new("countryGoal", "Countries to visit", [], Min: 1, Max: CountryDistances.PlayableCodes.Count,
            When: new("visitContinents", false)),
        new("continentGoal", "Continents to visit", [], Min: 1, Max: 6, When: new("visitContinents", true)),
    ];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 6, "Globe Chase supports 2–6 players.");
        Require(settings.ThiefCount is 1 or 2, "Choose one or two thieves.");
        Require(settings.RevealInterval is >= 3 and <= 5, "Reveal thieves every 3, 4 or 5 rounds.");
        Require(settings.CountryGoal >= 1 && settings.CountryGoal <= CountryDistances.PlayableCodes.Count,
            "Choose a country goal between 1 and 197.");
        Require(settings.ContinentGoal is >= 1 and <= 6, "Choose a continent goal between 1 and 6.");
    }

    protected override int Seconds(GlobeChaseState state) => state.Placing ? 60 : 45;

    protected override void Setup(GlobeChaseState state)
    {
        int count = state.Players.Length;
        int thiefCount = count <= 3 ? 1 : state.Settings.ThiefCount;
        var seats = Enumerable.Range(0, count).ToArray();
        state.Turn = Selecting;
        state.Thieves = new bool[count];
        state.Positions = new string?[count];
        state.LastSeen = new string?[count];
        state.Caught = new bool[count];
        state.Visited = seats.Select(_ => new HashSet<string>(StringComparer.Ordinal)).ToArray();
        for (int i = 0; i < thiefCount; i++)
        {
            int pick = i + RandomIndex(count - i);
            (seats[i], seats[pick]) = (seats[pick], seats[i]);
            state.Thieves[seats[i]] = true;
        }
    }

    protected override void Play(GlobeChaseState state, int seat, Move move)
    {
        Require(!state.Caught[seat], "You have been caught.");
        if (state.Placing)
        {
            Require(move.Kind == "place" && CountryDistances.Contains(move.Text), "Choose a starting country.");
            Require(state.Positions[seat] is null, "Your starting country is already locked.");
            state.Positions[seat] = move.Text;
            if (Seats(state).All(i => state.Positions[i] is not null)) BeginChase(state);
            return;
        }

        Require(state.Turn == seat, "Wait for your turn.");
        if (move.Kind == "move") Travel(state, seat, move.Text);
        else Require(move.Kind == "pass", "Choose a route or pass.");
        if (state.Result is null) Advance(state, seat);
    }

    static void Travel(GlobeChaseState state, int seat, string? text)
    {
        Require(text is { Length: >= 3 and <= 19 }, "Choose a destination on a legal route.");
        var stops = text!.Split('>');
        Require(stops.Length <= (state.Thieves[seat] ? 1 : 2), "That route has too many steps.");
        string start = state.Positions[seat]!;
        string from = start;
        var route = new List<ChaseLink>(stops.Length);

        // Check the entire route before resolving any movement or capture.
        foreach (var stop in stops)
        {
            var parts = stop.Split(':', 2);
            var country = parts[0];
            var link = ChaseRoutes.From(from).FirstOrDefault(exit => exit.Country == country &&
                (parts.Length == 1 || exit.Mode == parts[1]));
            if (link is null || country == start) throw new GameRuleException("Choose a destination on a legal route.");
            route.Add(link);
            from = link.Country;
        }

        foreach (var link in route)
        {
            if (link.Transit)
            {
                state.TransitRound = state.Round;
                state.TransitSeat = seat;
                state.TransitMode = link.Mode;
            }
            state.Positions[seat] = link.Country;
            state.Visited[seat].Add(link.Country);
            Resolve(state);
            if (state.Result is not null || state.Caught[seat]) return;
        }
    }

    static IEnumerable<int> Seats(GlobeChaseState state) =>
        Enumerable.Range(0, state.Players.Length).Where(i => !state.Eliminated.Contains(i));

    static int[] Active(GlobeChaseState state) => Seats(state).Where(i => !state.Caught[i])
        .OrderByDescending(i => state.Thieves[i]).ThenBy(i => i).ToArray();

    static int Goal(GlobeChaseState state) =>
        state.Settings.VisitContinents ? state.Settings.ContinentGoal : state.Settings.CountryGoal;

    static int Progress(GlobeChaseState state, int seat) => state.Settings.VisitContinents
        ? state.Visited[seat].Select(CountryDistances.Continent).Distinct(StringComparer.Ordinal).Count()
        : state.Visited[seat].Count;

    static void BeginChase(GlobeChaseState state)
    {
        state.Placing = false;
        var countries = CountryDistances.PlayableCodes;
        foreach (int seat in Seats(state))
        {
            state.Positions[seat] ??= countries[RandomIndex(countries.Count)];
            state.Visited[seat].Add(state.Positions[seat]!);
        }
        Resolve(state);
        state.Turn = Active(state).FirstOrDefault(Selecting);
    }

    static void Resolve(GlobeChaseState state)
    {
        var police = Seats(state).Where(i => !state.Thieves[i]).ToArray();
        var thieves = Seats(state).Where(i => state.Thieves[i] && !state.Caught[i]).ToArray();
        foreach (int thief in thieves.Where(i => police.Any(officer => state.Positions[officer] == state.Positions[i])))
            state.Caught[thief] = true;

        if (thieves.All(i => state.Caught[i])) Finish(state, thievesWon: false);
        else if (police.Length == 0 || thieves.Any(i => !state.Caught[i] && Progress(state, i) >= Goal(state)))
            Finish(state, thievesWon: true);
    }

    static int Order(GlobeChaseState state, int seat) => state.Thieves[seat] ? seat : seat + state.Players.Length;

    static void Advance(GlobeChaseState state, int previous)
    {
        var active = Active(state);
        state.Turn = active.FirstOrDefault(i => Order(state, i) > Order(state, previous), Selecting);
        if (state.Turn != Selecting) return;

        if (state.Round % state.Settings.RevealInterval == 0)
        {
            foreach (int thief in active.Where(i => state.Thieves[i]))
                state.LastSeen[thief] = state.Positions[thief];
            state.LastRevealRound = state.Round;
        }
        state.Round++;
        state.Turn = active[0];
    }

    static void Finish(GlobeChaseState state, bool thievesWon)
    {
        var winners = Seats(state).Where(i => state.Thieves[i] == thievesWon).ToArray();
        foreach (int winner in winners) state.Scores[winner] = 1;
        state.Result = new(winners.Select(i => state.Players[i]).ToArray(), state.Scores);
    }

    protected override void Expire(GlobeChaseState state)
    {
        if (state.Placing) BeginChase(state);
        else Advance(state, state.Turn);
    }

    protected override void OnForfeit(GlobeChaseState state, int seat)
    {
        if (state.Placing)
        {
            var remaining = Seats(state).ToArray();
            if (remaining.All(i => state.Thieves[i])) Finish(state, thievesWon: true);
            else if (remaining.All(i => !state.Thieves[i])) Finish(state, thievesWon: false);
            else if (remaining.All(i => state.Positions[i] is not null)) BeginChase(state);
            return;
        }
        Resolve(state);
        if (state.Result is null && state.Turn == seat) Advance(state, seat);
    }

    protected override object View(GlobeChaseState state, int seat)
    {
        bool finished = state.Result is not null;
        bool mineIsThief = state.Thieves[seat];
        bool canTravel = !finished && !state.Placing && state.Turn == seat;
        string? location = state.Positions[seat];
        return new
        {
            state.Placing,
            state.LastRevealRound,
            state.TransitRound,
            state.TransitSeat,
            state.TransitMode,
            goal = Goal(state),
            goalUnit = state.Settings.VisitContinents ? "continents" : "countries",
            revealInterval = state.Settings.RevealInterval,
            players = state.Positions.Select((position, i) =>
            {
                string role = state.Thieves[i] ? "thief" : "police";
                bool away = state.Eliminated.Contains(i);
                bool visible = finished || i == seat || (!away && !state.Placing
                    && (!state.Thieves[i] || mineIsThief || state.Caught[i]));
                return new
                {
                    role = state.Placing && i != seat && !finished ? null : role,
                    chosen = position is not null,
                    position = visible ? position : null,
                    lastSeen = away ? null : state.LastSeen[i],
                    caught = state.Caught[i],
                    progress = !state.Placing && state.Thieves[i] ? Progress(state, i) : (int?)null,
                };
            }),
            routes = canTravel
                ? ChaseRoutes.From(location!).Select(link => new
                {
                    link.Country, link.Mode, link.Transit,
                    next = mineIsThief ? Enumerable.Empty<ChaseLink>()
                        : ChaseRoutes.From(link.Country).Where(exit => exit.Country != location),
                })
                : null,
        };
    }
}
