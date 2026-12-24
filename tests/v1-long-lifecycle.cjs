// Two uninterrupted 90-minute simulated sectors: actual new units, failures,
// finite wreck recovery, biological/weather hazards and visible paid assembly.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{const browser=await chromium.launch({channel:"chrome"});try{
 for(const seed of [19,25]){
  const p=await browser.newPage({viewport:{width:1200,height:844}}),errors=[];p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{if(m.type()==="error"&&m.text().includes("Shader"))errors.push(m.text())});
  await p.addInitScript(()=>window.requestAnimationFrame=()=>0);await p.goto(process.argv[2]||"http://127.0.0.1:8127/v1/");await p.waitForFunction(()=>afterbloomV1?.ready);
  const data=await p.evaluate(seed=>{
   const a=afterbloomV1;a.reset(seed);const s=a.sim.state;s.v1Auto=true;
   const initial=new Map(s.bots.map(b=>[b.unitId,b.health])),last=new Map(initial),births=[],failures=[],assemblyStages=new Set(),wearStages=new Set();
   let paths=0,peakWeeds=0,peakPile=0,fireSamples=0,visibleDead=0,visibleCarried=0,renderChecks=0;
   function checkView(){a.world.update(0,s.age);const state=a.world.lifecycle;renderChecks++;for(const u of state.units)wearStages.add(u.stage);for(const stage of state.assembly)assemblyStages.add(stage);if(state.units.some(u=>u.stage>=4&&u.visible))visibleDead++;visibleCarried=Math.max(visibleCarried,state.carried);return state;}
   for(let i=0;i<216000&&!s.ended;i++){
    a.sim.update(.025);if(i%20!==0)continue;
    let event=false;for(const b of s.bots){if(!last.has(b.unitId)){births.push([b.unitId,+s.age.toFixed(1)]);event=true;}if((last.get(b.unitId)??1)>0&&b.health===0){failures.push([b.unitId,+s.age.toFixed(1)]);event=true;}last.set(b.unitId,b.health);}
    const fabrication=s.bots.find(b=>b.job?.kind==="fabricate"&&b.phase==="work"),stage=fabrication?Math.min(3,Math.floor(fabrication.time*4)):-1;
    if(event||(fabrication&&!assemblyStages.has(stage))||(!visibleCarried&&s.bots.some(b=>b.load))||i%24000===0)checkView();
    paths=Math.max(paths,s.land.filter(c=>c.trail?.some(v=>v>.1)).length);peakWeeds=Math.max(peakWeeds,s.land.filter(c=>c.weeds>.3).length);peakPile=Math.max(peakPile,s.land.filter(c=>c.pile).length);fireSamples+=s.land.some(c=>c.fire>.05)?1:0;
   }
   checkView();a.atmosphere.update(.016,s.age);a.atmosphere.render();
   return {seed,age:s.age,ended:s.ended,live:s.bots.filter(b=>b.health>0).length,serial:s.unitSerial,births,failures,paths,peakWeeds,peakPile,fireSamples,scrap:[s.scrapCreated,s.scrapStashed,s.scrapRecovered,s.scrapDestroyed],land:s.land.length,stock:s.stock,assemblyStages:[...assemblyStages].sort(),wearStages:[...wearStages].sort(),visibleDead,visibleCarried,renderChecks,gl:a.renderer.getContext().getError()};
  },seed);
  assert.ok(data.age>5300&&!data.ended&&data.live>0);assert.ok(data.births.length>=5&&data.failures.length>=3&&data.births.some(b=>b[1]>data.failures[0][1]));assert.ok(data.paths>20&&data.peakWeeds>4&&data.peakPile>1&&data.fireSamples>0&&data.scrap[2]>0);
  assert.deepEqual(data.assemblyStages,[0,1,2,3]);assert.ok(data.wearStages.includes(3)&&data.visibleDead>0&&data.visibleCarried>0);assert.equal(data.gl,0);assert.deepEqual(errors,[]);
  console.log("PASS 90-minute real lifecycle",data);await p.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
