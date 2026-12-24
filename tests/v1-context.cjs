// Verify the actual WebGL context-loss path saves the simulated colony.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  const p=await browser.newPage({viewport:{width:1200,height:800}});
  await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await p.goto(process.argv[2]||"http://127.0.0.1:8127/v1/");
  await p.waitForFunction(()=>window.afterbloomV1?.ready);
  const age=await p.evaluate(()=>{
   const a=afterbloomV1;a.reset(19);a.step(.5);
   const gl=a.renderer.getContext(),ext=gl.getExtension("WEBGL_lose_context");
   if(!ext)throw Error("WEBGL_lose_context not supported");
   window.restoreTestContext=()=>ext.restoreContext();
   ext.loseContext();return a.sim.state.age;
  });
  await p.waitForFunction(()=>!afterbloomV1.ready&&document.querySelector("#notice").textContent.includes("COLONY SAVED"));
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("afterbloom-v1-1")).age),age);
  await p.waitForTimeout(1000);
  await p.evaluate(()=>restoreTestContext());
  await p.waitForFunction(()=>window.afterbloomV1?.ready);
  assert.equal(await p.evaluate(()=>afterbloomV1.sim.state.age),age);
  console.log("PASS actual context loss and restoration preserve colony");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
