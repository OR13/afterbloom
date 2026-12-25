// Dedicated worker generates exact art and ground support from immutable seed/state.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
for(const width of [390,1200]){
 const p=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,deviceScaleFactor:width<500?2:1});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||'http://127.0.0.1:8179/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const rows=await p.evaluate(async()=>{
  const a=afterbloomV1,{unpackTerrainSupport}=await import('./src/terrain.js?v=performance8'),{compileYard}=await import('./src/world.js?v=performance8'),out=[];
  const hex=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength)))).map(v=>v.toString(16).padStart(2,'0')).join('');
  for(const [seed,age] of [[19,0],[777,0],[25,600]]){
   a.reset(seed);const sim=a.sim,S=sim.state;S.v1Auto=true;for(let i=0;i<age*40;i++)sim.update(.025);a.step(0);
   const key=c=>c.x+','+c.y,snapshot=structuredClone(S),operational=S.land.filter(c=>sim.operational?.(c)??true).map(key),fixtures=S.land.filter(c=>sim.buildingFixtureOn?.(c)).map(key),worker=new Worker('./src/yard-worker.js?v=performance8',{type:'module'});
   const reply=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('worker timeout')),25000);worker.onmessage=({data})=>{clearTimeout(timer);resolve(data)};worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};worker.postMessage({epoch:7,state:snapshot,coarse:matchMedia('(pointer: coarse)').matches,operational,fixtures,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,fullCoast:true,canonical:true});});worker.terminate();
   if(reply.error)throw Error(reply.error);
   const art=reply.artifact,guide=a.atmosphere.guide,yard=a.world.root.children.find(o=>o.name.startsWith('Yard /')),actual=art.batches.map(m=>a.world.materialMesh(m.k));
   const meshHashes=[],workerHashes=[];
   for(const m of actual){const g=m.geometry,k=m.name.split(' ').at(-1);meshHashes.push([k,...await Promise.all(['position','normal','color','uv'].map(n=>hex(g.attributes[n].array)))]);}
   for(const m of art.batches)workerHashes.push([m.k,...await Promise.all([m.p,m.n,m.c,m.uv].map(hex))]);
   const support=unpackTerrainSupport(art.support,new Map(snapshot.land.map(c=>[key(c),c])));
   let mismatches=0,points=0;for(let x=-30;x<=30;x+=.57)for(let z=-30;z<=30;z+=.63){
    if(support.crawler(x,z)!==a.world.surfaceHeight(x,z))mismatches++;
    const nominal=snapshot.land.some(c=>Math.round(x/4)===c.x&&Math.round(z/4)===c.y)?support.crawler(x,z):-Infinity;
    if(Math.max(nominal,support.apron(x,z)??-Infinity)!==a.world.coastalSupport(x,z))mismatches++;
    points++;
   }
   const overviewEqual=await hex(art.overview)===await hex(a.world.overviewEnvelope);
   const weatherEqual=await hex(art.guide.height.data)===await hex(guide.height.data)&&await hex(art.guide.impacts.positions)===await hex(guide.positions)&&await hex(art.guide.impacts.sampleIds)===await hex(guide.sampleIds);
   // The initial full shore is built from the same support; for later
   // visual-only changes the renderer intentionally keeps its prior shore.
   const coastEqual=Array.from(art.guide.coast.box).every((v,i)=>v===guide.box[i])&& (age!==0||(await hex(art.guide.coast.shore.data)===await hex(guide.shore.data)&&await hex(art.guide.coast.island.data)===await hex(guide.island.data)));
   out.push({seed,age,weatherEqual,coastEqual,overviewEqual,epoch:reply.epoch,compileMs:reply.compileMs,meshEqual:JSON.stringify(meshHashes)===JSON.stringify(workerHashes),fixturesEqual:JSON.stringify(art.fixtures.map(f=>[key(f.c),f.pos,f.aim,f.color]))===JSON.stringify(a.world.fixtures.map(f=>[key(f.c),f.pos,f.aim,f.color])),buildingEqual:JSON.stringify(art.buildingMeta)===JSON.stringify(a.world.lifecycle.buildings),points,mismatches,gl:a.renderer.getContext().getError()});
  }
  return out;
 });console.log(width,rows);assert.ok(rows.every(r=>r.epoch===7&&r.meshEqual&&r.weatherEqual&&r.coastEqual&&r.overviewEqual&&r.fixturesEqual&&r.buildingEqual&&r.mismatches===0&&r.gl===0));assert.deepEqual(errors,[]);await p.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
