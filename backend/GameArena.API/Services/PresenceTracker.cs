namespace GameArena.API.Services;

/// <summary>
/// In-process connection tracking. A user stays online while any connection is open, so closing one tab
/// never marks a player offline. Disconnect times drive the reconnection grace period.
/// </summary>
public sealed class PresenceTracker
{
    readonly object gate = new();
    readonly Dictionary<string, HashSet<string>> connections = [];
    readonly Dictionary<string, DateTime> offlineSince = [];
    readonly HashSet<string> away = [];

    /// <summary>Returns true when this is the user's first open connection.</summary>
    public bool Connect(string user, string connection)
    {
        lock (gate)
        {
            offlineSince.Remove(user);
            if (!connections.TryGetValue(user, out var set))
            {
                set = [];
                connections[user] = set;
            }
            set.Add(connection);
            return set.Count == 1;
        }
    }

    /// <summary>Returns true when the user's last connection closed.</summary>
    public bool Disconnect(string user, string connection)
    {
        lock (gate)
        {
            if (!connections.TryGetValue(user, out var set) || !set.Remove(connection) || set.Count > 0) return false;
            connections.Remove(user);
            away.Remove(user);
            offlineSince[user] = DateTime.UtcNow;
            return true;
        }
    }

    public bool IsOnline(string user)
    {
        lock (gate) return connections.ContainsKey(user);
    }

    public string[] Online()
    {
        lock (gate) return [.. connections.Keys];
    }

    public int ConnectionCount()
    {
        lock (gate) return connections.Values.Sum(set => set.Count);
    }

    public void SetAway(string user, bool isAway)
    {
        lock (gate)
        {
            if (isAway && connections.ContainsKey(user)) away.Add(user);
            else away.Remove(user);
        }
    }

    public bool IsAway(string user)
    {
        lock (gate) return away.Contains(user);
    }

    /// <summary>Users whose last connection closed more than <paramref name="seconds"/> ago.</summary>
    public string[] Expired(int seconds)
    {
        var cutoff = DateTime.UtcNow.AddSeconds(-seconds);
        lock (gate) return offlineSince.Where(x => x.Value < cutoff).Select(x => x.Key).ToArray();
    }

    public void Forget(string user)
    {
        lock (gate) offlineSince.Remove(user);
    }

    /// <summary>After a restart, players in active rooms get a fresh grace period to reconnect.</summary>
    public void StartGracePeriod(IEnumerable<string> users)
    {
        var now = DateTime.UtcNow;
        lock (gate)
        {
            foreach (var user in users.Where(u => !connections.ContainsKey(u))) offlineSince.TryAdd(user, now);
        }
    }
}
