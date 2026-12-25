// Actual game postprocessed framebuffer at the finite ocean's far edge.
// Three weather/light fixtures at desktop and touch viewports. The
// five-column mean maximum channel jump includes rain and sensor grain.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 for(const url of [process.argv[2]||'http://127.0.0.1:8169/v1/']){
 for(const width of [1200,390,320]){
 const p=await b.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500}), errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader'))errors.push(m.text())});
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);await p.goto(url);await p.waitForFunction(()=>afterbloomV1?.ready);
 for(const [seed,age,phase] of [[19,60,'calm'],[25,60,'storm'],[777,180,'rain']]){
 const r=await p.evaluate(async({seed,age,phase})=>{
 const a=afterbloomV1,T=await import(new URL('vendor/three/three.module.min.js',location.href)), terrain=await import(new URL('src/terrain.js?v=performance3',location.href));
 a.reset(seed); const s=a.sim.state; s.age=age;s.weather.phase=phase;s.weather.severity=phase==='storm'?.95:phase==='rain'?.6:.10;s.weather.until=1000;s.v1Auto=false;
 for(let i=0;i<40;i++)a.step(.05);
 const snapshot=JSON.stringify(s);const coast=terrain.coastlineSegments(s.land,s.art?.seed??s.seed??0);
 const [x,z]=coast.flatMap(i=>[i.a,i.b]).reduce((r,v)=>v[0]>r[0]?v:r);
 const cx=x-4,cz=z;
 // Camera at an actual exposed shore, looking out over the animated water.
 const h=Math.max(1.8,a.world.surfaceHeight(cx,cz)+1.9);
 a.camera.position.set(cx,h,cz);a.camera.lookAt(cx+40,h-1.75,cz);a.camera.updateMatrixWorld();a.atmosphere.update(0,s.age);
 const gl=a.renderer.getContext();
 a.atmosphere.render();const w=gl.drawingBufferWidth,hh=gl.drawingBufferHeight,data=new Uint8Array(w*hh*4);gl.readPixels(0,0,w,hh,gl.RGBA,gl.UNSIGNED_BYTE,data);
 // Compare narrow bands immediately either side of the finite mesh boundary.
 // Scan around the geometric mean edge for largest adjacent vertical colour jump.
 const per=[];
 for(const fraction of [.28,.38,.5,.62,.72]){
  const px=Math.floor(w*fraction);
  const ray=new T.Vector3(2*fraction-1,0,.5).unproject(a.camera).sub(a.camera.position).normalize();
  const scale=(144-cx)/ray.x,edge=new T.Vector3(144,-1.5,cz+ray.z*scale).project(a.camera);
  const y0=Math.round((edge.y*.5+.5)*hh);
  if(px<2||px>=w-2||y0<9||y0>=hh-9)throw Error('edge sample outside framebuffer');
  const means=[];for(let y=y0-9;y<=y0+9;y++){let v=[0,0,0];for(let dx=-2;dx<=2;dx++)for(let cc=0;cc<3;cc++)v[cc]+=data[(y*w+px+dx)*4+cc]/5;means.push(v);}
  let max=0;for(let k=1;k<means.length;k++)max=Math.max(max,...means[k].map((v,j)=> Math.abs(v-means[k-1][j])));
  per.push({jump:max,y0,edge:means[9]});
 }
 return {seed,age,phase,h,overview:a.atmosphere.diagnostics.overview,per,meanJump:per.reduce((s,v)=>s+v.jump,0)/per.length,unchanged:JSON.stringify(s)===snapshot,gl:gl.getError()};
 },{seed,age,phase});
 assert.ok(r.meanJump<(phase==='storm'?12:phase==='rain'?6:8),JSON.stringify(r));
 assert.equal(r.gl,0);assert.ok(r.unchanged);assert.equal(r.overview,0);assert.deepEqual(errors,[]); console.log('PASS continuous marine horizon',width,JSON.stringify(r));

 }
 await p.close();
 }
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
