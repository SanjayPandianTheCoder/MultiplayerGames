using GameArena.API.Domain;
using GameArena.API.Infrastructure;
using GameArena.Games;
using MongoDB.Driver;

namespace GameArena.API.Services;

/// <summary>How many signed-in players gave an answer to a daily prompt. <c>Answer</c> -1 holds the total.</summary>
public sealed record OrbitCount(string Id, string Day, string Prompt, int Answer, long Count, DateTime Expires);

/// <summary>Marks that a player has answered a daily prompt, so each player counts once.</summary>
public sealed record OrbitPlay(string Id, DateTime Expires);

/// <summary>A scored daily or practice answer, with the live top answers for the reveal.</summary>
public sealed record OrbitResult(bool Valid, string? Answer, string? Tier, int Points, double? Share, OrbitShare[] Top, bool Counted);

public sealed record OrbitShare(string Answer, double Share, string Tier);

/// <summary>
/// Live answer counts for Rare Orbit's daily prompts. Scores blend each answer's curated prior with these counts
/// (<see cref="Rarity.Blend"/>), so rarity reflects real players as the day goes on. Only signed-in players are
/// counted, once per prompt per day, and only correct answers count towards the totals.
/// </summary>
public sealed class RareOrbitStats(Database db)
{
    public const int TopShown = 5;
    const int Total = -1;
    static readonly TimeSpan Retention = TimeSpan.FromDays(30);

    IMongoCollection<OrbitCount> Counts => db.Table<OrbitCount>(Collections.RareOrbitCounts);
    IMongoCollection<OrbitPlay> Plays => db.Table<OrbitPlay>(Collections.RareOrbitPlays);

    public async Task CreateIndexes()
    {
        await Counts.Indexes.CreateManyAsync([
            new(Builders<OrbitCount>.IndexKeys.Ascending(x => x.Day).Ascending(x => x.Prompt)),
            new(Builders<OrbitCount>.IndexKeys.Ascending(x => x.Expires), new() { ExpireAfter = TimeSpan.Zero }),
        ]);
        await Plays.Indexes.CreateOneAsync(
            new CreateIndexModel<OrbitPlay>(Builders<OrbitPlay>.IndexKeys.Ascending(x => x.Expires), new() { ExpireAfter = TimeSpan.Zero }));
    }

    /// <summary>Scores an answer. Daily answers from signed-in players are recorded first, at most once each.</summary>
    public async Task<OrbitResult> Answer(OrbitPrompt prompt, string? text, string? day, string? user)
    {
        int answer = PromptBank.Match(prompt, text);
        var counts = day == null ? [] : await Load(day, prompt.Id);
        bool counted = false;
        if (day != null && user != null && !string.IsNullOrWhiteSpace(text))
        {
            counted = await Record(user, day, prompt.Id, answer);
            if (counted && answer >= 0)
            {
                counts[Total] = counts.GetValueOrDefault(Total) + 1;
                counts[answer] = counts.GetValueOrDefault(answer) + 1;
            }
        }
        return Score(prompt, answer, counts, counted);
    }

    /// <summary>Pure scoring from a prompt, a matched answer and live counts (empty for practice).</summary>
    public static OrbitResult Score(OrbitPrompt prompt, int answer, IReadOnlyDictionary<int, long> counts, bool counted = false)
    {
        long total = counts.GetValueOrDefault(Total);
        double Share(int i) => Rarity.Blend(prompt.Answers[i].Prior, counts.GetValueOrDefault(i), total);
        var top = Enumerable.Range(0, prompt.Answers.Length)
            .Select(i => (Index: i, Share: Share(i)))
            .OrderByDescending(x => x.Share)
            .Take(TopShown)
            .Select(x => new OrbitShare(prompt.Answers[x.Index].Name, Math.Round(x.Share, 4), Rarity.For(x.Share).Name))
            .ToArray();
        if (answer < 0) return new(false, null, null, 0, null, top, counted);
        double share = Share(answer);
        var tier = Rarity.For(share);
        return new(true, prompt.Answers[answer].Name, tier.Name, tier.Points, Math.Round(share, 4), top, counted);
    }

    async Task<Dictionary<int, long>> Load(string day, string prompt)
    {
        var rows = await Counts.Find(x => x.Day == day && x.Prompt == prompt).ToListAsync();
        return rows.ToDictionary(r => r.Answer, r => r.Count);
    }

    async Task<bool> Record(string user, string day, string prompt, int answer)
    {
        try
        {
            await Plays.InsertOneAsync(new($"{user}|{day}|{prompt}", DateTime.UtcNow + Retention));
        }
        catch (MongoWriteException e) when (e.WriteError.Category == ServerErrorCategory.DuplicateKey)
        {
            return false;
        }
        if (answer < 0) return true;
        await Increment(day, prompt, Total);
        await Increment(day, prompt, answer);
        return true;
    }

    Task<UpdateResult> Increment(string day, string prompt, int answer)
    {
        var id = $"{day}|{prompt}|{answer}";
        var update = Builders<OrbitCount>.Update
            .Inc(x => x.Count, 1)
            .SetOnInsert(x => x.Day, day)
            .SetOnInsert(x => x.Prompt, prompt)
            .SetOnInsert(x => x.Answer, answer)
            .SetOnInsert(x => x.Expires, DateTime.UtcNow + Retention);
        return Counts.UpdateOneAsync(x => x.Id == id, update, new UpdateOptions { IsUpsert = true });
    }
}
