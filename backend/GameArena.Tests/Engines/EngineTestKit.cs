using System.Text.Json;
using GameArena.Games;

namespace GameArena.Tests.Engines;

/// <summary>Helpers that keep engine tests short and readable.</summary>
internal static class EngineTestKit
{
    public static readonly DateTime Now = new(2026, 1, 1, 12, 0, 0, DateTimeKind.Utc);
    public static readonly DateTime Later = Now.AddMinutes(10);
    public static readonly string[] Two = ["a", "b"];

    public static T State<T>(string json) where T : GameState => JsonSerializer.Deserialize<T>(json)!;

    public static string Projection(IGameEngine engine, string state, string player) =>
        JsonSerializer.Serialize(engine.GetPlayerGameState(state, player));

    public static string Act(this IGameEngine engine, string state, string player, string kind, int value = -1, int[]? board = null) =>
        engine.ExecuteAction(state, player, new Move(kind, value, board), Now);
}
