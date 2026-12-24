import * as THREE from "../vendor/three/three.module.min.js";
import {createWorld} from "./world.js";
import {createAtmosphere} from "./weather.js";

const sim=window.afterbloomSim;
const $=id=>document.getElementById(id), viewport=$("viewport"), reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
let renderer, scene, camera, world, atmosphere, stopped=false, last=0, frame=0, accum=0;
let manualOffset=0, lastPos=null, lastSave=-1, lastUI=-1, joystick={x:0,z:0,id:null}, lookDrag=null, dragging=false;
const keys=new Set(), T=4;
const focus=()=>viewport.focus({preventScroll:true});
const showNotice=(text)=>{$("notice").textContent=text;$("notice").hidden=false;};
let interacted=false;
function hideGuide(){if(interacted)return;interacted=true;$("guide").style.opacity="0";}
function updateInput(){
  const x=(keys.has("KeyD")||keys.has("ArrowRight")?1:0)-(keys.has("KeyA")||keys.has("ArrowLeft")?1:0)+joystick.x;
  const z=(keys.has("KeyS")||keys.has("ArrowDown")?1:0)-(keys.has("KeyW")||keys.has("ArrowUp")?1:0)+joystick.z;
  const length=Math.max(1,Math.hypot(x,z));sim.manual.x=x/length;sim.manual.z=z/length;
  if(Math.abs(x)+Math.abs(z)>0.1)hideGuide();
}
function act(){hideGuide();return sim.act();}
function auto(){hideGuide();const value=sim.toggleAuto();$("auto").setAttribute("aria-pressed",String(value));return value;}
function view(){hideGuide();sim.setView(!sim.firstPerson);$("reticle").style.opacity=sim.firstPerson?".45":"0";return sim.firstPerson;}
function turn(dx,dy,sensitivity=.004){
  sim.look(sim.manual.yaw-dx*sensitivity,sim.manual.pitch-dy*sensitivity);
  if(Math.abs(dx)+Math.abs(dy)>2)hideGuide();
}
function installControls(canvas){
  const movement=new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight"]);
  addEventListener("keydown",e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.target instanceof HTMLButtonElement||e.target instanceof HTMLAnchorElement)return;
    if(movement.has(e.code)){e.preventDefault();keys.add(e.code);updateInput();}
    else if(!e.repeat){
      if(e.code==="KeyE"||e.code==="Space"){e.preventDefault();act();}
      else if(e.code==="Tab"){e.preventDefault();auto();}
      else if(e.code==="KeyV"){e.preventDefault();view();}
      else if(e.code==="KeyR"&&sim.state.ended){e.preventDefault();$("reset").click();}
      else if(e.code==="Escape"){if(document.pointerLockElement)document.exitPointerLock();keys.clear();updateInput();}
    }
  });
  addEventListener("keyup",e=>{keys.delete(e.code);updateInput()});
  addEventListener("blur",()=>{keys.clear();joystick.x=joystick.z=0;updateInput()});
  // Desktop clicks engage true mouse look if the browser grants it, but
  // drag-to-look works without permission and is the default on touch.
  canvas.addEventListener("pointerdown",e=>{
    if(e.button!==0&&e.pointerType==="mouse")return;
    focus();dragging=true;lookDrag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,type:e.pointerType};
    canvas.setPointerCapture?.(e.pointerId);e.preventDefault();
  });
  canvas.addEventListener("pointermove",e=>{
    if(document.pointerLockElement===canvas){turn(e.movementX,e.movementY,.0026);return;}
    if(!lookDrag||lookDrag.id!==e.pointerId)return;
    const dx=e.clientX-lookDrag.x,dy=e.clientY-lookDrag.y;
    if(Math.abs(dx)+Math.abs(dy)>0)lookDrag.moved=true;
    turn(dx,dy,e.pointerType==="touch"?.006:.0045);
    lookDrag.x=e.clientX;lookDrag.y=e.clientY;
  });
  const endLook=e=>{
    if(lookDrag?.id!==e.pointerId)return;
    const lock=lookDrag.type==="mouse"&&!lookDrag.moved&&e.type==="pointerup"&&canvas.requestPointerLock;
    lookDrag=null;dragging=false;
    if(lock&&!document.pointerLockElement){try{const result=canvas.requestPointerLock();result?.catch?.(()=>{});}catch{}}
  };
  canvas.addEventListener("pointerup",endLook);canvas.addEventListener("pointercancel",endLook);
  document.addEventListener("pointerlockchange",()=>{if(!document.pointerLockElement){keys.clear();updateInput()}});
  const pad=$("drive"),stick=$("stick");
  function padMove(e){
    if(joystick.id!==e.pointerId)return;
    const r=pad.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/(r.width*.32),dz=(e.clientY-r.top-r.height/2)/(r.height*.32);
    const magnitude=Math.max(1,Math.hypot(dx,dz));joystick.x=dx/magnitude;joystick.z=dz/magnitude;
    stick.style.transform="translate("+(joystick.x*32)+"px,"+(joystick.z*32)+"px)";updateInput();e.preventDefault();
  }
  pad.addEventListener("pointerdown",e=>{joystick.id=e.pointerId;pad.setPointerCapture(e.pointerId);padMove(e)});
  pad.addEventListener("pointermove",padMove);
  function padEnd(e){if(joystick.id!==e.pointerId)return;joystick={x:0,z:0,id:null};stick.style.transform="";updateInput();}
  pad.addEventListener("pointerup",padEnd);pad.addEventListener("pointercancel",padEnd);pad.addEventListener("lostpointercapture",padEnd);
  $("act").onclick=()=>{act();focus()};$("auto").onclick=()=>{auto();focus()};$("view").onclick=()=>{view();focus()};
  let restartUntil=0;
  $("reset").onclick=()=>{
    if(performance.now()>restartUntil){restartUntil=performance.now()+4000;$("reset").textContent="CONFIRM RESTART";return;}
    sim.reset();$("reset").textContent="RESTART SECTOR";$("notice").hidden=true;lastPos=null;lastSave=-1;lastUI=-1;focus();
  };
}
function viewCamera(dt){
  const b=sim.player;if(!b)return;
  const next=new THREE.Vector3(b.x*T,1.03,b.y*T), yaw=sim.manual.yaw,pitch=sim.manual.pitch;
  if(lastPos){const speed=next.distanceTo(lastPos)/Math.max(.001,dt);manualOffset+=Math.min(speed,7)*dt*3.9;
    next.y+=reduced?0:Math.min(.027,speed*.005)*Math.sin(manualOffset);}
  lastPos=next.clone();camera.rotation.order="YXZ";
  if(sim.firstPerson){
    camera.position.copy(next);camera.rotation.set(pitch,yaw,0,"YXZ");camera.up.set(0,1,0);
  }else{
    const center=next.clone().add(new THREE.Vector3(0,.20,0)),
      offset=new THREE.Vector3(Math.sin(yaw)*3.1,1.6,Math.cos(yaw)*3.1);
    // A third-person camera must not be inside an intervening wall.
    let fraction=1;
    for(let f=.18;f<=1;f+=.13){const p=center.clone().addScaledVector(offset,f);
      const cell=sim.deck(Math.round(p.x/T),Math.round(p.z/T));
      if(cell&&cell.t>=0){fraction=Math.max(.15,f-.15);break;}}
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
  $("activity").textContent=sim.inspect();$("auto").setAttribute("aria-pressed",String(!!S.v1Auto||sim.manual.pending==="auto"));
  const weather=S.weather?.phase?.toUpperCase()??"CALM";
  $("signal").textContent=(S.until>S.age&&S.message?S.message:"")+((S.until>S.age&&S.message)? " · ":"")+weather;
  $("reset").hidden=!S.ended;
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
  accum=Math.min(.10,accum+dt);
  while(accum>=.025){sim.update(.025);accum-=.025;}
  const S=sim.state;
  viewCamera(dt);
  world.update(dt,S.age);atmosphere.update(dt,S.age);atmosphere.render();
  if(ms-lastUI>100){refreshUI();lastUI=ms;}
  if(S.age-lastSave>3){sim.save();lastSave=S.age;}
}
window.afterbloomV1={
  get ready(){return !!atmosphere&&!stopped},sim,
  get renderer(){return renderer},get scene(){return scene},get camera(){return camera},
  get world(){return world},get atmosphere(){return atmosphere},
  drive(x,z){sim.manual.x=x;sim.manual.z=z},
  look(yaw,pitch){sim.look(yaw,pitch)},
  step(seconds){
    for(let left=seconds;left>0;left-=.025)sim.update(Math.min(.025,left));
    viewCamera(.025);world.update(.025,sim.state.age);atmosphere.update(.025,sim.state.age);atmosphere.render();refreshUI();
  },
  act,auto,view,reset(seed){sim.reset(seed);lastPos=null;refreshUI()},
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
  world=createWorld({scene,THREE,sim});
  atmosphere=createAtmosphere({THREE,scene,renderer,camera,sim});
  resize();
  addEventListener("resize",resize);
  addEventListener("pagehide",()=>sim.save());
  document.addEventListener("visibilitychange",()=>{last=0;keys.clear();joystick.x=joystick.z=0;updateInput();sim.save();});
  renderer.domElement.addEventListener("webglcontextlost",e=>{
    e.preventDefault();window.afterbloomV1.pause();sim.save();
    showNotice("SENSOR LINK INTERRUPTED. COLONY SAVED. RELOAD TO RECONNECT, OR OPEN V0.");
  });
  renderer.domElement.addEventListener("webglcontextrestored",()=>{location.reload()});
  if(matchMedia("(pointer:coarse)").matches)$("guide").textContent="LEFT STICK · DRAG VIEW · ACT WORK";
  viewCamera(.016);world.update(.016,sim.state.age);atmosphere.update(.016,sim.state.age);atmosphere.render();refreshUI();
  $("loading").hidden=true;frame=requestAnimationFrame(animate);
}catch(error){
  console.error(error);$("loading").hidden=true;
  showNotice("SENSOR LINK UNAVAILABLE. V0 REMAINS PLAYABLE.");
}
