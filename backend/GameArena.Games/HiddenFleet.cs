namespace GameArena.Games;

public sealed class FleetState : GameState
{
    public int[][] Ships { get; set; } = [];
    public int[][]? PreviousShips { get; set; }
    public bool[] Confirmed { get; set; } = [];
    public List<int>[] Shots { get; set; } = [];
    public int Starter { get; set; }
    public int[] TimeoutStreak { get; set; } = [];
}

public sealed class HiddenFleet : Engine<FleetState>
{
    public const string GameKey = "hidden-fleet";
    public const int SetupPhase = -1;
    public const int Size = 8;
    static readonly int[] Fleet = [4, 3, 3, 2, 2];
    internal static IReadOnlyList<int> FleetSizes => Fleet;
    public override string Key => GameKey;
    public override IReadOnlyList<SettingOption> Options { get; } = [
        new("seconds", "Turn time", Values(15,20,30), "seconds"),
        new("setupSeconds", "Placement time", Values(30,45,60,90), "seconds"),
        new("bestOf", "Series", Values(1,3), "best of")
    ];
    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players == 2, "Hidden Fleet needs two players.");
        Require(settings.Seconds is 15 or 20 or 30 && settings.SetupSeconds is 30 or 45 or 60 or 90 &&
            settings.BestOf is 1 or 3, "Choose one of the supported time limits and series lengths.");
    }

    public static int[] ShipCells(int[] layout, int ship)
    {
        int start = layout[2 * ship], direction = layout[2 * ship + 1], length = Fleet[ship];
        if (start is < 0 or >= Size * Size || direction is not (0 or 1)) return [];
        int position = direction == 0 ? start % Size : start / Size;
        if (position + length > Size) return [];
        int stride = direction == 0 ? 1 : Size;
        return Enumerable.Range(0, length).Select(i => start + i * stride).ToArray();
    }

    public static bool ValidLayout(int[]? layout)
    {
        if (layout?.Length != Fleet.Length * 2) return false;
        HashSet<int> occupied = [];
        for (int i = 0; i < Fleet.Length; i++)
        {
            var cells = ShipCells(layout, i);
            if (cells.Length == 0 || !cells.All(occupied.Add)) return false;
        }
        return true;
    }

    static int[] RandomLayout()
    {
        int[] layout = new int[Fleet.Length * 2];
        HashSet<int> occupied = [];
        for (int i = 0; i < Fleet.Length; i++)
        {
            int[] cells;
            do
            {
                layout[2*i] = RandomIndex(Size * Size);
                layout[2*i+1] = RandomIndex(2);
                cells = ShipCells(layout, i);
            } while (cells.Length == 0 || cells.Any(occupied.Contains));
            occupied.UnionWith(cells);
        }
        return layout;
    }

    protected override void Setup(FleetState s)
    {
        s.Ships = [RandomLayout(), RandomLayout()];
        s.Confirmed = [false, false];
        s.TimeoutStreak = [0, 0];
        s.Shots = [[], []];
        s.Turn = SetupPhase;
    }
    static bool IsSunk(int[] cells, List<int> shots) => cells.All(shots.Contains);
    static bool AllSunk(int[] layout, List<int> shots) =>
        Enumerable.Range(0, Fleet.Length).All(i => IsSunk(ShipCells(layout, i), shots));
    protected override int Seconds(FleetState s) => s.Turn == SetupPhase ? s.Settings.SetupSeconds : s.Settings.Seconds;
    public override bool IsPreviewable(Move action) => action.Kind == "fire";

    protected override void Play(FleetState s, int seat, Move move)
    {
        if (s.Turn == SetupPhase)
        {
            Require(!s.Confirmed[seat], "Your fleet is locked.");
            switch (move.Kind)
            {
                case "shuffle": s.Ships[seat] = RandomLayout(); break;
                case "place":
                    Require(ValidLayout(move.Board), "Ships must fit inside the grid without overlapping.");
                    s.Ships[seat] = move.Board!;
                    break;
                case "confirm":
                    s.Confirmed[seat] = true;
                    if (s.Confirmed.All(confirmed => confirmed)) s.Turn = s.Starter;
                    break;
                default: throw new GameRuleException("Place or confirm your fleet first.");
            }
            return;
        }
        Require(s.Turn == seat && move.Kind == "fire", "Fire on your turn.");
        Require(move.Value is >= 0 and < Size * Size && !s.Shots[seat].Contains(move.Value), "Choose an untargeted cell.");
        s.Shots[seat].Add(move.Value);
        s.TimeoutStreak[seat] = 0;
        if (AllSunk(s.Ships[1-seat], s.Shots[seat])) WinRound(s, seat);
        else s.Turn = 1-seat;
    }

    void WinRound(FleetState s, int winner)
    {
        if (++s.Scores[winner] > s.Settings.BestOf / 2)
        {
            s.Result = new([s.Players[winner]], s.Scores);
            return;
        }
        s.PreviousShips = s.Ships;
        s.Round++;
        s.Starter = 1-s.Starter;
        Setup(s);
    }
    protected override void Expire(FleetState s)
    {
        if (s.Turn == SetupPhase)
        {
            Array.Fill(s.Confirmed, true);
            s.Turn = s.Starter;
        }
        else if (++s.TimeoutStreak[s.Turn] == 3) WinRound(s, 1-s.Turn);
        else s.Turn = 1-s.Turn;
    }

    protected override object View(FleetState s, int seat)
    {
        int opponent = 1-seat;
        var own = Enumerable.Range(0,Fleet.Length).Select(i => ShipCells(s.Ships[seat],i)).ToArray();
        var enemy = Enumerable.Range(0,Fleet.Length).Select(i => ShipCells(s.Ships[opponent],i)).ToArray();
        var shots = s.Shots[seat];
        var enemyFleetStatus = enemy.Select(ship => IsSunk(ship, shots)).ToArray();
        // Only the shot that completed a ship is recorded as "sunk".
        var sinkingShots = enemy.Where(ship => IsSunk(ship, shots)).Select(ship => shots.Last(ship.Contains)).ToHashSet();
        string ShotResult(int cell)
        {
            if (sinkingShots.Contains(cell)) return "sunk";
            return enemy.Any(ship => ship.Contains(cell)) ? "hit" : "miss";
        }
        return new {
            phase = s.Turn == SetupPhase ? "setup" : "battle", size = Size, fleet = Fleet,
            myShips = s.Ships[seat], myConfirmed = s.Confirmed[seat], opponentConfirmed = s.Confirmed[opponent],
            incoming = s.Shots[opponent].Select(cell => new { cell, hit = own.Any(ship => ship.Contains(cell)) }),
            outgoing = shots.Select(cell => new { cell, result = ShotResult(cell) }),
            enemySunk = enemy.Where((_,i) => enemyFleetStatus[i]).SelectMany(ship => ship),
            myFleetStatus = own.Select(ship => IsSunk(ship, s.Shots[opponent])), enemyFleetStatus,
            revealedEnemyShips = s.Result == null ? null : s.Ships[opponent],
            previousEnemyShips = s.PreviousShips?[opponent]
        };
    }
}
