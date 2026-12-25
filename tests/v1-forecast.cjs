// Optional ahead-of-time compilation must never publish a guessed island.
// Test exact replay and the real browser event, including rejected forecasts.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const url=process.argv[2]||'http://127.0.0.1:8184/v1/';
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
 const newPage=async()=>browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const p=await newPage();
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(url);await p.waitForFunction(()=>afterbloomV1?.ready);
 let verified=0,events=0,skipped=0;
 for(const [seed,age] of [[19,0],[777,0],[25,600],[19,1800],[73,1800]]){
  const row=await p.evaluate(async({seed,age})=>{
   const a=afterbloomV1,sim=a.sim;a.reset(seed);sim.state.v1Auto=true;
   for(let i=0;i<age*40;i++)sim.update(.025);
   const S=sim.state,key=c=>c.x+','+c.y;
   const topology=s=>[s.art?.seed??0,...s.land.map(c=>[c.x,c.y,c.t,!!c.site,!!c.pile,c.born!==undefined,!!(c.integrity<=0),!!(c.health<=0),!!sim.isWalkable(c)].join(','))].join(';');
   const same=(a,b)=>{if(Object.is(a,b))return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const ka=Object.keys(a),kb=Object.keys(b);return ka.length===kb.length&&ka.every((k,i)=>k===kb[i]&&same(a[k],b[k]));};
   const worker=new Worker('./src/forecast-worker.js?v=performance6');
   const result={seed,age,events:0,verified:0,skipped:0,wrong:[]};
   try{
    for(let i=0;i<75;i++){
     const initial=topology(S),reply=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('replay timed out')),10000);
      worker.onmessage=({data})=>{clearTimeout(timeout);resolve(data);};worker.onerror=e=>{clearTimeout(timeout);reject(Error(e.message));};worker.postMessage({state:S,steps:160});
     });
     if(reply.error)throw Error(reply.error);
     let tick=0;
     for(let k=1;k<=160;k++){sim.update(.025);if(topology(S)!==initial){tick=k;break;}}
     if(tick)result.events++;
     if(reply.skip){if(tick)result.skipped++;continue;}
     const expected=reply.state,actual=S;
     const fields=[...new Set([...Object.keys(actual),...Object.keys(expected)])].filter(k=>k!=='v1Yaw'&&k!=='v1Pitch'&&(Object.hasOwn(expected,k)!==Object.hasOwn(actual,k)||!same(expected[k],actual[k])));
     if(tick!==reply.ticks||fields.length||!same(reply.operational,S.land.filter(sim.operational).map(key))||!same(reply.fixtures,S.land.filter(sim.buildingFixtureOn).map(key)))result.wrong.push({tick,predicted:reply.ticks,fields});
     else result.verified++;
    }
   }finally{worker.terminate();}
   return result;
  },{seed,age});console.log('replay',JSON.stringify(row));assert.deepEqual(row.wrong,[]);verified+=row.verified;events+=row.events;skipped+=row.skipped;
 }
 assert.ok(verified>=20&&events===verified+skipped);await p.close();
 for(const mode of ['normal','design','no-offscreen','diverge','manual','reset','error']){
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(mode==='no-offscreen')await page.route('**/forecast-worker.js?*',async route=>{const response=await route.fetch();await route.fulfill({response,body:'self.OffscreenCanvas=undefined;\n'+await response.text()});});
  if(mode==='error')await page.route('**/forecast-worker.js?*',route=>route.fulfill({contentType:'application/javascript',body:"self.onmessage=()=>self.postMessage({error:'regression fixture'});"}));
  await page.goto(url);await page.waitForFunction(()=>afterbloomV1?.ready);
  const result=await page.evaluate(async mode=>{
   const a=afterbloomV1,s=a.sim;a.pause();a.reset(19);s.state.v1Auto=true;
   const n=s.state.land.length,designMode=mode==='design'||mode==='no-offscreen';let i=0;
   const targetReached=()=>designMode?s.state.land.some(c=>c.t>=0&&c.born===s.state.age):s.state.land.length>n;
   while(!targetReached()&&i<72000){s.update(.025);i++;}
   if(!targetReached())throw Error('no construction event');
   const target=i;a.reset(19);s.state.v1Auto=true;
   for(i=0;i<target-144;i++)s.update(.025);
   s.state.v1AutoZoom=.9;a.step(0);
   const startLand=s.state.land.length,startSerial=s.state.art.serial;
   const reached=()=>designMode?s.state.art.serial>startSerial&&s.state.land.some(c=>c.t>=0&&c.born>=previous):s.state.land.length>startLand;
   const oldYard=a.world.root.children.find(o=>o.name.startsWith('Yard /')),oldEpoch=s.state,previous=s.state.age;
   let event=null,mutated=false,premature=false,expected=null;
   const observe=await new Promise((resolve,reject)=>{
    const start=performance.now();
    function sample(){
     const w=a.world.performance,now=performance.now(),yard=a.world.root.children.find(o=>o.name.startsWith('Yard /'));
     if(s.state===oldEpoch&&!reached()&&w.forecastHits)premature=true;
     if(!mutated&&w.forecastStarted&&mode!=='normal'&&mode!=='design'&&mode!=='no-offscreen'&&mode!=='error'){
      mutated=true;
      if(mode==='diverge'){const c=s.state.land.find(c=>!c.site&&!c.pile);c.weeds+=.00001;}
      if(mode==='manual'){a.auto();s.state.v1Auto=false;}
      if(mode==='reset'){a.reset(777);s.state.v1Auto=false;}
     }
     if(s.state===oldEpoch&&reached()){
      if(event===null)event=now;
      if(!a.world.needsTopologyRefresh()){
       expected=structuredClone(s.state);
       a.pause();return resolve({mode,wait:now-event,mutated,premature,stats:w,land:s.state.land.length,seed:s.state.seed,gl:a.renderer.getContext().getError()});
      }
     }
     if((mode==='reset'||mode==='manual')&&mutated&&!w.forecasting&&!w.criticalPending&&now-start>2500){
      a.pause();return resolve({mode,mutated,premature,stats:w,land:s.state.land.length,seed:s.state.art.seed,gl:a.renderer.getContext().getError(),oldYard:yard===oldYard});
     }
     if(now-start>24000){a.pause();return reject(Error('topology event timeout'));}
     requestAnimationFrame(sample);
    }
    a.resume();requestAnimationFrame(sample);
   });
   if(mode==='normal'||mode==='design'){
    // Capture actual installed mesh bytes and compare to an independent
    // full compile of the real event snapshot. No predicted state is used.
    const {compileYard}=await import('./src/world.js?v=performance6');
    const {packTerrainSupport,unpackTerrainSupport,setTerrainCoarse}=await import('./src/terrain.js?v=performance4');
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
    const {prepareWeatherGuide}=await import('./src/weather.js?v=performance4');
    const pseudo={surfaceHeight:support.crawler,coastalSupport:(x,z)=>Math.max(lookup.has(Math.round(x/4)+','+Math.round(z/4))?support.crawler(x,z):-Infinity,support.apron(x,z)??-Infinity),root:{children:[{name:'Yard / compiler',children:fresh.batches.map(b=>({name:'Yard / compiler '+b.k,geometry:{attributes:{position:{array:b.p}}}}))}]}};
    const freshGuide=prepareWeatherGuide(THREE,expected.land,expected.art?.seed??expected.seed??0,false,true,pseudo,true),actualGuide=a.world.weatherGuide;
    observe.guideEqual=true;
    for(const [x,y] of [[freshGuide.height.data,actualGuide.height.data],[freshGuide.impacts.positions,actualGuide.impacts.positions],[freshGuide.impacts.sampleIds,actualGuide.impacts.sampleIds],[freshGuide.coast.shore.data,actualGuide.coast.shore.data],[freshGuide.coast.island.data,actualGuide.coast.island.data]])if(await hash(x)!==await hash(y))observe.guideEqual=false;
   }
   return observe;
  },mode);
  console.log('integration',JSON.stringify(result));assert.equal(result.gl,0);assert.equal(result.premature,false);assert.deepEqual(errors,[]);
  if(mode==='normal'||mode==='design'){assert.equal(result.stats.forecastHits,1);assert.equal(result.meshEqual,true);assert.equal(result.supportMismatches,0);assert.ok(result.overviewEqual&&result.fixturesEqual&&result.buildingsEqual&&result.guideEqual);}
  else if(mode==='no-offscreen'){assert.equal(result.stats.forecastHits,0);assert.equal(result.stats.forecastDisabled,false);assert.ok(result.stats.criticalSwaps);}
  else if(mode==='error'){assert.equal(result.stats.forecastDisabled,true);assert.equal(result.stats.forecastHits,0);assert.ok(result.stats.criticalSwaps);}
  else{assert.equal(result.mutated,true);assert.equal(result.stats.forecastHits,0);assert.ok(result.stats.forecastMissed>=1);if(mode==='diverge')assert.ok(result.stats.criticalSwaps&&result.land>40);else {assert.equal(result.stats.forecasting,false);if(mode==='manual')assert.equal(result.oldYard,true);if(mode==='reset'){assert.equal(result.seed,777);assert.equal(result.oldYard,false);}}}
  await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
