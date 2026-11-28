namespace GameArena.Games;

public sealed class NightPatrol
{
    public int Seat { get; set; }
    public int Station { get; set; }
    public int[] Tickets { get; set; } = [10, 5, 3];
}

public sealed record NightTrace(int Leg, string Ticket, int? Station);

public sealed class NightlineState : GameState
{
    public int Fugitive { get; set; }
    public int Hideout { get; set; }
    public int ActivePatrol { get; set; } = -1;
    public int Veils { get; set; } = 3;
    public int Bursts { get; set; } = 2;
    public NightPatrol[] Patrols { get; set; } = [];
    public List<NightTrace> Log { get; set; } = [];
}

public sealed class Nightline : Engine<NightlineState>
{
    public const string GameKey = "nightline";
    public override string Key => GameKey;

    public override IReadOnlyList<SettingOption> Options =>
        [new("seconds", "Turn time", Values(30, 45, 60), "s"),
         new("nightlineRounds", "Escape after", Values(10, 12, 16), "rounds")];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players is >= 2 and <= 6, "Nightline supports 2–6 players.");
        Require(settings.Seconds is 30 or 45 or 60, "Choose a turn time of 30, 45 or 60 seconds.");
        Require(settings.NightlineRounds is 10 or 12 or 16, "Choose 10, 12 or 16 rounds.");
    }

    protected override void Setup(NightlineState state)
    {
        int count = state.Players.Length;
        state.Fugitive = RandomIndex(count);
        state.Turn = state.Fugitive;
        var detectives = Enumerable.Range(0, count).Where(seat => seat != state.Fugitive).ToArray();
        var starts = new List<int> { 2, 6, 8, 12, 13, 17, 19, 24, 25, 29 };
        int Draw()
        {
            int index = RandomIndex(starts.Count);
            int station = starts[index];
            starts.RemoveAt(index);
            return station;
        }
        state.Hideout = Draw();
        state.Patrols = Enumerable.Range(0, Math.Max(3, detectives.Length))
            .Select(i => new NightPatrol { Seat = detectives[i % detectives.Length], Station = Draw() }).ToArray();
    }

    static bool Available(NightlineState state, int patrol) => !state.Eliminated.Contains(state.Patrols[patrol].Seat);
    static bool PatrolAt(NightlineState state, int station) =>
        state.Patrols.Any(p => p.Station == station && !state.Eliminated.Contains(p.Seat));

    static IEnumerable<NightStep> PatrolRoutes(NightlineState state, int index)
    {
        var pawn = state.Patrols[index];
        return NightlineMap.From(pawn.Station).Where(step => step.Mode != NightTravel.Ferry
            && pawn.Tickets[(int)step.Mode - 1] > 0 && !PatrolAt(state, step.To));
    }

    static IEnumerable<NightStep> FugitiveRoutes(NightlineState state, int from, int veils)
    {
        foreach (var step in NightlineMap.From(from).Where(step => !PatrolAt(state, step.To)))
        {
            if (step.Mode != NightTravel.Ferry) yield return step;
            if (veils > 0) yield return step with { Hidden = true };
        }
    }

    // Each leg encodes its route as a positive number or its veiled form as a negative number.
    static NightStep Decode(int[] path, int start)
    {
        int mode = path[start + 1];
        Require(mode is >= -4 and <= 4 and not 0, "Choose a valid travel ticket.");
        return new(path[start], (NightTravel)Math.Abs(mode), mode < 0);
    }

    protected override void Play(NightlineState state, int seat, Move move)
    {
        Require(state.Turn == seat, "Wait for your turn.");
        Require(move.Kind == "travel" && move.Board is { Length: 2 or 4 }, "Choose a valid route.");
        var path = move.Board!;
        var first = Decode(path, 0);
        if (state.ActivePatrol < 0)
        {
            var second = path.Length == 4 ? Decode(path, 2) : null;
            MoveFugitive(state, first, second);
            return;
        }
        Require(path.Length == 2 && move.Value == state.ActivePatrol, "Choose a route for the active patrol.");
        MovePatrol(state, first);
    }

    static void MoveFugitive(NightlineState state, NightStep first, NightStep? second)
    {
        Require(FugitiveRoutes(state, state.Hideout, state.Veils).Contains(first), "That escape route is blocked.");
        if (second is not null)
        {
            Require(state.Bursts > 0, "You have no bursts left.");
            Require(FugitiveRoutes(state, first.To, state.Veils - (first.Hidden ? 1 : 0)).Contains(second),
                "The second leg is unavailable.");
            state.Bursts--;
        }
        LogLeg(state, first);
        if (second is not null) LogLeg(state, second);
        AdvancePatrol(state, 0);
    }

    static void LogLeg(NightlineState state, NightStep step)
    {
        state.Hideout = step.To;
        if (step.Hidden) state.Veils--;
        int leg = state.Log.Count + 1;
        bool reveal = (leg + 2) % 4 == 0;
        state.Log.Add(new(leg, step.Hidden ? "Veiled" : step.Mode.ToString(), reveal ? step.To : null));
    }

    static void MovePatrol(NightlineState state, NightStep step)
    {
        int index = state.ActivePatrol;
        Require(PatrolRoutes(state, index).Contains(step), "That patrol route is unavailable.");
        var patrol = state.Patrols[index];
        patrol.Tickets[(int)step.Mode - 1]--;
        patrol.Station = step.To;
        if (step.To == state.Hideout) Finish(state, escape: false);
        else AdvancePatrol(state, index + 1);
    }

    static void AdvancePatrol(NightlineState state, int start)
    {
        for (int i = start; i < state.Patrols.Length; i++)
        {
            if (!Available(state, i) || !PatrolRoutes(state, i).Any()) continue;
            state.ActivePatrol = i;
            state.Turn = state.Patrols[i].Seat;
            return;
        }

        if (state.Round >= state.Settings.NightlineRounds
            || !Enumerable.Range(0, state.Patrols.Length).Any(i => Available(state, i) && PatrolRoutes(state, i).Any()))
        {
            Finish(state, escape: true);
            return;
        }
        if (!FugitiveRoutes(state, state.Hideout, state.Veils).Any())
        {
            Finish(state, escape: false);
            return;
        }
        state.Round++;
        state.ActivePatrol = -1;
        state.Turn = state.Fugitive;
    }

    // One person may control two patrols in sequence without a seat change.
    protected override bool RestartsTimer(NightlineState state, Move move) => state.Result is null;

    protected override void Expire(NightlineState state)
    {
        if (state.ActivePatrol >= 0)
        {
            var choices = PatrolRoutes(state, state.ActivePatrol).ToArray();
            if (choices.Length == 0) AdvancePatrol(state, state.ActivePatrol + 1);
            else MovePatrol(state, choices[RandomIndex(choices.Length)]);
            return;
        }
        var routes = FugitiveRoutes(state, state.Hideout, 0).Concat(FugitiveRoutes(state, state.Hideout, state.Veils)
            .Where(step => step.Mode == NightTravel.Ferry)).ToArray();
        if (routes.Length == 0) Finish(state, escape: false);
        else MoveFugitive(state, routes[RandomIndex(routes.Length)], null);
    }

    protected override void OnForfeit(NightlineState state, int seat)
    {
        if (seat == state.Fugitive) Finish(state, escape: false);
        else if (!state.Patrols.Any(p => !state.Eliminated.Contains(p.Seat))) Finish(state, escape: true);
        else if (state.ActivePatrol >= 0 && !Available(state, state.ActivePatrol)) AdvancePatrol(state, state.ActivePatrol + 1);
    }

    static void Finish(NightlineState state, bool escape)
    {
        var winners = Enumerable.Range(0, state.Players.Length)
            .Where(seat => !state.Eliminated.Contains(seat) && (seat == state.Fugitive) == escape).ToArray();
        foreach (int winner in winners) state.Scores[winner] = 1;
        state.Result = new(winners.Select(seat => state.Players[seat]).ToArray(), state.Scores);
    }

    protected override object View(NightlineState state, int seat)
    {
        bool mine = seat == state.Fugitive;
        bool canMove = state.Result is null && state.Turn == seat && !state.Eliminated.Contains(seat);
        IEnumerable<NightStep> routes = [];
        if (canMove)
            routes = mine ? FugitiveRoutes(state, state.Hideout, state.Veils) : PatrolRoutes(state, state.ActivePatrol);
        return new
        {
            stations = NightlineMap.Stations,
            links = NightlineMap.Links,
            state.Fugitive,
            state.ActivePatrol,
            state.Veils,
            state.Bursts,
            state.Log,
            targetRound = state.Settings.NightlineRounds,
            patrols = state.Patrols.Select((patrol, index) => new
            {
                patrol.Seat, patrol.Station, patrol.Tickets, index, active = Available(state, index),
            }),
            fugitiveStation = mine || state.Result is not null ? (int?)state.Hideout : state.Log.LastOrDefault()?.Station,
            lastSeen = state.Log.LastOrDefault(step => step.Station is not null),
            routes = routes.Select(step => new
            {
                step.To, step.Mode, step.Hidden,
                next = mine && state.Bursts > 0
                    ? FugitiveRoutes(state, step.To, state.Veils - (step.Hidden ? 1 : 0))
                    : Enumerable.Empty<NightStep>(),
            }),
        };
    }
}
