// Lighting regression through the actual WebGL entrypoint. Use an ephemeral
// browser context; the test does not touch any user's saved colony.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const url=process.argv[2]||'http://127.0.0.1:8127/v1/';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  for(const viewport of [{width:1200,height:800},{width:390,height:844}]){
   const page=await browser.newPage({viewport,hasTouch:viewport.width<400,isMobile:viewport.width<400}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader'))errors.push(m.text())});
   await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
   await page.goto(url);await page.waitForFunction(()=>afterbloomV1?.ready);
   for(const seed of [19,777,25]){
    const result=await page.evaluate(async seed=>{
     const a=afterbloomV1,THREE=await import(new URL('vendor/three/three.module.min.js',location.href));
     a.reset(seed);a.step(0);const s=a.sim.state,r=a.world.root,b=a.sim.player;
     s.age=180;s.weather.phase='calm';s.weather.severity=.08;a.step(0);
     const sun=r.getObjectByName('Island sky key'),torch=r.getObjectByName('Unit inspection lamp'),lamps=[];
     r.traverse(o=>{if(o.userData.practicalLamp)lamps.push(o)});
     const snap=()=>({key:lamps.map(o=>o.userData.fixtureKey),pos:lamps.map(o=>o.position.toArray()),
      sun:sun.position.toArray(),target:sun.target.position.toArray(),
      shadow:[sun.shadow.camera.left,sun.shadow.camera.right,sun.shadow.camera.top,sun.shadow.camera.bottom]});
     const old=snap(),firstTorch=torch.position.toArray(),sh=sun.shadow.camera;
     sh.updateMatrixWorld(true);let extent=0;
     // Full nominal island and coastal apron, even when viewed from far over
     // the colony, must remain inside the sun shadow atlas.
     const top=Math.max(10,...a.world.lifecycle.buildings.map(q=>q.level+q.top));
     for(const c of s.land)for(const h of [-1.5,top])for(const dx of [-3.8,3.8])for(const dz of [-3.8,3.8]){
      const p=new THREE.Vector3(c.x*4+dx,h,c.y*4+dz).project(sh);
      extent=Math.max(extent,Math.abs(p.x),Math.abs(p.y));
     }
     // Hex mantle and raised masses can extend well past nominal cells.
     const yard=r.children.find(o=>o.name.startsWith('Yard /')),v=new THREE.Vector3();
     for(const g of yard.children){if(!/ (soil|rock|metal|landfill)$/.test(g.name))continue;const pos=g.geometry.attributes.position;
       for(let i=0;i<pos.count;i++){if(pos.getY(i)<-1.5)continue;v.fromBufferAttribute(pos,i).project(sh);extent=Math.max(extent,Math.abs(v.x),Math.abs(v.y));}}
     const free=s.land.filter(c=>a.sim.isWalkable(c));
     for(const c of free.slice(0,5)){b.x=c.x;b.y=c.y;s.age+=.04;a.world.update(.04,s.age);}
     const later=snap(),movedTorch=torch.position.toArray();
     s.v1Auto=true;s.v1AutoZoom=.95;
     let actor;r.traverse(o=>{if(o.userData.unitId===b.unitId&&o.userData.prefab?.startsWith('bot:'))actor=o});
     const next=free.slice(5).find(c=>c.x!==b.x||c.y!==b.y);
     if(!next||!actor)throw Error('Missing accessible robot movement fixture');
     b.x=next.x;b.y=next.y;a.world.update(.025,s.age+=.025);
     const ex=-Math.sin(actor.rotation.y),ez=-Math.cos(actor.rotation.y),ax=torch.position.x-b.x*4,az=torch.position.z-b.y*4,span=Math.hypot(ax,az);
     const headingError=Math.hypot(ex-ax/span,ez-az/span),live=lamps.filter(o=>o.userData.fixtureKey&&o.intensity>.02);
     const keyOf=f=>`${f.c.x},${f.c.y},${f.c.t},${f.c.born??0}`;
     const found=a.world.fixtures.find(f=>live.some(o=>o.userData.fixtureKey===keyOf(f)));
     let fade=null;
     if(found){
      const key=keyOf(found),l=live.find(o=>o.userData.fixtureKey===key),initial=l.intensity;found.c.health=0;
      for(let j=0;j<40;j++)a.world.update(.025,s.age+=.025);
      fade=[initial,l.userData.fixtureKey===key?l.intensity:0];
     }
     a.step(0);const gl=a.renderer.getContext();gl.finish();
     return {seed,extent,stable:JSON.stringify(old)===JSON.stringify(later),moved:!firstTorch.every((v,i)=>v===movedTorch[i]),
      occluded:torch.castShadow,headingError,span,active:live.length,fade,glError:gl.getError()};
    },seed);
    assert(result.extent<1.001,'Sun shadow atlas does not encompass the island');
    assert(result.stable,'Practical or sky lights jumped as the robot moved');
    assert(result.moved,'Physical inspection light did not move with robot');
    assert(result.occluded,'Inspection light does not cast shadows');
    assert(result.span>.2&&result.span<.75&&result.headingError<1e-6,'Inspection light not mounted in current forward heading');
    assert(result.fade&&result.fade[1]<result.fade[0]*.05,'Failed fixture did not fade or switch off');
    assert.equal(result.glError,0,'Lighting caused WebGL error');
    assert.deepEqual(errors,[],'Runtime/shader errors');
    console.log(viewport.width,result);
   }
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
