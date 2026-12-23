// Actual early-game frames; no fabricated paths or imported save.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const path=require("node:path"), fs=require("node:fs"), assert=require("node:assert/strict");
const output=process.argv[2];
if(!output)throw Error("Usage: node tools/capture-drift.cjs OUT_DIR");
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:850}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame; let frames=0;
    requestAnimationFrame=(fn)=>++frames<=3?raf(fn):0;
  });
  await page.goto(pathToFileURL(path.resolve("index.html")).href);
  await page.waitForFunction(()=>S?.art&&w);
  await page.evaluate(()=>start(3));
  const rows=[];
  let previous=0;
  for(const age of [0,3,8,15]){
   rows.push(await page.evaluate(({age,previous})=>{
     for(let i=0;i<(age-previous)*40;i++)update(.025);
     zoom=1; manualScale=null; cameraX=cameraY=0; fit();
     // Step back enough to see open-water approaches while preserving the
     // central colony; this is the same game camera used by its controls.
     manualScale=Math.min(innerWidth/w,2.65);fit();t=S.age;draw();readout();
     return {age:Math.round(S.age),spawned:S.driftSpawned,landed:S.driftLanded,
             atSea:S.debris.filter(d=>d.drift).length,escaped:S.escaped};
   },{age,previous}));
   await page.screenshot({path:path.join(output,`drift-${age}.png`)});
   previous=age;
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(output,"frames.json"),JSON.stringify(rows,null,2)+"\n");
  console.log(rows);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
