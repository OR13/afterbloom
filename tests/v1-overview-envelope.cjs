// Conservative camera support boxes enclose all actual above-water
// terrain/refuse vertices and preserve near-identical framing for any view.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await p.addInitScript(()=>window.requestAnimationFrame=()=>0);await p.goto(process.argv[2]||'http://127.0.0.1:8183/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const data=await p.evaluate(()=>{
 const a=afterbloomV1,T=4,rows=[];
 function fit(visit,heading,aspect){
  const sn=Math.sin(heading),cs=Math.cos(heading),rise=.75,back=Math.sqrt(1-rise*rise);
  let r0=Infinity,r1=-Infinity,u0=Infinity,u1=-Infinity,b0=Infinity,b1=-Infinity;
  visit((x,y,z)=>{const r=cs*x-sn*z,u=-sn*rise*x+back*y-cs*rise*z,b=sn*back*x+rise*y+cs*back*z;r0=Math.min(r0,r);r1=Math.max(r1,r);u0=Math.min(u0,u);u1=Math.max(u1,u);b0=Math.min(b0,b);b1=Math.max(b1,b);});
  const rc=(r0+r1)/2,uc=(u0+u1)/2,bc=(b0+b1)/2,tan=Math.tan(a.camera.fov*Math.PI/360),limitX=.83*tan*aspect,limitY=.8*tan;
  let depth=14;visit((x,y,z)=>{const r=cs*x-sn*z-rc,u=-sn*rise*x+back*y-cs*rise*z-uc,b=sn*back*x+rise*y+cs*back*z-bc;depth=Math.max(depth,b+Math.max(Math.abs(r)/limitX,Math.abs(u)/limitY))});
  return {r0,r1,u0,u1,b0,b1,rc,uc,bc,depth,limitX,limitY,sn,cs,rise,back};
 }
 for(const [seed,age] of [[19,0],[777,0],[25,600]]){
  a.reset(seed);a.sim.state.v1Auto=true;for(let i=0;i<age*40;i++)a.sim.update(.025);a.step(0);
  const yard=a.world.root.children.find(o=>o.name.startsWith('Yard /')),arrays=yard.children.filter(g=>/ (soil|rock|metal|landfill)$/.test(g.name)).map(g=>g.geometry.attributes.position.array),e=a.world.overviewEnvelope;
  const points=fn=>{for(const p of arrays)for(let j=0;j<p.length;j+=3)if(p[j+1]>=-1.5)fn(p[j],p[j+1],p[j+2]);};
  const boxes=fn=>{for(let j=0;j<e.length;j+=6)for(const x of [e[j],e[j+3]])for(const y of [e[j+1],e[j+4]])for(const z of [e[j+2],e[j+5]])fn(x,y,z);};
  for(const h of [.15,1.1,3.2,5.8])for(const aspect of [.462,1.5]){
   const exact=fit(points,h,aspect),approx=fit(boxes,h,aspect);let outside=0;
   points((x,y,z)=>{const r=approx.cs*x-approx.sn*z-approx.rc,u=-approx.sn*approx.rise*x+approx.back*y-approx.cs*approx.rise*z-approx.uc,b=approx.sn*approx.back*x+approx.rise*y+approx.cs*approx.back*z-approx.bc; if(b+Math.max(Math.abs(r)/approx.limitX,Math.abs(u)/approx.limitY)>approx.depth+1e-5)outside++;});
   rows.push({seed,age,h,aspect,boxes:e.length/6,exact:exact.depth,approx:approx.depth,relative:approx.depth/exact.depth,outside});
  }
 }return rows;
 });console.log(data);assert.ok(data.every(r=>r.outside===0&&r.relative>.95&&r.relative<1.04&&r.boxes<15000));await p.close();
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
