using System.Text.Json;
using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public sealed class ScribbleTests
{
    static readonly string[] Players = ["a", "b", "c"];
    static readonly int[] FirstTurnScores = [50, 100, 90];
    static readonly MatchSettings Settings = new(Seconds: 30);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    readonly Scribble engine = new();

    [Fact]
    public void OnlyArtistReceivesChoicesAndSecretUntilReveal()
    {
        var choosing = Start();
        Assert.Equal(3, Board(choosing, "a").GetProperty("choices").GetArrayLength());
        Assert.Empty(Board(choosing, "b").GetProperty("choices").EnumerateArray());
        Assert.Throws<GameRuleException>(() => engine.Act(choosing, "b", "choose", 0));

        var drawing = engine.Act(choosing, "a", "choose", 0);
        var word = Word(drawing);
        Assert.Equal(word, Board(drawing, "a").GetProperty("word").GetString());
        Assert.Equal(JsonValueKind.Null, Board(drawing, "b").GetProperty("word").ValueKind);
        Assert.Equal(word.Length, Board(drawing, "b").GetProperty("hint").GetString()!.Length);

        var firstGuess = engine.ExecuteAction(drawing, "b", new("guess", Text: word.ToUpperInvariant()), Now);
        var eventView = Board(firstGuess, "c").GetProperty("guesses")[0];
        Assert.Equal(JsonValueKind.Null, eventView.GetProperty("text").ValueKind);
        Assert.Equal(100, eventView.GetProperty("points").GetInt32());
        Assert.Equal(JsonValueKind.Null, Board(firstGuess, "c").GetProperty("word").ValueKind);
        Assert.Throws<GameRuleException>(() => engine.ExecuteAction(firstGuess, "b", new("guess", Text: word), Now));

        var reveal = engine.ExecuteAction(firstGuess, "c", new("guess", Text: word), Now);
        Assert.Equal(word, Board(reveal, "b").GetProperty("word").GetString());
        Assert.Equal(FirstTurnScores, engine.Read(reveal).Scores);
    }

    [Fact]
    public void StrokesAreSharedAndOnlyArtistCanEditThem()
    {
        var drawing = engine.Act(Start(), "a", "choose", 0);
        int[] points = [100, 100, 600, 500];
        Assert.Throws<GameRuleException>(() => engine.Act(drawing, "b", "stroke", 0, points));
        Assert.Throws<GameRuleException>(() => engine.Act(drawing, "a", "stroke", 27, points));
        Assert.Throws<GameRuleException>(() => engine.Act(drawing, "a", "stroke", 0, [1001, 0]));

        var drawn = engine.Act(drawing, "a", "stroke", 0, points);
        Assert.Equal(points, Board(drawn, "b").GetProperty("strokes")[0].GetProperty("points").Deserialize<int[]>());
        Assert.Equal(engine.Read(drawing).Deadline, engine.Read(drawn).Deadline);
        Assert.Empty(Board(engine.Act(drawn, "a", "undo"), "b").GetProperty("strokes").EnumerateArray());
        Assert.Empty(Board(engine.Act(drawn, "a", "clear"), "b").GetProperty("strokes").EnumerateArray());
    }

    [Fact]
    public void OnlyStrokesCanBeStreamedLive()
    {
        Assert.True(engine.IsPreviewable(new("stroke", 0, [1, 2])));
        Assert.False(engine.IsPreviewable(new("guess", Text: "apple")));
        Assert.False(engine.IsPreviewable(new("choose", 0)));
        Assert.False(new TicTacToe().IsPreviewable(new("cell", 0)));
    }

    [Fact]
    public void DeadlinesRotateArtistsAndFinishWithTheHighestScore()
    {
        var drawing = Expire(Start());
        Assert.Equal("draw", Board(drawing, "a").GetProperty("phase").GetString());
        var oneCorrect = engine.ExecuteAction(drawing, "b", new("guess", Text: Word(drawing)), engine.Read(drawing).Deadline.AddSeconds(-1));
        var reveal = Expire(oneCorrect);
        Assert.Equal("reveal", Board(reveal, "c").GetProperty("phase").GetString());
        var second = Expire(reveal);
        Assert.Equal(1, Board(second, "a").GetProperty("drawer").GetInt32());
        var final = second;
        for (int phase = 0; phase < 6; phase++) final = Expire(final);
        Assert.Equal(["b"], engine.CalculateResult(final)!.Winners);
    }

    [Fact]
    public void ArtistForfeitDuringChoiceResetsDeadlineAndSkipsTheirFutureTurns()
    {
        var choosing = engine.InitializeGame(Players, Settings with { BestOf = 2 }, Now);
        var next = engine.HandlePlayerDisconnected(choosing, "a", Now.AddSeconds(10));
        Assert.Equal(2, engine.Read(next).Round);
        Assert.Equal(Now.AddSeconds(22), engine.Read(next).Deadline);
        var third = Expire(Expire(Expire(next)));
        var fourth = Expire(Expire(Expire(third)));
        Assert.Equal(5, engine.Read(fourth).Round);
        Assert.Equal(1, Board(fourth, "b").GetProperty("drawer").GetInt32());
    }

    string Start() => engine.InitializeGame(Players, Settings, Now);
    string Expire(string state) => engine.HandleTimeout(state, engine.Read(state).Deadline);
    string Word(string drawing) => Board(drawing, "a").GetProperty("word").GetString()!;
    JsonElement Board(string state, string player) =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(state, player), Json)
            .GetProperty("board");
}
