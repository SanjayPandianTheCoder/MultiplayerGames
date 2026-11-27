using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.Games;
using GameArena.Games.Bots;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>
/// Plays the computer players' moves. The deadline loop calls it every tick. A bot "thinks" for a short,
/// varied pause after the last change, then submits its move through <see cref="MatchService.Act"/> exactly like
/// a person, so versioning, idempotency and events behave the same. Nothing is held in memory, so bots carry on
/// after a restart.
/// </summary>
public sealed class BotService(Database db, BotRegistry bots, MatchService matches, ILogger<BotService> log)
{
    const int BatchSize = 100;
    const int MinThinkMs = 900;
    const int ThinkSpreadMs = 1400;
    /// <summary>Bots always move at least this long before the deadline, even if that cuts their pause short.</summary>
    static readonly TimeSpan DeadlineMargin = TimeSpan.FromSeconds(1.5);

    public async Task PlayTurns(CancellationToken token)
    {
        var filter = Builders<Session>.Filter.Eq(x => x.Finished, false) & Builders<Session>.Filter.SizeGt(x => x.Bots, 0);
        var sessions = await db.Sessions.Find(filter).Limit(BatchSize).ToListAsync(token);
        foreach (var session in sessions)
        {
            if (token.IsCancellationRequested) return;
            await Play(session);
        }
    }

    /// <summary>
    /// Lets every bot whose pause has passed act on the latest state. After a move the loop only continues while
    /// the phase is unchanged (simultaneous choices such as locking a board), so a bot whose turn has just
    /// arrived still pauses before replying.
    /// </summary>
    async Task Play(Session snapshot)
    {
        var now = DateTime.UtcNow;
        var session = snapshot;
        foreach (var bot in snapshot.Bots)
        {
            if (now < ThinkUntil(snapshot, bot.Id)) continue;
            var move = Decide(session, bot);
            if (move == null) continue;
            try
            {
                var command = new GameCommand(session.Room, session.Id, session.Version, Guid.NewGuid().ToString(), move);
                await matches.Act(bot.Id, command);
            }
            catch (Exception e) when (e is ArenaException or GameRuleException)
            {
                // A person moved first or the deadline passed; the next tick decides again on fresh state.
                Log.BotMoveSkipped(log, bot.Id, session.Id, e.Message);
                return;
            }
            var fresh = await db.Sessions.Find(x => x.Id == session.Id).SingleOrDefaultAsync();
            if (fresh == null || fresh.Finished || fresh.PhaseVersion != snapshot.PhaseVersion) return;
            session = fresh;
        }
    }

    Move? Decide(Session session, SessionBot bot)
    {
        try
        {
            var level = Enum.TryParse<BotLevel>(bot.Level, out var parsed) ? parsed : BotLevel.Medium;
            return bots.Get(session.Game).Decide(session.State, bot.Id, level, Random.Shared);
        }
        catch (Exception e) when (e is GameRuleException or InvalidOperationException or ArgumentException)
        {
            Log.BotFailed(log, e, bot.Id, session.Id);
            return null;
        }
    }

    /// <summary>A pause that varies per bot and per move, measured from the session's last change.</summary>
    static DateTime ThinkUntil(Session session, string bot)
    {
        int jitter = (int)((uint)HashCode.Combine(session.Id, bot, session.Version) % ThinkSpreadMs);
        var ready = session.Updated.AddMilliseconds(MinThinkMs + jitter);
        var latest = session.Deadline - DeadlineMargin;
        if (ready <= latest) return ready;
        return latest > session.Updated ? latest : session.Updated;
    }
}
