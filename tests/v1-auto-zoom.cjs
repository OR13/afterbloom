// Camera zoom is the only new input accepted during autonomous operation.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 for(const width of [1200,390,320]){
  const mobile=width<500,p=await b.newPage({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile}),errors=[];
  p.on("pageerror",e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await p.goto(process.argv[2]||'http://127.0.0.1:8127/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
  await p.evaluate(()=>{afterbloomV1.reset(19);afterbloomV1.step(.025)});
  await p.locator('#auto').click();await p.evaluate(()=>afterbloomV1.step(.025));
  const state=()=>p.evaluate(()=>{const a=afterbloomV1,s=a.sim.state,b=a.sim.player;const g=a.world.root.children[0].children.find(o=>o.name==='bot'&&o.userData.unitId===b.unitId);
    const camera=a.camera;camera.updateMatrixWorld();let maxX=0,maxY=0;
    for(const c of s.land){for(const dx of [-1.95,1.95])for(const dz of [-1.95,1.95]){const x=c.x*4+dx,z=c.y*4+dz,v=camera.position.clone().set(x,a.world.surfaceHeight(x,z),z).project(camera);if(Number.isFinite(v.x+v.y)){maxX=Math.max(maxX,Math.abs(v.x));maxY=Math.max(maxY,Math.abs(v.y));}}}
    let coastX=0,coastY=0;
    if((s.v1AutoZoom||0)>.99){const yard=a.world.root.children.find(g=>g.name.startsWith("Yard /")),v=camera.position.clone();
      for(const g of yard.children){if(!/ (soil|rock|metal|landfill)$/.test(g.name))continue;const positions=g.geometry.attributes.position;
        for(let i=0;i<positions.count;i++){if(positions.getY(i)<-1.5)continue;v.fromBufferAttribute(positions,i).project(camera);coastX=Math.max(coastX,Math.abs(v.x));coastY=Math.max(coastY,Math.abs(v.y));}}}
    return {maxX,maxY,coastX,coastY,zoom:s.v1AutoZoom||0,auto:s.v1Auto,cam:camera.position.toArray(),player:[b.x,b.y],inputs:[a.sim.manual.x,a.sim.manual.z],first:a.sim.firstPerson,visible:g?.visible,age:s.age,reset:!document.getElementById('reset').hidden,gl:a.renderer.getContext().getError()}});
  const before=await state();assert.equal(before.zoom,0);assert.ok(before.auto);
  if(mobile){
    const c=await p.context().newCDPSession(p),x=width/2,y=430;
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:x-115,y},{id:2,x:x+115,y}]});
    await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x-20,y},{id:2,x:x+20,y}]});
    await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();
  }else{await p.mouse.move(width/2,430);for(let j=0;j<5;j++)await p.mouse.wheel(0,200);}
  await p.evaluate(()=>afterbloomV1.step(.025));
  const out=await state();assert.ok(out.zoom>.8&&out.cam[1]>before.cam[1]+10,"pulls up over whole island");assert.ok(out.visible&&out.first&&out.auto&&!out.reset);assert.ok(out.maxX<1&&out.maxY<1,"whole land footprint fits at maximum zoom");assert.ok(out.coastX<1&&out.coastY<1,"actual coastal and industrial mesh fits at maximum zoom");
  assert.deepEqual(out.inputs,[0,0]);assert.equal(out.gl,0);assert.deepEqual(await p.locator("button:visible").evaluateAll(a=>a.map(n=>n.id)),["auto"]);
  await p.screenshot({path:'/tmp/ab-zoom-'+width+'.png'});
  // Returning to manual keeps the robot, but restores its sensor view.
  await p.locator('#auto').click();await p.evaluate(()=>afterbloomV1.step(.025));const manual=await state();assert.ok(!manual.auto&&manual.cam[1]<out.cam[1]-10&&!manual.visible);
  await p.locator('#auto').click();await p.evaluate(()=>afterbloomV1.step(.025));assert.ok((await state()).cam[1]>manual.cam[1]+10);
  // Zoom back in on desktop and mobile with an actual input gesture.
  if(mobile){const c=await p.context().newCDPSession(p),x=width/2,y=430;
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:x-20,y},{id:2,x:x+20,y}]});
    await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x-115,y},{id:2,x:x+115,y}]});
    await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();
  }else{for(let j=0;j<9;j++)await p.keyboard.press('Equal');}
  await p.evaluate(()=>afterbloomV1.step(.025));const returned=await state();assert.ok(returned.zoom<.01&&returned.cam[1]<out.cam[1]-10&&!returned.visible);
  assert.deepEqual(errors,[]);await p.close();console.log('PASS actual auto zoom and control isolation',width,{before,out,returned});
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
