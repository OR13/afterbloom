// Repeated actual robot crossings progressively clear visual spent landfill
// and leave reciprocal directional tracks. No materials are minted.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
for(const [seed,width] of [[19,1200],[25,390],[777,1200]]){
 const p=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||'http://127.0.0.1:8144/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const r=await p.evaluate(async({seed,capture})=>{
  const a=afterbloomV1,s=a.sim;a.reset(seed);a.step(.025);const b=s.player,S=s.state,dirs=[[1,0],[0,1],[-1,0],[0,-1]];
  const T=await import(new URL('vendor/three/three.module.min.js',location.href)),ray=new T.Raycaster();
  const mesh=()=>a.world.root.children.find(g=>g.name.startsWith('Yard /')).children.filter(g=>g.name.endsWith(' landfill'));
  const coverage=(c,n)=>{const g=mesh();for(const m of g)m.updateMatrixWorld(true);let found=0,total=0;
   const dx=n.x-c.x,dy=n.y-c.y;for(let f=.21;f<=.80;f+=.045)for(const off of [-.18,0,.18]){
    ray.set(new T.Vector3((c.x+dx*f)*4-dy*off,30,(c.y+dy*f)*4+dx*off),new T.Vector3(0,-1,0));if(ray.intersectObjects(g,false).length)found++;total++;
   }return found/total};
  let sample=null;for(const c of S.land.filter(q=>s.isWalkable(q)&&!q.road))for(let i=0;i<2;i++){const [dx,dy]=dirs[i],n=s.deck(c.x+dx,c.y+dy);if(!n||n.road||!s.isWalkable(n)||c.trail?.[i]||n.trail?.[(i+2)%4])continue;
    const score=coverage(c,n);if(!sample||score>sample.before)sample={c,n,i,before:score};}
  if(!sample)throw Error('no fresh route');
  const {c,n,i,before}=sample;b.x=c.x;b.y=c.y;b.job=null;b.path=[];S.v1Auto=false;const stock0=JSON.stringify(S.stock),heap0=S.land.reduce((v,c)=>v+(c.pile?1:0),0);
  const center=new T.Vector3((c.x+n.x)*2,0,(c.y+n.y)*2);center.y=a.world.surfaceHeight(center.x,center.z);
  function frame(){if(!capture)return null; a.camera.position.set(center.x+3.7,center.y+8.2,center.z+5.8);a.camera.lookAt(center);a.atmosphere.render();return a.renderer.domElement.toDataURL('image/png');}
  const beforeFrame=frame();
  function drive(to){for(let j=0;j<600;j++){const dx=to.x-b.x,dy=to.y-b.y;if(Math.hypot(dx,dy)<.025)break;a.look(Math.atan2(-dx,-dy),0);a.drive(0,-1);s.update(.025);}a.drive(0,0);}
  for(let j=0;j<4;j++){drive(n);drive(c);}a.step(.025);a.world.update(0,S.age+9);const after=coverage(c,n),wear=c.trail?.[i],reciprocal=n.trail?.[(i+2)%4];
  const afterFrame=frame();return{beforeFrame,afterFrame,before,after,wear,reciprocal,stock0,stock1:JSON.stringify(S.stock),heap0,heap1:S.land.filter(c=>c.pile).length,edge:[c.x,c.y,n.x,n.y],gl:a.renderer.getContext().getError()};
 },{seed,capture:!!process.env.TRACK_CAPTURE_DIR&&seed===19});
 if(r.beforeFrame&&r.afterFrame){const fs=require('node:fs');for(const [name,data] of [['before',r.beforeFrame],['after',r.afterFrame]])fs.writeFileSync(process.env.TRACK_CAPTURE_DIR+'/Afterbloom-track-'+name+'.png',Buffer.from(data.split(',')[1],'base64'));}delete r.beforeFrame;delete r.afterFrame;
 assert.ok(r.before>.5&&r.after<r.before*.52,JSON.stringify(r));assert.ok(r.wear>.7&&Math.abs(r.wear-r.reciprocal)<1e-8,JSON.stringify(r));assert.equal(r.stock0,r.stock1);assert.equal(r.heap0,r.heap1);assert.equal(r.gl,0);assert.deepEqual(errors,[]);console.log('PASS actual traffic clears previously trash-covered route',seed,width,r);await p.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
