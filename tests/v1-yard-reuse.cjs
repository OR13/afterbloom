// Actual two successive worker publications reuse unchanged GPU-resident
// local chunks. Canonical reconstruction is checked against sync replay.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||'http://127.0.0.1:8183/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const r=await p.evaluate(async()=>{
  const a=afterbloomV1,s=a.sim,wait=ms=>new Promise(r=>setTimeout(r,ms)),yard=()=>a.world.root.children.find(o=>o.name.startsWith('Yard /'));
  const sha=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength)))).map(v=>v.toString(16).padStart(2,'0')).join('');
  const canonical=async()=>{let out={};for(const k of new Set(yard().children.map(m=>m.userData.kind))){const m=a.world.materialMesh(k);out[k]=await Promise.all(['position','normal','color','uv'].map(v=>sha(m.geometry.attributes[v].array)));}return out;};
  function reset(){a.reset(19);s.state.v1Auto=true;a.step(0);}
  function advance(n){for(let i=0;i<n;i++)s.update(.025);}
  async function settle(){for(let i=0;i<220;i++){await wait(75);a.world.update(0,s.state.age,true);if(!a.world.performance.pending)return true;}return false;}
  reset();advance(280);a.world.update(0,s.state.age,true);if(!await settle())throw Error('first worker did not settle');a.atmosphere.update(0,s.state.age);a.atmosphere.render();
  const first=new Map(yard().children.map(m=>[m.userData.chunkId,m])),beforeBytes=a.world.performance.warmBytes;
  advance(340);a.world.update(0,s.state.age,true);if(!await settle())throw Error('second worker did not settle');a.atmosphere.update(0,s.state.age);a.atmosphere.render();
  const changedStats=a.world.performance,second=yard(),reused=second.children.filter(m=>first.get(m.userData.chunkId)===m);
  const sameHash=reused.every(m=>m.userData.chunkHash&&first.get(m.userData.chunkId).geometry===m.geometry),warmDelta=changedStats.warmBytes-beforeBytes;
  const hashes=await canonical(),sample=[];for(let x=-26;x<=26;x+=.81)for(let z=-26;z<=26;z+=.91)sample.push([a.world.surfaceHeight(x,z),a.world.coastalSupport(x,z)]);
  const oldGuide=a.atmosphere.guide,guideHash=await sha(oldGuide.height.data),impactHash=await sha(oldGuide.positions),overviewHash=await sha(a.world.overviewEnvelope);
  // Exact replay at the same simulation tick, through the synchronous path.
  reset();advance(620);a.world.update(0,s.state.age);a.atmosphere.update(0,s.state.age);a.atmosphere.render();
  const compare=await canonical(),syncSample=[];for(let x=-26;x<=26;x+=.81)for(let z=-26;z<=26;z+=.91)syncSample.push([a.world.surfaceHeight(x,z),a.world.coastalSupport(x,z)]);
  const syncGuide=a.atmosphere.guide;
  return {reused:reused.length,reported:changedStats.reusedMeshes,changed:changedStats.changedMeshes,totalChunks:second.children.length,sameHash,warmDelta,canonicalEqual:JSON.stringify(hashes)===JSON.stringify(compare),supportEqual:JSON.stringify(sample)===JSON.stringify(syncSample),weatherEqual:guideHash===await sha(syncGuide.height.data)&&impactHash===await sha(syncGuide.positions),overviewEqual:overviewHash===await sha(a.world.overviewEnvelope),gl:a.renderer.getContext().getError()};
 });
 console.log(r);assert.ok(r.reused>20&&r.reused===r.reported&&r.changed>0&&r.sameHash&&r.warmDelta<85000000&&r.canonicalEqual&&r.supportEqual&&r.weatherEqual&&r.overviewEqual);assert.equal(r.gl,0);assert.deepEqual(errors,[]);await p.close();
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
