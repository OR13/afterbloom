// Measure the actually rendered local chunks and prove their canonical
// source indices form a bijective partition of emitted triangles.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 for(const [seed,age,nearLimit,overviewLimit] of [[19,0,1600000,1870000],[25,600,1920000,2160000],[777,0,1650000,1950000]]){
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);await p.goto(process.argv[2]||'http://127.0.0.1:8183/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const res=await p.evaluate(({seed,age})=>{
  const a=afterbloomV1;a.reset(seed);a.sim.state.v1Auto=true;for(let i=0;i<age*40;i++)a.sim.update(.025);a.step(0);
  const yard=a.world.root.children.find(o=>o.name.startsWith('Yard /'));let bins=0,vertices=0,errors=0;
  for(const kind of new Set(yard.children.map(m=>m.userData.kind))){
   const meshes=yard.children.filter(m=>m.userData.kind===kind),count=meshes.reduce((n,m)=>n+m.geometry.attributes.position.count,0),seen=new Uint8Array(count);
   for(const m of meshes){const p=m.geometry.attributes.position,order=m.userData.source;
    if(!order){if(meshes.length!==1)errors++;continue;}bins++;vertices+=p.count;if(order.length!==p.count)errors++;
    const {center:c,radius:r}=m.geometry.boundingSphere;
    for(let i=0;i<order.length;i+=3){const n=order[i];if(n%3||order[i+1]!==n+1||order[i+2]!==n+2)errors++;
     for(let k=0;k<3;k++){const j=n+k;if(j>=count||seen[j]++)errors++;if(Math.hypot(p.getX(i+k)-c.x,p.getY(i+k)-c.y,p.getZ(i+k)-c.z)>r+1e-5)errors++;}}
   }
   if(meshes.some(m=>m.userData.source)&&seen.some(v=>v!==1))errors++;
  }
  const stats=[];const S=a.sim.state,c=S.land.find(c=>c.t===0),x=c.x*4,z=c.y*4,h=a.world.surfaceHeight(x,z),renderer=a.renderer;
  for(const view of ['near','overview']){
   if(view==='near'){a.camera.position.set(x+4.5,h+2.3,z+3);a.camera.lookAt(x,h+.8,z);}
   else{a.camera.position.set(x+36,h+46,z+38);a.camera.lookAt(x,h,z);}
   a.camera.updateMatrixWorld();renderer.info.autoReset=false;renderer.info.reset();a.atmosphere.render();stats.push({view,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles});
  }
  return {seed,age,bins,vertices,errors,stats,gl:renderer.getContext().getError()};
 },{seed,age});console.log(res);assert.ok(res.bins>30&&res.vertices>1000000&&res.errors===0);
 assert.ok(res.stats[0].triangles<nearLimit&&res.stats[1].triangles<overviewLimit);
 assert.equal(res.gl,0);assert.deepEqual(errors,[]);await p.close();
 }
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
