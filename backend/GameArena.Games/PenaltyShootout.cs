namespace GameArena.Games;

/// <summary>A resolved penalty. Zones 0–5 are TL, TC, TR, BL, BC, BR. -1 means no choice was submitted.</summary>
public sealed record Kick(int Shooter, int Shot, int Save, bool Goal);

public sealed class PitchState : GameState
{
    /// <summary>Secret choices for the current kick, indexed by seat. Never projected.</summary>
    public int[] Choices { get; set; } = [NoChoice, NoChoice];
    public int[] Taken { get; set; } = [0, 0];
    public Kick? LastKick { get; set; }
    public List<Kick> History { get; set; } = [];

    public const int NoChoice = -1;
}

/// <summary>
/// Simultaneous hidden-choice penalty shootout. <see cref="GameState.Turn"/> is the shooter seat.
/// Roles swap after every kick, the match ends early when a player cannot equalise and sudden death
/// gives both players the same number of attempts.
/// </summary>
public sealed class PenaltyShootout : Engine<PitchState>
{
    public const int Zones = 6;

    public override string Key => "penalty-shootout";

    public override IReadOnlyList<SettingOption> Options { get; } =
    [
        new("attempts", "Penalties per player", Values(3, 5, 10)),
        new("seconds", "Decision timer", Values(5, 10, 15), "seconds"),
        new("suddenDeath", "Sudden death", [true, false]),
    ];

    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players == 2, "Penalty Shootout needs exactly two players.");
        Require(settings.Attempts is 3 or 5 or 10, "Choose 3, 5 or 10 penalties.");
        Require(settings.Seconds is 5 or 10 or 15, "Choose a 5, 10 or 15 second decision timer.");
    }

    protected override void Setup(PitchState state)
    {
        // Seat 0 shoots first; the default state already reflects that.
    }

    protected override void Play(PitchState state, int seat, Move move)
    {
        Require(move.Kind == "zone" && move.Value is >= 0 and < Zones, "Choose one of the six zones.");
        Require(state.Choices[seat] == PitchState.NoChoice, "Your choice is already locked.");
        state.Choices[seat] = move.Value;
        if (state.Choices.All(x => x != PitchState.NoChoice)) Resolve(state);
    }

    /// <summary>Missing shooter = miss. Missing keeper = no save attempt.</summary>
    protected override void Expire(PitchState state) => Resolve(state);

    static void Resolve(PitchState state)
    {
        int shooter = state.Turn;
        int keeper = 1 - shooter;
        int shot = state.Choices[shooter];
        int save = state.Choices[keeper];
        bool goal = shot != PitchState.NoChoice && shot != save;
        state.LastKick = new(shooter, shot, save, goal);
        state.History.Add(state.LastKick);
        state.Taken[shooter]++;
        if (goal) state.Scores[shooter]++;
        if (IsDecided(state)) state.Result = new(Leader(state), state.Scores);
        state.Round++;
        state.Turn = keeper;
        state.Choices = [PitchState.NoChoice, PitchState.NoChoice];
    }

    static bool IsDecided(PitchState state)
    {
        int attempts = state.Settings.Attempts;
        bool inRegulation = state.Taken.Max() <= attempts;
        bool cannotCatchUp = Enumerable.Range(0, 2)
            .Any(i => state.Scores[i] > state.Scores[1 - i] + (attempts - state.Taken[1 - i]));
        if (inRegulation && cannotCatchUp) return true;
        bool equalAttempts = state.Taken[0] == state.Taken[1] && state.Taken[0] >= attempts;
        return equalAttempts && (state.Scores[0] != state.Scores[1] || !state.Settings.SuddenDeath);
    }

    static string[] Leader(PitchState state)
    {
        if (state.Scores[0] == state.Scores[1]) return [];
        int leader = state.Scores[0] > state.Scores[1] ? 0 : 1;
        return [state.Players[leader]];
    }

    protected override object View(PitchState state, int seat) => new
    {
        locked = state.Choices[seat] != PitchState.NoChoice,
        opponentLocked = state.Choices[1 - seat] != PitchState.NoChoice,
        taken = state.Taken,
        history = state.History,
        lastKick = state.LastKick,
        suddenDeath = state.Taken.Min() >= state.Settings.Attempts,
    };
}
