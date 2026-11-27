using System.Text.Json;
using GameArena.Games;
using Xunit;
using static GameArena.Tests.Engines.EngineTestKit;

namespace GameArena.Tests.Engines;

public class HiddenFleetTests
{
    readonly HiddenFleet engine = new();
    static readonly int[] Layout = [0,0,8,0,16,0,24,0,32,0];
    static readonly int[] Enemy = [4,0,13,0,21,0,30,0,38,0];
    static readonly int[] FirstShip = [4, 5, 6, 7];
    static readonly string[] HitSequence = ["hit", "hit", "hit", "sunk"];
    string Start(int bestOf = 1) => engine.InitializeGame(Two, new(BestOf: bestOf), Now);
    string Ready(string s) {
        s = engine.Act(s,"a","place",board:Layout);
        s = engine.Act(s,"b","place",board:Enemy);
        s = engine.Act(s,"a","confirm");
        return engine.Act(s,"b","confirm");
    }
    JsonElement Board(string raw, string user = "a") =>
        JsonSerializer.SerializeToElement(engine.GetPlayerGameState(raw,user)).GetProperty("board");

    [Fact]
    public void LayoutsAreValidIncludingTouchingAndShuffle()
    {
        var s = Start();
        for (int i=0;i<100;i++) {
            Assert.All(State<FleetState>(s).Ships, layout => Assert.True(HiddenFleet.ValidLayout(layout)));
            s = engine.Act(s,"a","shuffle");
        }
        Assert.True(HiddenFleet.ValidLayout(Layout));
    }

    [Theory]
    [InlineData(new int[] {0,0})]
    [InlineData(new int[] {0,0,1,0,16,0,24,0,32,0})]
    [InlineData(new int[] {6,0,8,0,16,0,24,0,32,0})]
    [InlineData(new int[] {63,1,8,0,16,0,24,0,32,0})]
    [InlineData(new int[] {0,2,8,0,16,0,24,0,32,0})]
    public void InvalidPlacementsAreRejected(int[] layout) =>
        Assert.Throws<GameRuleException>(()=>engine.Act(Start(),"a","place",board:layout));

    [Fact]
    public void ConfirmLocksAndTimeoutReadiesBoth()
    {
        var s=engine.Act(Start(),"a","confirm");
        Assert.Throws<GameRuleException>(()=>engine.Act(s,"a","shuffle"));
        Assert.Throws<GameRuleException>(()=>engine.Act(s,"a","place",board:Layout));
        Assert.Throws<GameRuleException>(()=>engine.Act(s,"a","confirm"));
        s=engine.HandleTimeout(s,Later);
        Assert.All(State<FleetState>(s).Confirmed, confirmed=>Assert.True(confirmed));
        Assert.Equal(0,engine.GetNextTurn(s));
    }

    [Fact]
    public void ViewsAreIndependentOfUnsunkEnemyPositions()
    {
        var a=engine.Act(Start(),"b","place",board:Enemy);
        int[] alternative = [4,0,45,0,53,0,30,0,38,0];
        var b=engine.Act(a,"b","place",board:alternative);
        Assert.Equal(Board(a).GetRawText(), Board(b).GetRawText());
        string Battle(string s) => engine.Act(engine.Act(s,"a","confirm"),"b","confirm");
        a=Battle(a); b=Battle(b);
        foreach(int cell in FirstShip) {
            a=engine.Act(a,"a","fire",cell);
            b=engine.Act(b,"a","fire",cell);
            Assert.Equal(Board(a).GetRawText(),Board(b).GetRawText());
            a=engine.Act(a,"b","fire",cell);
            b=engine.Act(b,"b","fire",cell);
        }
        var board=Board(a);
        Assert.Equal(JsonValueKind.Null,board.GetProperty("revealedEnemyShips").ValueKind);
        Assert.Equal(FirstShip,board.GetProperty("enemySunk").Deserialize<int[]>());
        Assert.Equal(HitSequence,board.GetProperty("outgoing").EnumerateArray().Select(x=>x.GetProperty("result").GetString()));
        Assert.True(board.GetProperty("enemyFleetStatus")[0].GetBoolean());
    }

    [Fact]
    public void FireRequiresAnUntargetedCellOnYourTurn()
    {
        var s=Ready(Start());
        Assert.Throws<GameRuleException>(()=>engine.Act(s,"b","fire",0));
        Assert.Throws<GameRuleException>(()=>engine.Act(s,"a","fire",64));
        s=engine.Act(s,"a","fire",63);
        Assert.Equal("miss",Board(s).GetProperty("outgoing")[0].GetProperty("result").GetString());
        s=engine.Act(s,"b","fire",0);
        Assert.Throws<GameRuleException>(()=>engine.Act(s,"a","fire",63));
        Assert.True(engine.IsPreviewable(new("fire",3)));
        foreach(string kind in new[]{"shuffle","place","confirm","stroke"}) Assert.False(engine.IsPreviewable(new(kind)));
    }

    [Fact]
    public void SinkingFinalCellWinsAndRevealsOnlyFinishedFleets()
    {
        var s=Ready(Start(3));
        for(int round=1;round<=2;round++){
            int miss=63;
            if(round==2) {
                Assert.Equal(2,engine.Read(s).Round);
                Assert.Equal(-1,engine.GetNextTurn(s));
                Assert.All(State<FleetState>(s).Shots, shots=>Assert.Empty(shots));
                Assert.All(State<FleetState>(s).Confirmed, confirmed=>Assert.False(confirmed));
                Assert.Equal(JsonValueKind.Null,Board(s).GetProperty("revealedEnemyShips").ValueKind);
                Assert.Equal(Enemy,Board(s).GetProperty("previousEnemyShips").Deserialize<int[]>());
                s=Ready(s);
                Assert.Equal(1,engine.GetNextTurn(s));
                s=engine.Act(s,"b","fire",miss--);
            }
            foreach(int cell in Enumerable.Range(0,5).SelectMany(i=>HiddenFleet.ShipCells(Enemy,i))){
                Assert.Null(engine.CalculateResult(s));
                s=engine.Act(s,"a","fire",cell);
                if(engine.GetNextTurn(s)==1 && engine.CalculateResult(s)==null) s=engine.Act(s,"b","fire",miss--);
            }
        }
        Assert.Equal(["a"],engine.CalculateResult(s)!.Winners);
        Assert.Equal(Enemy,Board(s).GetProperty("revealedEnemyShips").Deserialize<int[]>());
    }

    [Fact]
    public void ThreeMissedTurnsByOnePlayerForfeitAndFiringResetsTheirStreak()
    {
        var s=Ready(Start());
        string Timeout(string state)=>engine.HandleTimeout(state,engine.Read(state).Deadline);
        string Shoot(string state,string player,int cell)=>engine.ExecuteAction(state,player,new("fire",cell),engine.Read(state).Deadline.AddSeconds(-1));
        s=Timeout(s);
        s=Shoot(s,"b",60);
        s=Shoot(s,"a",63);
        Assert.Equal(0,State<FleetState>(s).TimeoutStreak[0]);
        for(int i=0;i<3;i++){
            s=Shoot(s,"b",i);
            s=Timeout(s);
        }
        Assert.Equal(["b"],engine.CalculateResult(s)!.Winners);
    }
}
