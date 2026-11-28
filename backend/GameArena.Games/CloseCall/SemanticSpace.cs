using System.Collections.Concurrent;
using System.IO.Compression;
using System.Text;

namespace GameArena.Games;

/// <summary>The words closest in meaning to a secret, with the scores used to calibrate guesses.</summary>
public sealed class Neighbourhood(int[] nearest, double top, double tenth, double thousandth)
{
    readonly Dictionary<int, int> ranks = nearest.Select((word, i) => (word, rank: i + 1)).ToDictionary(x => x.word, x => x.rank);

    /// <summary>The <see cref="SemanticSpace.RankedNeighbours"/> closest words, closest first (the secret excluded).</summary>
    public IReadOnlyList<int> Nearest { get; } = nearest;
    public double Top { get; } = top;
    public double Tenth { get; } = tenth;
    public double Thousandth { get; } = thousandth;

    /// <summary>1 for the closest word, up to 1000; null when the word is further away.</summary>
    public int? Rank(int word) => ranks.TryGetValue(word, out var rank) ? rank : null;
}

/// <summary>
/// Bundled GloVe word vectors (see tools/close-call/build_vectors.py). Vectors are unit length, quantised to
/// int8, so a dot product gives the cosine similarity. Loaded once on first use and safe to share.
/// </summary>
public sealed class SemanticSpace
{
    public const int RankedNeighbours = 1000;
    const double Scale = 100.0 / (127 * 127);
    const string Resource = "GameArena.Games.close-call.vec.gz";

    static readonly Lazy<SemanticSpace> SharedSpace = new(Load, LazyThreadSafetyMode.ExecutionAndPublication);

    readonly string[] words;
    readonly Dictionary<string, int> index;
    readonly sbyte[] vectors;
    readonly int dims;
    // Only secrets are cached, so this stays bounded by the secret list.
    readonly ConcurrentDictionary<int, Neighbourhood> neighbourhoods = new();

    SemanticSpace(string[] words, sbyte[] vectors, int dims)
    {
        this.words = words;
        this.vectors = vectors;
        this.dims = dims;
        index = new Dictionary<string, int>(words.Length, StringComparer.Ordinal);
        for (int i = 0; i < words.Length; i++) index.TryAdd(words[i], i);
    }

    public static SemanticSpace Shared => SharedSpace.Value;

    /// <summary>Number of words, most frequent first.</summary>
    public int Count => words.Length;

    public string Word(int word) => words[word];

    public int? Index(string word) => index.TryGetValue(word, out var i) ? i : null;

    /// <summary>Cosine similarity on a 0–100 scale (negative for opposed vectors), unrounded.</summary>
    public double Similarity(int a, int b) => Dot(a, b) * Scale;

    /// <summary>Raw dot product of the int8 vectors; 127² means identical. Exact, so thresholds match the build tools.</summary>
    public int Dot(int a, int b)
    {
        var x = vectors.AsSpan(a * dims, dims);
        var y = vectors.AsSpan(b * dims, dims);
        int dot = 0;
        for (int i = 0; i < x.Length; i++) dot += x[i] * y[i];
        return dot;
    }

    /// <summary>True when the words' similarity is at least <paramref name="threshold"/> on the 0–100 scale.</summary>
    public bool AtLeast(int a, int b, int threshold) => Dot(a, b) * 100L >= threshold * 127L * 127L;

    /// <summary>Similarity rounded to one decimal, as shown to players.</summary>
    public double Score(int a, int b) => Math.Round(Similarity(a, b), 1);

    /// <summary>The secret's ranked neighbours, cached. Call only for secret words.</summary>
    public Neighbourhood Around(int secret) => neighbourhoods.GetOrAdd(secret, Build);

    /// <summary>The <paramref name="count"/> closest words to any word, closest first, not cached.</summary>
    public int[] Nearest(int word, int count, int limit = int.MaxValue)
    {
        int scan = Math.Min(limit, words.Length);
        var best = new PriorityQueue<int, double>(count + 1);
        for (int i = 0; i < scan; i++)
        {
            if (i == word) continue;
            best.Enqueue(i, Similarity(word, i));
            if (best.Count > count) best.Dequeue();
        }
        var result = new int[best.Count];
        for (int i = result.Length - 1; i >= 0; i--) result[i] = best.Dequeue();
        return result;
    }

    Neighbourhood Build(int secret)
    {
        var nearest = Nearest(secret, RankedNeighbours);
        return new(nearest, Score(secret, nearest[0]), Score(secret, nearest[9]), Score(secret, nearest[^1]));
    }

    static SemanticSpace Load()
    {
        using var resource = typeof(SemanticSpace).Assembly.GetManifestResourceStream(Resource)
            ?? throw new InvalidOperationException($"Missing embedded resource {Resource}.");
        using var gzip = new GZipStream(resource, CompressionMode.Decompress);
        using var reader = new BinaryReader(gzip, Encoding.ASCII);
        if (!reader.ReadBytes(4).AsSpan().SequenceEqual("CCV1"u8)) throw new InvalidDataException("Unknown vector file format.");
        int count = reader.ReadInt32(), dims = reader.ReadInt32();
        var words = new string[count];
        for (int i = 0; i < count; i++) words[i] = Encoding.ASCII.GetString(reader.ReadBytes(reader.ReadByte()));
        var raw = reader.ReadBytes(count * dims);
        if (raw.Length != count * dims) throw new InvalidDataException("Truncated vector file.");
        var vectors = new sbyte[raw.Length];
        Buffer.BlockCopy(raw, 0, vectors, 0, raw.Length);
        return new SemanticSpace(words, vectors, dims);
    }
}
