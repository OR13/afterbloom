// Real refuge geometry and resident life cycle: no disappearing pets or
// synthetic resource actors. All animals still instantiate inside a shelter.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
 for(const [seed,width] of [[19,1200],[73,390],[777,1200]]){
 const p=await browser.newPage({viewport:{width,height:844},hasTouch:width<500,isMobile:width<500}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||'http://127.0.0.1:8196/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const report=await p.evaluate(seed=>{
  const a=afterbloomV1,s=a.sim;a.reset(seed);const S=s.state;S.v1Auto=true;
  const prior=new Map(),stages={},completed={rat:0,insect:0};let maxStep=0,bad=0,render=0,maxOccupancy=0,belowRoof=0;
  const at=(v,q)=>Math.hypot(v.x-q.x,v.y-q.y),distSegment=(p,a,b)=>{const vx=b.x-a.x,vy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*vx+(p.y-a.y)*vy)/(vx*vx+vy*vy)));return Math.hypot(p.x-a.x-t*vx,p.y-a.y-t*vy);};
  for(let i=0;i<6000;i++){
   s.update(.025);const counts=new Map();
   for(const w of S.wildlife){
    const old=prior.get(w.id);if(old){maxStep=Math.max(maxStep,at(w,old));if(old.phase==='depart'&&!w.denPhase)completed[w.kind]++;}
    prior.set(w.id,{x:w.x,y:w.y,phase:w.denPhase});
    if(!w.denPhase)continue;
    const d=S.wildlifeShelters.find(d=>d.id===w.shelterId);if(!d){bad++;continue;}
    counts.set(d.id,(counts.get(d.id)||0)+1);maxOccupancy=Math.max(maxOccupancy,counts.get(d.id));
    stages[w.kind+':'+w.denPhase]=(stages[w.kind+':'+w.denPhase]||0)+1;
    if(w.denPhase==='hidden'&&(at(w,d.inside)>.00001||Math.abs(w.z)>1e-5))bad++;
    if(['entry','inside','exit','depart'].includes(w.denPhase)&&Math.min(distSegment(w,d.node,d.entrance),distSegment(w,d.entrance,d.inside))>.001)bad++;
    if(w.denPhase!=='approach'&&Math.abs(w.x-d.buildingX)<.46&&Math.abs(w.y-d.buildingY)<.46)bad++;
   }
   if(i%200===0){a.world.update(0,S.age);let bodies=a.world.ecology.counts().rendered;
    for(const w of S.wildlife.filter(w=>!w.consumedAt&&w.denPhase)){const draw=bodies.find(q=>q.id===w.id);
      if(!draw||Math.abs(draw.x-w.x*4)>.00001||Math.abs(draw.z-w.y*4)>.00001)render++;
      if(draw&&w.denPhase==='hidden'){
       const d=S.wildlifeShelters.find(q=>q.id===w.shelterId),b=d&&s.deck(d.buildingX,d.buildingY);
       if(b&&!b.wrecked){const roof=a.world.surfaceHeight(draw.x,draw.z);if(roof-draw.y>.22)belowRoof++;else render++;}
      }}
   }
  }
  // Find a naturally resting rat; actual state and its geometry must
  // survive page reload, then the very same animal walks out.
  let resident=S.wildlife.find(w=>w.kind==='rat'&&w.denPhase==='hidden');
  for(let i=0;!resident&&i<3000;i++){s.update(.025);resident=S.wildlife.find(w=>w.kind==='rat'&&w.denPhase==='hidden');}
  if(!resident)throw Error('no resting rat');
  a.world.update(0,S.age);s.save();
  const den=S.wildlifeShelters.find(d=>d.id===resident.shelterId);
  return {seed,bad,render,maxOccupancy,maxStep,belowRoof,stages,completed,count:S.wildlifeShelters.length,resident:JSON.parse(JSON.stringify(resident)),den,age:S.age,ids:S.wildlife.map(w=>w.id)};
 },seed);
 assert.ok(report.count>0);assert.equal(report.bad,0);assert.equal(report.render,0);assert.ok(report.belowRoof>0,'hidden bodies below actual roof');assert.equal(report.maxOccupancy,1);assert.ok(report.maxStep<.08);
 for(const kind of ['rat','insect']){assert.ok(report.completed[kind]>0,kind+' enters, hides and departs naturally');for(const stage of ['approach','entry','inside','hidden','exit','depart'])assert.ok(report.stages[kind+':'+stage]>0,kind+' '+stage);}
 await p.reload();await p.waitForFunction(()=>afterbloomV1?.ready);
 const restored=await p.evaluate(id=>{const a=afterbloomV1,S=a.sim.state,w=S.wildlife.find(w=>w.id===id);return {w,den:S.wildlifeShelters.find(d=>d.id===w.shelterId),age:S.age,ids:S.wildlife.map(w=>w.id)};},report.resident.id);
 assert.deepEqual(restored,{w:report.resident,den:report.den,age:report.age,ids:report.ids});
 const occlusion=await p.evaluate(async id=>{const a=afterbloomV1,T=await import(new URL('vendor/three/three.module.min.js',location.href)),draw=a.world.ecology.counts().rendered.find(q=>q.id===id);
   a.scene.updateMatrixWorld(true);const ray=new T.Raycaster(new T.Vector3(draw.x,draw.y+2,draw.z),new T.Vector3(0,-1,0));
   const hits=ray.intersectObjects(a.world.root.children,true).filter(h=>h.object.isMesh);
   return {roof:hits[0]?.point.y,rayFrom:draw.y,animalHit:hits.some(h=>h.object.name==='Rat bodies'),first:hits[0]?.object.name};
 },report.resident.id);
 assert.ok(occlusion.roof-occlusion.rayFrom>.22&&occlusion.animalHit&&occlusion.first!=='Rat bodies','solid geometry hides real visible mesh from overhead '+JSON.stringify(occlusion));
 const exit=await p.evaluate(id=>{const a=afterbloomV1,S=a.sim.state,w=S.wildlife.find(w=>w.id===id);let left=false,dead=false,max=0,prior={x:w.x,y:w.y};
   for(let i=0;i<1800;i++){a.sim.update(.025);max=Math.max(max,Math.hypot(w.x-prior.x,w.y-prior.y));prior={x:w.x,y:w.y};if(w.state==='dead'){dead=true;break;}if(!w.denPhase){left=true;break;}}
   return {left,dead,max};},report.resident.id);
 assert.ok(exit.left&&!exit.dead&&exit.max<.08,'same animal leaves shelter continuously after reload');
 // Old v1 saves have no shelter fields. Migration only adds deterministic
 // places to hide; existing IDs and coordinates are preserved.
 const old=await p.evaluate(()=>{const a=afterbloomV1,S=a.sim.state;
  delete S.wildlifeShelters;for(const w of S.wildlife){for(const k of ['shelterId','denPhase','denPath','denUntil','denApproach','restAt','denRetry'])delete w[k];}
  a.sim.save();return S.wildlife.map(w=>[w.id,w.x,w.y]);});
 await p.reload();await p.waitForFunction(()=>afterbloomV1?.ready);
 const migrated=await p.evaluate(()=>({animals:afterbloomV1.sim.state.wildlife.map(w=>[w.id,w.x,w.y]),dens:afterbloomV1.sim.state.wildlifeShelters.length}));
 assert.deepEqual(migrated.animals,old);assert.ok(migrated.dens>0);
 assert.deepEqual(errors,[]);console.log('PASS refuge lifecycle',seed,width,{maxStep:report.maxStep,completed:report.completed,stages:report.stages,shelters:report.count,belowRoof:report.belowRoof,occlusion,restored:report.resident.id,exit});await p.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
