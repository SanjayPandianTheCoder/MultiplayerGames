using System.Security.Cryptography;
using System.Text.Json;

namespace GameArena.Games;

/// <summary>Room-level settings shared by every engine. Each engine validates the subset it uses.</summary>
public sealed record MatchSettings(
    int Seconds = 20,
    int BestOf = 1,
    int Attempts = 5,
    int SetupSeconds = 45,
    bool SuddenDeath = true)
{
    public int ThiefCount { get; init; } = 1;
    public int RevealInterval { get; init; } = 4;
    public bool VisitContinents { get; init; }
    public int CountryGoal { get; init; } = 20;
    public int ContinentGoal { get; init; } = 3;
    public bool WordDuel { get; init; }
    public int NightlineRounds { get; init; } = 12;
    public int HarborExpansion { get; init; }
}

/// <summary>A player command. <c>Kind</c> is engine specific (cell, call, confirm, shuffle, zone).</summary>
public sealed record Move(string Kind, int Value = -1, int[]? Board = null, string? Text = null)
{
    [System.Text.Json.Serialization.JsonIgnore]
    internal string? AcceptedId { get; init; }
}

/// <summary>Terminal result. An empty winner list is a draw.</summary>
public sealed record Outcome(string[] Winners, int[] Scores);

/// <summary>A selectable room setting advertised by an engine so clients can render it generically.</summary>
public sealed record SettingCondition(string Key, object Value);
public sealed record SettingOption(string Key, string Label, object[] Values, string? Unit = null,
    string[]? Labels = null, int? Min = null, int? Max = null, SettingCondition? When = null,
    int[]? MinPlayersForChoices = null, int[]? MaxPlayersForChoices = null);

public enum GameStatus { InProgress, Completed }

/// <summary>A rule violation whose message is safe to show to the player.</summary>
public sealed class GameRuleException(string message) : InvalidOperationException(message);

/// <summary>Common state every engine persists. Engines derive a strongly typed state from it.</summary>
public abstract class GameState
{
    public string[] Players { get; set; } = [];
    public List<int> Eliminated { get; set; } = [];
    public int Turn { get; set; }
    public int Round { get; set; } = 1;
    public int[] Scores { get; set; } = [];
    public Outcome? Result { get; set; }
    public DateTime Deadline { get; set; }
    public MatchSettings Settings { get; set; } = new();
}

/// <summary>
/// Contract between the multiplayer platform and an individual game. State is exchanged as JSON so the
/// platform can persist it without knowing its shape. Methods never mutate their input.
/// </summary>
public interface IGameEngine
{
    string Key { get; }
    IReadOnlyList<SettingOption> Options { get; }
    string InitializeGame(string[] players, MatchSettings settings, DateTime now);
    void ValidateSettings(int players, MatchSettings settings);
    void ValidateAction(string state, string actor, Move action, DateTime now);
    /// <summary>
    /// Whether an in-progress version of this move (e.g. a stroke still being drawn) may be relayed live to the
    /// other players before it is submitted. Previews are never persisted, so only public data may qualify.
    /// </summary>
    bool IsPreviewable(Move action);
    string ExecuteAction(string state, string actor, Move action, DateTime now);
    object GetPlayerGameState(string state, string actor);
    int GetNextTurn(string state);
    GameStatus CheckGameStatus(string state);
    string HandleTimeout(string state, DateTime now);
    string HandlePlayerDisconnected(string state, string actor, DateTime now);
    Outcome? CalculateResult(string state);
    GameState Read(string state);
}

/// <summary>Resolves engines by game key.</summary>
public sealed class GameRegistry(IEnumerable<IGameEngine> engines)
{
    readonly Dictionary<string, IGameEngine> byKey = engines.ToDictionary(e => e.Key);

    public bool Contains(string key) => byKey.ContainsKey(key);

    public IGameEngine Get(string key) =>
        byKey.TryGetValue(key, out var engine) ? engine : throw new GameRuleException("This game is not installed.");

    public IReadOnlyList<SettingOption> OptionsFor(string key) => byKey.TryGetValue(key, out var e) ? e.Options : [];
}

/// <summary>
/// Base implementation handling serialization, seat lookup, deadlines and the shared lifecycle checks.
/// Games implement setup, actions, timeout behaviour and the personalised view.
/// </summary>
public abstract class Engine<T> : IGameEngine where T : GameState, new()
{
    public abstract string Key { get; }
    public abstract IReadOnlyList<SettingOption> Options { get; }

