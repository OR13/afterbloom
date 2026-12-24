// Actual WebGL atmosphere: distant opaque geometry obeys the same
// island-relative dark horizon as the sea, while nearby detail survives
// elevated mobile overview. No mutation of the saved colony.
const { chromium }=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
 for(const width of [1200,390,320]){
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader'))errors.push(m.text())});
  await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await page.goto(process.argv[2]||'http://127.0.0.1:8127/v1/');await page.waitForFunction(()=>afterbloomV1?.ready);
  const result=await page.evaluate(async()=>{
   const a=afterbloomV1,THREE=await import(new URL('vendor/three/three.module.min.js',location.href));
   a.reset(19);const s=a.sim.state;
   s.age=60;s.weather.phase='storm';s.weather.severity=.9;s.weather.until=800;
   a.step(.025);const low=a.atmosphere.diagnostics;
   s.v1Auto=true;s.v1AutoZoom=1;a.step(.025);
   const high=a.atmosphere.diagnostics,snapshot=JSON.stringify(s),gl=a.renderer.getContext();
   const project=p=>p.clone().project(a.camera),distance=(x,z)=>Math.min(...s.land.map(c=>Math.hypot(Math.max(0,Math.abs(x-c.x*4)-2),Math.max(0,Math.abs(z-c.y*4)-2))));
   const center=s.land.find(c=>c.t<0&&!c.pile),near=new THREE.Vector3(center.x*4,a.world.surfaceHeight(center.x*4,center.y*4)+2,center.y*4);
   let far=null;
   for(let x=-78;x<=78&&!far;x+=3)for(let z=-78;z<=78&&!far;z+=3){
    const pos=new THREE.Vector3(x,.9,z),uv=project(pos);
    if(distance(x,z)>8.4&&Math.abs(uv.x)<.85&&Math.abs(uv.y)<.85&&uv.z<1)far=pos;
   }
   if(!far)throw Error('no visible far ocean fixture');
   const g=new THREE.SphereGeometry(.70,12,8),m=new THREE.MeshBasicMaterial({color:0xffe6bc,toneMapped:false});
   const add=p=>{const o=new THREE.Mesh(g,m);o.position.copy(p);a.scene.add(o);return o;};
   const n=add(near),f=add(far);
   a.atmosphere.render();
   const sample=p=>{const v=project(p),x=Math.floor((v.x*.5+.5)*gl.drawingBufferWidth),y=Math.floor((v.y*.5+.5)*gl.drawingBufferHeight),pixels=new Uint8Array(4*5*5);
     gl.readPixels(x-2,y-2,5,5,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     let max=0;for(let i=0;i<pixels.length;i+=4)max=Math.max(max,(pixels[i]+pixels[i+1]+pixels[i+2])/3);return max;};
   const nearLight=sample(near),farLight=sample(far);
   a.scene.remove(n,f);g.dispose();m.dispose();
   const unchanged=JSON.stringify(s)===snapshot;
   // Force a real visual-only Yard geometry rebuild from a larger weed
   // patch. The waterline still belongs to the same coastal topology.
   const oldYard=a.world.root.children.find(o=>o.name.startsWith('Yard /'));
   center.weeds=(center.weeds??0)>.5?.15:.92;
   a.world.update(.025,s.age+20);a.atmosphere.update(.025,s.age+20);
   const newYard=a.world.root.children.find(o=>o.name.startsWith('Yard /'));
   const visualOnly=a.atmosphere.diagnostics;
   return{low,high,visualOnly,replacedYard:oldYard!==newYard,nearLight,farLight,farDistance:distance(far.x,far.z),height:a.camera.position.y,unchanged,gl:gl.getError()};
  });
  assert.ok(result.high.localFog&&result.high.shoreSegments>100&&result.high.wakes>0);
  assert.ok(result.high.overview>.99&&result.high.fogDensity<result.low.fogDensity*.25);
  assert.ok(result.nearLight>100&&result.farLight<20&&result.farDistance>8.4,JSON.stringify(result));
  assert.ok(result.replacedYard,JSON.stringify(result));
  assert.equal(result.visualOnly.shoreBuilds,result.high.shoreBuilds);
  assert.equal(result.visualOnly.heightBuilds,result.high.heightBuilds+1);
  assert.ok(result.unchanged);assert.equal(result.gl,0);assert.deepEqual(errors,[]);
  console.log('PASS actual shoreline mesh / local fog / depth perimeter',width,result);await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
