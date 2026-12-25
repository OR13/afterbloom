// Actual construction through the live rAF loop must not block rendering,
// let simulation outrun the visible/support epoch, or publish mixed weather.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 for(const lowMemory of [false,true]){
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));if(lowMemory)await p.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{get:()=>2}));await p.goto(process.argv[2]||'http://127.0.0.1:8181/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const res=await p.evaluate(async()=>{
  const a=afterbloomV1,s=a.sim;a.pause();a.reset(19);s.state.v1Auto=true;
  const n=s.state.land.length;let i=0;while(s.state.land.length===n&&i<72000){s.update(.025);i++;}if(s.state.land.length===n)throw Error('no construction');const target=i;
  a.reset(19);s.state.v1Auto=true;for(i=0;i<target-2;i++)s.update(.025);a.step(0);
  const yard=()=>a.world.root.children.find(o=>o.name.startsWith('Yard /')),original=yard(),oldGuide=a.atmosphere.guide;
  const originalUpdate=s.update;let duringBarrier=0; s.update=function(...args){if(a.world.performance.criticalPending)duringBarrier++;return originalUpdate.apply(this,args);};
  const report=await new Promise((resolve,reject)=>{
   let barrierAge=null,frames=0,oldYard=true,oldCoast=true,ageStable=true,first;
   a.resume();function watch(t){if(first===undefined)first=t;const stats=a.world.performance;
    if(stats.criticalPending){frames++;if(barrierAge===null)barrierAge=s.state.age;else if(s.state.age!==barrierAge)ageStable=false;oldYard&&=yard()===original;oldCoast&&=a.atmosphere.guide.shore.data===oldGuide.shore.data&&a.atmosphere.guide.height.data===oldGuide.height.data;}
    if(stats.criticalSwaps>0){a.pause();return resolve({frames,ageStable,oldYard,oldCoast,stats,land:s.state.land.length,changed:yard()!==original});}
    if(t-first>30000)return reject(Error('critical construction never swapped'));requestAnimationFrame(watch);
   }requestAnimationFrame(watch);
  });
  const guide=a.world.weatherGuide,live=a.atmosphere.guide,equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  return {...report,duringBarrier,weatherEqual:!!guide?.coast&&equal(guide.coast.shore.data,live.shore.data)&&equal(guide.coast.island.data,live.island.data)&&equal(guide.height.data,live.height.data)&&equal(guide.impacts.positions,live.positions)&&equal(guide.impacts.sampleIds,live.sampleIds),gl:a.renderer.getContext().getError()};
 });
 console.log({lowMemory,...res});assert.ok(res.frames>10&&res.ageStable&&res.oldYard&&res.oldCoast&&res.changed&&res.land>40&&res.weatherEqual);assert.equal(res.duringBarrier,0);if(lowMemory)assert.equal(res.stats.warmFrames,0);else assert.ok(res.stats.warmFrames>0);assert.equal(res.gl,0);assert.deepEqual(errors,[]);await p.close();
 }
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
