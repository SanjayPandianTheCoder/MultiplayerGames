using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.API.Services;
using GameArena.Games;
using MongoDB.Driver;

namespace GameArena.API.BackgroundServices;

/// <summary>
/// Enforces server-side time: expired turn deadlines, reconnection grace periods and stale matchmaking queues.
/// Each tick also lets computer players whose thinking pause has passed make their moves.
/// Every operation goes through versioned transactions, so a tick that races a player action is harmless.
/// </summary>
public sealed class DeadlineService(
    Database db,
    Seeder seeder,
    RoomService rooms,
    MatchService matches,
    BotService bots,
    CatalogService catalog,
    PresenceTracker tracker,
    ILogger<DeadlineService> log) : BackgroundService
{
    static readonly TimeSpan Tick = TimeSpan.FromSeconds(1);
    const int BatchSize = 100;

    public override async Task StartAsync(CancellationToken cancellationToken)
    {
        await seeder.Run();
        await RecoverAfterRestart();
        await base.StartAsync(cancellationToken);
    }

    /// <summary>Players holding a room claim get a fresh grace period to reconnect after a restart.</summary>
    async Task RecoverAfterRestart()
    {
        var claimed = await db.Claims.Find(FilterDefinition<RoomClaim>.Empty).Project(x => x.Id).ToListAsync();
        tracker.StartGracePeriod(claimed);
        Log.ClaimsRecovered(log, claimed.Count);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Tick);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await ProcessDeadlines(stoppingToken);
                await bots.PlayTurns(stoppingToken);
                var platform = await db.Settings();
                await ProcessExpiredGracePeriods(platform.Grace);
                await ProcessQueues(platform.QueueSeconds, stoppingToken);
            }
            catch (Exception e) when (!stoppingToken.IsCancellationRequested)
            {
                Log.DeadlineLoopFailed(log, e);
            }
        }
    }

    async Task ProcessDeadlines(CancellationToken token)
    {
        var due = await db.Sessions
            .Find(x => !x.Finished && x.Deadline <= DateTime.UtcNow)
            .Limit(BatchSize)
            .ToListAsync(token);
        foreach (var session in due) await Attempt(() => matches.Timeout(session.Room, session.Id));
    }

    async Task ProcessExpiredGracePeriods(int graceSeconds)
    {
        foreach (var user in tracker.Expired(graceSeconds))
        {
            if (!tracker.IsOnline(user)) await Attempt(() => ExpireGrace(user));
            tracker.Forget(user);
        }
    }

    async Task ExpireGrace(string user)
    {
        var claim = await db.Claims.Find(x => x.Id == user).FirstOrDefaultAsync();
        if (claim == null) return;
        var room = await rooms.Get(claim.Room);
        switch (room.Status)
        {
            case RoomStatus.Waiting:
                await rooms.Leave(user, room.Id);
                break;
            case RoomStatus.Playing when room.Session != null:
                await ExpireInMatch(user, room);
                break;
            default:
                await db.Claims.DeleteOneAsync(x => x.Id == user && x.Room == room.Id);
                break;
        }
    }

    /// <summary>The engine decides what a forfeit means. If nobody is left online, the match is abandoned.</summary>
    async Task ExpireInMatch(string user, Room room)
    {
        var session = await db.Sessions.Find(x => x.Id == room.Session).SingleAsync();
        bool someoneElseOnline = session.Participants.Any(p => p != user && tracker.IsOnline(p));
        if (someoneElseOnline) await matches.Forfeit(room.Id, session.Id, user, EndReasons.Disconnected);
        else await matches.End(room.Id, session.Id, EndReasons.Abandoned);
    }

    async Task ProcessQueues(int queueSeconds, CancellationToken token)
    {
        var waiting = await db.Rooms
            .Find(x => x.Mode == RoomModes.Quick && x.Status == RoomStatus.Waiting)
            .Limit(BatchSize)
            .ToListAsync(token);
        var cutoff = DateTime.UtcNow.AddSeconds(-queueSeconds);
        foreach (var room in waiting)
        {
            if (room.Created < cutoff)
            {
                await rooms.DissolveQueue(room, "No opponents were found. Try quick play again.");
            }
            else if (!await catalog.IsAvailable(room.Game))
            {
                await rooms.DissolveQueue(room, "This game was paused, so matchmaking stopped.");
            }
        }
    }

    async Task Attempt(Func<Task> operation)
    {
        try
        {
            await operation();
        }
        catch (Exception e) when (e is ArenaException or GameRuleException)
        {
            Log.ScheduledOperationSkipped(log, e, e.Message);
        }
    }
}
