const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  for(const seed of [19,777]){
   const p=await browser.newPage({viewport:{width:1200,height:844}}),errors=[];
   p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{if(m.type()==="error"&&m.text().includes("Shader"))errors.push(m.text())});
   await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
   await p.goto(process.argv[2]||"http://127.0.0.1:8127/v1/");await p.waitForFunction(()=>afterbloomV1?.ready);
   const start=await p.evaluate(seed=>{
    const a=afterbloomV1;a.reset(seed);a.step(.025);
    const s=a.sim.state,r=a.world.ecology.counts();
    return {ids:s.wildlife.map(w=>w.id),stats:{rat:r.rat,bird:r.bird,insect:r.insect,nest:r.nest},rendered:r.rendered,perch:s.wildlife.filter(w=>w.state==="perch").length};
   },seed);
   assert.equal(start.stats.rat,5);assert.equal(start.stats.bird,4);assert.equal(start.stats.insect,9);
   assert.ok(start.stats.nest>0);assert.equal(start.rendered.length,18);assert.ok(start.perch>=1);
   assert.deepEqual(new Set(start.rendered.map(w=>w.id)),new Set(start.ids));
   // Every actual record, including surviving dead bodies, gets one body;
   // articulated feet/wings are instanced, never fake duplicated wildlife.
   if(process.env.AFTERBLOOM_ECOLOGY_CAPTURE&&seed===19){
    for(const kind of ["rat","bird","insect"]){
     await p.evaluate(kind=>{
      const a=afterbloomV1,c=a.world.ecology.counts().rendered.find(w=>w.kind===kind&&(kind!=="bird"||w.state==="perch"));
      const scale=kind==="insect"?.45:1.12,x=c.x+scale,z=c.z+scale,y=Math.max(c.y+.35*scale,a.world.surfaceHeight(x,z)+.15);
      a.camera.position.set(x,y,z);a.camera.lookAt(c.x,c.y+(kind==="rat"?.10:kind==="bird"?.17:.03),c.z);a.atmosphere.update(0,a.sim.state.age);a.atmosphere.render();
     },kind);
     await p.screenshot({path:process.env.AFTERBLOOM_ECOLOGY_CAPTURE+"-"+kind+".png"});
    }
   }
   const result=await p.evaluate(()=>{
    const a=afterbloomV1,s=a.sim.state;s.v1Auto=true;
    let previous=new Map(),maxStep=0,unlogged=0,renderErrors=0,samples=0,seen=new Set(s.wildlife.map(w=>w.id));
    for(let i=0;i<12000;i++){
     a.sim.update(.025);
     const now=new Map(s.wildlife.map(w=>[w.id,[w.x,w.y,w.z]]));
     for(const [id,xyz] of now){const old=previous.get(id);if(old){maxStep=Math.max(maxStep,Math.hypot(xyz[0]-old[0],xyz[1]-old[1]));}
      else if(previous.size&&!seen.has(id)&&!s.wildlifeEvents.some(e=>e.type==="birth"&&e.id===id))unlogged++;
      seen.add(id);}
     previous=now;
     if(i%400===0){
      a.world.update(0,s.age);
      const r=a.world.ecology.counts(),expected=s.wildlife.filter(w=>w.consumedAt===undefined);
      const ids=new Set(r.rendered.map(w=>w.id));if(ids.size!==expected.length||!expected.every(w=>ids.has(w.id)))renderErrors++;
      for(const w of r.rendered){const actual=s.wildlife.find(x=>x.id===w.id);if(!Number.isFinite(w.y)||Math.abs(actual.x*4-w.x)>1e-8||Math.abs(actual.y*4-w.z)>1e-8)renderErrors++;}
      const group=a.world.ecology.group,by=name=>group.getObjectByName(name).count;
      if(by("Rat bodies")!==r.rat||by("Rat legs")!==4*r.rat||by("Bird bodies")!==r.bird||by("Bird left wings")!==r.bird||by("Insect bodies")!==r.insect||by("Insect right wings")!==r.insect||by("Wildlife nests")!==r.nest)renderErrors++;
      samples++;
     }
    }
    a.step(.025);a.sim.save();
    return {maxStep,unlogged,renderErrors,samples,stats:s.wildlifeStats,ids:s.wildlife.map(w=>w.id),age:s.age,gl:a.renderer.getContext().getError()};
   });
   assert.ok(result.maxStep<.08,"persistent continuous positions");assert.equal(result.unlogged,0);assert.equal(result.renderErrors,0);assert.equal(result.gl,0);
   assert.ok(result.stats.births+result.stats.deaths+result.stats.predation>0,"real ecology changed");
   await p.reload();await p.waitForFunction(()=>afterbloomV1?.ready);
   const restored=await p.evaluate(()=>({ids:afterbloomV1.sim.state.wildlife.map(w=>w.id),age:afterbloomV1.sim.state.age,stats:afterbloomV1.sim.state.wildlifeStats}));
   assert.deepEqual(restored,{ids:result.ids,age:result.age,stats:result.stats});assert.deepEqual(errors,[]);
   console.log("PASS actual persistent ecology",seed,start.stats,result);await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
