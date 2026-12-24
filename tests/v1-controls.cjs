// Actual auto-only controls, cancellation, and v0-style deliberate restart.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  for(const width of [1200,390]){
   const mobile=width<500,p=await browser.newPage({viewport:{width,height:844},hasTouch:mobile,isMobile:mobile});
   const errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
   await p.goto(process.argv[2]||"http://127.0.0.1:8127/v1/");await p.waitForFunction(()=>window.afterbloomV1?.ready);
   await p.evaluate(()=>{afterbloomV1.reset(19);afterbloomV1.step(.05);localStorage.setItem("afterbloom-waste-1","frozen-v0");});
   assert.ok(await p.locator("#reset").isHidden());
   // Turning Auto off immediately cancels a pending alignment rather than
   // leaving the robot in unwanted autonomous mode.
   await p.locator("#auto").click();
   assert.equal(await p.locator("#auto").getAttribute("aria-pressed"),"true");
   for(const id of ["act","drive","guide","reticle","telemetry","recording","reset"])assert.ok(await p.locator("#"+id).isHidden(),id+" hidden while auto");
   assert.deepEqual(await p.locator("button:visible").evaluateAll(a=>a.map(n=>n.id)),["auto"]);
   await p.locator("#auto").click();
   assert.equal(await p.locator("#auto").getAttribute("aria-pressed"),"false");
   assert.equal(await p.evaluate(()=>afterbloomV1.sim.manual.pending),null);
   await p.locator("#auto").click();await p.evaluate(()=>afterbloomV1.step(.08));
   assert.equal(await p.evaluate(()=>afterbloomV1.sim.state.v1Auto),true);
   const before=await p.evaluate(()=>({yaw:afterbloomV1.sim.manual.yaw,x:afterbloomV1.sim.manual.x,z:afterbloomV1.sim.manual.z}));
   await p.keyboard.press("KeyV");await p.keyboard.down("KeyW");await p.keyboard.up("KeyW");
   await p.mouse.move(width/2,420);await p.mouse.down();await p.mouse.move(width/2+35,450);await p.mouse.up();
   const after=await p.evaluate(()=>({yaw:afterbloomV1.sim.manual.yaw,x:afterbloomV1.sim.manual.x,z:afterbloomV1.sim.manual.z}));
   assert.deepEqual(after,before,"manual inputs ignored in auto");
   // Aim into empty background via the existing test facade, check real
   // right-click or touch hold reveals the exact two-stage icon.
   await p.evaluate(()=>{const a=afterbloomV1;a.look(0,1.08);a.step(.001);});
   if(mobile){
     const c=await p.context().newCDPSession(p),x=Math.floor(width/2),y=110;
     await c.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{id:1,x,y}]});await p.waitForTimeout(780);
     await c.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await c.detach();
   }else await p.mouse.click(width/2,110,{button:"right"});
   assert.ok(await p.locator("#reset").isVisible(),"empty-background gesture reveals restart");
   const old=await p.evaluate(()=>afterbloomV1.sim.state.art.seed);
   await p.locator("#reset").click();
   assert.equal(await p.locator("#reset").getAttribute("aria-label"),"Confirm restart");
   assert.equal(await p.evaluate(()=>afterbloomV1.sim.state.art.seed),old);
   await p.waitForTimeout(3650);
   assert.equal(await p.locator("#reset").getAttribute("aria-label"),"Restart");
   await p.locator("#reset").click();assert.equal(await p.evaluate(()=>afterbloomV1.sim.state.art.seed),old);
   await p.locator("#reset").click();
   const next=await p.evaluate(()=>({seed:afterbloomV1.sim.state.art.seed,auto:afterbloomV1.sim.state.v1Auto,v0:localStorage.getItem("afterbloom-waste-1")}));
   assert.notEqual(next.seed,old);assert.equal(next.auto,true);assert.equal(next.v0,"frozen-v0");assert.ok(await p.locator("#reset").isHidden());
   await p.locator("#auto").click();assert.ok(await p.locator("#act").isVisible());
   await p.locator("#viewport").focus();await p.keyboard.press("KeyR");assert.ok(await p.locator("#reset").isVisible());
   await p.evaluate(()=>{afterbloomV1.sim.state.ended=true;afterbloomV1.sim.state.endReason="extinct";afterbloomV1.step(.025)});
   assert.ok(await p.locator("#terminal").isVisible());assert.equal(await p.locator("#terminal").textContent(),"COLONY EXTINCT");assert.ok(await p.locator("#reset").isVisible());
   assert.deepEqual(errors,[]);console.log("PASS",width,"auto isolation, immediate cancellation, real restart gesture, expiry, fresh seed, terminal, v0 save");
   await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
