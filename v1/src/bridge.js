// Version 1 uses the actual colony simulation and its separate save key.
// Only the selected robot's idle movement is handled by manual controls.
const rand = i => { const n=Math.sin(i*345.37)*45657.87;return n-Math.floor(n); };
const waterLevel=14;
let fixtureWorld,fixtureAge=-1,fixtureList=new Set();
function buildingFixtureOn(c) {
  if(fixtureWorld!==S||fixtureAge!==S.age){
    fixtureWorld=S;fixtureAge=S.age;
    const equipped=S.land.filter(k=>k.t>=0&&!k.site&&!k.pile);
    const rank=k=>rand((S.art?.seed??S.seed)%41977+k.x*1187+k.y*4139+k.t*337);
    equipped.sort((a,b)=>rank(a)-rank(b)||a.x-b.x||a.y-b.y);
    fixtureList=new Set(equipped.slice(0,Math.max(1,Math.floor(equipped.length/5))));
  }
  return fixtureList.has(c);
}
const manual={x:0,z:0,yaw:0.78,pitch:0.14,firstPerson:true,pending:null};
const actualPlayer=()=>{
  if(!S)return null;
  let b=S.bots.find(b=>b.unitId===S.v1Player&&alive(b))||S.bots.find(alive)||S.bots[0];
  if(b&&b.unitId!==S.v1Player){
    S.v1Player=b.unitId;
    if(alive(b)){manual.pending=null;signal("LINK / NEW UNIT");}
  }
  return b;
};
function initialV1(seed) {
  start(seed);
  S.v1Player=S.bots[0].unitId;
  S.v1Auto=false;
  S.v1View="sensor";
  const b=actualPlayer();
  const buildings=S.land.filter(c=>c.t>=0&&!c.site);
  const center=buildings.reduce((v,c)=>({x:v.x+c.x/buildings.length,y:v.y+c.y/buildings.length}),{x:0,y:0});
  // Begin in a real unobstructed yard with a useful view of the factory
  // cluster. It is a seeded physical starting point, not a free camera.
  const heaps=S.land.filter(c=>c.pile?.abandoned);
  const heading=(c,q)=>Math.atan2(c.x-q.x,c.y-q.y), angle=(u,v)=>Math.abs(Math.atan2(Math.sin(u-v),Math.cos(u-v)));
  const sight=(c,q)=>{
    const length=Math.hypot(q.x-c.x,q.y-c.y),steps=Math.max(3,Math.ceil(length*5));
    for(let j=1;j<steps;j++){const x=Math.round(c.x+(q.x-c.x)*j/steps),y=Math.round(c.y+(q.y-c.y)*j/steps),d=deck(x,y);if(d&&d!==c&&d!==q&&d.t>=0&&!d.site)return false;}
    return true;
  };
  const candidates=S.land.filter(c=>traversable(c)&&route(b,c)).flatMap(c=>{
    const distance=Math.hypot(c.x-center.x,c.y-center.y),nearest=Math.min(...buildings.map(k=>Math.hypot(c.x-k.x,c.y-k.y)));
    if(distance<=1.7||distance>=5.0||nearest<=1.3)return [];
    const visibleNearbyHeaps=heaps.filter(k=>Math.hypot(c.x-k.x,c.y-k.y)>=1.2&&Math.hypot(c.x-k.x,c.y-k.y)<4.5&&sight(c,k));
    const targets=[center,...buildings,...visibleNearbyHeaps.flatMap(k=>buildings.map(q=>({x:k.x*.55+q.x*.45,y:k.y*.55+q.y*.45})))];
    return targets.map(target=>{
      const yaw=heading(c,target);
      const views=buildings.filter(k=>angle(heading(c,k),yaw)<.56&&sight(c,k)).length;
      const visibleHeaps=heaps.filter(k=>{const d=Math.hypot(c.x-k.x,c.y-k.y);return d>=1.2&&d<4.9&&angle(heading(c,k),yaw)<.58&&sight(c,k);});
      const foreground=visibleHeaps.length?Math.min(...visibleHeaps.map(k=>Math.abs(Math.hypot(c.x-k.x,c.y-k.y)-2.35))):3;
      const score=(views*3.0)+Math.min(3,visibleHeaps.length)*2.15-foreground*1.35-Math.abs(distance-3.1)*1.1+Math.min(2,nearest)*.65+(c.road?.3:0);
      return {c,yaw,score,views,heaps:visibleHeaps.length};
    });
  }).sort((a,z)=>{const ar=a.views>0&&a.heaps>0,br=z.views>0&&z.heaps>0;return Number(br)-Number(ar)||z.score-a.score;});
  if(candidates.length){b.x=candidates[0].c.x;b.y=candidates[0].c.y;}
  manual.firstPerson=true;manual.yaw=candidates[0]?.yaw??heading(b,center);manual.pitch=0.06;
  b.v1Yaw=manual.yaw;S.v1Yaw=manual.yaw;S.v1Pitch=manual.pitch;
  manual.pending=null;
  save();
}
const simReady=new Promise((resolve,reject)=>{
  atlas.onload=()=>{
    try{
      decoder();
      try{S=JSON.parse(localStorage.getItem(key))}catch{}
      if(S?.land?.length && S.bots?.length && S.art){
        migrateWear();migrateArchitecture();
        S.v1Auto??=false;actualPlayer();
        manual.yaw=Number.isFinite(S.v1Yaw)?S.v1Yaw:0.78;
        manual.pitch=Number.isFinite(S.v1Pitch)?S.v1Pitch:0.14;
        manual.firstPerson=S.v1View!=="chase";
      }else initialV1();
      resolve();
    }catch(e){reject(e)}
  };
  atlas.onerror=()=>reject(new Error("Design atlas did not load"));
  atlas.src=weights;
});
function clearance(b,x,z) {
  // A small chassis has an actual swept footprint. No corner cutting,
  // water driving, walking through machinery, piles or construction.
  const half=0.11;
  const ox=Math.round(b.x),oz=Math.round(b.y);
  for(const dx of [-half,half])for(const dz of [-half,half]){
    const cx=Math.round(x+dx),cz=Math.round(z+dz),c=deck(cx,cz);
    if(traversable(c))continue;
    // A storm-damaged floor can be left, but a solid building/water never
    // becomes traversable through an emergency movement exception.
    if(cx===ox&&cz===oz&&c?.t===-1&&!c.site&&!c.pile)continue;
    return false;
  }
  return true;
}
function manualMove(b,dx,dz,dt) {
  const old={x:Math.round(b.x),y:Math.round(b.y)};
  const distance=Math.hypot(dx,dz);
  if(distance>1){dx/=distance;dz/=distance;}
  const stride=dt*speed(b)*travelFactor(deck(old.x,old.y))*0.70;
  // Direct control stays direct: only traction along the very same shared
  // worn edges changes, not collision or steering intent. Pick the actual
  // centre-to-centre segment, including its second half after rounding.
  const sx=dx>0?Math.floor(b.x):Math.ceil(b.x);
  const xGrip=dx?1+wornEdgeBonus*edgeTrailStrength(
    deck(sx,old.y),deck(sx+Math.sign(dx),old.y)):1;
  const nx=b.x+dx*stride*xGrip;
  // Try each axis separately for sliding along physical walls.
  if(clearance(b,nx,b.y))b.x=nx;
  // Count actual cardinal crossings independently, including a manual
  // diagonal that crosses both edges during the same bounded physics step.
  const mid={x:Math.round(b.x),y:Math.round(b.y)};
  if(mid.x!==old.x||mid.y!==old.y)recordTraffic(old,mid);
  const sy=dz>0?Math.floor(b.y):Math.ceil(b.y);
  const zGrip=dz?1+wornEdgeBonus*edgeTrailStrength(
    deck(mid.x,sy),deck(mid.x,sy+Math.sign(dz))):1;
  const nz=b.y+dz*stride*zGrip;
  if(clearance(b,b.x,nz))b.y=nz;
  const next={x:Math.round(b.x),y:Math.round(b.y)};
  if(next.x!==mid.x||next.y!==mid.y)recordTraffic(mid,next);
  const c=deck(next.x,next.y);if(c)c.lastVisit=S.age;
}
function takeWork(b) {
  // Use the same actual material reservation and work functions as v0.
  // Nearby accessible salvage takes priority unless an emergency exists.
  if(hazardWork(b,true))return true;
  let nearest=null,dist=Infinity;
  for(const d of S.debris){
    if(d.claimed||d.retry>S.age||hazard(d.fire)>.18)continue;
    const c=deck(d.shoreX,d.shoreY);
    if(!traversable(c)||!route(b,c)||!route(b,depot))continue;
    const m=Math.hypot(c.x-b.x,c.y-b.y);
    if(m<dist){nearest={d,c};dist=m;}
  }
  if(nearest&&dist<=2.2){
    nearest.d.claimed=true;job(b,{kind:"haul",uid:nearest.d.uid},nearest.c);
    signal("WINCH / RECOVERY");return true;
  }
  if(fabricate(b)||maintain(b)||utilityWork(b)||scrapyardConstruction(b)||recovery(b)||salvage(b)||
    hazardWork(b,false)||construct(b)||refine(b)||pave(b))return true;
  intercept(b);
  if(!b.job)signal("NO ACCESSIBLE WORK");
  return !!b.job;
}
function manualDrive(b,dt) {
  if(b!==actualPlayer()||!alive(b)||S.v1Auto||b.job)return false;
  b.v1Yaw=manual.yaw;
  if(manual.pending){
    const ax=Math.round(b.x),az=Math.round(b.y),dx=ax-b.x,dz=az-b.y,
      distance=Math.hypot(dx,dz);
    const step=dt*speed(b)*0.8;
    if(distance<=step){
      b.x=ax;b.y=az;b.path=[];delete b.from;delete b.access;
      const request=manual.pending;manual.pending=null;
      if(request==="auto"){S.v1Auto=true;signal("AUTONOMOUS / ACTIVE");}
      else takeWork(b);
    }else manualMove(b,dx/distance,dz/distance,dt);
    return true;
  }
  const x=manual.x,z=manual.z,cy=Math.cos(manual.yaw),sy=Math.sin(manual.yaw);
  manualMove(b,x*cy+z*sy,-x*sy+z*cy,dt);
  return true;
}
window.afterbloomSim={
  ready:simReady,
  get state(){return S},
  get player(){return actualPlayer()},
  get firstPerson(){return manual.firstPerson},
  get manual(){return manual},
  artwork, grid, deck, isWalkable:traversable, buildingFixtureOn, operational, networkStatus,
  waterLevel, reset(seed){initialV1(seed)}, save, update,
  act(){
    if(S.ended){signal("COLONY OFFLINE");return false;}
    const b=actualPlayer();if(!b||!alive(b)||b.job){signal("UNIT / BUSY");return false;}
    S.v1Auto=false;manual.pending="work";return true;
  },
  toggleAuto(){
    if(S.ended)return false;
    if(S.v1Auto||manual.pending==="auto"){S.v1Auto=false;manual.pending=null;signal("MANUAL / CONTROL");}
    else {const b=actualPlayer();if(b?.job){S.v1Auto=true;manual.pending=null;}else manual.pending="auto";}
    return S.v1Auto||manual.pending==="auto";
  },
  setView(first){manual.firstPerson=first;S.v1View=first?"sensor":"chase"},
  look(yaw,pitch){
    manual.yaw=yaw;manual.pitch=Math.max(-1.16,Math.min(1.12,pitch));
    if(S){S.v1Yaw=manual.yaw;S.v1Pitch=manual.pitch;}
  },
  inspect(){
    const b=actualPlayer();
    if(!b)return "NO SIGNAL";
    if(S.ended)return S.endReason==="extinct"?"COLONY EXTINCT":"COLONY STRANDED";
    if(!alive(b))return "UNIT OFFLINE";
    if(b.job)return b.job.kind.toUpperCase().replaceAll("-"," ")+" / "+b.phase.toUpperCase();
    return S.v1Auto?"AUTONOMOUS":"MANUAL";
  }
};
