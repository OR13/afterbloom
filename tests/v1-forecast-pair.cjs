// Bounded paired forecasts must match each real intermediate event, not
// merely the final yard. On Chrome test the early and mature adjacent pairs.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const url=process.argv[2]||'http://127.0.0.1:8184/v1/';
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
 for(const [age,first,second,mode] of [[357.2,362.9,362.925,'normal'],[1931.4,1936.95,1936.975,'normal'],[357.2,362.9,362.925,'diverge'],[357.2,362.9,362.925,'limited']]){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  if(mode==='limited')await page.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{get:()=>4}));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.waitForFunction(()=>afterbloomV1?.ready);
  const result=await page.evaluate(async({age,first,second,mode})=>{
   const a=afterbloomV1,s=a.sim;a.pause();a.reset(19);s.state.v1Auto=true;
   for(let i=0;i<age*40;i++)s.update(.025);
   s.state.v1AutoZoom=.9;a.step(0);
   const checks=[];
   for(const target of [first,second]){
    const observe=await new Promise((resolve,reject)=>{
     const start=performance.now();
     const sample=()=>{
      if(Math.abs(s.state.age-target)<.00001&&!a.world.needsTopologyRefresh()){
       a.pause();return resolve({age:s.state.age,stats:{...a.world.performance},gl:a.renderer.getContext().getError()});
      }
      if(s.state.age>target+.00001||performance.now()-start>24000){a.pause();return reject(Error('missed actual pair event '+target+' at '+s.state.age));}
      requestAnimationFrame(sample);
     };
     a.resume();requestAnimationFrame(sample);
    });
    const expected=structuredClone(s.state);
    // Capture actual installed mesh bytes and compare to an independent
    // full compile of the real event snapshot. No predicted state is used.
    const {compileYard}=await import('./src/world.js?v=performance8');
    const {packTerrainSupport,unpackTerrainSupport,setTerrainCoarse}=await import('./src/terrain.js?v=performance8');
    setTerrainCoarse(true);
    const key=c=>c.x+','+c.y,lookup=new Map(expected.land.map(c=>[key(c),c])),ops=new Set(s.state.land.filter(s.operational).map(key)),lamps=new Set(s.state.land.filter(s.buildingFixtureOn).map(key));
    const fresh=compileYard(expected,{deck:(x,y)=>lookup.get(x+','+y),operational:c=>ops.has(key(c)),buildingFixtureOn:c=>lamps.has(key(c))},new Map(),true);
    const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x))).join(',');
    observe.meshEqual=true;
    for(const batch of fresh.batches){const m=a.world.materialMesh(batch.k);for(const [src,dest] of [['p','position'],['n','normal'],['c','color'],['uv','uv']]){
     if(await hash(batch[src])!==await hash(m.geometry.attributes[dest].array))observe.meshEqual=false;
    }}
    const support=unpackTerrainSupport(packTerrainSupport(fresh.cells,fresh.seed),fresh.cells);
    let mismatches=0;
    for(let x=-24;x<=24;x+=.61)for(let z=-24;z<=24;z+=.73){
     if(support.crawler(x,z)!==a.world.surfaceHeight(x,z))mismatches++;
     const nominal=lookup.has(Math.round(x/4)+','+Math.round(z/4))?support.crawler(x,z):-Infinity;
     if(Math.max(nominal,support.apron(x,z)??-Infinity)!==a.world.coastalSupport(x,z))mismatches++;
    }
    observe.supportMismatches=mismatches;
    observe.overviewEqual=await hash(fresh.overview)===await hash(a.world.overviewEnvelope);
    observe.fixturesEqual=JSON.stringify(fresh.fixtures.map(f=>[key(f.c),f.pos,f.aim,f.color]))===JSON.stringify(a.world.fixtures.map(f=>[key(f.c),f.pos,f.aim,f.color]));
    observe.buildingsEqual=JSON.stringify(fresh.buildingMeta)===JSON.stringify(a.world.lifecycle.buildings);
    const THREE=await import('./vendor/three/three.module.min.js');
    const {prepareWeatherGuide}=await import('./src/weather.js?v=performance8');
    const pseudo={surfaceHeight:support.crawler,coastalSupport:(x,z)=>Math.max(lookup.has(Math.round(x/4)+','+Math.round(z/4))?support.crawler(x,z):-Infinity,support.apron(x,z)??-Infinity),root:{children:[{name:'Yard / compiler',children:fresh.batches.map(b=>({name:'Yard / compiler '+b.k,geometry:{attributes:{position:{array:b.p}}}}))}]}};
    const freshGuide=prepareWeatherGuide(THREE,expected.land,expected.art?.seed??expected.seed??0,false,true,pseudo,true),actualGuide=a.world.weatherGuide;
    observe.guideEqual=true;
    for(const [x,y] of [[freshGuide.height.data,actualGuide.height.data],[freshGuide.impacts.positions,actualGuide.impacts.positions],[freshGuide.impacts.sampleIds,actualGuide.impacts.sampleIds],[freshGuide.coast.shore.data,actualGuide.coast.shore.data],[freshGuide.coast.island.data,actualGuide.coast.island.data]])if(await hash(x)!==await hash(y))observe.guideEqual=false;
    checks.push(observe);
    if(target===first&&mode==='diverge')s.state.land.find(c=>!c.site&&!c.pile).weeds+=.00001;
   }
   return checks;
  },{age,first,second,mode});
  console.log(JSON.stringify({age,mode,result}));assert.deepEqual(errors,[]);
  for(const [i,r] of result.entries()){assert.equal(r.gl,0);assert.ok(r.meshEqual&&r.overviewEqual&&r.fixturesEqual&&r.buildingsEqual&&r.guideEqual);assert.equal(r.supportMismatches,0);if(mode==='normal'||i===0){assert.equal(r.stats.forecastHits,i+1);assert.equal(r.stats.forecastReady,i+1);}else {assert.equal(r.stats.forecastHits,1);if(mode==='diverge')assert.ok(r.stats.forecastMissed>=1);}}
  await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
