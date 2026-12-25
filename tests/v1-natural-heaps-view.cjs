// Confirm the actual runtime mesh contains the exact sampled core and
// shrinks when the finite load record changes. No test changes persisted.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 for(const [seed,width] of [[19,1200],[25,390],[777,1200],[101,320]]){
  const p=await b.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await p.goto(process.argv[2]||'http://127.0.0.1:8156/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
  const row=await p.evaluate(async seed=>{
   const a=afterbloomV1;a.reset(seed);a.step(.025);
   const s=a.sim.state,cells=new Map(s.land.map(c=>[c.x+','+c.y,c])),art=s.art?.seed??0,
    {drawHeap,sampleTerrainHeight}=await import(new URL('src/terrain.js?v=performance2',location.href)),heaps=s.land.filter(c=>c.pile);
   const key=pts=>pts.flat().map(x=>Math.fround(x)).join(',');
   const meshKeys=()=>{const yard=a.world.root.children.find(g=>g.name.startsWith('Yard /')),m=yard.children.find(q=>q.name.endsWith(' landfill')),v=m.geometry.attributes.position,keys=new Set();
    for(let i=0;i<v.count;i+=3){keys.add(key([0,1,2].map(j=>[v.getX(i+j),v.getY(i+j),v.getZ(i+j)])));}return keys;};
   const before=JSON.stringify(s),mesh=meshKeys();let found=0,expected=0,contacts=0,maxGap=-Infinity,maxExtent=0;
   const profile=c=>{const out=[];
    const B={tri(k,p,q,r){out.push([p,q,r]);},poly(k,pts){out.push(pts);},rod(k,p,q){out.push([p,q]);}};
    const heap=drawHeap(B,c,cells,art);
    for(const pts of out)for(const p of pts)maxExtent=Math.max(maxExtent,Math.abs(p[0]-c.x*4),Math.abs(p[2]-c.y*4));
    contacts+=heap.contacts.length;for(const v of heap.contacts)maxGap=Math.max(maxGap,v.minGap);
    let volume=0;for(const [p,q,r] of heap.core){
      const area=((q[2]-p[2])*(r[0]-p[0])-(q[0]-p[0])*(r[2]-p[2]))*.5,m=p.map((v,i)=>(v+q[i]+r[i])/3);
      volume+=Math.max(0,m[1]-sampleTerrainHeight(m[0],m[2],cells,art))*area;
    }
    return {core:heap.core,mass:heap.mass,volume};
   };
   const profiles=heaps.map(c=>profile(c));
   for(const q of profiles)for(const t of q.core){expected++;if(mesh.has(key(t)))found++;}
   const unchanged=JSON.stringify(s)===before,stock=s.stock.slice();
   // Controlled fixture of one surviving load, to trigger the real rebuild
   // observed by gameplay as a heap is recovered. The production sim itself
   // is independently exercised by the finite scrapyard and haul tests.
   const idx=heaps.findIndex(c=>c.pile.more?.length>0),c=heaps[idx],large=profiles[idx];c.pile={...c.pile,more:[]};
   a.world.update(0,s.age+2);a.atmosphere.update(0,s.age+2);a.atmosphere.render();
   const smaller=profile(c),after=meshKeys(),newMatches=smaller.core.filter(t=>after.has(key(t))).length,oldMatches=large.core.filter(t=>after.has(key(t))).length;
   return {seed,heaps:heaps.length,found,expected,contacts,maxGap,maxExtent,largeMass:large.mass,smallMass:smaller.mass,largeVolume:large.volume,smallVolume:smaller.volume,newMatches,newCount:smaller.core.length,oldMatches,unchanged,stockUnchanged:JSON.stringify(s.stock)===JSON.stringify(stock),gl:a.renderer.getContext().getError()};
  },seed);
  console.log(row);assert.ok(row.heaps>=5&&row.expected===row.found&&row.contacts>50&&row.maxGap<=.00001&&row.maxExtent<2.15);
  assert.ok(row.largeMass>row.smallMass&&row.largeVolume>row.smallVolume&&row.newMatches===row.newCount&&row.oldMatches===0&&row.unchanged&&row.stockUnchanged&&row.gl===0);
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log('PASS actual heaps agree with support mesh, settled props and real geometry shrinkage');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
