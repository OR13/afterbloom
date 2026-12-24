// Manual ACT uses exactly the colony's normal claim/work/recovery path.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{const b=await chromium.launch({channel:"chrome"});try{
 const p=await b.newPage({viewport:{width:1200,height:850}}),errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||"http://127.0.0.1:8127/v1/");await p.waitForFunction(()=>afterbloomV1?.ready);
 const r=await p.evaluate(()=>{
  const a=afterbloomV1,s=a.sim;a.reset(19);
  for(let i=0;i<1600;i++)s.update(.025);
  const d=s.state.debris.find(d=>d.shoreX!==undefined&&s.isWalkable(s.deck(d.shoreX,d.shoreY))&&!d.claimed);
  if(!d)throw Error("No reachable landed salvage");
  const u=d.uid,b=s.player;b.x=d.shoreX;b.y=d.shoreY;
  const before=s.state.picked;a.act();let kinds=new Set(),sawHook=false,sawReturn=false;
  for(let i=0;i<5000;i++){
   s.update(.025);if(b.job)kinds.add(b.job.kind);if(d.hooked)sawHook=true;if(b.phase==="return")sawReturn=true;
   if(sawHook&&sawReturn&&!s.state.debris.some(x=>x.uid===u)&&!b.job)break;
  }
  const collected=!s.state.debris.some(x=>x.uid===u);
  const beforeAge=s.state.age, beforePos=[b.x,b.y];
  s.toggleAuto();for(let i=0;i<1200;i++)s.update(.025);
  return {collected,sawHook,sawReturn,kinds:[...kinds],before,beforeAge,afterAge:s.state.age,
    auto:s.state.v1Auto,job:b.job?.kind,beforePos,afterPos:[b.x,b.y],picked:s.state.picked,placed:s.state.placed,stock:s.state.stock,blocked:s.state.blocked};
 });console.log(r);assert.ok(r.collected&&r.sawHook&&r.sawReturn,"actual salvage claimed, hooked, returned, removed once");
 assert.ok(r.auto&&r.afterAge>r.beforeAge&&r.stock.every(n=>n>=0),"autonomous work resumed");
 assert.deepEqual(errors,[]);await p.close();console.log("PASS real manual winch work and autonomous continuation");
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
