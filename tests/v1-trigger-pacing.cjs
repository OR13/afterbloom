// Actual animation cadence, exact seed-19 events, mobile viewport/DPR and
// Chrome CDP CPU throttling 4x. Synthetic pile churn is separate from natural
// prevalence; this is not a real handset or GPU-timer measurement.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
for(const url of process.argv.slice(2))for(const mode of ['clean','construction','churn','natural']){
 const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.waitForFunction(()=>afterbloomV1?.ready);
 const prep=await p.evaluate(mode=>{const a=afterbloomV1,s=a.sim;a.pause();a.reset(19);s.state.v1Auto=true;
 let i=0;if(mode==='construction'){const n=s.state.land.length;while(s.state.land.length===n&&i<72000){s.update(.025);i++;}if(s.state.land.length===n)throw Error('no growth');const event=i;a.reset(19);s.state.v1Auto=true;for(i=0;i<event-2;i++)s.update(.025);}
 else {const age=mode==='clean'?600:mode==='natural'?180:0;for(i=0;i<age*40;i++)s.update(.025);}
 s.state.v1AutoZoom=.9;a.step(0);return {age:s.state.age,land:s.state.land.length};},mode);
 const c=await p.context().newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate:4});
 const result=await p.evaluate(mode=>new Promise(resolve=>{
 const a=afterbloomV1,s=a.sim,r=a.renderer,phases=[],frameTimes=[],draws=[];let prev,first,frame=0,lastMutated=-1,mutations=0;let worldStamp=a.world.root.children.find(o=>o.name.startsWith('Yard /'));
 r.info.autoReset=false;
 const gl=r.getContext(),uploads=[];let uploadBytes=0,uploadCalls=0,uploadMs=0;
 for(const name of ['bufferData','bufferSubData']){const orig=gl[name].bind(gl);gl[name]=function(...args){
   const src=name==='bufferData'?args[1]:args[2],n=typeof src==='number'?src:src?.byteLength??0,t=performance.now();try{return orig(...args)}finally{uploadBytes+=n;uploadCalls++;uploadMs+=performance.now()-t;}
 };}
 function wrap(obj,name,key){const orig=obj[name];obj[name]=function(...args){const old=a.world.performance,land=s.state.land.length,pre=performance.now(),ws=worldStamp;try{
 if(mode==='churn'&&key==='world'&&old.pending&&old.workerDiscarded!==lastMutated&&mutations<3){let q=s.state.land.find(c=>c.pile?.more?.length>0)?.pile.more[0];if(q){q.uid=(q.uid??0)+1000000;lastMutated=old.workerDiscarded;mutations++;}}
 return orig.apply(this,args);
 }finally{let ms=performance.now()-pre;worldStamp=a.world.root.children.find(o=>o.name.startsWith('Yard /'));const after=a.world.performance,changed=ws!==worldStamp;
 if(ms>20||changed||after.workerDiscarded!==old.workerDiscarded||land!==s.state.land.length)phases.push({key,frame,age:s.state.age,ms:Math.round(ms*10)/10,changed,land:s.state.land.length,workerSwaps:after.workerSwaps,discarded:after.workerDiscarded});}}}
 wrap(a.world,'update','world');wrap(a.atmosphere,'update','weather');wrap(a.atmosphere,'render','render');wrap(s,'update','simulation');a.resume();
 function quant(v){let q=v.slice().sort((a,b)=>a-b);return {n:v.length,p95:q[Math.floor(.95*(q.length-1))],p99:q[Math.floor(.99*(q.length-1))],max:q.at(-1),over50:v.filter(x=>x>50).length}}
 function sample(t){if(first===undefined){first=prev=t;}else frameTimes.push(t-prev);if(t-prev>50)phases.push({key:'frameGap',frame,age:s.state.age,ms:t-prev});prev=t;frame++;uploads.push({frame,bytes:uploadBytes,calls:uploadCalls,ms:uploadMs,swap:a.world.performance.workerSwaps,warming:a.world.performance.uploadPending??false});uploadBytes=uploadCalls=uploadMs=0;draws.push(r.info.render.triangles);r.info.reset();if(t-first<(mode==='natural'?65000:25000))return requestAnimationFrame(sample);a.pause();resolve({age:s.state.age,land:s.state.land.length,mutations,worker:a.world.performance,frames:quant(frameTimes),triangles:quant(draws),upload:{peakBytes:Math.max(...uploads.map(u=>u.bytes)),peakMs:Math.max(...uploads.map(u=>u.ms)),totalBytes:uploads.reduce((n,u)=>n+u.bytes,0),largest:uploads.sort((a,b)=>b.bytes-a.bytes).slice(0,12)},phases:phases.slice(0,180),gl:r.getContext().getError()})}requestAnimationFrame(sample)
 }),mode);
 console.log(JSON.stringify({url,mode,prep,result,errors}));assert.equal(result.gl,0);assert.deepEqual(errors,[]);await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
