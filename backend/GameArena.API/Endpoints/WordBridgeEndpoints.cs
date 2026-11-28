using System.Security.Cryptography;
using GameArena.Games;

namespace GameArena.API.Endpoints;

/// <summary>
/// Solo Word Bridge. Nothing in a puzzle is secret except its stored shortest bridge, so boards are evaluated
/// statelessly: the client sends its words and gets the linked board back. The bridge is returned only once the
/// board connects.
/// </summary>
public static class WordBridgeEndpoints
{
    sealed record BoardRequest(int Puzzle, string[]? Words);

    public static void MapWordBridge(this RouteGroupBuilder games)
    {
        var bridge = games.MapGroup("/word-bridge");
        bridge.MapGet("/daily", (HttpContext context) =>
        {
            context.Response.Headers.CacheControl = "no-store";
            var date = DateOnly.FromDateTime(DateTime.UtcNow);
            return Describe(BridgeRules.Daily(date), date.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture));
        });
        bridge.MapPost("/practice", () => Describe(RandomNumberGenerator.GetInt32(BridgeRules.Puzzles.Count), null));
        bridge.MapPost("/board", (BoardRequest body) =>
        {
            if (body.Puzzle < 0 || body.Puzzle >= BridgeRules.Puzzles.Count) return Error("Start a new puzzle.");
            var words = body.Words ?? [];
            if (words.Length > BridgeRules.MaxWords) return Error($"A bridge can have at most {BridgeRules.MaxWords} words.");
            var puzzle = BridgeRules.Puzzles[body.Puzzle];
            var accepted = new List<string>(words.Length);
            try
            {
                foreach (var word in words) accepted.Add(BridgeRules.Check(word, puzzle, accepted));
            }
            catch (GameRuleException e)
            {
                return Error(e.Message);
            }
            var board = BridgeRules.Evaluate(puzzle, accepted);
            return Results.Ok(new { board, bridge = board.Connected ? puzzle.Bridge : null });
        });
    }

    static object Describe(int index, string? date)
    {
        var puzzle = BridgeRules.Puzzles[index];
        return new
        {
            puzzle = index,
            date,
            start = puzzle.Start,
            target = puzzle.Target,
            par = puzzle.Bridge.Length,
            maxWords = BridgeRules.MaxWords,
            board = BridgeRules.Evaluate(puzzle, []),
        };
    }

    static IResult Error(string message) => Results.BadRequest(new { error = message });
}
