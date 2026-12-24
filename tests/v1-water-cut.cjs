// Verify the actual renderer emits depth-bearing puddles, visible between
// the dense rubbish and reeds on desktop and touch viewport. No fake
// plane: the separate mjs test checks exact ground support at each vertex.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
for(const [seed,width] of [[19,1200],[25,390],[777,1200],[101,320]]){
 const p=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader'))errors.push(m.text())});await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||'http://127.0.0.1:8147/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const r=await p.evaluate(async seed=>{
  const a=afterbloomV1,T=await import(new URL('vendor/three/three.module.min.js',location.href));a.reset(seed);const s=a.sim.state;s.age=60;s.weather.severity=.08;s.weather.phase='calm';s.weather.until=1000;a.step(0);
  const fixed=a.world.root.children.find(g=>g.name.startsWith('Yard /')),m=fixed.children.find(g=>g.name.endsWith(' wet')),pos=m.geometry.attributes.position,uv=m.geometry.attributes.uv;
  const ray=new T.Raycaster(),samples=[];let area=0,shallow=0,deep=0,maxDepth=0;
  for(let i=0;i<pos.count;i+=3){
   const x=pos.getX(i),z=pos.getZ(i),u=pos.getX(i+1),v=pos.getZ(i+1),w=pos.getX(i+2),d=pos.getZ(i+2),ar=Math.abs((u-x)*(d-z)-(w-x)*(v-z))*.5;
   const depths=[uv.getX(i),uv.getX(i+1),uv.getX(i+2)],avg=depths.reduce((a,b)=>a+b)/3;
   area+=ar;maxDepth=Math.max(maxDepth,...depths);if(avg<.020)shallow+=ar;if(avg>.04){deep+=ar;if(i%21===0)samples.push({x:(x+u+w)/3,z:(z+v+d)/3,y:pos.getY(i)});}
  }
  a.scene.updateMatrixWorld(true);let visible=0,focus=null;const all=fixed.children.filter(x=>x.isMesh);
  for(const q of samples.slice(0,28)){ray.set(new T.Vector3(q.x,q.y+10,q.z),new T.Vector3(0,-1,0));const h=ray.intersectObjects(all,false)[0];if(h?.object===m){visible++;focus??=q;}}
  if(!focus)throw Error('no visible physical pool');
  const gl=a.renderer.getContext();
  function capture(age,storm){s.age=age;s.weather.phase=storm>.5?'storm':'calm';s.weather.severity=storm;s.weather.until=1000;a.step(0);a.camera.position.set(focus.x+.35,focus.y+3.5,focus.z+.6);a.camera.lookAt(focus.x,focus.y,focus.z);a.atmosphere.render();
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,pix=new Uint8Array(4);gl.readPixels(Math.floor(w/2),Math.floor(h/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pix);return .2126*pix[0]+.7152*pix[1]+.0722*pix[2];}
  const day=capture(60,.08),rain=capture(60,.8),night=capture(180,.8);
  return {seed,area,shallow,deep,maxDepth,visible,sampled:Math.min(28,samples.length),day,rain,night,gl:gl.getError()};
 },seed);
 assert.ok(r.area>9&&r.shallow>.7&&r.deep>4&&r.maxDepth>.10&&r.maxDepth<.23,JSON.stringify(r));
 assert.ok(r.visible>10&&r.visible>=r.sampled*.60&&r.day>r.night,JSON.stringify(r));
 assert.equal(r.gl,0);assert.deepEqual(errors,[]);console.log('PASS wet pools, physical depth, visibility and weather',width,r);await p.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
