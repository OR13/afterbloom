// Fine compiler sampling must match the original authoritative two-metre
// packed triangles, including negative coordinates and subcell edges.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||'http://127.0.0.1:8184/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const results=await p.evaluate(async()=>{
  const a=afterbloomV1,{sampleTerrainHeight,packTerrainSupport,unpackTerrainSupport}=await import('./src/terrain.js?v=performance8'),rows=[];
  for(const [seed,age] of [[19,0],[777,0],[25,600],[19,1800]]){
   a.reset(seed);const s=a.sim,S=s.state;S.v1Auto=true;for(let i=0;i<age*40;i++)s.update(.025);
   const cells=new Map(S.land.map(c=>[c.x+','+c.y,c])),art=S.art?.seed??0,packed=packTerrainSupport(cells,art),original=unpackTerrainSupport(packed,cells);
   let samples=0,mismatches=0;const check=(x,z)=>{samples++;if(!Object.is(sampleTerrainHeight(x,z,cells,art),original.terrain(x,z)))mismatches++;};
   const loX=Math.min(...S.land.map(c=>c.x*4))-7,hiX=Math.max(...S.land.map(c=>c.x*4))+7,loZ=Math.min(...S.land.map(c=>c.y*4))-7,hiZ=Math.max(...S.land.map(c=>c.y*4))+7;
   for(let x=Math.floor(loX*2)/2;x<=hiX;x+=.5)for(let z=Math.floor(loZ*2)/2;z<=hiZ;z+=.5)for(const d of [-1e-9,0,1e-9]){check(x+d,z);check(x,z+d);}
   const v=packed.hex.data;
   for(let i=0;i+8<v.length;i+=9*17){
    check(v[i],v[i+2]);check((v[i]+v[i+3])*.5,(v[i+2]+v[i+5])*.5);check((v[i]+v[i+3]+v[i+6])/3,(v[i+2]+v[i+5]+v[i+8])/3);
   }
   rows.push({seed,age,samples,mismatches});
  }
  return rows;
 });console.log(results);assert.ok(results.every(r=>r.samples>30000&&r.mismatches===0));assert.deepEqual(errors,[]);await p.close();
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
