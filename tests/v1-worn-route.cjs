// A remembered path is real traversed geometry, not a preferred paint
// color: route cost and actual movement use the reciprocal shared edge.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{const browser=await chromium.launch({channel:"chrome"});try{
 const p=await browser.newPage({viewport:{width:1000,height:800}}),errors=[];
 p.on("pageerror",e=>errors.push(e.message)); await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||"http://127.0.0.1:8151/v1/");await p.waitForFunction(()=>afterbloomV1?.ready);
 const result=await p.evaluate(()=>{
   const check=(v,m)=>{if(!v)throw Error(m);}, same=(a,b)=>a.x===b.x&&a.y===b.y;
   // Isolated equal-cost square using real simulation tile and bot types.
   // There is one alternative route, of exactly the same distance.
   start(19);S.debris=[];S.land=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>({x,y,t:-1,road:false,health:1,integrity:1,weeds:0,fire:0}));
   const b=bot(0,0);S.bots=[b];S.v1Auto=true;invalidateRoutes();
   const a=deck(0,0),z=deck(1,1),
     original=route(b,z),coldArm=deck(original[0].x,original[0].y),
     warmArm=coldArm.x===1?deck(0,1):deck(1,0),stock=S.stock.join();
   check(original.length===2&&!same(coldArm,warmArm),"real equal-cost alternative");
   const initialDuration=routeDuration(b,z);
   check(initialDuration===2/speed(b)&&!a.trail&&!warmArm.trail,"planning alone earns no wear");
   const travel=target=>{
     job(b,{kind:"retreat"},target);b.phase="return";
     let ticks=0;
     while(b.path.length&&ticks<1000){const x=b.x,y=b.y;stepBot(b,.025);ticks++;check(Math.abs(b.x-x)<1e-8||Math.abs(b.y-y)<1e-8,"cardinal auto movement")}
     check(same(b,target),"crosses real edge");stepBot(b,.025);return ticks;
   };
   const coldTicks=travel(warmArm);travel(a);
   for(let i=0;i<7;i++){
     travel(warmArm);travel(z);travel(warmArm);travel(a);
   }
   check(edgeTrailStrength(a,warmArm)===1&&edgeTrailStrength(warmArm,z)===1,
     "actual repeated completed traversals saturate reciprocal strips");
   check(edgeTrailStrength(a,coldArm)===0&&edgeTrailStrength(coldArm,z)===0,
     "unchosen edges remain unworn");
   const chosen=route(b,z);
   check(chosen.length===2&&same(chosen[0],warmArm),"prefers physically worn equal-length route");
   const duration=routeDuration(b,z);
   check(Math.abs(duration-2/(speed(b)*(1+wornEdgeBonus)))<1e-8,
     "same directed edge factor prices exact route duration");
   const warmTicks=travel(warmArm);travel(a);
   check(warmTicks<coldTicks&&warmTicks>=coldTicks/(1+wornEdgeBonus)-2,
     "actual completed traversals accelerate by bounded modeled bonus");
   check(travelFactor(z)===1&&edgeTravelFactor(warmArm,z)<1.5,
     "even a fully worn path does not create a paved road");
   check(stock===S.stock.join()&&!S.land.some(c=>c.road),
     "repeated travel yields neither material nor paid road");
   // Manual driving uses directional traction without snapping or path
   // planning. The same worn segment supplies only a bounded bonus.
   let before=b.x+b.y;manualMove(b,warmArm.x-a.x,warmArm.y-a.y,.1);
   const warmManual=b.x+b.y-before;b.x=a.x;b.y=a.y;
   before=b.x+b.y;manualMove(b,coldArm.x-a.x,coldArm.y-a.y,.1);
   const coldManual=b.x+b.y-before;b.x=a.x;b.y=a.y;
   check(warmManual>coldManual&&Math.abs(warmManual/coldManual-(1+wornEdgeBonus))<1e-8,
     "manual control has the same directional path traction");
   // A one-sided legacy strip never invents a usable path edge.
   const i=dirs.findIndex(([x,y])=>a.x+x===warmArm.x&&a.y+y===warmArm.y),j=(i+2)%4,
     peer=warmArm.trail[j];warmArm.trail[j]=0;
   check(edgeTrailStrength(a,warmArm)===0,"conservative reciprocal legacy handling");warmArm.trail[j]=peer;
   const preserved=JSON.stringify([a.trail,warmArm.trail,z.trail]);
   // A contemporary blocking pile on a well-used tile must override wear.
   warmArm.pile={need:8,shape:1};invalidateRoutes();
   const alternate=route(b,z);
   check(alternate.length===2&&same(alternate[0],coldArm)&&edgeTrailStrength(a,warmArm)===0,
     "blocked path detours across unworn but legal deck");
   delete warmArm.pile;invalidateRoutes();
   check(JSON.stringify([a.trail,warmArm.trail,z.trail])===preserved,"rerouting does not mint traffic");
   for(let t=0;t<420;t++)for(const c of S.land)decayTrail(c,{phase:"storm"});
   invalidateRoutes();
   check(!S.land.some(c=>c.trail)&&same(route(b,z)[0],coldArm)&&routeDuration(b,z)===initialDuration,
     "storm completely erodes preference and restores original route costs");
   // Actual old v1 save remains valid, without fabricating new traffic.
   start(19);
   const mover=S.bots[0],origin=deck(mover.x,mover.y),next=adjacent(origin).map(([x,y])=>deck(x,y)).find(traversable);
   check(next,"real saved edge");recordTraffic(origin,next);S.v1Player=mover.unitId;S.v1Auto=true;
   const stored={stock:S.stock.join(),origin:{x:origin.x,y:origin.y},next:{x:next.x,y:next.y},
     strength:edgeTrailStrength(origin,next),duration:routeDuration(mover,next),age:S.age};
   save();
   return {initialDuration,duration,coldTicks,warmTicks,warmManual,coldManual,stored};
 });
 await p.reload();await p.waitForFunction(()=>afterbloomV1?.ready);
 const loaded=await p.evaluate(stored=>({
   stock:S.stock.join(),strength:edgeTrailStrength(deck(stored.origin.x,stored.origin.y),deck(stored.next.x,stored.next.y)),
   duration:routeDuration(S.bots[0],deck(stored.next.x,stored.next.y)),age:S.age
 }),result.stored);
 assert.deepEqual(loaded,{stock:result.stored.stock,strength:result.stored.strength,duration:result.stored.duration,age:result.stored.age});
 assert.deepEqual(errors,[]);console.log("PASS worn-route choice, matched physical speed, direct traction, storm erosion, blocked detour and save",result);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
