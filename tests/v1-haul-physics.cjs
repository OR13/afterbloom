const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
 for(const [seed,size] of [[19,{width:1200,height:850}],[73,{width:390,height:844}],[101,{width:1200,height:850}],[25,{width:1200,height:850}],[777,{width:390,height:844}],[17,{width:1200,height:850}],[256,{width:390,height:844}]]){
 const p=await browser.newPage({viewport:size}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 const url=process.argv[2]||'http://localhost:8194/v1/';
 await p.goto(url);await p.waitForFunction(()=>afterbloomV1?.ready);
 const result=await p.evaluate(seed=>{
 const a=afterbloomV1,s=a.sim,w=a.world;a.reset(seed);
 // Real autonomous debris spawn/wash, then manual approach to a reachable face.
 for(let i=0;i<1600;i++)s.update(.025);
 const d=s.state.debris.find(d=>Number.isInteger(d.shoreX)&&s.isWalkable(s.deck(d.shoreX,d.shoreY))&&!d.claimed);
 if(!d)throw Error('No accessible debris '+seed);
 const b=s.player;b.x=d.shoreX;b.y=d.shoreY;a.act();let list=[],transfer=null;
 for(let i=0;i<4800;i++){s.update(.025);
  if(d.hooked&&b.phase==='work'){w.update(.025,s.state.age);const h=w.haulPhysics.find(h=>h.uid===d.uid);if(h){
   // Solid-ground points along actual rope stay outside the terrain.
   h.ropeClear=h.cable.slice(0,-1).every(([x,y,z])=>y>=w.coastalSupport(x,z)-.015);
   h.meshClear=Infinity;
   if(list.length%10===0&&h.pull>.25){const m=w.root.children[0].children.find(q=>q.name==='cargo'&&q.position.distanceToSquared({x:h.cargo[0],y:h.cargo[1],z:h.cargo[2]})<1e-5);
   if(m){const v=m.position.clone();m.traverse(o=>{const a=o.geometry?.attributes.position;if(!a)return;
      for(let j=0;j<a.count;j+=7){v.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld);if(Number.isFinite(w.coastalSupport(v.x,v.z)))h.meshClear=Math.min(h.meshClear,v.y-w.coastalSupport(v.x,v.z));}
   });}}
   const sh=w.coastalSupport(h.cargo[0],h.cargo[2]);h.cargoSupport=Number.isFinite(sh)?sh:null;
   list.push(h);
  }}
  if(b.phase==='return'&&b.load?.uid===d.uid){w.update(.025,s.state.age);const root=w.root;
   let g;root.traverse(q=>{if(q.name==='cargo'&&q.visible&&q.position.distanceTo({x:b.x*4,y:q.position.y,z:b.y*4})<1.5)g=q;});
   transfer={position:g?.position.toArray(),load:b.load,active:w.haulPhysics.length};break;}
 }
 return {seed,uid:d.uid,list,transfer,sourceGone:!s.state.debris.some(q=>q.uid===d.uid)};
 },seed);
 const {list,transfer}=result;assert.ok(list.length>20,JSON.stringify(result).slice(0,200));
 const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 const cast=list.filter(h=>h.progress<h.castEnd),latched=list.filter(h=>h.progress>=h.castEnd);
 assert.ok(cast.length>3&&latched.length>15,'cast and pull both take time');
 assert.ok(cast.every(h=>Math.hypot(h.cargo[0]-cast[0].cargo[0],h.cargo[2]-cast[0].cargo[2])<1e-6),'load horizontal position fixed during cast');
 assert.ok(list.every(h=>h.ropeClear),'cable clear of solid ground');
 const meshClear=Math.min(...list.map(h=>h.meshClear??Infinity));assert.ok(Number.isFinite(meshClear)&&meshClear>-.015,'sampled physical cargo vertices clear terrain '+meshClear);
 assert.ok(list.every(h=>h.cargoSupport===null||h.cargo[1]>=h.cargoSupport-.03),'cargo support stays above ground');
 assert.ok(latched.every(h=>dist(h.anchor,h.hook)<1e-5),'metal hook remains attached to actual mesh');
 let maxJump=0;for(let i=1;i<list.length;i++)maxJump=Math.max(maxJump,dist(list[i].cargo,list[i-1].cargo));
 assert.ok(maxJump<.18,'cargo displacement bounded per 25ms '+maxJump);
 assert.ok(result.sourceGone&&transfer?.load.uid===result.uid&&transfer.active===0,'actual cargo transferred, hook removed');
 assert.ok(transfer.position&&dist(transfer.position,list.at(-1).cargo)<.15,'no load teleport at pickup '+JSON.stringify(transfer));
 assert.deepEqual(errors,[]);
 console.log({seed,size,frames:list.length,cast:cast.length,maxJump,meshClear,first:list[0].cargo,last:list.at(-1).cargo,transfer});
 // Restart with a second real recovery, save halfway, then reload.
 const before=await p.evaluate(seed=>{
   const a=afterbloomV1,s=a.sim,w=a.world;a.reset(seed);
   for(let i=0;i<1600;i++)s.update(.025);
   const d=s.state.debris.find(d=>Number.isInteger(d.shoreX)&&s.isWalkable(s.deck(d.shoreX,d.shoreY))&&!d.claimed);
   const b=s.player;b.x=d.shoreX;b.y=d.shoreY;a.act();
   for(let i=0;i<4800;i++){s.update(.025);if(d.hooked&&b.phase==='work'&&b.time>.4){w.update(.025,s.state.age);const h=w.haulPhysics.find(h=>h.uid===d.uid);if(h){s.save();return h;}}}
 },seed);
 assert.ok(before,'saved mid-haul');
 await p.reload();await p.waitForFunction(()=>afterbloomV1?.ready);
 const after=await p.evaluate(()=>afterbloomV1.world.haulPhysics[0]);
 assert.ok(after&&after.uid===before.uid&&dist(after.cargo,before.cargo)<.005&&dist(after.hook,before.hook)<.005,'reload exact active hook');
 assert.equal(await p.evaluate(()=>{const a=afterbloomV1;a.reset(23);a.step(.025);return a.world.haulPhysics.length}),0,'reset clears rope');
 await p.close();
 }
 console.log('PASS actual physical haul across seven seeds and mobile viewport');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
