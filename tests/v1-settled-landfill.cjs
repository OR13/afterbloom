const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
 for(const [seed,width] of [[19,1200],[25,390],[777,1200],[101,320]]){
  const p=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await p.goto(process.argv[2]||'http://127.0.0.1:8167/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
  const row=await p.evaluate(async seed=>{
   const a=afterbloomV1;a.reset(seed);a.step(.025);
   const s=a.sim.state,cells=new Map(s.land.map(c=>[c.x+','+c.y,c])),art=s.art?.seed??0,
    {terrainTile,createLandfillSeating}=await import(new URL('src/terrain.js?v=performance1',location.href)),
    seat=createLandfillSeating(cells,art),before=JSON.stringify(s),count={};
   const noOp={tri(){},poly(){},rod(){}};
   for(const c of s.land)terrainTile(noOp,c,cells,art,{state:s,seating:seat,trash(){},weeds(){}});
   const expected=new Map(),key=pts=>pts.flat().map(Math.fround).join(',');
   const B={tri(k,a,b,c){const dx=b.map((v,i)=>v-a[i]),dy=c.map((v,i)=>v-a[i]),l=Math.hypot(dx[1]*dy[2]-dx[2]*dy[1],dx[2]*dy[0]-dx[0]*dy[2],dx[0]*dy[1]-dx[1]*dy[0]);if(l<=1e-12)return;
     if(!expected.has(k))expected.set(k,new Set());expected.get(k).add(key([a,b,c]));},
    poly(k,pts){for(let i=1;i<pts.length-1;i++)B.tri(k,pts[0],pts[i],pts[i+1]);},rod(){}};
   const contacts=seat.flush(B),maxGap=Math.max(...contacts.map(q=>q.minGap)),buried=contacts.filter(q=>q.maxGap<-.035).length;
   for(const q of contacts)count[q.type]=(count[q.type]||0)+1;
   const yard=a.world.root.children.find(g=>g.name.startsWith('Yard /'));let found=0,wanted=0;
   for(const [kind,keys] of expected){wanted+=keys.size;const mesh=yard.children.find(q=>q.name.endsWith(' '+kind)),v=mesh.geometry.attributes.position;
    for(let i=0;i<v.count;i+=3){const k=key([0,1,2].map(j=>[v.getX(i+j),v.getY(i+j),v.getZ(i+j)]));if(keys.delete(k))found++;}
   }
   return {seed,contacts:contacts.length,maxGap,buried,count,found,wanted,unchanged:JSON.stringify(s)===before,gl:a.renderer.getContext().getError()};
  },seed);console.log(row);
  assert.ok(row.contacts>100&&row.maxGap<=1e-8&&row.buried===0&&row.count[1]>0&&row.count[2]>0&&row.count[16]>0&&row.count[17]>0);
  assert.ok(row.found===row.wanted&&row.unchanged&&row.gl===0);assert.deepEqual(errors,[]);await p.close();
 }
 console.log('PASS actual rendered terrain has all cross-cell settled rigid meshes; same state and stock');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
