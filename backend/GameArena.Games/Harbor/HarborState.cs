namespace GameArena.Games;

public sealed record HarborTerrain(int Resource, int Number);
public sealed record HarborPiece(int Seat, int Kind);
public sealed record HarborCard(int Kind, int BoughtOn);
public sealed record HarborOffer(int From, int To, int[] Give, int[] Want);
public sealed record HarborEvent(int Seat, string Kind, int Value = 0);
public sealed record HarborContract(int[] Cost, int Points);

public sealed class HarborPlayer
{
    public int[] Hand { get; set; } = new int[HarborRules.ResourceCount];
    public List<HarborCard> Cards { get; set; } = [];
    public List<int> Landfalls { get; set; } = [];
    public int GuildPoints { get; set; }
}

public sealed class HarborState : GameState
{
    public HarborTerrain[] Terrain { get; set; } = [];
    public HarborPiece?[] Buildings { get; set; } = [];
    public HarborPiece?[] Routes { get; set; } = [];
    public HarborPlayer[] Crews { get; set; } = [];
    public int[] Supply { get; set; } = [];
    public int[] Deck { get; set; } = [];
    public bool[] FilledContracts { get; set; } = [];
    public List<HarborEvent> Log { get; set; } = [];
    public string Phase { get; set; } = "camp";
    public int Starter { get; set; }
    public int Primary { get; set; }
    public int Sequence { get; set; }
    public int Camp { get; set; } = -1;
    public int Storm { get; set; }
    public int RouteLeader { get; set; } = -1;
    public int[] Dice { get; set; } = [];
    public List<int> Discards { get; set; } = [];
    public HarborOffer? Offer { get; set; }
    public bool Paired { get; set; }
    public bool CardPlayed { get; set; }
    public int FreeRoutes { get; set; }
    public int ActionWindow { get; set; }
    public int OffersLeft { get; set; } = 2;

    internal bool Shoals => (Settings.HarborExpansion & 1) != 0;
    internal bool Guild => (Settings.HarborExpansion & 2) != 0;
    internal int Target => Settings.HarborExpansion switch { 0 => 11, 3 => 14, _ => 13 };
}
