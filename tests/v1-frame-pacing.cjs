// Compare actual frame cadence on identical seeded games. CDP CPU throttling
// and mobile viewport/DPR are host approximations, not a handset GPU benchmark.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
for(const url of process.argv.slice(2))for(const [width,height,scale,rate,age] of [[390,844,2,1,0],[390,844,2,4,0],[390,844,2,4,600],[1200,850,1,1,600]]){
 const p=await b.newPage({viewport:{width,height},deviceScaleFactor:scale,isMobile:width<500,hasTouch:width<500});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.waitForFunction(()=>afterbloomV1?.ready);
 await p.evaluate(({age})=>{let a=afterbloomV1;a.pause();a.reset(19);a.sim.state.v1Auto=true;for(let i=0;i<age*40;i++)a.sim.update(.025);a.sim.state.v1AutoZoom=.9;a.step(0);},{age});
 const c=await p.context().newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate});
 const result=await p.evaluate(()=>new Promise(resolve=>{
 const a=afterbloomV1,s=a.sim,r=a.renderer,groups={},events=[],stats=[],intervals=[];let first,prev,frame=0;
 r.info.autoReset=false;
 const sum=(key,value)=>{(groups[key]??=[]).push(value)};
 function wrap(obj,name,key,change){const orig=obj[name];obj[name]=function(...args){const before=performance.now();let old=change?.();try{return orig.apply(this,args)}finally{const dt=performance.now()-before;sum(key,dt);if(dt>20)events.push({frame,key,dt:Math.round(dt),changed:change?old!==change():null,age:s.state.age});}}}
 wrap(a.world,'update','world',()=>a.world.root.children.find(o=>o.name.startsWith('Yard /')));
 wrap(a.atmosphere,'update','weather',()=>a.atmosphere.diagnostics.heightBuilds);
 wrap(a.atmosphere,'render','render');wrap(s,'update','simulation');a.resume();
 function metrics(xs){let sorted=xs.slice().sort((a,b)=>a-b);let q=(x)=>+sorted[Math.floor(x*(sorted.length-1))].toFixed(2);return{n:xs.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),over50:xs.filter(x=>x>50).length};}
 function sample(t){if(first===undefined){first=prev=t;}else intervals.push(t-prev);prev=t;frame++;
 stats.push({calls:r.info.render.calls,triangles:r.info.render.triangles,geom:r.info.memory.geometries,textures:r.info.memory.textures});r.info.reset();
 if(t-first<20000)return requestAnimationFrame(sample);a.pause();resolve({age:s.state.age,worker:a.world.performance??null,land:s.state.land.length,bots:s.state.bots.length,dpr:r.getPixelRatio(),drawCalls:metrics(stats.map(x=>x.calls)),triangles:metrics(stats.map(x=>x.triangles)),geometry:[stats[0].geom,stats.at(-1).geom],textures:[stats[0].textures,stats.at(-1).textures],frames:metrics(intervals),cpu:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,metrics(v)])),slow:events.slice(0,60),gl:r.getContext().getError()});}
 requestAnimationFrame(sample);
 }));console.log(JSON.stringify({url,width,scale,rate,age,result,errors}));assert.equal(result.gl,0);assert.deepEqual(errors,[]);await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
