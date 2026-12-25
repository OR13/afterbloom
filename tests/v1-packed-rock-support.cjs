// The transfer format must preserve every settled shoulder support facet
// exactly, including its bounds, original ordering and double precision.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 for(const width of [390,1200]){
  const p=await b.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500});const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await p.goto(process.argv[2]||'http://127.0.0.1:8184/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
  const result=await p.evaluate(async()=>{
   const a=afterbloomV1,s=a.sim,{compileYard}=await import('./src/world.js?v=performance8'),{sampleCrawlerHeight,packTerrainSupport,unpackTerrainSupport,setTerrainCoarse}=await import('./src/terrain.js?v=performance8');
   const coarse=matchMedia('(pointer: coarse)').matches;setTerrainCoarse(coarse);
   const rows=[];
   for(const [seed,age] of [[19,0],[777,0],[25,600],[19,1800]]){
    a.reset(seed);s.state.v1Auto=true;for(let i=0;i<age*40;i++)s.update(.025);
    const key=c=>c.x+','+c.y,S=s.state,cells=new Map(S.land.map(c=>[key(c),c])),ops=new Set(S.land.filter(s.operational).map(key)),lamps=new Set(S.land.filter(s.buildingFixtureOn).map(key));
    const fresh=compileYard(S,{deck:(x,y)=>cells.get(x+','+y),operational:c=>ops.has(key(c)),buildingFixtureOn:c=>lamps.has(key(c))},new Map(),coarse);
    const packed=packTerrainSupport(fresh.cells,fresh.seed),sampler=unpackTerrainSupport(packed,fresh.cells);
    let points=0,mismatches=0,rockCount=0,triCount=0,nonzero=0;
    const check=(x,z)=>{points++;const y=sampleCrawlerHeight(x,z,fresh.cells,fresh.seed),q=sampler.crawler(x,z);if(!Object.is(y,q))mismatches++;if(q>sampler.terrain(x,z))nonzero++;};
    const loX=Math.min(...S.land.map(c=>c.x*4))-5,hiX=Math.max(...S.land.map(c=>c.x*4))+5,loZ=Math.min(...S.land.map(c=>c.y*4))-5,hiZ=Math.max(...S.land.map(c=>c.y*4))+5;
    for(let x=loX;x<=hiX;x+=.23)for(let z=loZ;z<=hiZ;z+=.27)check(x,z);
    const {data,offsets,keys}=packed.rocks;
    for(let i=0;i<keys.length;i++){
     let k=offsets[i];
     while(k<offsets[i+1]){
      const end=k+5+data[k+4];rockCount++;
      if(end>offsets[i+1]||data[k+4]%9!==0||data[k]>data[k+1]||data[k+2]>data[k+3])throw Error('malformed exact packed rock bin');
      check(data[k],data[k+2]);check(data[k+1],data[k+3]);check((data[k]+data[k+1])/2,(data[k+2]+data[k+3])/2);
      for(k+=5;k<end;k+=9){triCount++;for(const d of [0,3,6])check(data[k+d],data[k+d+2]);check((data[k]+data[k+3]+data[k+6])/3,(data[k+2]+data[k+5]+data[k+8])/3);}
     }
     if(k!==offsets[i+1])throw Error('invalid extent');
    }
    rows.push({seed,age,coarse,points,mismatches,rockCount,triCount,nonzero,bytes:data.byteLength+offsets.byteLength});
   }
   return rows;
  });
  console.log(JSON.stringify(result));assert.ok(result.every(r=>r.rockCount>0&&r.triCount>0&&r.points>30000&&r.nonzero>0&&r.mismatches===0));assert.deepEqual(errors,[]);await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
