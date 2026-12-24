// Actual deployed world meshes: cable rings are centred on the simulated
// grip, support-constrained span and hook eye, while welding is job-driven.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
for(const [seed,size] of [[19,{width:1200,height:850}],[777,{width:390,height:844}]]){
 const p=await browser.newPage({viewport:size}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||'http://127.0.0.1:8160/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const haul=await p.evaluate(seed=>{
  const a=afterbloomV1,s=a.sim,w=a.world;a.reset(seed);
  for(let i=0;i<1600;i++)s.update(.025);
  const d=s.state.debris.find(d=>Number.isInteger(d.shoreX)&&s.isWalkable(s.deck(d.shoreX,d.shoreY))&&!d.claimed);
  if(!d)throw Error('No accessible debris');const b=s.player;b.x=d.shoreX;b.y=d.shoreY;a.act();
  let frames=0,maxCenterError=0,minRadius=Infinity,maxRadius=0,minFacing=Infinity,minClear=Infinity;
  for(let i=0;i<4800;i++){
   s.update(.025);if(!d.hooked||b.phase!=='work')continue;
   w.update(.025,s.state.age);const h=w.haulPhysics.find(h=>h.uid===d.uid);if(!h||h.cable.length!==24)continue;
   const mesh=w.root.getObjectByName('Braided recovery cable'),g=mesh.geometry,positions=g.attributes.position,normals=g.attributes.normal;
   if(g.drawRange.count!==24*8*6)throw Error('Bad tube draw range '+g.drawRange.count);
   const centers=[h.grip,...h.cable],p=mesh.position.clone(),q=p.clone(),v=p.clone(),n=p.clone();
   for(let j=0;j<centers.length;j++){
    const center=p.clone().set(...centers[j]);q.set(0,0,0);
    for(let k=0;k<8;k++){
     v.fromBufferAttribute(positions,j*8+k);q.add(v);const r=v.distanceTo(center);
     minRadius=Math.min(minRadius,r);maxRadius=Math.max(maxRadius,r);
     if(j>0&&j<centers.length-1)minClear=Math.min(minClear,v.y-w.coastalSupport(v.x,v.z));
    }
    maxCenterError=Math.max(maxCenterError,q.divideScalar(8).distanceTo(center));
   }
   const ind=g.index.array;
   for(let i=0;i<g.drawRange.count;i+=3){
    p.fromBufferAttribute(positions,ind[i]);q.fromBufferAttribute(positions,ind[i+1]);v.fromBufferAttribute(positions,ind[i+2]);
    q.sub(p);v.sub(p);q.cross(v);if(q.lengthSq()<1e-14)continue;
    minFacing=Math.min(minFacing,q.normalize().dot(n.fromBufferAttribute(normals,ind[i])));
   }
   frames++;if(h.progress>.7)break;
  }
  a.step(.025);
  return {frames,maxCenterError,minRadius,maxRadius,minFacing,minClear,gl:a.renderer.getContext().getError()};
 },seed);
 console.log({seed,size,haul});assert.ok(haul.frames>20);assert.ok(haul.maxCenterError<.00001);assert.ok(haul.minRadius>.010&&haul.maxRadius<.013);
 // At sharp terrain bends the radius can lie on a neighbouring tangent
 // plane, so require finite, mostly outward-facing real tube geometry.
 assert.ok(haul.minFacing>.45);assert.ok(haul.minClear>-.01);assert.equal(haul.gl,0);
 await p.evaluate(seed=>{const a=afterbloomV1;a.reset(seed);a.step(.025);a.sim.toggleAuto();},seed);
 const weld=await p.evaluate(()=>{
   const a=afterbloomV1,s=a.sim,w=a.world,seen=new Set();let frames=0,hot=0,far=0,near=Infinity,minTail=Infinity,sourceError=0,arcFrames=0,clear=false;
   for(let i=0;i<48000;i++){
    s.update(.025);
    if(!s.state.bots.some(b=>b.phase==='work'&&['build','repair','pave','powerline','pipeline','utilityRepair','fabricate','extend'].includes(b.job?.kind))) {
      if(frames>30){w.update(.025,s.state.age);clear=w.root.getObjectByName('Welding / ballistic incandescent metal').geometry.drawRange.count===0;break;}
      continue;
    }
    if(i%2)continue;w.update(.025,s.state.age);
    const m=w.root.getObjectByName('Welding / ballistic incandescent metal'),g=m.geometry,fx=w.weldingEffects;
    if(fx.length!==1)continue;
    const effect=fx[0],source=m.position.clone().set(...effect.source);
    const robot=w.root.children[0].children.find(q=>q.name==='bot'&&q.userData.unitId===effect.unit);if(!robot)throw Error('No active welder');
    const arm=robot.getObjectByName('Manipulator hinge'),grip=arm.localToWorld(source.clone().set(.265-.225,.347-.475,-.671+.076));
    sourceError=Math.max(sourceError,grip.distanceTo(source));seen.add(effect.kind);
    if(effect.arc)arcFrames++;
    if(effect.triangles===0)continue;
    if(g.drawRange.count!==effect.triangles*3)throw Error('Spark count not tied to actual welding');
    const v=source.clone(),pos=g.attributes.position,col=g.attributes.color;
    for(let j=0;j<g.drawRange.count;j++){
      v.fromBufferAttribute(pos,j);const distance=v.distanceTo(source);far=Math.max(far,distance);near=Math.min(near,distance);
      if(j%3===0)minTail=Math.min(minTail,col.getX(j));else hot=Math.max(hot,col.getX(j));
    }
    frames++;
   }
   return {frames,arcFrames,seen:[...seen],far,near,hot,minTail,sourceError,clear};
 });
 console.log({seed,weld});assert.ok(weld.frames>30&&weld.arcFrames>10);assert.ok(weld.seen.length);assert.ok(weld.far>.15&&weld.far<1.5);assert.ok(weld.near<.07);
 assert.ok(weld.hot>4&&weld.minTail<2&&weld.sourceError<1e-6&&weld.clear);
 assert.deepEqual(errors,[]);await p.close();
}
console.log('PASS physical mesh recovery cable and real short-lived welding trajectories');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
