// Verify live rendered geometry, seed repeatability, distinct playable sectors,
// surface-following robot and camera, and all 18 building roles in WebGL.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  const p=await browser.newPage({viewport:{width:1200,height:844}}),errors=[];
  p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{if(m.type()==="error"&&m.text().includes("Shader"))errors.push(m.text())});
  await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await p.goto(process.argv[2]||"http://127.0.0.1:8127/v1/");
  await p.waitForFunction(()=>window.afterbloomV1?.ready);
  const seeds=[];
  for(const seed of [19,17,777,256,19]){
   const result=await p.evaluate(seed=>{
    const a=afterbloomV1;a.reset(seed);a.step(.025);
    const b=a.sim.player,h=a.world.surfaceHeight(b.x*4,b.y*4),camera=a.camera.position.toArray(),fixed=a.world.root.children.find(g=>g.name.startsWith("Yard /"));
    let hash=2166136261,triangles=0,invalid=0;
    for(const m of fixed.children){
     const v=m.geometry.attributes.position.array,n=m.geometry.attributes.normal.array;
     for(let i=0;i<v.length;i+=9){
      const x=v[i+3]-v[i],y=v[i+4]-v[i+1],z=v[i+5]-v[i+2],X=v[i+6]-v[i],Y=v[i+7]-v[i+1],Z=v[i+8]-v[i+2];
      const dot=(y*Z-z*Y)*n[i]+(z*X-x*Z)*n[i+1]+(x*Y-y*X)*n[i+2];
      if(!Number.isFinite(dot)||dot<=0)invalid++;
      for(let j=0;j<9;j++)hash=Math.imul(hash^Math.round(v[i+j]*10000),16777619);
      triangles++;
     }
    }
    a.view();a.step(.025);
    const bot=a.world.root.children[0].children.find(x=>x.name==="bot"),heights=a.sim.state.land.map(c=>a.world.surfaceHeight(c.x*4,c.y*4)),relief=Math.max(...heights)-Math.min(...heights);
    return {seed,hash:hash>>>0,triangles,invalid,botVariant:bot.userData.prefab,relief,ground:h,camError:Math.abs(camera[1]-h-1.03),botError:Math.abs(bot.position.y-h+.031),gl:a.renderer.getContext().getError()};
   },seed);
   assert.equal(result.invalid,0);assert.equal(result.gl,0);assert.ok(result.camError<.04&&result.botError<.03);assert.ok(result.triangles>30000);assert.ok(result.relief>1.5,"metre-scale terrain relief");seeds.push(result);
  }
  assert.equal(new Set(seeds.slice(0,4).map(x=>x.hash)).size,4);
  assert.equal(new Set(seeds.slice(0,4).map(x=>x.botVariant)).size,4);
  assert.deepEqual(seeds[0],seeds[4]);
  console.log("PASS actual seeded geometry, actor variants, ground-following, finite normals",seeds);
  const roles=await p.evaluate(()=>{
   const a=afterbloomV1;a.reset(19);a.step(.025);
   const c=a.sim.state.land.find(c=>c.t<0&&!c.site&&!c.pile);
   const out=[];
   for(let i=0;i<18;i++){
    c.t=i;c.look={seed:100+i};a.world.update(0,3+i*1.5);
    const h=a.world.surfaceHeight(c.x*4,c.y*4);a.camera.position.set(c.x*4+4.75,h+2.35,c.y*4+5.45);a.camera.lookAt(c.x*4,h+1.88,c.y*4);
    a.atmosphere.render();const fixed=a.world.root.children.find(g=>g.name.startsWith("Yard /"));
    out.push({i,tri:fixed.children.reduce((s,o)=>s+o.geometry.attributes.position.count/3,0),rotor:a.world.root.children[0].children.filter(g=>g.name==="rotor").length,gl:a.renderer.getContext().getError()});
   }
   return out;
  });
  assert.equal(roles.length,18);assert.ok(roles.every(r=>r.tri>30000&&r.gl===0));assert.ok(roles[14].rotor>=1);assert.equal(roles[15].rotor,roles[13].rotor);
  assert.deepEqual(errors,[]);console.log("PASS 18 roles rendered through actual entrypoint");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
