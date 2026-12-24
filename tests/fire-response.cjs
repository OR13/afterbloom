const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    await p.goto(process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href);
    await p.waitForFunction(() => S?.art && w);
    const result = await p.evaluate(() => {
      const check = (v, m) => { if (!v) throw Error(m); };
      start(12);
      for (const d of S.debris) beachDebris(d);
      const b = S.bots[0], relay = deck(0, 0);
      intercept(b);
      check(b.job?.kind === "haul" && Number.isInteger(b.x) && Number.isInteger(b.y), "worker has normal unladen haul");
      const cargo = S.debris.find(d=>d.uid===b.job.uid), stock = S.stock.join();
      relay.fire = 0.78;
      relay.health = 0.9;
      invalidateRoutes();
      update(0.025);
      check(b.job?.kind === "extinguish" && b.job.x === relay.x && b.job.y === relay.y &&
        !cargo.claimed && !cargo.hooked && !b.load && S.stock.join()===stock,
        "real update dispatches emergency from an unladen salvage trip and releases its claim");
      let moving = false, spraying = false, suppressed = false, last = relay.fire;
      for (let i=0; i<4000 && b.job?.kind === "extinguish"; i++) {
        const x=b.x,y=b.y;
        update(.025);
        check(Math.abs(b.x-x)<1e-8 || Math.abs(b.y-y)<1e-8, "emergency travel remains cardinal");
        check(deck(Math.round(b.x),Math.round(b.y))?.t===-1, "never inside a burning machine");
        moving ||= x!==b.x || y!==b.y;
        if (b.phase==="work" && b.job?.kind==="extinguish") {
          check(Math.abs(b.x-relay.x)+Math.abs(b.y-relay.y)===1, "sprays from adjacent frontage");
          if (relay.fire<last && relay.fire>0) spraying=true;
        }
        last=relay.fire;
      }
      suppressed = !relay.fire && S.suppressed===1 && relay.coolUntil>S.age;
      check(spraying && suppressed && relay.health<0.9 && relay.health>0 && S.stock.join()===stock,
        "spray progressively suppresses fire without magically repairing damage or consuming salvage");

      // Persistent adjacent dry heat can ignite an actual machine even
      // when stochastic spread rolls never succeed. No independent
      // ignition is introduced for an unexposed industrial structure.
      start(11);
      S.debris=[];
      S.weather={phase:"calm",severity:.1,until:1000,cycle:0};
      const exposed=deck(0,0);
      const near=adjacent(exposed).map(([x,y])=>deck(x,y)).find(c=>c?.t===-1);
      check(near,"fire frontage exists");
      near.fire=.98;
      const originalRoll=hazardRoll;
      let spreadTime=0;
      try {
        hazardRoll=()=>1;
        for(let t=1;t<=20;t++){
          S.age=t;hazardStep(t);
          if(exposed.fire>0){spreadTime=t;break}
        }
      } finally {hazardRoll=originalRoll;}
      check(spreadTime>=4&&spreadTime<=20,
        "sustained existing adjacent fire ignites dry exposed machinery without new RNG");

      // Uncontained indoor fire takes a full-health structure down to the
      // existing ruin/husk state; no artificial low-health fixture.
      start(11);
      S.debris=[];
      S.weather={phase:"calm",severity:.1,until:1000,cycle:0};
      const doomed=deck(0,0), initialStock=S.stock.join();
      doomed.fire=.86;
      doomed.health=1;
      doomed.powerLine=doomed.pipeLine=1;
      invalidateRoutes();
      let collapseTime=0;
      for(let t=1;t<=120;t++){
        S.age=t;
        hazardStep(t);
        if (doomed.health===0 && !collapseTime) collapseTime=t;
      }
      const wrecks = S.scrap.filter(q=>q.origin==="building" && q.sourceX===0 && q.sourceY===0);
      check(collapseTime>10 && collapseTime<120 && doomed.fireCollapsedAt===collapseTime &&
        doomed.wrecked && doomed.health===0 && !operational(doomed) &&
        doomed.powerLine===0 && doomed.pipeLine===0 &&
        wrecks.length===1 && S.fireBuildingsLost>=1 && S.stock.join()===initialStock,
        "actual fire destroys healthy building, leaves blocked footprint, finite component and dead utilities");
      check(!traversable(doomed) && route(S.bots[0],doomed)?.every(n=> n.x!==0 || n.y!==0),
        "ruin stays a physical obstruction");
      const count=S.scrapCreated, uid=wrecks[0].uid;
      for(let t=121;t<=150;t++){S.age=t;hazardStep(t)}
      check(S.scrap.filter(q=>q.uid===uid).length===1 && S.scrapCreated===count,
        "burning the same ruin never creates another salvage component");
      save();
      return {spreadTime,collapseTime, uid, count, fireBuildingsLost:S.fireBuildingsLost, moving, spraying, suppressed};
    });
    await p.reload();
    await p.waitForFunction(()=>S?.art&&w);
    const stored=await p.evaluate(({uid,count,lost})=>{
      const c=deck(0,0), b=S.bots[0];
      if(!c.wrecked||c.health!==0||S.scrapCreated!==count||
        S.fireBuildingsLost!==lost||S.scrap.filter(q=>q.uid===uid).length!==1)
        throw Error("fire collapse and finite scrap ledger persist exactly");
      // Existing paid repair can restore the ruin. No duplicate wreck or
      // imaginary material return; repair cost is the existing one metal
      // and one plastic, and it must be serviced from adjacent deck.
      c.fire=0; c.contamination=0; S.stock=[1,1,0,0,0,0];
      invalidateRoutes();
      if(!maintain(b)||b.job.kind!=="repair"||b.job.x!==0||b.job.y!==0)
        throw Error("paid adjacent maintenance can repair a destroyed machine");
      for(let i=0;i<4000&&b.job;i++)stepBot(b,.025);
      if(b.job||c.health!==1||c.fireCollapsedAt!==undefined||
        S.stock.slice(0,2).some(Boolean)||S.scrapCreated!==count)
        throw Error("repair requires actual labor and materials");
      return {repair:true,saved:true};
    },{uid:result.uid,count:result.count,lost:result.fireBuildingsLost});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({...result,...stored}));
    console.log("PASS · emergency diversion, adjacent progressive suppression, full building collapse, finite wreckage, utilities, save and repair");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