    protected abstract void Setup(T state);
    protected abstract void Play(T state, int seat, Move move);
    protected abstract void Expire(T state);
    protected abstract object View(T state, int seat);
    protected virtual int Seconds(T state) => state.Settings.Seconds;
    /// <summary>
    /// The deadline restarts whenever the turn or round changes. Override to also restart it after a move that
    /// keeps the same turn (e.g. the only remaining guesser guessing again).
    /// </summary>
    protected virtual bool RestartsTimer(T state, Move move) => false;
    protected virtual void Validate(int players, MatchSettings settings) { }

    /// <summary>Default forfeit: remaining players win.</summary>
    protected virtual void OnForfeit(T state, int seat) =>
        state.Result = new(state.Players.Where((_, i) => !state.Eliminated.Contains(i)).ToArray(), state.Scores);

    public void ValidateSettings(int players, MatchSettings settings) => Validate(players, settings);

    /// <summary>No live previews by default: an engine opts in for moves whose content is public.</summary>
    public virtual bool IsPreviewable(Move action) => false;

    public string InitializeGame(string[] players, MatchSettings settings, DateTime now)
    {
        Require(players.Length >= 2 && players.Distinct().Count() == players.Length, "Invalid participants.");
        Validate(players.Length, settings);
        var state = new T { Players = players, Settings = settings, Scores = new int[players.Length] };
        Setup(state);
        return SaveWithDeadline(state, now);
    }

    public void ValidateAction(string state, string actor, Move action, DateTime now) =>
        ExecuteAction(state, actor, action, now);

    public string ExecuteAction(string state, string actor, Move action, DateTime now)
    {
        var s = Parse(state);
        int seat = Array.IndexOf(s.Players, actor);
        Require(seat >= 0 && !s.Eliminated.Contains(seat), "You are not playing in this match.");
        Require(s.Result == null, "The match is over.");
        Require(now < s.Deadline, "Time is up for this action.");
        int round = s.Round, turn = s.Turn;
        Play(s, seat, action);
        bool phaseChanged = round != s.Round || turn != s.Turn || RestartsTimer(s, action);
        return phaseChanged ? SaveWithDeadline(s, now) : JsonSerializer.Serialize(s);
    }

    public string HandlePlayerDisconnected(string state, string actor, DateTime now)
    {
        var s = Parse(state);
        int seat = Array.IndexOf(s.Players, actor);
        Require(seat >= 0 && !s.Eliminated.Contains(seat) && s.Result == null, "Player already left.");
        s.Eliminated.Add(seat);
        int round = s.Round, turn = s.Turn;
        OnForfeit(s, seat);
        return s.Turn == turn && s.Round == round ? JsonSerializer.Serialize(s) : SaveWithDeadline(s, now);
    }

    public string HandleTimeout(string state, DateTime now)
    {
        var s = Parse(state);
        Require(s.Result == null && now >= s.Deadline, "Timer is still running.");
        Expire(s);
        return SaveWithDeadline(s, now);
    }

    public object GetPlayerGameState(string state, string actor)
    {
        var s = Parse(state);
        var seat = Array.IndexOf(s.Players, actor);
        Require(seat >= 0, "Room membership required.");
        var status = s.Result == null ? GameStatus.InProgress : GameStatus.Completed;
        return new
        {
            s.Players, s.Eliminated, s.Turn, s.Round, s.Scores, s.Result, s.Deadline, s.Settings,
            seat, status = status.ToString(), board = View(s, seat),
        };
    }

    public int GetNextTurn(string state) => Parse(state).Turn;
    public GameStatus CheckGameStatus(string state) => Parse(state).Result == null ? GameStatus.InProgress : GameStatus.Completed;
    public Outcome? CalculateResult(string state) => Parse(state).Result;
    public GameState Read(string state) => Parse(state);

    static T Parse(string raw) => JsonSerializer.Deserialize<T>(raw) ?? throw new GameRuleException("Corrupt game state.");

    string SaveWithDeadline(T state, DateTime now)
    {
        state.Deadline = now.AddSeconds(Seconds(state));
        return JsonSerializer.Serialize(state);
    }

    protected static void Require(bool ok, string reason)
    {
        if (!ok) throw new GameRuleException(reason);
    }

    protected static int RandomIndex(int length) => RandomNumberGenerator.GetInt32(length);

    protected static object[] Values(params int[] values) => values.Cast<object>().ToArray();
}
