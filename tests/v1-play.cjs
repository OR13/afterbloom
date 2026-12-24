// Actual v1 HTTP browser entry-point; the separate v0 storage is untouched.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const http=require("node:http");
const fs=require("node:fs/promises");
const path=require("node:path");
(async()=>{
 let server,base=process.argv[2];const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".json":"application/json"};
 if(!base){const root=process.cwd();server=http.createServer(async(req,res)=>{
   try{const url=new URL(req.url,"http://localhost");let f=path.resolve(root,"."+url.pathname);if(f!==root&&!f.startsWith(root+path.sep))throw Error("path");
   if((await fs.stat(f)).isDirectory())f=path.join(f,"index.html");
   res.setHeader("Content-Type",types[path.extname(f)]||"application/octet-stream");res.end(await fs.readFile(f));}
   catch{res.statusCode=404;res.end("Not found")}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 base="http://127.0.0.1:"+server.address().port+"/v1/";}
 const browser=await chromium.launch({channel:"chrome"});
 try{
  for(const width of [1200,390]){
   const mobile=width<500,p=await browser.newPage({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile});
   const errors=[],failed=[];p.on("pageerror",e=>errors.push(e.message));p.on("response",r=>{if(r.status()>=400)failed.push(r.url())});
   await p.addInitScript(()=>{window.requestAnimationFrame=()=>0;localStorage.setItem("afterbloom-waste-1","v0-unchanged-fixture");});
   await p.goto(base);await p.waitForFunction(()=>window.afterbloomV1?.ready,{timeout:60000});
   const initial=await p.evaluate(()=>{
      const a=afterbloomV1;a.reset(19);a.step(.05);const s=a.sim,b=s.player;
      const n=[[1,0],[-1,0],[0,1],[0,-1]].find(([x,y])=>s.isWalkable(s.deck(b.x+x,b.y+y)));
      if(!n)throw Error("No drive fixture");
      a.look(Math.atan2(-n[0],-n[1]),0);
      return {x:b.x,y:b.y,n,seed:s.state.seed,view:s.firstPerson};
   });
   assert.ok(initial.view);
   if(mobile){
    const session=await p.context().newCDPSession(p);
    const box=await p.locator("#drive").boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y:y-25,id:1}]});
    await p.evaluate(()=>afterbloomV1.step(.65));
    await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await session.detach();
   }else{
    await p.keyboard.down("KeyW");await p.evaluate(()=>afterbloomV1.step(.65));await p.keyboard.up("KeyW");
   }
   const moved=await p.evaluate(()=>{const a=afterbloomV1,b=a.sim.player;return {x:b.x,y:b.y,age:a.sim.state.age,cam:a.camera.position.toArray()}});
   assert.ok(Math.hypot(moved.x-initial.x,moved.y-initial.y)>.15,"real bot moved");
   assert.ok(Math.hypot(moved.cam[0]-moved.x*4,moved.cam[2]-moved.y*4)<.05,"sensor follows bot");
   if(mobile){
     await p.touchscreen.tap(width/2,220);await p.touchscreen.tap(width/2,220);
   }else{await p.locator("#viewport").focus();await p.keyboard.press("KeyV");}await p.evaluate(()=>afterbloomV1.step(.05));
   assert.ok(!(await p.evaluate(()=>afterbloomV1.sim.firstPerson)));
   if(mobile){
     await p.touchscreen.tap(width/2,220);await p.touchscreen.tap(width/2,220);
   }else{await p.locator("#viewport").focus();await p.keyboard.press("KeyV");}await p.evaluate(()=>afterbloomV1.step(.05));
   const collision=await p.evaluate(()=>{
      const a=afterbloomV1,s=a.sim,b=s.player;
      const dirs=[[1,0],[-1,0],[0,1],[0,-1]], c=s.state.land.find(c=>s.isWalkable(c)&&dirs.some(([x,y])=>!s.isWalkable(s.deck(c.x+x,c.y+y))));
      const d=dirs.find(([x,y])=>!s.isWalkable(s.deck(c.x+x,c.y+y)));
      b.x=c.x;b.y=c.y;a.look(Math.atan2(-d[0],-d[1]),0);a.drive(0,-1);a.step(1.25);a.drive(0,0);
      return {x:b.x,y:b.y,cell:c,valid:s.isWalkable(s.deck(Math.round(b.x),Math.round(b.y)))};
   });
   assert.ok(collision.valid&&Math.hypot(collision.x-collision.cell.x,collision.y-collision.cell.y)<.51,"water/wall collision");
   const storage=await p.evaluate(()=>{afterbloomV1.sim.save();return {v0:localStorage.getItem("afterbloom-waste-1"),v1:JSON.parse(localStorage.getItem("afterbloom-v1-1"))}});
   assert.equal(storage.v0,"v0-unchanged-fixture");
   assert.ok(storage.v1.v1Player);
   await p.reload();await p.waitForFunction(()=>afterbloomV1?.ready,{timeout:60000});
   assert.equal(await p.evaluate(()=>afterbloomV1.sim.state.age),storage.v1.age);
   console.log("PASS",width,"actual movement, camera, collision, saved colony, separate v0",moved);
   assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
   await p.close();
  }
 }finally{await browser.close();if(server)server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
