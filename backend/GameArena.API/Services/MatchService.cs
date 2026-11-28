using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.Games;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>What a committed session mutation changed, used to emit precise events after the transaction.</summary>
public sealed record MatchChange(
    string Room,
    string Session,
    long Version,
    bool Applied,
    bool TurnChanged,
    int Turn,
    int Round,
    DateTime Deadline,
    MatchResult? Result,
    DrawingEdit? Drawing = null)
{
    public static MatchChange Skipped(string room, string session) =>
        new(room, session, 0, false, false, 0, 0, default, null);
}

/// <summary>
/// Server-authoritative match lifecycle. Every mutation runs in one transaction that re-reads the session,
/// checks its version, asks the engine for the next state and persists it under a version predicate, so two
/// actions, two timeouts or two hosts can never both apply against the same state.
/// </summary>
public sealed class MatchService(
    Database db,
    GameRegistry games,
    CatalogService catalog,
    ProgressionService progression,
    Notifier notify)
{
    enum Work { Applied, Skip }

    delegate Task<Work> Mutation(IClientSessionHandle tx, Room room, Session session, IGameEngine engine);

    /// <summary>Creates a session for a ready room inside the caller's transaction.</summary>
    public async Task<Session> StartSession(IClientSessionHandle tx, Room room)
    {
        var game = await catalog.RequireAvailable(room.Game);
        Guard.Check(room.Status == RoomStatus.Waiting, "The match has already started.");
        Guard.Check(room.Players.Count >= game.Min && room.Players.Count <= game.Max, "Wait for enough players to join.");
        Guard.Check(room.Players.TrueForAll(p => p.Ready), "Every player must be ready.");

        var engine = games.Get(room.Game);
        var now = DateTime.UtcNow;
        var players = room.Players.Select(p => p.Id).ToArray();
        var session = new Session
        {
            Room = room.Id,
            Game = room.Game,
            State = engine.InitializeGame(players, room.Settings, now),
            Participants = players,
            Settings = room.Settings,
            Bots = room.Players.Where(p => p.IsBot).Select(p => new SessionBot(p.Id, p.Bot!)).ToList(),
            Started = now,
            Updated = now,
        };
        CopyProgress(session, engine);
        await db.Sessions.InsertOneAsync(tx, session);
        room.Status = RoomStatus.Playing;
        room.Session = session.Id;
        return session;
    }

    public async Task Act(string user, GameCommand command)
    {
        await Apply(user, command);
    }

    public Task<DrawingEdit?> EditDrawing(string user, DrawingCommand command) =>
        Apply(user, new(command.Room, command.Session, 0, command.ActionId, command.Move), command.Round);

    async Task<DrawingEdit?> Apply(string user, GameCommand command, int? drawingRound = null)
    {
        Guard.Check(Guid.TryParse(command.ActionId, out _), "Invalid action ID.");
        var streamed = drawingRound.HasValue ? command : null;
        var change = await Mutate(command.Room, command.Session, async (tx, room, session, engine) =>
        {
            RoomRules.RequireMember(room, user);
            bool drawing = engine is Scribble && Scribble.IsDrawingEdit(command.Move);
            if (drawingRound.HasValue)
                Guard.Check(drawing && session.Round == drawingRound, "This drawing turn has ended.", 409);
            string id = $"{session.Id}/{user}/{command.ActionId}";
            if (await db.Actions.Find(tx, x => x.Id == id).AnyAsync()) return Work.Skip;
            if (!drawingRound.HasValue)
            {
                bool current = command.Version >= session.PhaseVersion && command.Version <= session.Version;
                Guard.Check(current, "The game moved on. Your view has been refreshed.", 409);
            }
            var now = DateTime.UtcNow;
            var move = drawing ? Scribble.IdentifyDrawingEdit(command.Move, command.ActionId) : command.Move;
            session.State = engine.ExecuteAction(session.State, user, move, now);
            await db.Actions.InsertOneAsync(tx, new(id, session.Id, user, command.Move, session.Version + 1, now));
            return Work.Applied;
        }, streamed);
        await Publish(change);
        return change.Drawing;
    }

    /// <summary>
    /// Checks a live preview of a move still in progress and returns the event to relay to the other players.
    /// The preview must be one the engine would accept right now, and nothing is persisted.
    /// </summary>
    public async Task<object> Preview(string user, MovePreview preview)
    {
        var room = await RoomRules.Load(db, preview.Room);
        RoomRules.RequireMember(room, user);
        Guard.Check(room.Session == preview.Session, "This match has been replaced. Refresh to continue.", 409);
        var session = await db.Sessions.Find(x => x.Id == preview.Session).SingleOrDefaultAsync()
            ?? throw new ArenaException("Match not found.", 404);
        Guard.Check(!session.Finished, "The match is over.", 409);

        var engine = games.Get(room.Game);
        var state = engine.Read(session.State);
        int seat = Array.IndexOf(state.Players, user);
        Guard.Check(seat >= 0, "You are not playing in this match.", 403);
        if (state is ScribbleState drawing)
        {
            Guard.Check(preview.Round is null || preview.Round == state.Round, "This drawing turn has ended.", 409);
            Guard.Check(preview.Id is null || Guid.TryParse(preview.Id, out _), "Invalid preview ID.");
            Guard.Check(drawing.Drawer == seat && state.Turn == seat && !state.Eliminated.Contains(seat),
                "Only the current artist can share a stroke.");
        }
        if (preview.Move != null)
        {
            Guard.Check(engine.IsPreviewable(preview.Move), "This move can't be previewed.");
            if (state is ScribbleState canvas) Scribble.ValidateStrokePreview(canvas, seat, preview.Move, DateTime.UtcNow);
            else engine.ValidateAction(session.State, user, preview.Move, DateTime.UtcNow);
        }
        return new { room = room.Id, session = session.Id, round = state.Round, seat, move = preview.Move, preview.Id };
    }

    /// <summary>Advances an expired deadline. Safe to call repeatedly or from several workers.</summary>
    public async Task Timeout(string room, string sessionId)
    {
        var change = await Mutate(room, sessionId, (_, _, session, engine) =>
        {
            if (DateTime.UtcNow < session.Deadline) return Task.FromResult(Work.Skip);
            session.State = engine.HandleTimeout(session.State, DateTime.UtcNow);
            return Task.FromResult(Work.Applied);
        });
        await Publish(change);
    }

    public async Task Surrender(string user, string code)
    {
        var room = await RoomRules.Load(db, code);
        RoomRules.RequireMember(room, user);
        Guard.Check(room is { Status: RoomStatus.Playing, Session: not null }, "There is no running match to surrender.");
        await Forfeit(code, room.Session!, user, EndReasons.Surrender);
    }

    /// <summary>Removes a player through the engine's disconnect rules. Others may keep playing.</summary>
    public async Task Forfeit(string code, string sessionId, string user, string reason)
    {
        var change = await Mutate(code, sessionId, async (tx, _, session, engine) =>
        {
            session.State = engine.HandlePlayerDisconnected(session.State, user, DateTime.UtcNow);
            session.EndReason = reason;
            if (engine.CalculateResult(session.State) != null) return Work.Applied;
            var state = engine.Read(session.State);
            var active = state.Players.Where((_, seat) => !state.Eliminated.Contains(seat)).ToArray();
            // Bots never play on alone: once the last person leaves, the remaining bots take the match.
            if (Array.TrueForAll(active, BotPlayers.IsBot)) session.ForceWinners = active;
            // An eliminated player who is not the last one leaves the room so they can play elsewhere.
            else await db.Claims.DeleteOneAsync(tx, x => x.Id == user && x.Room == code);
            return Work.Applied;
        });
        await Publish(change);
    }

    /// <summary>Ends a match without winners (admin cancellation or every player abandoned it).</summary>
    public async Task End(string code, string sessionId, string reason)
    {
        var change = await Mutate(code, sessionId, (_, _, session, _) =>
        {
            session.EndReason = reason;
            session.ForceWinners = [];
            return Task.FromResult(Work.Applied);
        });
        await Publish(change);
    }

    async Task<MatchChange> Mutate(string code, string sessionId, Mutation work, GameCommand? streamed = null)
    {
        return await db.Transaction(async tx =>
        {
            var room = await db.Rooms.Find(tx, x => x.Id == code).SingleOrDefaultAsync() ?? throw new ArenaException("Room not found.", 404);
            Guard.Check(room.Session == sessionId, "This match has been replaced. Refresh to continue.", 409);
            var session = await db.Sessions.Find(tx, x => x.Id == sessionId).SingleOrDefaultAsync()
                ?? throw new ArenaException("Match not found.", 404);
            Guard.Check(!session.Finished, "The match is over.", 409);

            var engine = games.Get(room.Game);
            long expected = session.Version;
            int turn = session.Turn, round = session.Round;
            if (await work(tx, room, session, engine) == Work.Skip) return MatchChange.Skipped(code, sessionId);

            session.Version++;
            session.Updated = DateTime.UtcNow;
            var current = CopyProgress(session, engine);
            bool turnChanged = turn != session.Turn || round != session.Round;
            if (turnChanged) session.PhaseVersion = session.Version;

            MatchResult? result = null;
            var outcome = engine.CalculateResult(session.State);
            if (session.ForceWinners != null) result = await Finish(tx, session, room, new(session.ForceWinners, engine.Read(session.State).Scores));
            else if (outcome != null) result = await Finish(tx, session, room, outcome);

            var replaced = await db.Sessions.ReplaceOneAsync(tx, x => x.Id == session.Id && x.Version == expected, session);
            Guard.Check(replaced.MatchedCount == 1, "Another action was processed first. Try again.", 409);
            var drawing = streamed is not null && current is ScribbleState canvas
                ? new DrawingEdit(code, session.Id, session.Round, canvas.DrawingRevision, streamed.ActionId,
                    new(streamed.Move.Kind, streamed.Move.Value, streamed.Move.Board))
                : null;
            return new MatchChange(code, session.Id, session.Version, true, turnChanged, session.Turn, session.Round, session.Deadline, result, drawing);
        });
    }

    async Task<MatchResult> Finish(IClientSessionHandle tx, Session session, Room room, Outcome outcome)
    {
        var now = DateTime.UtcNow;
        string reason = session.EndReason ?? EndReasons.Completed;
        session.Finished = true;
        session.Completed = now;
        session.Winners = outcome.Winners;
        session.Status = reason switch
        {
            EndReasons.Cancelled => SessionStatus.Cancelled,
            EndReasons.Abandoned => SessionStatus.Abandoned,
            _ => SessionStatus.Completed,
        };

        var result = new MatchResult(session.Id, room.Game, room.Mode, [.. room.Players], outcome.Winners, outcome.Scores,
            session.Started, now, reason);
        var xp = await progression.Credit(tx, result, session);
        result = result with { Xp = xp };
        await db.Results.InsertOneAsync(tx, result);

        room.Status = RoomStatus.Completed;
        // A ready flag now means "wants a rematch"; bots always do.
        room.Players = room.Players.ConvertAll(p => p with { Ready = p.IsBot });
        room.Version++;
        await db.Claims.DeleteManyAsync(tx, x => x.Room == room.Id);
        await db.Rooms.ReplaceOneAsync(tx, x => x.Id == room.Id, room);
        return result;
    }

    static GameState CopyProgress(Session session, IGameEngine engine)
    {
        var state = engine.Read(session.State);
        session.Turn = state.Turn;
        session.Round = state.Round;
        session.Deadline = state.Deadline;
        return state;
    }

    async Task Publish(MatchChange change)
    {
        if (!change.Applied) return;
        var room = change.Room;
        if (change.Drawing is { } drawing)
        {
            await notify.ToRoom(room, HubEvents.DrawingEdited, drawing);
            // Older clients still refresh using the existing event.
            await notify.ToRoom(room, HubEvents.GameStateUpdated,
                new { room, session = change.Session, version = change.Version, drawingStream = true });
            return;
        }
        await notify.ToRoom(room, HubEvents.GameStateUpdated, new { room, session = change.Session, version = change.Version });
        if (change.TurnChanged) await notify.ToRoom(room, HubEvents.TurnChanged, new { room, turn = change.Turn, round = change.Round });
        await notify.ToRoom(room, HubEvents.TimerUpdated, new { room, deadline = change.Deadline, serverTime = DateTime.UtcNow });
        if (change.Result != null)
        {
            await notify.ToRoom(room, HubEvents.GameEnded,
                new { room, session = change.Session, winners = change.Result.Winners, reason = change.Result.Reason });
        }
        await notify.ToRoom(room, HubEvents.RoomUpdated, new { room, version = change.Version });
    }
}
