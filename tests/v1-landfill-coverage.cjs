// Count actual projected landfill mesh surface, not decorative object counts.
// Sampling matching seeds catches sparse or grid-bound distributions. The
// area is a summed horizontal projection, not a union; heaps may overlap.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
 for(const [seed,width] of [[19,1200],[25,390],[777,1200],[101,390]]){
  const p=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await p.goto(process.argv[2]||'http://127.0.0.1:8145/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
  const r=await p.evaluate(seed=>{
   const a=afterbloomV1,S=a.sim; a.reset(seed);a.step(.025);
   const g=a.world.root.children.find(x=>x.name.startsWith('Yard /'));const m=g.children.find(x=>x.name.endsWith(' landfill'));
   const pos=m.geometry.attributes.position;let area=0,offshore=0,nominal=0,open=0,triangles=0; const cells=new Map(S.state.land.map(c=>[c.x+','+c.y,c]));
   for(let i=0;i<pos.count;i+=3){
    const x=pos.getX(i),z=pos.getZ(i),u=pos.getX(i+1),v=pos.getZ(i+1),w=pos.getX(i+2),d=pos.getZ(i+2),y=(pos.getY(i)+pos.getY(i+1)+pos.getY(i+2))/3;
    const ar=Math.abs((u-x)*(d-z)-(w-x)*(v-z))*.5;if(y< -1.5)continue;
    area+=ar;triangles++;const c=cells.get(Math.round((x+u+w)/12)+','+Math.round((z+v+d)/12));
    if(!c)offshore+=ar;else {nominal+=ar;if(c.t<0&&!c.pile&&!c.site)open+=ar;}
   }
   const openArea=S.state.land.filter(c=>c.t<0&&!c.pile&&!c.site).length*16;
   return {seed,area,offshore,nominal,open,openArea,coverage:open/openArea,triangles,totalTriangles:g.children.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0),gl:a.renderer.getContext().getError()};
  },seed);
  assert.equal(r.gl,0);assert.deepEqual(errors,[]);assert.ok(r.coverage>.45&&r.triangles>1000,JSON.stringify(r));if(!process.env.BASELINE)assert.ok(r.offshore>100&&r.coverage>.80,JSON.stringify(r));console.log(JSON.stringify(r));await p.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
