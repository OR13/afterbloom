// Fresh physical waste only, no free stock or reload-generated inventories.
// Actual browser simulation, bridge camera, path graph and recovery routines.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({channel: "chrome"});
  try {
    const page = await browser.newPage({viewport:{width:1200,height:800}});
    const errors=[];
    page.on("pageerror", e=>errors.push(e.message));
    await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
    await page.goto(process.argv[2] || "http://127.0.0.1:8132/v1/");
    await page.waitForFunction(()=>afterbloomV1?.ready,{},{timeout:20000});
    const results=await page.evaluate(()=>{
      const a=afterbloomV1, results=[];
      const seeds=[19,17,25,777,1,2,3,4,5,6,7,8,9,10,20,100,142,255,1235,9999,123456,987654321,4294967295];
      for(const seed of seeds){
        a.reset(seed);
        const s=a.sim.state,b=a.sim.player,yaw=a.sim.manual.yaw;
        const heaps=s.land.filter(c=>c.pile?.abandoned),loads=heaps.flatMap(pileLoads);
        const free=s.land.filter(a.sim.isWalkable),reachable=free.filter(c=>!!route(b,c));
        const sight=q=>{
          for(let j=1;j<16;j++){
            const x=Math.round(b.x+(q.x-b.x)*j/16),y=Math.round(b.y+(q.y-b.y)*j/16),d=deck(x,y);
            if(d&&d!==q&&(d.x!==b.x||d.y!==b.y)&&d.t>=0&&!d.site)return false;
          }
          return true;
        };
        const inFrame=c=>{
          const ang=Math.atan2(b.x-c.x,b.y-c.y)-yaw;
          return Math.abs(Math.atan2(Math.sin(ang),Math.cos(ang)))<.59&&sight(c);
        };
        const visible=heaps.filter(c=>Math.hypot(b.x-c.x,b.y-c.y)<4.9&&Math.hypot(b.x-c.x,b.y-c.y)>=1.1&&inFrame(c));
        results.push({
          seed,heaps:heaps.length,loads:loads.length,visible:visible.length,
          buildingView:s.land.filter(c=>c.t>=0&&inFrame(c)).length,
          loose:loads.filter(q=>!q.stages.length).length,stock:s.stock,
          free:free.length,reachable:reachable.length,
          goodHeap:heaps.every(c=>adjacent(c).some(([x,y])=>a.sim.isWalkable(deck(x,y))&&route(b,deck(x,y)))),
          facilities:s.land.filter(c=>c.t>=0).every(c=>route(b,c)),
          shore:free.filter(c=>shoreExposure(c)>0).length,
          roads:heaps.some(c=>c.road),unique:new Set(loads.map(q=>q.uid)).size,
          unitOutput:loads.every(q=>q.out.length===1&&q.out[0][1]===1),
          safe:a.sim.isWalkable(deck(b.x,b.y))
        });
      }
      return results;
    });
    for(const q of results){
      assert.ok(q.heaps>=5&&q.heaps<=6&&q.loads>=18&&q.loose===3&&q.stock.every(x=>x===0),JSON.stringify(q));
      assert.ok(q.reachable===q.free&&q.goodHeap&&q.facilities&&q.shore>=6&&!q.roads&&q.unique===q.loads&&q.unitOutput&&q.safe,JSON.stringify(q));
      assert.ok(q.visible>=1&&q.buildingView>=1,JSON.stringify(q));
    }
    console.log("PASS seeded heap access, finite manifests and safe viewpoints", {
      seeds:results.length, heaps:[Math.min(...results.map(q=>q.heaps)),Math.max(...results.map(q=>q.heaps))],
      loads:[Math.min(...results.map(q=>q.loads)),Math.max(...results.map(q=>q.loads))],
      shore:[Math.min(...results.map(q=>q.shore)),Math.max(...results.map(q=>q.shore))]
    });

    const recovered=await page.evaluate(()=>{
      const a=afterbloomV1;a.reset(19);const s=a.sim.state,initial=s.abandonedScrapyard.initialLoads;s.v1Auto=true;
      for(let i=0;i<12000&&!s.ended;i++)a.sim.update(.025);
      return {initial,remaining:s.land.flatMap(pileLoads).filter(q=>q.abandoned).length+s.bots.filter(b=>b.load?.abandoned).length,picked:s.picked,ended:s.ended};
    });
    assert.ok(recovered.picked>0&&recovered.remaining<recovered.initial&&!recovered.ended);
    console.log("PASS real finite heap recovery",recovered);

    // Controlled fixture: a vulnerable real unit and accessible operational
    // mill; spending the held ingredients must fail but unrelated costs work.
    const reserve=await page.evaluate(()=>{
      const a=afterbloomV1;a.reset(19);
      const s=a.sim.state,b=a.sim.player,mill=s.land.find(c=>c.t===2);
      b.health=.35;s.stock=[2,1,1,0,0,0];
      const noMill=replacementReserve(b);
      mill.t=5;invalidateRoutes();
      const endangered=replacementReserve(b),wouldSpend=replacementBudget(b,[1,0]),unrelated=replacementBudget(b,[0,0,1]);
      const paid=fabricate(b),stock=s.stock.slice(),alreadyPaid=replacementReserve(b);
      return {noMill,endangered,wouldSpend,unrelated,paid,stock,alreadyPaid};
    });
    assert.deepEqual(reserve,{noMill:false,endangered:true,wouldSpend:false,unrelated:true,paid:true,stock:[0,0,1,0,0,0],alreadyPaid:false});
    console.log("PASS finite replacement affordability reserve",reserve);

    // Model a world saved before abandoned starter heaps existed. Loading
    // it must not manufacture these loads or overwrite its saved stock.
    const old=await page.evaluate(()=>{
      const a=afterbloomV1;a.reset(19);const s=a.sim.state;
      for(const c of s.land)if(c.pile?.abandoned)delete c.pile;
      delete s.abandonedScrapyard;s.stock=[2,4,1,0,0,0];a.sim.save();
      return {stock:s.stock,land:s.land.length,bots:s.bots.length};
    });
    await page.reload();await page.waitForFunction(()=>afterbloomV1?.ready);
    const loaded=await page.evaluate(()=>{const s=afterbloomV1.sim.state;return {stock:s.stock,land:s.land.length,bots:s.bots.length,heaps:s.land.filter(c=>c.pile?.abandoned).length};});
    assert.deepEqual(loaded,{...old,heaps:0});assert.deepEqual(errors,[]);
    console.log("PASS old-save preservation");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
