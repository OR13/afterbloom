import * as THREE from "../vendor/three/three.module.min.js";
import {createWorld} from "./world.js?v=performance4";
import {createAtmosphere} from "./weather.js?v=performance4";

const sim=window.afterbloomSim;
const $=id=>document.getElementById(id), viewport=$("viewport"), reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
let renderer, scene, camera, world, atmosphere, stopped=false, last=0, frame=0, accum=0;
let manualOffset=0, lastPos=null, lastSave=-1, lastUI=-1, joystick={x:0,z:0,id:null}, lookDrag=null, dragging=false;
const keys=new Set(), T=4;
const focus=()=>viewport.focus({preventScroll:true});
const showNotice=(text)=>{$("noticeText").textContent=text;$("notice").hidden=false;};
const isAuto=()=>!!(sim.state?.v1Auto||sim.manual.pending==="auto");
let restartUntil=0,armed=false,deadline=0,holdTimer=0,lastTap=null;
const zoomTouches=new Map();
let pinchSpan=0,pinchGesture=false,overviewHeading=null,overviewYard=null,overviewBounds=null,overviewFit=null;
function islandBounds(land){
  const yard=world?.root.children.find(g=>g.name.startsWith("Yard /"));
  if(overviewYard!==yard||!overviewBounds){
    overviewYard=yard;overviewFit=null;
    const box=new THREE.Box3();
    // Frame the generated coast, not just logical grid centers. Static mesh
    // positions are in world metres; cached until the yard is regenerated.
    for(const g of yard?.children||[]){
      if(!/ (soil|rock|metal|landfill)$/.test(g.name)||!g.geometry)continue;
      if(!g.geometry.boundingBox)g.geometry.computeBoundingBox();
      box.union(g.geometry.boundingBox);
    }
    if(box.isEmpty()){
      for(const c of land){box.expandByPoint(new THREE.Vector3(c.x*T-T/2,0,c.y*T-T/2));box.expandByPoint(new THREE.Vector3(c.x*T+T/2,4,c.y*T+T/2));}
    }
    overviewBounds=box;
  }
  return overviewBounds;
}
// Fit a more oblique diorama view to the actual visible ground, cliff and
// scrapyard geometry. The old axis-aligned box and steep near-top-down
// camera obscured relief and made different headlands read as square tiles.
// Compute once per static mesh/heading/aspect, not once per animation frame.
function fitOverview(heading,land){
  const bounds=islandBounds(land),aspect=camera.aspect;
  if(overviewFit&&overviewFit.heading===heading&&overviewFit.aspect===aspect)return overviewFit;
  const sn=Math.sin(heading),cs=Math.cos(heading),rise=.75,back=Math.sqrt(1-rise*rise);
  const basisR=new THREE.Vector3(cs,0,-sn),basisU=new THREE.Vector3(-sn*rise,back,-cs*rise),basisB=new THREE.Vector3(sn*back,rise,cs*back);
  // Exact support is enclosed by fine world-space boxes emitted alongside
  // the yard. Their corners bound every linear camera projection. Unlike
  // a full scan of all static mesh triangles, fitting is cheap on each
  // atomic update and cannot crop real land.
  const envelope=world.overviewEnvelope;
  const visit=fn=>{
    if(!envelope?.length){for(const x of [bounds.min.x,bounds.max.x])for(const y of [Math.max(-1.5,bounds.min.y),bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])fn(x,y,z);return;}
    for(let i=0;i<envelope.length;i+=6){
     const x0=envelope[i],y0=envelope[i+1],z0=envelope[i+2],x1=envelope[i+3],y1=envelope[i+4],z1=envelope[i+5];
     fn(x0,y0,z0);fn(x0,y0,z1);fn(x0,y1,z0);fn(x0,y1,z1);
     fn(x1,y0,z0);fn(x1,y0,z1);fn(x1,y1,z0);fn(x1,y1,z1);
    }
  };
  let r0=Infinity,r1=-Infinity,u0=Infinity,u1=-Infinity,b0=Infinity,b1=-Infinity;
  visit((x,y,z)=>{const r=cs*x-sn*z,u=-sn*rise*x+back*y-cs*rise*z,b=sn*back*x+rise*y+cs*back*z;r0=Math.min(r0,r);r1=Math.max(r1,r);u0=Math.min(u0,u);u1=Math.max(u1,u);b0=Math.min(b0,b);b1=Math.max(b1,b);});
  const rc=(r0+r1)*.5,uc=(u0+u1)*.5,bc=(b0+b1)*.5;
  const target=basisR.multiplyScalar(rc).addScaledVector(basisU,uc).addScaledVector(basisB,bc);
  const tan=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),limitX=.83*tan*aspect,limitY=.80*tan;
  let depth=14;
  visit((x,y,z)=>{const r=cs*x-sn*z-rc,u=-sn*rise*x+back*y-cs*rise*z-uc,b=sn*back*x+rise*y+cs*back*z-bc;depth=Math.max(depth,b+Math.max(Math.abs(r)/limitX,Math.abs(u)/limitY));});
  overviewFit={heading,aspect,target,height:depth*rise,distance:depth*back};return overviewFit;
}
const autoZoom=()=>Math.max(0,Math.min(1,Number(sim.state?.v1AutoZoom)||0));
function zoomBy(delta){
  if(!isAuto()||!sim.state||!Number.isFinite(delta))return false;
  const previous=autoZoom(),next=Math.max(0,Math.min(1,previous+delta));
  if(previous===0&&next>0)overviewHeading=sim.manual.yaw;
  sim.state.v1AutoZoom=next;if(next===0)overviewHeading=null;
  return next!==previous;
}
function touchSpan(){if(zoomTouches.size!==2)return 0;const [a,b]=[...zoomTouches.values()];return Math.hypot(a.x-b.x,a.y-b.y);}

