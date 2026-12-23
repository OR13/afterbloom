// Reproducible review images from the actual browser entry point. Each run uses
// a disposable browser context; no live player save is read or modified.
const {chromium}=require("playwright");
const {pathToFileURL}=require("node:url");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const [baseline,candidate,out,mode="matched"] = process.argv.slice(2);
if(!baseline||!candidate||!out||!["matched","natural"].includes(mode)){
  console.error("Usage: node tools/capture-review.cjs BASELINE_DIR CANDIDATE_DIR OUTPUT_DIR [matched|natural]");
  process.exit(2);
}
fs.mkdirSync(out,{recursive:true});
const seed=Number(process.env.AFTERBLOOM_SEED||19);
const seconds=Number(process.env.AFTERBLOOM_SECONDS||900);
(async()=>{
  const b=await chromium.launch({channel:"chrome"});
  try {
    let baselineState=null;
    const rows=[];
    for(const [label,dir] of [["baseline",baseline],["candidate",candidate]]){
      const p=await b.newPage({viewport:{width:1200,height:850}});
      const errors=[];p.on("pageerror",e=>errors.push(e.message));
      // Prevent animation updates from changing a fixed comparison during capture.
      await p.addInitScript(({snapshot})=>{
        if(snapshot)localStorage.setItem("afterbloom-waste-1",JSON.stringify(snapshot));
        const raf=window.requestAnimationFrame;
        let frames=0;
        window.requestAnimationFrame=(fn)=>++frames<=3?raf(fn):0;
      },{snapshot:label==="candidate"&&mode==="matched"?baselineState:null});
      await p.goto(pathToFileURL(path.join(path.resolve(dir),"index.html")).href);
      await p.waitForFunction(()=>typeof S!=="undefined"&&S?.art&&w);
      if(label==="baseline"||mode==="natural"){
        const state=await p.evaluate(({seed,seconds})=>{
          start(seed);
          for(let i=0;i<seconds*40&&!S.ended;i++)update(.025);
          return JSON.parse(JSON.stringify(S));
        },{seed,seconds});
        if(label==="baseline")baselineState=state;
      }
      // Camera and elapsed time are fixed, but each viewport retains an
      // equivalent default framing for changes in generated terrain extent.
      for(const viewport of [{width:1200,height:850},{width:390,height:844}]){
        await p.setViewportSize(viewport);
        const row=await p.evaluate(()=>{
          cameraX=cameraY=0;manualScale=null;zoom=1;
          fit();
          if(innerWidth>500){manualScale=4;fit();}
          t=S.age;draw();readout();inspect();
          return {age:Math.round(S.age),tiles:S.land.length,units:liveBots().length,commissions:S.placed,picked:S.picked,weather:S.weather?.phase||null,viewport:innerWidth,ended:S.ended?S.endReason:null};
        });
        rows.push({label,mode,...row});
        await p.screenshot({path:path.resolve(out,`${label}-${viewport.width}.png`)});
      }
      // Actual zoomed inspection view, not upscale of the overview. Center
      // on the same map area in matched mode so details can be compared.
      await p.setViewportSize({width:1200,height:850});
      await p.evaluate(()=>{
        cameraX=cameraY=0;manualScale=null;zoom=1;fit();
        // Lower the inspection camera toward the visible coast so actual
        // water/cliff contact and nearby salvage remain in the frame.
        cameraY += 14;manualScale=6.2;fit();t=S.age;draw();readout();inspect();
      });
      await p.screenshot({path:path.resolve(out,`${label}-detail.png`)});
      assert.deepEqual(errors,[]);
      await p.close();
    }
    fs.writeFileSync(path.join(out,"captures.json"),JSON.stringify({seed,seconds,rows},null,2)+"\n");
    console.log(JSON.stringify(rows,null,2));
  } finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
