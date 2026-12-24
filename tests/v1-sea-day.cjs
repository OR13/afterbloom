// In the actual game entrypoint, calm daylight reveals real moving water
// beyond the breaker line. Night still falls into darkness away from shore.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{const browser=await chromium.launch({channel:"chrome"});try{
for(const width of [1200,390,320]){
 const p=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader'))errors.push(m.text())});
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||'http://127.0.0.1:8143/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 const r=await p.evaluate(async()=>{
  const a=afterbloomV1,T=await import(new URL('vendor/three/three.module.min.js',location.href)),terrain=await import(new URL('src/terrain.js',location.href));a.reset(19);const s=a.sim.state;s.v1Auto=true;s.v1AutoZoom=1;s.weather.phase='calm';s.weather.severity=.1;s.weather.until=1000;s.age=60;a.step(.025);
  const contour=terrain.coastlineSegments(s.land,s.art?.seed??s.seed??0);
  const distance=(x,z)=>{let min=Infinity,cross=0;for(const {a,b} of contour){const dx=x-a[0],dz=z-a[1],vx=b[0]-a[0],vz=b[1]-a[1],f=Math.min(1,Math.max(0,(dx*vx+dz*vz)/(vx*vx+vz*vz)));min=Math.min(min,Math.hypot(dx-f*vx,dz-f*vz));if((a[1]>z)!==(b[1]>z)&&x<a[0]+vx*(z-a[1])/vz)cross++;}return cross%2?0:min};
  const gl=a.renderer.getContext(),samplePoints=[];
  const minX=Math.min(...s.land.map(c=>c.x*4))-28,maxX=Math.max(...s.land.map(c=>c.x*4))+28,minZ=Math.min(...s.land.map(c=>c.y*4))-28,maxZ=Math.max(...s.land.map(c=>c.y*4))+28;
  function getPoints(){
    for(let x=minX;x<=maxX;x+=1.1)for(let z=minZ;z<=maxZ;z+=1.1){const d=distance(x,z);if(!(d>5&&d<8||d>15.5&&d<20))continue;
      const q=new T.Vector3(x,-1.5,z).project(a.camera);if(Math.abs(q.x)>.93||Math.abs(q.y)>.86||q.z>=1)continue;
      samplePoints.push({x,z,d});}
  }
  function measure(age){
    s.age=age;a.step(0);a.atmosphere.render();const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,data=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
    const near=[],far=[];for(const v of samplePoints){const q=new T.Vector3(v.x,-1.5,v.z).project(a.camera);const X=Math.floor((q.x*.5+.5)*w),Y=Math.floor((q.y*.5+.5)*h);if(X<2||X>=w-2||Y<2||Y>=h-2)continue;
      let total=0;for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const k=((Y+dy)*w+X+dx)*4;total+=.2126*data[k]+.7152*data[k+1]+.0722*data[k+2];}
      (v.d<8?near:far).push(total/9);
    }
    const summarize=v=>({n:v.length,mean:v.reduce((n,a)=>n+a,0)/Math.max(1,v.length)});return{near:summarize(near),far:summarize(far)}
  }
  getPoints();const day=measure(60),night=measure(180);return{day,night,gl:gl.getError()};
 });
 assert.ok(r.day.near.n>20&&r.day.far.n>3,JSON.stringify(r));
 assert.ok(r.day.near.mean>r.night.near.mean+8&&r.day.near.mean>15&&r.day.far.mean<10&&r.night.far.mean<10,JSON.stringify(r));
 assert.equal(r.gl,0);assert.deepEqual(errors,[]);console.log('PASS daylight coastal water reveal with dark distant sea and night',width,r);await p.close();
}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
