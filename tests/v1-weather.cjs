// Real WebGL weather: depth and terrain-following splashes, near fog, stable
// visual seed, actual day/night and storm transitions, desktop/touch viewports.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{const browser=await chromium.launch({channel:"chrome"});try{
 for(const width of [1200,390,320]){
  const p=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500}),errors=[];
  p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{if(m.type()==="error"&&m.text().includes("Shader"))errors.push(m.text())});
  await p.addInitScript(()=>window.requestAnimationFrame=()=>0);await p.goto(process.argv[2]||"http://127.0.0.1:8127/v1/");await p.waitForFunction(()=>afterbloomV1?.ready);
  const observed=await p.evaluate(()=>{
   const a=afterbloomV1;a.reset(19);a.step(.025);
   const s=a.sim.state,w=s.weather;
   w.phase="calm";w.severity=0;w.until=800;for(let i=0;i<100;i++)a.step(.025);
   const calm=a.atmosphere.diagnostics;
   w.phase="storm";w.severity=.95;w.until=800;for(let i=0;i<120;i++)a.step(.025);
   let storm=a.atmosphere.diagnostics;
   const impact=a.scene.getObjectByName("Ground rain / terrain contact"),arr=impact.geometry.attributes.position.array;
   let maxError=0,minY=Infinity,maxY=-Infinity;
   for(let i=0;i<arr.length;i+=3){const [x,y,z]=arr.slice(i,i+3);maxError=Math.max(maxError,Math.abs(y-a.world.surfaceHeight(x,z)-.021));minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
   const seed=storm.seed,prev=s.seed;s.seed=(prev+123456)>>>0;a.step(.025);const still=a.atmosphere.diagnostics.seed;
   s.age=180;a.step(.025);
   return {calm,storm,visible:impact.visible,lo:minY,hi:maxY,maxError,stableSeed:seed===still,gl:a.renderer.getContext().getError()};
  });
  assert.ok(observed.storm.depth&&observed.storm.hasHeightField);
  assert.ok(observed.storm.rain>.6&&observed.storm.storm>.6&&observed.storm.fogDensity>observed.calm.fogDensity*1.5);
  assert.ok(observed.visible&&observed.storm.impacts>150);assert.ok(observed.maxError<.00001);assert.ok(observed.hi-observed.lo>1.4);assert.ok(observed.stableSeed);
  assert.equal(observed.gl,0);assert.deepEqual(errors,[]);console.log("PASS actual depth fog and grounded rain",width,observed);await p.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1})
