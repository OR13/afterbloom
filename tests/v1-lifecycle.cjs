// Real manual traffic, condition-driven render stages, finite wreck/recovery,
// actual fabrication and replacement. Controlled worn fixtures are labeled.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{const browser=await chromium.launch({channel:"chrome"});try{
 const p=await browser.newPage({viewport:{width:1200,height:844}}),errors=[];
 p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{if(m.type()==="error"&&m.text().includes("Shader"))errors.push(m.text())});
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);await p.goto(process.argv[2]||"http://127.0.0.1:8127/v1/");await p.waitForFunction(()=>afterbloomV1?.ready);
 const paths=await p.evaluate(()=>{
  const a=afterbloomV1;a.reset(19);a.step(.025);const b=a.sim.player,s=a.sim,dirs=[[1,0],[0,1],[-1,0],[0,-1]];
  const c=s.deck(b.x,b.y),index=dirs.findIndex(([x,y])=>s.isWalkable(s.deck(b.x+x,b.y+y))),[dx,dy]=dirs[index],n=s.deck(c.x+dx,c.y+dy);
  function drive(to){let dist;for(let i=0;i<500;i++){const dx=to.x-b.x,dy=to.y-b.y;dist=Math.hypot(dx,dy);if(dist<.025)break;a.look(Math.atan2(-dx,-dy),0);a.drive(0,-1);s.update(.025);}a.drive(0,0);return dist;}
  const before=c.trail?.[index]||0;
  let max=0;for(let i=0;i<4;i++){max=Math.max(max,drive(n),drive(c));}
  a.step(.025);return {before,after:c.trail[index],reciprocal:n.trail[(index+2)%4],max,land:s.state.land.length,gl:a.renderer.getContext().getError()};
 });
 assert.ok(paths.after>paths.before+.7&&Math.abs(paths.after-paths.reciprocal)<1e-9&&paths.max<.05);assert.equal(paths.gl,0);console.log("PASS repeated actual manual traffic",paths);
 // Controlled wear fixtures: stage changes trigger real mesh replacement without a position jump.
 const wear=await p.evaluate(()=>{
  const a=afterbloomV1;a.reset(19);a.view();a.step(.025);const b=a.sim.player,c=a.sim.state.land.find(c=>c.t===0);
  const results=[];
  for(const h of [1,.65,.40,.19]){
   b.health=h;c.health=h;a.sim.state.age+=1;a.step(.025);
   const life=a.world.lifecycle,unit=life.units.find(u=>u.id===b.unitId),building=life.buildings.find(k=>k.x===c.x&&k.y===c.y);
   const mesh=a.world.root.children[0].children.find(g=>g.userData.unitId===b.unitId);
   let hash=2166136261;mesh.traverse(g=>{if(!g.geometry)return;for(const v of g.geometry.attributes.position.array)hash=Math.imul(hash^Math.round(v*1e5),16777619);for(const v of g.geometry.attributes.color.array)hash=Math.imul(hash^Math.round(v*1e5),16777619);});
   results.push({h,stage:unit.stage,variant:unit.variant,building:building.stage,speed:speed(b),hash:hash>>>0,x:b.x,y:b.y});
  }
  // Real building health expiry creates a one-time wreck bundle, and its
  // ledger flag is intentionally retained when the actual repair completes.
  c.health=.000001;a.step(.025);a.sim.state.age+=1;a.step(.025);
  const wreck={health:c.health,flag:c.wrecked,rendered:a.world.lifecycle.buildings.some(k=>k.x===c.x&&k.y===c.y),scrap:a.sim.state.scrap.filter(q=>q.source==="building"&&q.sourceX===c.x&&q.sourceY===c.y).length};
  // Controlled stock permit the normal maintenance job, not an artificial
  // command to the renderer. Simulate the same work paid by an actual unit.
  a.sim.state.stock[0]=10;a.sim.state.stock[1]=10;c.fire=0;b.health=1;
  const free=[[1,0],[0,1],[-1,0],[0,-1]].map(([x,y])=>a.sim.deck(c.x+x,c.y+y)).find(a.sim.isWalkable);
  b.x=free.x;b.y=free.y;b.job=null;b.path=[];const paid=maintain(b);
  for(let i=0;i<2200&&c.health<.99;i++)a.sim.update(.025);
  a.step(.025);a.world.update(0,a.sim.state.age+1);
  const repaired={paid,h:c.health,flag:c.wrecked,rendered:a.world.lifecycle.buildings.some(k=>k.x===c.x&&k.y===c.y),stock:a.sim.state.stock};
  return {results,wreck,repaired,gl:a.renderer.getContext().getError()};
 });
 assert.deepEqual(wear.results.map(x=>x.stage),[0,1,2,3]);assert.deepEqual(wear.results.map(x=>x.building),[0,1,2,3]);
 assert.equal(new Set(wear.results.map(x=>x.hash)).size,4);assert.ok(wear.results.every((x,i)=>i===0||x.speed<wear.results[i-1].speed));assert.ok(wear.results.every(x=>x.x===wear.results[0].x&&x.y===wear.results[0].y));
 assert.equal(wear.wreck.health,0);assert.ok(wear.wreck.flag&&!wear.wreck.rendered&&wear.wreck.scrap===1);assert.ok(wear.repaired.paid&&wear.repaired.h>.95&&wear.repaired.flag&&wear.repaired.rendered);assert.equal(wear.gl,0);
 console.log("PASS wear variation, slower damaged chassis, actual collapse and repair",wear);
 assert.deepEqual(errors,[]);await p.close();
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1})
