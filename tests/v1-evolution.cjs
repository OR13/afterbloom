// Same real colony grows beneath the controllable Three.js camera.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{const b=await chromium.launch({channel:"chrome"});try{
 const p=await b.newPage({viewport:{width:1200,height:850}});const errors=[];p.on("pageerror",e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);await p.goto(process.argv[2]||"http://127.0.0.1:8127/v1/");await p.waitForFunction(()=>afterbloomV1?.ready);
 const rows=await p.evaluate(()=>{
  const a=afterbloomV1,s=a.sim,results=[];
  for(const seed of [1,19,25,19]){
    a.reset(seed);s.state.v1Auto=true;const initial=s.state.land.length;let blocked=0,invalid=0,diagonal=0;
    for(let i=0;i<72000&&!s.state.ended;i++){
      const before=new Map(s.state.bots.map(b=>[b.unitId,[b.x,b.y]]));s.update(.025);
      for(const u of s.state.bots){const c=s.deck(Math.round(u.x),Math.round(u.y));if(c?.t>=0)blocked++;if(!Number.isFinite(u.x+u.y))invalid++;const prior=before.get(u.unitId);if(prior&&Math.abs(prior[0]-u.x)>1e-7&&Math.abs(prior[1]-u.y)>1e-7)diagonal++;}
    }
    results.push({seed,initial,age:Math.round(s.state.age),land:s.state.land.length,bots:s.state.bots.filter(b=>b.health>0).length,picked:s.state.picked,placed:s.state.placed,stock:s.state.stock.slice(),ended:s.state.endReason??null,blocked,invalid,diagonal});
  }
  return results;
 });console.log(JSON.stringify(rows,null,2));
 assert.deepEqual(rows[1],rows[3],"same seed replay is deterministic");
 assert.ok(rows.every(x=>x.stock.every(n=>n>=0)&&x.blocked===0&&x.invalid===0&&x.diagonal===0));
 assert.ok(rows.slice(0,3).every(x=>x.placed>3&&x.picked>0&&x.bots>0));
 assert.deepEqual(errors,[]);console.log("PASS seeded 3D-colony evolution and collision invariants");await p.close();
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
