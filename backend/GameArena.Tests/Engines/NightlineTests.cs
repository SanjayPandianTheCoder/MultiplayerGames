using System.Text.Json;
using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class NightlineTests
{
    static readonly MatchSettings Settings = new(Seconds: 45) { NightlineRounds = 10 };
    static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    readonly Nightline engine = new();

    NightlineState Create(int station = 1)
    {
        var state = State<NightlineState>(engine.InitializeGame(Two, Settings, Now));
        state.Turn = state.Fugitive = 0;
        state.Hideout = station;
        state.Patrols = [
            new() { Seat = 1, Station = 12 },
            new() { Seat = 1, Station = 23 },
            new() { Seat = 1, Station = 29 },
        ];
        return state;
    }

    string Move(string state, string player, int patrol, params int[] steps) =>
        engine.ExecuteAction(state, player, new Move("travel", patrol, steps), Now);

    JsonElement Board(string state, string viewer) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, viewer), Web).GetProperty("board");

    [Fact]
    public void SetupUsesDistinctStationsAndAddsPatrolsForSmallRooms()
    {
        var state = State<NightlineState>(engine.InitializeGame(Two, Settings, Now));
        Assert.Equal(3, state.Patrols.Length);
        Assert.All(state.Patrols, pawn => Assert.NotEqual(state.Fugitive, pawn.Seat));
        Assert.Equal(4, state.Patrols.Select(pawn => pawn.Station).Append(state.Hideout).Distinct().Count());
        Assert.Equal(state.Fugitive, state.Turn);
    }

    [Fact]
    public void PatrolsSeeTicketsAndScheduledRevealsButNoHiddenRoute()
    {
        var state = JsonSerializer.Serialize(Create());
        Assert.Equal(JsonValueKind.Null, Board(state, "b").GetProperty("fugitiveStation").ValueKind);
        Assert.Empty(Board(state, "b").GetProperty("routes").EnumerateArray());

        state = Move(state, "a", -1, 9, -2, 14, 2);
        var board = Board(state, "b");
        var log = board.GetProperty("log");
        Assert.Equal(2, log.GetArrayLength());
        Assert.Equal("Veiled", log[0].GetProperty("ticket").GetString());
        Assert.Equal(JsonValueKind.Null, log[0].GetProperty("station").ValueKind);
        Assert.Equal(14, log[1].GetProperty("station").GetInt32());
        Assert.Equal(14, board.GetProperty("fugitiveStation").GetInt32());
        Assert.Equal(1, State<NightlineState>(state).Bursts);
        Assert.Equal(2, State<NightlineState>(state).Veils);
    }

    [Fact]
    public void ARevealInsideABurstDoesNotExposeTheFollowingStation()
    {
        var state = Create(9);
        state.Log.Add(new(1, "Street", null));
        var updated = Move(JsonSerializer.Serialize(state), "a", -1, 14, 2, 20, 2);
        var board = Board(updated, "b");
        Assert.Equal(14, board.GetProperty("lastSeen").GetProperty("station").GetInt32());
        Assert.Equal(JsonValueKind.Null, board.GetProperty("fugitiveStation").ValueKind);
        Assert.Equal(20, Board(updated, "a").GetProperty("fugitiveStation").GetInt32());
    }

    [Fact]
    public void FerryRequiresAVeilAndPatrolsBlockBothLegs()
    {
        var state = Create(15);
        state.Patrols[0].Station = 16;
        var raw = JsonSerializer.Serialize(state);
        Assert.Throws<GameRuleException>(() => Move(raw, "a", -1, 10, 4));
        Assert.Throws<GameRuleException>(() => Move(raw, "a", -1, 10, -4, 16, 1));
        Assert.Throws<GameRuleException>(() => Move(raw, "a", -1, 16, 1));
        var moved = Move(raw, "a", -1, 10, -4);
        Assert.Equal(10, State<NightlineState>(moved).Hideout);
        Assert.Equal(2, State<NightlineState>(moved).Veils);
    }

    [Fact]
    public void ReachingTheFugitiveWinsAndCostsTheMatchingTicket()
    {
        var state = Create(16);
        state.Patrols[0].Station = 17;
        state.ActivePatrol = 0;
        state.Turn = 1;
        var raw = JsonSerializer.Serialize(state);
        Assert.Throws<GameRuleException>(() => Move(raw, "b", 1, 16, 1));
        var moved = Move(raw, "b", 0, 16, 1);
        Assert.Equal("b", Assert.Single(engine.CalculateResult(moved)!.Winners));
        Assert.Equal(9, State<NightlineState>(moved).Patrols[0].Tickets[0]);
    }

    [Fact]
    public void FinalPatrolTurnIsPlayedBeforeEscape()
    {
        var state = Create(16);
        state.Round = Settings.NightlineRounds;
        state.ActivePatrol = 2;
        state.Turn = 1;
        var raw = JsonSerializer.Serialize(state);
        Assert.Null(engine.CalculateResult(raw));
        var moved = Move(raw, "b", 2, 30, 1);
        Assert.Equal("a", Assert.Single(engine.CalculateResult(moved)!.Winners));
    }

    [Fact]
    public void StrandedPatrolsConcedeTheRoundAndTimeoutAdvances()
    {
        var state = Create();
        foreach (var patrol in state.Patrols) patrol.Tickets = [0, 0, 0];
        var raw = JsonSerializer.Serialize(state);
        var moved = engine.HandleTimeout(raw, state.Deadline);
        Assert.Single(State<NightlineState>(moved).Log);
        Assert.Equal("a", Assert.Single(engine.CalculateResult(moved)!.Winners));
    }
}