const restart=$("reset");
function resetFace(){const q=restart.querySelector("canvas").getContext("2d");q.clearRect(0,0,13,13);q.fillStyle=armed?"#ff995d":"#b2c3c9";["0000111110000","0001000001000","0010000000100","0100000000010","0100000000010","0100000000010","1111100000010","0000000000010","0000000000100","0001000001000","0000111110000"].forEach((row,y)=>[...row].forEach((pixel,x)=>{if(pixel==="1")q.fillRect(x,y+1,1,1)}));restart.setAttribute("aria-label",armed?"Confirm restart":"Restart");}
function revealRestart(){restartUntil=performance.now()+8000;restart.hidden=false;resetFace();}
function refreshRestart(){restart.hidden=!(sim.state?.ended||performance.now()<restartUntil);}
function clearManual(){keys.clear();joystick={x:0,z:0,id:null};$("stick").style.transform="";lookDrag=null;dragging=false;lastTap=null;zoomTouches.clear();pinchSpan=0;pinchGesture=false;clearTimeout(holdTimer);sim.manual.x=sim.manual.z=0;if(document.pointerLockElement)document.exitPointerLock();}
function modeUI(){const active=isAuto();document.body.classList.toggle("auto",active);document.body.classList.toggle("ended",!!sim.state?.ended);$("auto").setAttribute("aria-pressed",String(active));$("auto").textContent=active?"AUTO ON":"AUTO";$("auto").setAttribute("aria-label",active?"Turn autonomous mode off (scroll or pinch to zoom)":"Turn autonomous mode on");$("auto").title=active?"Scroll / pinch to zoom · − / + keys":"Autonomous mode";}
const ray=new THREE.Raycaster();
function emptyBackground(e){if(!camera||!world)return false;const r=renderer.domElement.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);world.root.updateMatrixWorld(true);const limit=ray.ray.direction.y<-.00001?(-1.5-ray.ray.origin.y)/ray.ray.direction.y:Infinity;return !ray.intersectObject(world.root,true).some(h=>h.object.isMesh&&h.distance<limit+.4&&h.object.visible&&(!h.object.parent||h.object.parent.visible));}
let interacted=false;
function hideGuide(){if(interacted)return;interacted=true;$("guide").style.opacity="0";}
function updateInput(){
  if(isAuto()||sim.state?.ended){sim.manual.x=sim.manual.z=0;return;}
  const x=(keys.has("KeyD")||keys.has("ArrowRight")?1:0)-(keys.has("KeyA")||keys.has("ArrowLeft")?1:0)+joystick.x;
  const z=(keys.has("KeyS")||keys.has("ArrowDown")?1:0)-(keys.has("KeyW")||keys.has("ArrowUp")?1:0)+joystick.z;
  const length=Math.max(1,Math.hypot(x,z));sim.manual.x=x/length;sim.manual.z=z/length;
  if(Math.abs(x)+Math.abs(z)>0.1)hideGuide();
}
function act(){if(isAuto())return false;hideGuide();return sim.act();}
function auto(){hideGuide();clearManual();const value=sim.toggleAuto();modeUI();return value;}
function view(){if(isAuto())return sim.firstPerson;hideGuide();sim.setView(!sim.firstPerson);$("reticle").style.opacity=sim.firstPerson?".45":"0";return sim.firstPerson;}
function turn(dx,dy,sensitivity=.004){
  if(isAuto())return;
  sim.look(sim.manual.yaw-dx*sensitivity,sim.manual.pitch-dy*sensitivity);
  if(Math.abs(dx)+Math.abs(dy)>2)hideGuide();
}
function installControls(canvas){
  const movement=new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight"]);
  addEventListener("keydown",e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.target instanceof HTMLButtonElement||e.target instanceof HTMLAnchorElement)return;
    if(e.code==="KeyR"&&!e.repeat){e.preventDefault();revealRestart();return;}
    if(e.code==="Tab"&&!e.repeat&&e.target===viewport){e.preventDefault();auto();return;}
    if(isAuto()){
      if(["Minus","NumpadSubtract","Equal","NumpadAdd"].includes(e.code)){e.preventDefault();zoomBy((e.code==="Minus"||e.code==="NumpadSubtract") ? .12 : -.12);}
      return;
    }
    if(movement.has(e.code)){e.preventDefault();keys.add(e.code);updateInput();}
    else if(!e.repeat){
      if(e.code==="KeyE"||e.code==="Space"){e.preventDefault();act();}
      else if(e.code==="Tab"){e.preventDefault();auto();}
      else if(e.code==="KeyV"){e.preventDefault();view();}
      else if(e.code==="Escape"){if(document.pointerLockElement)document.exitPointerLock();keys.clear();updateInput();}
    }
  });
  addEventListener("keyup",e=>{keys.delete(e.code);updateInput()});
  addEventListener("blur",()=>{keys.clear();joystick.x=joystick.z=0;updateInput()});
  // Desktop clicks engage true mouse look if the browser grants it, but
  // drag-to-look works without permission and is the default on touch.
  canvas.addEventListener("wheel",e=>{
    if(!isAuto())return;
    e.preventDefault();const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
    zoomBy(Math.max(-.28,Math.min(.28,dy*.0018)));
  },{passive:false});
  canvas.addEventListener("pointerdown",e=>{
    if(e.button!==0&&e.pointerType==="mouse")return;
    if(isAuto()&&e.pointerType==="touch"){
      zoomTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(zoomTouches.size>1){pinchGesture=true;pinchSpan=touchSpan();lookDrag=null;dragging=false;lastTap=null;clearTimeout(holdTimer);canvas.setPointerCapture?.(e.pointerId);e.preventDefault();return;}
    }
    focus();dragging=true;lookDrag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false,type:e.pointerType,started:performance.now()};
    canvas.setPointerCapture?.(e.pointerId);e.preventDefault();
    clearTimeout(holdTimer);
    if(e.pointerType==="touch"&&emptyBackground(e))holdTimer=setTimeout(()=>{if(lookDrag?.id===e.pointerId&&!lookDrag.moved){lookDrag.moved=true;revealRestart();}},700);
  });
  canvas.addEventListener("pointermove",e=>{
    if(isAuto()&&zoomTouches.has(e.pointerId)){
      zoomTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pinchGesture){const newSpan=touchSpan();if(pinchSpan>2&&newSpan>2)zoomBy(-Math.log(newSpan/pinchSpan)*.88);pinchSpan=newSpan;e.preventDefault();return;}
    }
    if(document.pointerLockElement===canvas){turn(e.movementX,e.movementY,.0026);return;}
    if(!lookDrag||lookDrag.id!==e.pointerId)return;
    const dx=e.clientX-lookDrag.x,dy=e.clientY-lookDrag.y;
    if(Math.hypot(e.clientX-lookDrag.sx,e.clientY-lookDrag.sy)>5){lookDrag.moved=true;clearTimeout(holdTimer);}
    turn(dx,dy,e.pointerType==="touch"?.006:.0045);
    lookDrag.x=e.clientX;lookDrag.y=e.clientY;
  });
  const endLook=e=>{
    if(zoomTouches.has(e.pointerId)){
      zoomTouches.delete(e.pointerId);
      if(pinchGesture){pinchSpan=0;clearTimeout(holdTimer);if(!zoomTouches.size)pinchGesture=false;return;}
    }
    clearTimeout(holdTimer);if(lookDrag?.id!==e.pointerId)return;
    if(!isAuto()&&lookDrag.type==="touch"&&!lookDrag.moved&&e.type==="pointerup"&&performance.now()-lookDrag.started<300){
      const tap={x:e.clientX,y:e.clientY,t:performance.now()};
      if(lastTap&&tap.t-lastTap.t<350&&Math.hypot(tap.x-lastTap.x,tap.y-lastTap.y)<32){lastTap=null;view();}
      else lastTap=tap;
    }
    const lock=!isAuto()&&lookDrag.type==="mouse"&&!lookDrag.moved&&e.type==="pointerup"&&canvas.requestPointerLock;
    lookDrag=null;dragging=false;
    if(lock&&!document.pointerLockElement){try{const result=canvas.requestPointerLock();result?.catch?.(()=>{});}catch{}}
  };
  canvas.addEventListener("pointerup",endLook);canvas.addEventListener("pointercancel",endLook);canvas.addEventListener("lostpointercapture",endLook);
  canvas.addEventListener("contextmenu",e=>{e.preventDefault();if(emptyBackground(e))revealRestart();});
  document.addEventListener("pointerlockchange",()=>{if(!document.pointerLockElement){keys.clear();updateInput()}});
  const pad=$("drive"),stick=$("stick");
  function padMove(e){
    if(isAuto()||joystick.id!==e.pointerId)return;
    const r=pad.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/(r.width*.32),dz=(e.clientY-r.top-r.height/2)/(r.height*.32);
    const magnitude=Math.max(1,Math.hypot(dx,dz));joystick.x=dx/magnitude;joystick.z=dz/magnitude;
    stick.style.transform="translate("+(joystick.x*32)+"px,"+(joystick.z*32)+"px)";updateInput();e.preventDefault();
  }
  pad.addEventListener("pointerdown",e=>{if(isAuto())return;joystick.id=e.pointerId;pad.setPointerCapture(e.pointerId);padMove(e)});
  pad.addEventListener("pointermove",padMove);
  function padEnd(e){if(joystick.id!==e.pointerId)return;joystick={x:0,z:0,id:null};stick.style.transform="";updateInput();}
  pad.addEventListener("pointerup",padEnd);pad.addEventListener("pointercancel",padEnd);pad.addEventListener("lostpointercapture",padEnd);
  $("act").onclick=()=>{act();focus()};$("auto").onclick=()=>{auto();focus()};
  resetFace();
  restart.onclick=()=>{
    if(restart.hidden)return;
    clearTimeout(deadline);
    if(!armed){armed=true;revealRestart();deadline=setTimeout(()=>{armed=false;resetFace()},3500);return;}
    const wasAuto=isAuto();armed=false;restartUntil=0;clearManual();sim.reset();
    if(wasAuto){sim.state.v1Auto=true;sim.manual.pending=null;}
    sim.save();$("notice").hidden=true;overviewHeading=null;lastPos=null;lastSave=-1;lastUI=-1;resetFace();refreshRestart();modeUI();focus();
  };
}
function viewCamera(dt){
  const b=sim.player;if(!b)return;
  const next=new THREE.Vector3(b.x*T,world.surfaceHeight(b.x*T,b.y*T)+1.03,b.y*T);
  if(isAuto()&&lastPos){
    const dx=next.x-lastPos.x,dz=next.z-lastPos.z;
    if(Math.hypot(dx,dz)>.001){
      const heading=Math.atan2(-dx,-dz),delta=Math.atan2(Math.sin(heading-sim.manual.yaw),Math.cos(heading-sim.manual.yaw));
      sim.look(sim.manual.yaw+delta*Math.min(1,dt*3.2),sim.manual.pitch+(.04-sim.manual.pitch)*Math.min(1,dt*1.5));
    }
  }
  const yaw=sim.manual.yaw,pitch=sim.manual.pitch;
  if(lastPos){const speed=next.distanceTo(lastPos)/Math.max(.001,dt);manualOffset+=Math.min(speed,7)*dt*3.9;
    next.y+=reduced?0:Math.min(.027,speed*.005)*Math.sin(manualOffset);}
  lastPos=next.clone();camera.rotation.order="YXZ";
  const zoom=isAuto()?autoZoom():0;
  if(zoom>0){
    // Camera-only zoom: from the active chassis to a real bird's-eye view.
    // Use a stable heading so the island does not spin with every robot turn.
    overviewHeading??=yaw;const heading=overviewHeading,land=sim.state.land;
    const fit=fitOverview(heading,land),target=fit.target,farHeight=fit.height,farDistance=fit.distance;
    const blend=THREE.MathUtils.smoothstep(zoom,0,.9);
    const center=next.clone().lerp(target,blend);
    const height=THREE.MathUtils.lerp(.32,farHeight,Math.pow(zoom,.85));
    const back=THREE.MathUtils.lerp(.7,farDistance,zoom);
    camera.position.set(center.x+Math.sin(heading)*back,center.y+height,center.z+Math.cos(heading)*back);
    const cell=sim.deck(Math.round(camera.position.x/T),Math.round(camera.position.z/T));
    const safeY=world.surfaceHeight(camera.position.x,camera.position.z)+(cell?.t>=0?7:.4);
    camera.position.y=Math.max(camera.position.y,safeY);
    const closeAim=next.clone().add(new THREE.Vector3(-Math.sin(yaw)*1.4,Math.sin(pitch)*1.3,-Math.cos(yaw)*1.4));
    camera.lookAt(closeAim.lerp(target,blend));
  }else if(sim.firstPerson){
    camera.position.copy(next);camera.rotation.set(pitch,yaw,0,"YXZ");camera.up.set(0,1,0);
  }else{
    const center=next.clone().add(new THREE.Vector3(0,.20,0)),
      offset=new THREE.Vector3(Math.sin(yaw)*3.1,1.6,Math.cos(yaw)*3.1);
    // A third-person camera must not be inside an intervening wall.
    let fraction=1;
    for(let f=.18;f<=1;f+=.13){const p=center.clone().addScaledVector(offset,f);
      const cell=sim.deck(Math.round(p.x/T),Math.round(p.z/T));
      if((cell&&cell.t>=0)||p.y<world.surfaceHeight(p.x,p.z)+.25){fraction=Math.max(.15,f-.15);break;}}
    camera.position.copy(center).addScaledVector(offset,fraction);
    camera.lookAt(center.clone().add(new THREE.Vector3(-Math.sin(yaw)*1.4,Math.sin(pitch)*1.3,-Math.cos(yaw)*1.4)));
  }
}
function refreshUI(){
  const S=sim.state,b=sim.player;if(!b)return;
  $("unitName").textContent="UNIT "+String(b.unitId??1).padStart(2,"0")+(b.look?.name?" / "+b.look.name.toUpperCase():"");
  const phase=((S.age%240)+240)%240, mins=Math.floor((phase/240*1440+360)%1440);
  $("clock").textContent=String(Math.floor(mins/60)).padStart(2,"0")+":"+String(mins%60).padStart(2,"0");
  $("health").value=Math.max(0,Math.min(1,b.health??1));$("healthText").textContent=Math.round($("health").value*100)+"%";
  $("activity").textContent=sim.inspect();modeUI();
  const weather=S.weather?.phase?.toUpperCase()??"CALM";
  $("signal").textContent=(S.until>S.age&&S.message?S.message:"")+((S.until>S.age&&S.message)? " · ":"")+weather;
  refreshRestart();$("terminal").hidden=!S.ended;$("terminal").textContent=S.ended?(S.endReason==="extinct"?"COLONY EXTINCT":"COLONY STRANDED"):"";
  if(S.ended)$("activity").textContent=sim.inspect();
}
function resize(){
  const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);
  camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();atmosphere.resize(w,h);
}
function animate(ms){
  if(stopped)return;
  frame=requestAnimationFrame(animate);
  const dt=last?Math.min(.08,(ms-last)/1000):.016;last=ms;
  if(document.hidden)return;
  // Actual sim is independent of renderer cadence. Each movement and
  // hazard advances bounded steps; never accumulate background time.
  // Critical terrain changes publish with their exact support before any
  // further simulation movement. The camera, weather and renderer keep
  // running at display cadence; no wall-time debt after the worker swap.
  if(world.performance.criticalPending)accum=0;
  else{
    accum=Math.min(.10,accum+dt);
    while(accum>=.025){sim.update(.025);accum-=.025;if(world.needsTopologyRefresh()){accum=0;break;}}
  }
  const S=sim.state;
  world.update(dt,S.age,true);viewCamera(dt);atmosphere.update(dt,S.age);atmosphere.render();
  if(ms-lastUI>100){refreshUI();lastUI=ms;}
  if(S.age-lastSave>3){sim.save();lastSave=S.age;}
}
window.afterbloomV1={
  get ready(){return !!atmosphere&&!stopped},sim,
  get renderer(){return renderer},get scene(){return scene},get camera(){return camera},
  get world(){return world},get atmosphere(){return atmosphere},
  drive(x,z){if(!isAuto()){sim.manual.x=x;sim.manual.z=z}},
  look(yaw,pitch){sim.look(yaw,pitch)},
  step(seconds){
    for(let left=seconds;left>0;left-=.025)sim.update(Math.min(.025,left));
    world.update(.025,sim.state.age);viewCamera(.025);atmosphere.update(.025,sim.state.age);atmosphere.render();refreshUI();
  },
  act,auto,view,reset(seed){sim.reset(seed);lastPos=null;overviewHeading=null;refreshUI()},
  pause(){stopped=true;cancelAnimationFrame(frame)},
  resume(){if(stopped){stopped=false;last=0;frame=requestAnimationFrame(animate)}}
};
try{
  await sim.ready;
  renderer=new THREE.WebGLRenderer({antialias:false,alpha:false,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.035,230);
  viewport.append(renderer.domElement);
  installControls(renderer.domElement);
  world=createWorld({scene,THREE,sim,renderer});
  atmosphere=createAtmosphere({THREE,scene,renderer,camera,sim,world});
  resize();
  addEventListener("resize",resize);
  addEventListener("pagehide",()=>sim.save());
  document.addEventListener("visibilitychange",()=>{last=0;keys.clear();joystick.x=joystick.z=0;updateInput();sim.save();});
  renderer.domElement.addEventListener("webglcontextlost",e=>{
    e.preventDefault();window.afterbloomV1.pause();sim.save();
    showNotice("SENSOR LINK INTERRUPTED. COLONY SAVED. RELOAD TO RECONNECT, OR OPEN V0.");
  });
  renderer.domElement.addEventListener("webglcontextrestored",()=>{location.reload()});
  if(matchMedia("(pointer:coarse)").matches)$("guide").textContent="LEFT STICK · DRAG VIEW · DOUBLE TAP CAMERA";
  world.update(.016,sim.state.age);viewCamera(.016);atmosphere.update(.016,sim.state.age);atmosphere.render();refreshUI();
  $("loading").hidden=true;frame=requestAnimationFrame(animate);
}catch(error){
  console.error(error);$("loading").hidden=true;
  showNotice("SENSOR LINK UNAVAILABLE. V0 REMAINS PLAYABLE.");
}
