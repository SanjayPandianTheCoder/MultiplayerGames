namespace GameArena.Games;

public sealed record Guess(int Seat, int Number, int Correct);
public sealed class DuelState : GameState
{
    public int[] Secrets { get; set; } = new int[2];
    public List<Guess> History { get; set; } = [];
}
public sealed class NumberGuessing : Engine<DuelState>
{
    public override string Key => "number-guessing";
    public override IReadOnlyList<SettingOption> Options => [];
    protected override void Validate(int players, MatchSettings settings)
    {
        Require(players == 2, "Two players required.");
        Require(settings.Seconds is >= 5 and <= 120, "Turn duration must be 5-120 seconds.");
        Require(settings.SetupSeconds is >= 5 and <= 120, "Setup duration must be 5-120 seconds.");
    }
    protected override void Setup(DuelState s) => s.Turn = -1;
    protected override int Seconds(DuelState s) => s.Turn < 0 ? s.Settings.SetupSeconds : s.Settings.Seconds;
    protected override void Play(DuelState s, int seat, Move move)
    {
        Require(move.Value is >= 1000 and <= 9999, "Enter a number between 1000 and 9999.");
        if (s.Turn < 0)
        {
            Require(move.Kind == "secret" && s.Secrets[seat] == 0, "Choose your secret once.");
            s.Secrets[seat] = move.Value;
            if (s.Secrets.All(n => n != 0)) s.Turn = 0;
            return;
        }
        Require(move.Kind == "guess" && seat == s.Turn, "Wait for your guessing turn.");
        int correct = move.Value.ToString().Zip(s.Secrets[1-seat].ToString()).Count(p => p.First == p.Second);
        s.History.Add(new(seat, move.Value, correct));
        if (correct == 4) s.Scores[seat] = 1;
        if (seat == 1 && s.Scores.Sum() > 0)
            s.Result = new(s.Scores[0] == s.Scores[1] ? [] : [s.Players[Array.IndexOf(s.Scores, 1)]], s.Scores);
        s.Turn = 1-seat;
    }
    protected override void Expire(DuelState s)
    {
        string[] winners = s.Turn < 0 ? s.Players.Where((_, i) => s.Secrets[i] != 0).ToArray() : [s.Players[1-s.Turn]];
        s.Result = new(winners, s.Scores);
    }
    protected override object View(DuelState s, int seat) => new { locked = s.Secrets[seat] != 0,
        opponentLocked = s.Secrets[1-seat] != 0, own = s.Secrets[seat], secrets = s.Result == null ? null : s.Secrets, s.History };
}
