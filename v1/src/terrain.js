// Metres, Y-up. Shared global lattice, so adjacent generated tiles cannot open
// cracks during growth. Physical relief, foundations, and crawler support share
// this exact surface, not independent visual and collision heightfields.
const liteVisual=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;
const TILE=4, TAU=Math.PI*2, DIR=[[0,-1],[1,0],[0,1],[-1,0]];
const mix=(a,b,t)=>a+(b-a)*t, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function H(x,z,s){let a=Math.imul(x|0,1597334677)^Math.imul(z|0,3812015801)^Math.imul(s|0,2798796415);a=Math.imul(a^(a>>>16),2246822507);return ((a^(a>>>13))>>>0)/4294967296;}
function rand(x,z,s){let a=(H(x,z,s)*4294967296)>>>0;return ()=>((a=(Math.imul(a,1664525)+1013904223)>>>0)/4294967296);}
function noise(x,z,s){const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b);return mix(mix(H(i,j,s),H(i+1,j,s),u),mix(H(i,j+1,s),H(i+1,j+1,s),u),v);}
const rgb=(r,g,b)=>'#'+[r,g,b].map(n=>clamp(Math.round(n),0,255).toString(16).padStart(2,'0')).join('');
const ROCK=['#414849','#313c3d','#505454','#424d4b','#53564d','#655c4d','#2e3838'];
const PEBBLE=['#3f4a46','#53594f','#363f3d','#625f51','#464e49','#514a40','#263735'];
const choice=(r,ls)=>ls[Math.floor(r()*ls.length)];
function stone(B,x,y,z,rx,ry,rz,r,tone,kind='rock',crawlerSupport=null){
 const n=5+Math.floor(r()*3),angle=r()*TAU,base=[],rim=[],top=[];
 for(let i=0;i<n;i++){
  const a=angle+TAU*i/n,scale=.73+r()*.31;
  base.push([x+Math.cos(a)*rx*scale,y-.02,z+Math.sin(a)*rz*scale]);
  rim.push([x+Math.cos(a)*rx*scale*.99,y+ry*(.20+r()*.35),z+Math.sin(a)*rz*scale*.98]);
  top.push([x+Math.cos(a)*rx*scale*(.30+.37*r()),y+ry*(.73+.25*r()),z+Math.sin(a)*rz*scale*(.36+.32*r())]);
 }
 const polys=[];
 for(let i=0;i<n;i++){const j=(i+1)%n;const a=[base[i],rim[i],rim[j],base[j]],b=[rim[i],top[i],top[j],rim[j]];B.poly(kind,a,tone);B.poly(kind,b,r()<.27?choice(r,ROCK):tone);if(crawlerSupport)polys.push(a,b);}
 const cap=top.slice().reverse();B.poly(kind,cap,tone);
 if(crawlerSupport){polys.push(cap);const vertices=[...base,...rim,...top],tris=polys.flatMap(p=>p.slice(1,-1).map((v,i)=>[p[0],v,p[i+2]]));crawlerSupport.push({xmin:Math.min(...vertices.map(p=>p[0])),xmax:Math.max(...vertices.map(p=>p[0])),zmin:Math.min(...vertices.map(p=>p[2])),zmax:Math.max(...vertices.map(p=>p[2])),tris});}

}
const numAge=(age,when)=>Number.isFinite(age)?age-when:1000;
const get=(cells,i,j)=>cells.get(i+','+j);
function roadData(c,cells,seed){
 const x=c.x*TILE,z=c.y*TILE,hub=[x+(H(c.x,c.y,seed+401)-.5)*.49,z+(H(c.y,c.x,seed+402)-.5)*.49];
 const ns=DIR.map(([dx,dz])=>get(cells,c.x+dx,c.y+dz));
 const roads=[];
 for(let i=0;i<4;i++){
  const n=ns[i];if(!n||n.site)continue;
  const wear=Math.max(c.trail?.[(i+3)%4]||0,n.trail?.[(i+1)%4]||0);
  if(!((c.road&&n.road)||wear>.1||(c.road&&n.t>=0)))continue;
  const [dx,dz]=DIR[i],h=H(c.x+Math.min(0,dx),c.y+Math.min(0,dz),seed+(dx?9:19))-.5;
  // Identical endpoint across tile boundaries.
  const end=[x+dx*2+(dz?h*.38:0),z+dz*2+(dx?h*.38:0)];
  // Both sides use one canonical shared crossing and the direction-independent
  // wear, so one robot crossing stamps the SAME paired tracks on both tiles.
  const strength=clamp(wear+(c.road&&n.road?.58:c.road?.37:0));
  roads.push({end,hub,wear:strength,width:.52,dir:[dx,dz],edge:[Math.min(c.x,n.x),Math.min(c.y,n.y),dx?1:2]});
 }
 return roads;
}
function route(x,z,roads){
 let f=0,rut=0;
 for(const {end,hub,wear,width} of roads){
  const dx=end[0]-hub[0],dz=end[1]-hub[1],a=x-hub[0],b=z-hub[1],len=Math.hypot(dx,dz);
  const t=clamp((a*dx+b*dz)/(len*len)),d=Math.hypot(a-t*dx,b-t*dz);
  const f0=clamp((width+.12-d)/.31)*wear;
  f=Math.max(f,f0);rut=Math.max(rut,Math.max(0,1-Math.abs(d-.35)/.13)*wear);
 }return [f,rut];
}
// Island-scale coherent relief. A different world seed yields a different
// headland/ ridge pattern, not independent random block heights. The gentle
// terraces are softened channels in the geological height, hence walkable.
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
function relief(x,z,seed){
 const p=noise(x*.049,z*.049,seed+1631),q=noise(x*.090+6.3,z*.090-2.9,seed+389);
 const contour=noise(x*.073+1.2*noise(x*.045,z*.045,seed+33),z*.073,seed+278);
 const ridge=1-Math.abs(contour-.54)*1.74;
 const h=2.20+(p-.50)*6.30+(q-.5)*.82+(ridge-.52)*.69;
 const shelf=h/.72,k=Math.floor(shelf),t=shelf-k;
 // Mostly smooth across centimetre/microdetail; terraces broaden the basin
 // bottoms without making any discontinuous step in the sampled surface.
 const softened=(k+.18*t+.82*smooth(t))*.72;
 return clamp(mix(h,softened,.36),.12,5.95);
}
export function foundationHeight(c,cells,seed){
 return c?relief(c.x*TILE,c.y*TILE,seed):0;
}
function basin(c,seed){
 if(!c||c.t>=0||c.pile||c.site||c.born!==undefined||H(c.x,c.y,seed+887)>.94)return null;
 const r=rand(c.x,c.y,seed+981),angle=r()*TAU,rx=.60+r()*.26,rz=.43+r()*.24,phase=r()*TAU;
 // Prefer natural lee pockets at the shoulders, keeping primary traversal
 // lines open. Evaluate all four quadrants in the actual coarse relief.
 let best=null;
 for(const sx of [-1,1])for(const sz of [-1,1]){
   const x=c.x*TILE+sx*(.94+r()*.14),z=c.y*TILE+sz*(.94+r()*.14);
   let rim=Infinity,crest=-Infinity;
   for(let i=0;i<16;i++){const a=i*TAU/16,u=Math.cos(a)*rx*1.03,v=Math.sin(a)*rz*1.03,yy=relief(x+u*Math.cos(angle)-v*Math.sin(angle),z+u*Math.sin(angle)+v*Math.cos(angle),seed);rim=Math.min(rim,yy);crest=Math.max(crest,yy);}
   const score=(crest-rim)+r()*.095;if(!best||score<best.score)best={x,z,angle,rx,rz,phase,level:rim-.030,depth:.094+r()*.043,score};
 }
 return best.score>.79?null:best;
}
const basinCache=new WeakMap();
function getBasin(c,cells,seed){if(!c)return null;let rec=basinCache.get(cells);if(!rec||rec.seed!==seed){rec={seed,m:new Map()};basinCache.set(cells,rec);}
 const key=c.x+','+c.y;if(!rec.m.has(key))rec.m.set(key,basin(c,seed));return rec.m.get(key);
}
function basinDist(x,z,b){
 if(!b)return 9;const u=x-b.x,v=z-b.z,p=(Math.cos(b.angle)*u+Math.sin(b.angle)*v)/b.rx,q=(-Math.sin(b.angle)*u+Math.cos(b.angle)*v)/b.rz,a=Math.atan2(q,p);
 return Math.hypot(p,q)/(.91+.10*Math.cos(a*3+b.phase)+.06*Math.sin(a*5-b.phase));
}
const roadCache=new WeakMap();
function roadsFor(c,cells,seed){if(!c)return [];let rec=roadCache.get(cells);if(!rec||rec.seed!==seed){rec={seed,m:new Map()};roadCache.set(cells,rec);}
 const k=c.x+','+c.y;if(!rec.m.has(k))rec.m.set(k,roadData(c,cells,seed));return rec.m.get(k);
}
// Preserve the simulation's actual cardinal travel network. A physical
// graded lane is derived from each accessible center-to-center connection,
// including reclaimed decks that have no occupied building. Heights agree
// at junctions, and a wide lane is smoothly blended into rugged shoulders.
// This is not a fabricated road: visible road/tread paint still follows
// actual traffic; only the underlying grade is safe before first travel.
function traversable(c){return !!c&&c.t<0&&!c.site&&!c.pile}
function safeGrade(x,z,cells,seed){
 const cx=Math.round(x/TILE),cz=Math.round(z/TILE);let sum=0,weight=0,blend=0;
 for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++){
   const c=get(cells,i,j);if(!traversable(c))continue;
   const X=i*TILE,Z=j*TILE,h=relief(X,Z,seed);
   for(const [dx,dz] of [[1,0],[0,1]]){
     const other=get(cells,i+dx,j+dz);if(!traversable(other))continue;
     const t=clamp(((x-X)*dx+(z-Z)*dz)/TILE),u=X+t*dx*TILE,v=Z+t*dz*TILE,d=Math.hypot(x-u,z-v);
     const w=1-smooth((d-.49)/.82);if(w<=0)continue;
     const grade=mix(h,relief(X+dx*TILE,Z+dz*TILE,seed),t),priority=w*w*w;
     sum+=priority*grade;weight+=priority;blend=Math.max(blend,w);
   }
 }
 return weight?{h:sum/weight,blend}:null;
}
function yAt(x,z,cells,seed){
 const cx=Math.floor(x/TILE+.5),cz=Math.floor(z/TILE+.5),c=get(cells,cx,cz);
 const b=noise(x*.81,z*.81,seed+59),a=noise(x*.33,z*.33,seed+22),broad=noise(x*.29,z*.29,seed+389);
 const [track,rut]=c?route(x,z,roadsFor(c,cells,seed)):[0,0];
 const shoulder=c?DIR.reduce((n,[dx,dz])=>get(cells,c.x+dx,c.y+dz)?n:Math.max(n,clamp((dx*(x-c.x*TILE)+dz*(z-c.y*TILE)-.92)/1.08)),0):0;
 const knoll=noise(x*.185+2.7,z*.185-1.3,seed+30021),cut=noise(x*.30,z*.30,seed+5431);
 const ridge=Math.pow(Math.max(0,1-Math.abs(cut-.60)*3.35),2)*smooth((knoll-.30)/.40)*1.65*(1-.67*track);
 const main=relief(x,z,seed)+ridge,micro=(a-.5)*.095+(b-.5)*.035+shoulder*(.04+.12*broad);
 let y=main+micro*(1-.85*track)-rut*.056;
 // Each puddle's concave bed and its level are independent of triangle
 // noise; gently taper back to the true hillside beyond the rim.
 const patch=getBasin(c,cells,seed),dist=basinDist(x,z,patch);
 if(patch&&dist<1.64){
   let bed=patch.level-patch.depth*(1-smooth(dist))+.075*smooth((dist-.80)/.48);
   const edge=2-Math.max(Math.abs(x-c.x*TILE),Math.abs(z-c.y*TILE));const blend=(1-smooth((dist-1.03)/.61))*smooth(edge/.30);y=mix(y,bed,blend);
 }
 // Buildings are level across their complete 3.47m footprint; ramps fan
 // out into neighboring terrain for another metre. At a joint the nearest
 // two platforms blend, without creating an invisible step in adjacent lanes.
 const hard=[];
 for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++){
   const q=get(cells,i,j);if(!q||q.t<0)continue;
   const d=Math.max(Math.abs(x-i*TILE),Math.abs(z-j*TILE)),flat=1.79;
   if(d<flat+1.04)hard.push({d,flat,h:foundationHeight(q,cells,seed)});
 }
 if(hard.length){
   hard.sort((a,b)=>a.d-b.d);const first=hard[0];
   if(first.d<=first.flat)return first.h;
   const w=1-smooth((first.d-first.flat)/1.04);
   let level=first.h,weight=1;
   for(const q of hard.slice(1)){const factor=1-smooth((q.d-first.d)/.44);level+=factor*q.h;weight+=factor;}
   y=mix(y,level/weight,w);
 }
 const grade=safeGrade(x,z,cells,seed);if(grade){const pool=patch&&dist<1.30&&grade.blend<.98?(1-smooth((dist-.64)/.66))*.92:0;y=mix(y,grade.h,grade.blend*(1-pool));}
 return y;
}
// The simulation's saved square grid remains unchanged. The physical ground
// is an independent, globally shared axial hexagonal tessellation. Each
// whole hex is assigned to one logical lot for batching; its neighbours
// share lattice vertices, never duplicate or clip the physical ground.
const HEX_R=1.04, HEX_N=3, HEX_X=HEX_R/(HEX_N*2), HEX_Z=HEX_R*Math.sqrt(3)/(HEX_N*2);
const HEX_CORNER=[[2,0],[1,-1],[-1,-1],[-2,0],[-1,1],[1,1]];
const HEX_DIR=[[1,-1],[0,-1],[-1,0],[-1,1],[0,1],[1,0]];
const hexTopoCache=new WeakMap(),hexMeshCache=new WeakMap(),supportCache=new WeakMap();
const hexKey=(q,r)=>q+','+r;
function hexXY(q,r){return [HEX_R*1.5*q,HEX_R*Math.sqrt(3)*(r+q*.5)];}
function physicalXZ(i,j,seed){
 const x=i*HEX_X,z=j*HEX_Z;
 return [x+(noise(x*.18,z*.18,seed+9071)-.5)*.70+(noise(x*.47,z*.47,seed+1273)-.5)*.22+(H(i,j,seed+7813)-.5)*.055,
         z+(noise(x*.18+3.1,z*.18-7.2,seed+7129)-.5)*.66+(noise(x*.47,z*.47,seed+1231)-.5)*.22+(H(j,i,seed+7737)-.5)*.055];
}
function hexVertex(h,k,i,j){const a=HEX_CORNER[k],b=HEX_CORNER[(k+1)%6];return [HEX_N*3*h.q+a[0]*i+b[0]*j,HEX_N*(2*h.r+h.q)+a[1]*i+b[1]*j];}
function nearestLot(cells,x,z){
 const cx=Math.round(x/TILE),cz=Math.round(z/TILE);let best=null,dist=Infinity,center=Infinity;
 for(let j=cz-3;j<=cz+3;j++)for(let i=cx-3;i<=cx+3;i++){
  const c=get(cells,i,j);if(!c)continue;
  const dx=Math.abs(x-i*TILE),dz=Math.abs(z-j*TILE),d=Math.hypot(Math.max(0,dx-2),Math.max(0,dz-2)),a=dx*dx+dz*dz;
  if(d<dist-1e-9||Math.abs(d-dist)<1e-9&&a<center){best=c;dist=d;center=a;}
 }
 return {c:best,dist};
}
function hexTopology(cells,seed){
 let cached=hexTopoCache.get(cells);if(cached?.seed===seed)return cached;
 const hex=new Map(),groups=new Map(),candidates=new Set();
 for(const c of cells.values()){
   const x=c.x*TILE,z=c.y*TILE,q0=Math.floor((x-5)/(HEX_R*1.5)),q1=Math.ceil((x+5)/(HEX_R*1.5));
   for(let q=q0;q<=q1;q++){const r0=Math.floor((z-5)/(HEX_R*Math.sqrt(3))-q*.5),r1=Math.ceil((z+5)/(HEX_R*Math.sqrt(3))-q*.5);for(let r=r0;r<=r1;r++)candidates.add(hexKey(q,r));}
 }
 for(const key of candidates){
  const [q,r]=key.split(',').map(Number),[x,z]=hexXY(q,r),{c,dist}=nearestLot(cells,x,z);if(!c)continue;
  const broad=noise(x*.115+8.7,z*.115-4.9,seed+771),bend=noise(x*.39,z*.39,seed+4351);
  // Every point on nominal land lies in an included full hex even with
  // vertex jitter. Natural headlands expand farther than reclaimed decks,
  // with broad coherent lobes; lower rings further fill rectangular coves.
  const reach=HEX_R+.39+(c.born!==undefined?.08+.18*bend:.15+1.10*smooth((broad-.20)/.67)+.30*bend);
  if(dist<=reach)hex.set(key,{q,r,x,z,c,ring:0});
 }
 // Expand the exact hex union into a continuous natural sloping coast.
 // Ring 2's outer boundary is the real mean sea level, and ring 3 is its
 // submerged toe. Overlaps/concave coves are resolved by a single set.
 let frontier=[...hex.values()];
 for(let ring=1;ring<=2;ring++){
  const next=[];
  for(const h of frontier)for(const [dq,dr] of HEX_DIR){
    const q=h.q+dq,r=h.r+dr,key=hexKey(q,r);if(hex.has(key))continue;
    const [x,z]=hexXY(q,r),{c}=nearestLot(cells,x,z);if(!c)continue;
    const width=noise(x*.11+5.3,z*.11-9.7,seed+99081),ragged=noise(x*.28,z*.28,seed+9137);
    // Variable coastal reach: exposed high headlands get wider talus
    // fields, narrow eroded banks have only one ring. Adjacent shoreline
    // sectors taper together instead of repeating three concrete steps.
    if(ring===2&&width+.20*ragged<.38)continue;
    const item={q,r,x,z,c,ring};hex.set(key,item);next.push(item);
  }
  frontier=next;
 }
 // Additional broad shallow headland lobes, selected coherently; only
 // where two adjacent second-tier hexes support the new shelf.
 const broad=[];
 for(const h of hex.values())if(h.ring===2)for(const [dq,dr] of HEX_DIR){
  const q=h.q+dq,r=h.r+dr,key=hexKey(q,r);if(hex.has(key))continue;
  const [x,z]=hexXY(q,r),{c}=nearestLot(cells,x,z);
  if(c&&noise(x*.11+5.3,z*.11-9.7,seed+99081)>.66&&HEX_DIR.filter(([a,b])=>hex.get(hexKey(q+a,r+b))?.ring===2).length>=2)broad.push({q,r,x,z,c,ring:2});
 }
 for(const h of broad)hex.set(hexKey(h.q,h.r),h);
 // Add submerged toe along the entire real boundary regardless of width.
 for(const h of [...hex.values()])for(const [dq,dr] of HEX_DIR){
  const q=h.q+dq,r=h.r+dr,key=hexKey(q,r);if(hex.has(key))continue;
  const [x,z]=hexXY(q,r),{c}=nearestLot(cells,x,z);if(c)hex.set(key,{q,r,x,z,c,ring:3});
 }
 for(const h of hex.values()){
   const key=hexKey(h.c.x,h.c.y);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(h);
 }
 cached={seed,hex,groups};hexTopoCache.set(cells,cached);return cached;
}
// Boundary edges use the very same subdivided hex vertices as the physical
// mesh. This is also the waterline used by the atmosphere and ocean shader.
export function coastlineSegments(land,seed,upper=false){
 const cells=new Map(land.map(c=>[hexKey(c.x,c.y),c])),{hex}=hexTopology(cells,seed),limit=upper?0:2,segments=[];
 for(const h of hex.values()){
  if(h.ring>limit)continue;
  for(let k=0;k<6;k++){
   const [dq,dr]=HEX_DIR[k],n=hex.get(hexKey(h.q+dq,h.r+dr));if(n&&n.ring<=limit)continue;
   for(let s=0;s<HEX_N;s++){
    const p=hexVertex(h,k,HEX_N-s,s),q=hexVertex(h,k,HEX_N-s-1,s+1);
    segments.push({a:physicalXZ(...p,seed),b:physicalXZ(...q,seed)});
   }
  }
 }
 return segments;
}
export const upperCoastlineSegments=(land,seed)=>coastlineSegments(land,seed,true);
// Exact triangulation of every physical hex. Barycentric subdivisions
// preserve full hex outer edges but give detailed mud/rock and foundation
// support. Height belongs to a global vertex, not to a logical tile.
function hexMesh(cells,seed){
 let found=hexMeshCache.get(cells);if(found?.seed===seed)return found;
 const topology=hexTopology(cells,seed),vertices=new Map(),groups=new Map(),bins=new Map(),BIN=2;
 function vtx(h,k,i,j){
  const [a,b]=hexVertex(h,k,i,j),key=hexKey(a,b);let v=vertices.get(key);
  if(!v){const [x,z]=physicalXZ(a,b,seed);v={p:[x,0,z],min:h.ring,max:h.ring};vertices.set(key,v);}
  else{v.min=Math.min(v.min,h.ring);v.max=Math.max(v.max,h.ring);}
  return v;
 }
 for(const h of topology.hex.values()){
  const key=hexKey(h.c.x,h.c.y);if(!groups.has(key))groups.set(key,{upper:[],shore:[],hexes:[]});const group=groups.get(key),tris=[];
  for(let k=0;k<6;k++)for(let i=0;i<HEX_N;i++)for(let j=0;j<HEX_N-i;j++){
    tris.push([vtx(h,k,i,j),vtx(h,k,i+1,j),vtx(h,k,i,j+1)]);
    if(i+j<HEX_N-1)tris.push([vtx(h,k,i+1,j),vtx(h,k,i+1,j+1),vtx(h,k,i,j+1)]);
  }
  const rec={h,tris:tris.map(t=>t.map(v=>v.p))};group.hexes.push(rec);(h.ring===0?group.upper:group.shore).push(...rec.tris);
 }
 // Global terrain relief plus a tapered, asymmetric slope from the
 // coastline. At a ring junction the vertex belongs to both sides and thus
 // cannot split. The exposed reclaimed margin slopes into actual riprap.
 for(const {p,min,max} of vertices.values()){
   const [x,,z]=p,{dist,c}=nearestLot(cells,x,z),base=yAt(x,z,cells,seed),n=noise(x*.68,z*.68,seed+9001),coarse=noise(x*.13,z*.13,seed+7001);
   const shelfWidth=2.45+1.50*coarse,profile=smooth((dist-.08)/shelfWidth);
   if(min===0){const out=smooth((dist-.08)/1.95);p[1]=Math.max(-.76,mix(base,-.89,out*(c?.born!==undefined?.36:.84)));}
   else if(max>=3)p[1]=min<3?-1.50:-2.15-.52*n;
   else if(min===1)p[1]=mix(Math.max(.10,base),-1.48,Math.max(.27+.1*n,profile));
   else p[1]=mix(Math.max(.1,base),-1.50,Math.max(.72+.12*n,profile));

 }
 for(const g of groups.values())for(const t of [...g.upper,...g.shore]){
   const xs=t.map(v=>v[0]),zs=t.map(v=>v[2]);
   for(let j=Math.floor(Math.min(...zs)/BIN);j<=Math.floor(Math.max(...zs)/BIN);j++)for(let i=Math.floor(Math.min(...xs)/BIN);i<=Math.floor(Math.max(...xs)/BIN);i++){
    const key=hexKey(i,j);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(t);
   }
 }
 found={seed,groups,bins};hexMeshCache.set(cells,found);return found;
}
function heightOf(tris,x,z){
 let h=null;for(const [p,q,r] of tris){
   const vx=q[0]-p[0],vz=q[2]-p[2],ux=r[0]-p[0],uz=r[2]-p[2],den=vx*uz-vz*ux;
   if(Math.abs(den)<1e-9)continue;
   const X=x-p[0],Z=z-p[2],v=(X*uz-Z*ux)/den,u=(vx*Z-vz*X)/den;
   if(v>=-1e-7&&u>=-1e-7&&u+v<=1.0000001){const y=p[1]+v*(q[1]-p[1])+u*(r[1]-p[1]);h=h===null?y:Math.max(h,y);}
 }return h;
}
function hexSample(x,z,cells,seed){if(!cells||!Number.isFinite(x+z))return null;const mesh=hexMesh(cells,seed);return heightOf(mesh.bins.get(hexKey(Math.floor(x/2),Math.floor(z/2)))||[],x,z);}
export function terrainSurfaceTriangles(c,cells,seed){return hexMesh(cells,seed).groups.get(hexKey(c.x,c.y))?.upper||[];}
/** Inspect actual physical hex cells (including their triangulated mesh and
 * six three-segment side chains). The API is independent of logical saves. */
export function terrainPhysicalHexes(c,cells,seed){
 return (hexMesh(cells,seed).groups.get(hexKey(c.x,c.y))?.hexes||[]).map(({h,tris})=>({
  q:h.q,r:h.r,ring:h.ring,triangles:tris,sides:Array.from({length:6},(_,k)=>Array.from({length:HEX_N+1},(_,j)=>physicalXZ(...hexVertex(h,k,HEX_N-j,j),seed)))
 }));
}
export function sampleTerrainHeight(x,z,cells,seed){return hexSample(x,z,cells,seed)??0;}
// Real physical apron support (including submerged sloped hexes) is
// sampled from the exact same mesh. Local talus and debris geometry is
// recorded in a small additional index as it is emitted.
const apronCache=new WeakMap(),APRON_BIN=2;
function indexApron(cells,seed,tri){
 let a=apronCache.get(cells);if(!a||a.seed!==seed){a={seed,bins:new Map()};apronCache.set(cells,a);}
 const xs=tri.map(p=>p[0]),zs=tri.map(p=>p[2]);
 for(let j=Math.floor(Math.min(...zs)/APRON_BIN);j<=Math.floor(Math.max(...zs)/APRON_BIN);j++)for(let i=Math.floor(Math.min(...xs)/APRON_BIN);i<=Math.floor(Math.max(...xs)/APRON_BIN);i++){
  const key=hexKey(i,j);if(!a.bins.has(key))a.bins.set(key,[]);a.bins.get(key).push(tri);
 }
}
export function sampleApronHeight(x,z,cells,seed){
 if(!cells||!Number.isFinite(x+z))return null;
 const nominal=get(cells,Math.round(x/TILE),Math.round(z/TILE)),base=nominal?null:hexSample(x,z,cells,seed),cache=apronCache.get(cells);
 const rock=cache?.seed===seed?heightOf(cache.bins.get(hexKey(Math.floor(x/APRON_BIN),Math.floor(z/APRON_BIN)))||[],x,z):null;
 return base===null?rock:rock===null?base:Math.max(base,rock);
}

// Low settled slate at traversable shoulders supports the tracks too; sample
// the exact emitted facets rather than sinking the crawler through the rocks.
export function sampleCrawlerHeight(x,z,cells,seed){
 let h=sampleTerrainHeight(x,z,cells,seed);const map=supportCache.get(cells);if(!map||map.seed!==seed)return h;
 const cx=Math.round(x/TILE),cz=Math.round(z/TILE);
 for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++){
   for(const rock of map.tiles.get(i+','+j)||[]){
     if(x<rock.xmin||x>rock.xmax||z<rock.zmin||z>rock.zmax)continue;
     for(const [p,q,r] of rock.tris){
       const vx=q[0]-p[0],vz=q[2]-p[2],ux=r[0]-p[0],uz=r[2]-p[2],den=vx*uz-vz*ux;
       if(Math.abs(den)<1e-9)continue;const X=x-p[0],Z=z-p[2],v=(X*uz-Z*ux)/den,u=(vx*Z-vz*X)/den;
       if(v>=-1e-6&&u>=-1e-6&&v+u<=1.000001)h=Math.max(h,p[1]+v*(q[1]-p[1])+u*(r[1]-p[1]));
     }
   }
 }
 return h;
}
// Real layered foliage rather than single floating triangles. Leaves have a
// spine, bent tips, and folded width; shoots stay rooted while density and
// height reflect the persistent weed hazard and the local puddle moisture.
function tuft(B,x,y,z,r,strength,wet,overgrown,burn=0){
 const stemColors=burn>.30?['#51483b','#494638','#444839','#5a5141']:wet?['#596041','#535d42','#65664b','#404c38']:['#646148','#58604a','#515943','#68664a'];
 const leafColors=burn>.30?['#63523b','#5c573c','#4b4b34','#7a674b']:wet?['#626e46','#5c6948','#46563b','#80784e']:['#646a48','#747353','#515c42','#85734d'];
 const count=Math.max(5,Math.floor((overgrown?10+Math.floor(strength*6):6+Math.floor(strength*6))*(liteVisual?.74:1))),scale=overgrown?.26+.26*strength:.14+.27*strength;
 const base=[x,y,z];
 function frond(a,h,reach,w,col){
   const cs=Math.cos(a),sn=Math.sin(a),side=[-sn,0,cs],leaf=(u,v)=>[x+cs*u+side[0]*v,y,z+sn*u+side[2]*v];
   const o=[x+cs*.018,y,z+sn*.018],m=leaf(reach*.40,0);m[1]+=h*.68;
   const q=leaf(reach*.79,0);q[1]+=h*.91;
   const tip=leaf(reach,0);tip[1]+=h;
   const ll=(p,s)=>[p[0]+side[0]*s,p[1]-(Math.abs(s)*.15),p[2]+side[2]*s];
   B.tri('detail',o,ll(m,w),m,col);B.tri('detail',o,m,ll(m,-w),col);
   B.poly('detail',[m,ll(m,w),ll(q,w*.58),q],col);B.poly('detail',[m,q,ll(q,-w*.58),ll(m,-w)],choice(r,stemColors));
   B.tri('detail',q,ll(q,w*.58),tip,col);B.tri('detail',q,tip,ll(q,-w*.58),col);
 }
 const angle=r()*TAU;
 for(let j=0;j<count;j++){const a=angle+TAU*j/count+r()*.65,h=scale*(.42+r()*.69),reach=h*(.28+r()*.83),w=(overgrown?.013:.006)+r()*.014;
   frond(a,h,reach,w,choice(r,leafColors));}
 // Bushier coastal scrub, plant silhoutte and secondary articulated leaves.
 if(overgrown){for(let k=0;k<(liteVisual?2:3);k++){
  const a=angle+k*TAU/3,dx=Math.cos(a),dz=Math.sin(a),h=scale*(.66+r()*.33),P=[x+dx*.087,y+h*.55,z+dz*.087],Q=[x+dx*.17,y+h,z+dz*.17];
  B.rod('detail',base,P,.009,choice(r,stemColors),4);B.rod('detail',P,Q,.006,choice(r,stemColors),3);
  for(const s of [-1,1]){const side=[-dz*s,0,dx*s],m=[P[0]+dx*.045+side[0]*.048,P[1]+.035,P[2]+dz*.045+side[2]*.048],tip=[m[0]+side[0]*.074,m[1]+.032,m[2]+side[2]*.074],u=[m[0]-dx*.025,m[1]-.008,m[2]-dz*.025],v=[m[0]+dx*.028,m[1]+.01,m[2]+dz*.028];B.tri('detail',P,u,m,choice(r,leafColors));B.tri('detail',P,m,v,choice(r,leafColors));B.tri('detail',u,tip,m,choice(r,leafColors));B.tri('detail',m,tip,v,choice(r,stemColors));}
 }}
 // Seed heads on only a few old reeds. Small ochre tips have an actual stem.
 if(wet&&overgrown&&r()<.45){const a=angle+.7,p=[x+Math.cos(a)*.11,y+scale*.92,z+Math.sin(a)*.11];B.rod('detail',base,p,.005,'#65704a',4);B.rod('detail',p,[p[0],p[1]+.064,p[2]],.009,'#82714f',6,.008);}
}
// Drape pigment panels onto the exact jittered lattice triangles. All tread
// marks share the ground's interpolated y instead of floating above bumps.
function paintPatch(B,ground,quad,col,kind='soil',raise=.009){
 const xmin=Math.min(...quad.map(p=>p[0])),xmax=Math.max(...quad.map(p=>p[0])),zmin=Math.min(...quad.map(p=>p[1])),zmax=Math.max(...quad.map(p=>p[1]));
 let sign=0;for(let i=0;i<quad.length;i++){const a=quad[i],b=quad[(i+1)%quad.length];sign+=a[0]*b[1]-b[0]*a[1];}sign=Math.sign(sign);if(!sign)return;
 for(const tri of ground){
   if(tri.every(p=>p[0]<xmin)||tri.every(p=>p[0]>xmax)||tri.every(p=>p[2]<zmin)||tri.every(p=>p[2]>zmax))continue;
   let pts=tri;for(let j=0;j<quad.length&&pts.length>=3;j++){
    const a=quad[j],b=quad[(j+1)%quad.length],signed=p=>sign*((b[0]-a[0])*(p[2]-a[1])-(b[1]-a[1])*(p[0]-a[0]));
    const out=[];for(let k=0;k<pts.length;k++){const p=pts[k],q=pts[(k+1)%pts.length],f=signed(p),g=signed(q);if(f>=0)out.push(p);if((f<0)!=(g<0)){const t=f/(f-g);out.push(p.map((n,i)=>mix(n,q[i],t)));}}pts=out;
   }
   if(pts.length>=3)B.poly(kind,pts.map(p=>[p[0],p[1]+raise,p[2]]),col);
 }
}
function drawTracks(B,ground,roads,seed,c,deck){
 for(const {end,hub,dir,wear,edge} of roads){
  if(wear<.09)continue;const len=Math.hypot(end[0]-hub[0],end[1]-hub[1]),control=[end[0]-dir[0]*len*.49,end[1]-dir[1]*len*.49],n=Math.ceil(len/.20);
  const point=(t,off)=>{const f=1-t,p=[f*f*hub[0]+2*f*t*control[0]+t*t*end[0],f*f*hub[1]+2*f*t*control[1]+t*t*end[1]],d=[2*f*(control[0]-hub[0])+2*t*(end[0]-control[0]),2*f*(control[1]-hub[1])+2*t*(end[1]-control[1])],l=Math.hypot(...d);return [p[0]-d[1]/l*off,p[1]+d[0]/l*off];};
  const raise=.008+H(edge[0],edge[1],seed+edge[2])*.0012,w=.045+.072*wear;
  for(const flank of [-1,1]){
   const off=flank*.35;
   // Two narrow compressed muddy ribbons. Tread marks share the true
   // traveled edge strength and fade in place as weather erodes the path.
   for(let j=0;j<n;j++){
    const r=H(edge[0]*31+flank+j*73,edge[1]*19+j*7,seed+edge[2]),t=j===0?-.020:j/n,t1=j===n-1?1+.085/Math.max(.4,len):(j+1)/n;
    const center=point((t+t1)*.5,off),base=terrainTone(center[0],center[1],seed,c,[],null),value=parseInt(base.slice(1,3),16);
    const taper=roads.length===1?smooth((t+.066)/.22):1;
    const shade=(deck?72:value)-(deck?17:23)*wear*taper+(r-.5)*11,ww=w*(.60+.65*r)*(.22+.78*taper);
    // Muted irregular clods ONLY augment the continuous physical rut. Gaps
    // and scuffed edges reveal the soil between individual tread impressions.
    const v=(t1-t),mid=t+v*.48,ta=t+v*.055,tb=t1-v*(.08+.10*r),jitter=(r-.5)*.042;
    if(r<.50+.47*wear&&wear>.12){
      const left=off-ww+jitter,right=off+ww+jitter;
      paintPatch(B,ground,[point(ta,off-ww*.52+jitter),point(mid,left),point(tb,off-ww*.67+jitter),point(tb,off+ww*.73+jitter),point(mid,right),point(ta,off+ww*.45+jitter)],rgb(shade+3,shade,shade-5),'soil',raise);
    }
    // Interrupted diagonal/tread cleat impressions fade through rainfall.
    // Slightly different mud and aggregate tones make a worked track read
    // as repeated contact rather than an asphalt or paint stripe.
    if(wear>.20&&r<.32+.50*wear){
     const shade2=shade-6*wear*taper,sa=t+v*(.14+.08*r),sb=t+v*(.30+.12*r),canted=v*.18*flank;
     paintPatch(B,ground,[point(sa,off-ww*.74),point(sb,off-ww*.93),point(sb+canted,off+ww*.93),point(sa+canted,off+ww*.74)],rgb(shade2+3,shade2,shade2-5),'soil',raise+.0017);
    }
   }
  }
 }
}
// Compact recognizable junk, with actual local mass and silhouettes. Geometry
// is transformed around a measured base so support comes from sampled terrain.
// Never creates a stock entry: pile mass/readable models are views of the
// simulation's existing load records and any purely decorative edge litter.
export function scrapObject(B,x,y,z,r,size=1,type=0,burn=0,tilt=0,yaw=null){
 const a=Number.isFinite(yaw)?yaw:r()*TAU,co=Math.cos(a),si=Math.sin(a),ct=Math.cos(tilt),st=Math.sin(tilt);
 const P=([u,h,v])=>{const Y=h*ct-v*st,V=h*st+v*ct;return [x+size*(u*co-V*si),y+size*Y,z+size*(u*si+V*co)];};
 const oxide=burn>.45?'#493d33':choice(r,['#815c41','#806751','#72786a','#62645a','#667376']);
 const trim=burn>.45?'#35332c':'#77766a',dark='#333c39',rubber='#242b29',black='#202623';
 function solid(k,A,C,col){const pts=[...A,...C],mid=pts.reduce((a,b)=>a.map((v,i)=>v+b[i]/pts.length),[0,0,0]);
  const polygon=pp=>{const u=pp[1].map((n,i)=>n-pp[0][i]),v=pp[2].map((n,i)=>n-pp[0][i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],p=pp.reduce((a,b)=>a.map((v,i)=>v+b[i]/pp.length),[0,0,0]);const front=n.reduce((f,v,i)=>f+v*(p[i]-mid[i]),0);B.poly(k,(front<0?pp.slice().reverse():pp).map(P),col);};
  polygon(A);polygon(C);for(let i=0;i<A.length;i++){const j=(i+1)%A.length;polygon([A[i],A[j],C[j],C[i]]);}
 }
 function box(u,h,v,W,H,D,col,k='metal'){const A=[[u,h,v],[u+W,h,v],[u+W,h,v+D],[u,h,v+D]],C=A.map(p=>[p[0],p[1]+H,p[2]]);solid(k,A,C,col);}
 function rod(a,b,w,col,n=7,k='metal'){B.rod(k,P(a),P(b),w*size,col,n);}
 const torus=(R,w,h)=>{const n=12,ring=(R,H)=>Array.from({length:n},(_,i)=>[Math.cos(TAU*i/n)*R,H,Math.sin(TAU*i/n)*R]);const A=ring(R,h),B0=ring(R*.91,h+w),C=ring(R*.53,h+w),D=ring(R*.46,h);for(let i=0;i<n;i++){let j=(i+1)%n;for(const f of [[A[i],A[j],B0[j],B0[i]],[B0[i],B0[j],C[j],C[i]],[C[i],C[j],D[j],D[i]],[D[i],D[j],A[j],A[i]]])B.poly('detail',f.map(P),rubber);if(i%2===0)rod(A[i],B0[i],.012,'#46504a',4,'detail');}};
 if(type===0){ // discarded CRT — recognizable glass/bezel, vented tapered case and snapped power lead
  const h=.23,lo=[[-.28,.018,-.23],[.28,.018,-.23],[.28,.018,.22],[-.28,.018,.22]],hi=[[-.23,h,-.19],[.23,h,-.19],[.23,h,.14],[-.23,h,.14]];solid('metal',lo,hi,oxide);
  box(-.25,.08,.215,.50,.145,.045,trim);box(-.213,.101,.26,.33,.106,.022,'#293b3d');
  box(.136,.105,.261,.070,.096,.019,dark);
  for(let j=0;j<4;j++)box(.148,.119+j*.019,.281,.038,.006,.014,'#9a8f72');
  for(let j=0;j<5;j++)box(-.154,.234,-.15+j*.045,.31,.011,.013,dark);
  rod([.16,.035,-.22],[.31,.024,-.35],.012,rubber,5,'detail');rod([.31,.024,-.35],[.39,.01,-.31],.012,rubber,5,'detail');
 }else if(type===1){ // toppled corrosion-stained drum, banded and rimmed
  const start=[-.28,.176,0],stop=[.31,.176,0];rod(start,stop,.173,oxide,12);
  for(const u of [-.265,-.02,.276])rod([u-.020,.176,0],[u+.020,.176,0],.184,trim,12);
  rod([.307,.176,0],[.332,.176,0],.159,dark,12);rod([.332,.217,.045],[.342,.217,.045],.031,trim,7);
 }else if(type===2){torus(.30,.135,.019);if(r()<.50){box(-.18,.024,-.14,.35,.035,.24,oxidE());}}
 else if(type===3){ // scrap chassis with disconnected steel tracks, idle wheel hubs and snapped frame
  box(-.28,.018,-.23,.56,.09,.48,oxide);box(-.16,.105,-.14,.31,.115,.30,trim);
  for(const side of [-1,1]){const xx=side*.31;box(xx-.09,.035,-.28,.18,.108,.56,rubber,'detail');for(let j=0;j<6;j++)box(xx-.092,.143,-.25+j*.094,.184,.024,.057,dark,'detail');
   for(const u of [-.19,.05,.20])rod([xx-.092,.093,u],[xx+.092,.093,u],.077,trim,8);}
  rod([.20,.22,.07],[.31,.29,.23],.025,oxide);rod([.31,.29,.23],[.43,.19,.29],.021,trim);
 }else if(type===4){ // bent rusted corrugated scraps
  const A=[[-.44,.025,-.25],[.31,.055,-.26],[.42,.025,.21],[-.33,.090,.25]],M=A.map(p=>[p[0],p[1]+.021,p[2]]);solid('metal',A,M,oxide);
  for(let j=0;j<6;j++){const z=-.21+j*.085;rod([-.35,.075+Math.max(0,z)*.18,z],[.32,.075,z],.014,trim,3,'detail');}
 }else if(type===5){ // old circuit / utility assembly with solder traces and broken enclosure
  box(-.30,.018,-.19,.60,.035,.39,oxidE());box(-.23,.052,-.15,.42,.025,.31,'#40534a');
  for(let j=0;j<4;j++){const u=-.19+j*.10;box(u,.076,-.095,.063,.034,.073,dark);rod([u,.082,-.025],[u,.082,.125],.006,'#887958',3,'detail');}
  for(const z of [-.16,.16])rod([-.25,.074,z],[.25,.074,z],.009,trim,4,'detail');
 }else if(type===6){ // crates/vent cassette, bent strap
  box(-.29,.018,-.23,.58,.28,.46,oxide);box(-.23,.298,-.18,.46,.022,.36,trim);
  for(let j=0;j<3;j++)box(-.24,.067+j*.074,.229,.48,.023,.025,dark);
  for(const u of [-.171,.171])rod([u,.015,.22],[u,.321,.23],.017,dark,4);
 }else if(type===8){ // torn synthetic refuse sack, folded seam and knotted neck
  const tone=burn>.45?'#34312b':choice(r,['#393d32','#45493e','#505347','#3e4946','#555344']),n=8;
  const A=[],M=[],C=[];for(let j=0;j<n;j++){const a=j*TAU/n,k=.79+r()*.18;
    A.push([Math.cos(a)*.25*k,.018,Math.sin(a)*.20*k]);M.push([Math.cos(a)*.30*k,.14+r()*.045,Math.sin(a)*.24*k]);
    C.push([Math.cos(a)*.17*k+.023,.24+r()*.052,Math.sin(a)*.12*k-.024]);}
  solid('detail',A,M,tone);solid('detail',M,C,tone);
  for(let j=0;j<4;j++)rod(M[j*2],C[j*2],.009,burn>.45?'#554e40':'#65665a',3,'detail');
  rod([.023,.26,-.024],[.052,.34,-.041],.052,tone,5,'detail');
  rod([.027,.303,-.041],[.078,.308,-.036],.018,'#74705b',3,'detail');
 }else if(type===9){ // crushed appliance carcass — broken enamel side plates and grille
  const lo=[[-.40,.025,-.25],[.33,.018,-.22],[.39,.026,.20],[-.29,.015,.24]],hi=[[-.30,.25,-.19],[.23,.17,-.23],[.29,.20,.13],[-.26,.29,.17]];
  solid('metal',lo,hi,oxide);box(-.27,.08,.20,.48,.13,.026,dark);
  for(let i=0;i<6;i++)rod([-.24+i*.07,.10,.227],[-.24+i*.07,.19,.224],.012,trim,3,'detail');
  const p0=[-.36,.05,-.22],p1=[-.22,.33,-.22],p2=[.21,.28,-.23],p3=[.37,.09,-.21];B.poly('metal',[p0,p1,p2,p3].map(P),choice(r,['#77796d','#706b59','#626a61']));
 }else if(type===10){ // torn tarpaulin and sheet fragments, low noninteractive litter
  const A=[[-.39,.012,-.18],[-.16,.034,-.27],[.16,.025,-.17],[.40,.014,.02],[.22,.06,.22],[-.16,.045,.28],[-.37,.011,.12]],center=[-.02,.087,.015],tone=burn>.45?'#4a4034':choice(r,['#555a4c','#716957','#474f49','#555747']);
  for(let j=0;j<A.length;j++)B.tri('detail',P(center),P(A[j]),P(A[(j+1)%A.length]),j%3===0?'#5e5a49':tone);
  rod(A[2],center,.008,'#78715f',3,'detail');rod(A[5],center,.008,'#343b35',3,'detail');
 }else if(type===11){ // crushed short cans, snapped cable and industrial bottle
  rod([-.23,.042,-.08],[-.09,.055,-.04],.050,oxide,6);rod([-.10,.055,-.04],[-.084,.055,-.04],.045,trim,6);
  rod([.08,.039,.13],[.27,.048,.13],.039,'#545b51',5);rod([.27,.048,.13],[.317,.043,.13],.019,'#7e826d',5);
  rod([-.28,.017,.20],[.015,.033,.02],.013,rubber,4,'detail');rod([.015,.033,.02],[.28,.014,-.18],.014,rubber,4,'detail');
 }else if(type===12){ // torn reinforced concrete, fractured aggregate and exposed reinforcement
  const A=[[-.40,.018,-.24],[-.04,.021,-.34],[.39,.025,-.17],[.31,.023,.27],[-.23,.019,.30]],M=[[-.31,.11,-.19],[-.06,.13,-.27],[.29,.10,-.11],[.24,.12,.17],[-.16,.085,.23]];
  solid('rock',A,M,burn>.45?'#4b4941':'#777970');
  for(let j=0;j<3;j++){const v=-.12+j*.12;rod([.09,.065,v],[.42,.09,v+.045],.014,'#92613f',4,'metal');rod([.42,.09,v+.045],[.48,.052,v+.038],.010,'#80654e',3,'metal');}
  B.tri('detail',P(M[0]),P([-.04,.123,.035]),P(M[4]),'#5b605c');
 }else if(type===13){ // abandoned cable/hose coil, broken connector ends
  const coil=Array.from({length:14},(_,i)=>{const a=i*TAU/10.5,R=.29-i*.009;return [Math.cos(a)*R,.032+i*.005,Math.sin(a)*R];});
  for(let i=0;i<coil.length-1;i++)rod(coil[i],coil[i+1],.024,i%4===0?'#55534a':'#262e2c',4,'detail');
  rod(coil.at(-1),[.29,.028,.30],.025,'#2e3430',4,'detail');rod([.29,.028,.30],[.32,.028,.34],.047,'#786753',5);
 }else { // snapped tubular frame, flanges & loose cabling
  for(let j=0;j<3;j++){const z=-.23+j*.21;rod([-.37,.10,z],[.29,.13,z+.04],.047,oxide,7);rod([.29,.13,z+.04],[.315,.13,z+.04],.061,trim,8);}
  rod([-.28,.08,-.26],[-.23,.18,.23],.035,trim,5);rod([.14,.06,-.23],[.21,.115,.27],.027,dark,5);
 }
 function oxidE(){return burn>.45?'#493e32':trim;}
}
// Heap geometry is a view of actual blocked pile loads. Fine crushed waste
// forms the compacted mass; recognizable components are nested into its
// sampled upper surface. Taking, burning or clearing a load changes volume.
function wasteType(entry,r){
 const k=String(entry.kind||'').toLowerCase();
 if(entry.origin==='robot'||k.includes('chassis')||k.includes('motor'))return 3;
 if(entry.origin==='building'||k.includes('filter'))return 6;
 if(k.includes('glass')||k.includes('glazing')||k.includes('monitor'))return 0;
 if(k.includes('drum')||k.includes('canister'))return 1;
 if(k.includes('polymer')||k.includes('resin'))return 8;
 if(k.includes('board'))return 5;
 if(k.includes('fitting')||k.includes('conduit')||k.includes('wiring'))return 7;
 if(k.includes('plate')||k.includes('laminate'))return 4;
 return Math.floor(r()*10);
}
function drawHeap(B,c,cells,seed){
 const x=c.x*TILE,z=c.y*TILE,entries=[c.pile,...(c.pile.more||[])];
 const actual=entries.filter(Boolean),headFuel=clamp(c.pile.fuel??1),mass=actual.reduce((n,q)=>n+Math.max(.12,clamp(q.fuel??1))*(.45+.55*headFuel),0);
 const visible=actual.slice(0,8),scale=clamp(Math.sqrt(mass),.42,2.62),radius=clamp(.39+scale*.52,.53,1.59),height=clamp(.15+Math.pow(mass,.83)*.30,.20,1.47);
 const r=rand(c.x,c.y,seed+345032),angle=r()*TAU,CX=x+(r()-.5)*.16,CZ=z+(r()-.5)*.16;
 const burn=clamp(Math.max(c.fire||0,1-headFuel)),palette=burn>.48?['#34342d','#40392f','#4b4032','#48453b','#363e38']:['#45493f','#5a5546','#565e55','#65503c','#4b5046','#4b554e','#70614d'];
 const core=[];
 function face(a,b,d,col){
   B.tri('detail',a,b,d,col);core.push([a,b,d]);
   // Compressed refuse is not homogeneous stone: broken sheet edges,
   // oxide patches, torn dark polymer and circuit flakes cover its facets.
   // All tiny pieces are fixed to the actual sloping side, not floating.
   const fragments=liteVisual?3:5;
   for(let k=0;k<fragments;k++){
    const u=.12+r()*.57,v=.07+r()*(.81-u),span=.06+r()*.17;
    const P=(j,l,h=.008)=>[a[0]+(b[0]-a[0])*j+(d[0]-a[0])*l,a[1]+(b[1]-a[1])*j+(d[1]-a[1])*l+h,a[2]+(b[2]-a[2])*j+(d[2]-a[2])*l];
    const U=Math.min(.86-v,u+span),V=Math.min(.90-U,v+span*.72);
    if(U<=u||V<=v)continue;
    const p0=P(u,v),p1=P(U,v+.009),p2=P(U-.012,V,.021),p3=P(u+.01,V);
    const shard=burn>.45?choice(r,['#333a33','#413d34','#514537','#62513e']):choice(r,['#323b37','#71614d','#655b4d','#777568','#715038','#444b44','#53605a']);
    B.tri('metal',p0,p1,p2,shard);B.tri('metal',p0,p2,p3,shard);
   }
 }
 function mound(cx,cz,rad,high,seedly){
  const rr=rand(c.x,c.y,seedly),n=10,phase=rr()*TAU,rings=[];
  const levels=[0,.28,.73,1.0],width=[1.0,.87,.51,.18];
  const rays=Array.from({length:n},()=>.77+.28*rr());
  for(let j=0;j<levels.length;j++){
   const ring=[];for(let k=0;k<n;k++){
    const a=phase+TAU*k/n,dist=rad*width[j]*rays[k]*(.91+rr()*.15),u=cx+Math.cos(a)*dist,v=cz+Math.sin(a)*dist*(.76+.13*rr());
    const yy=sampleTerrainHeight(u,v,cells,seed)+(j===0?-.018:high*levels[j]*(.80+.22*rr()));
    ring.push([u,yy,v]);
   }rings.push(ring);
  }
  for(let j=0;j<rings.length-1;j++)for(let k=0;k<n;k++){
   const l=(k+1)%n,a=rings[j][k],b=rings[j][l],d=rings[j+1][k],e=rings[j+1][l],col=choice(rr,palette);
   face(a,d,b,col);face(b,d,e,rr()<.32?choice(rr,palette):col);
  }
  const p=[cx+.05, sampleTerrainHeight(cx,cz,cells,seed)+high*.96,cz-.035];
  for(let k=0;k<n;k++)face(rings.at(-1)[k],p,rings.at(-1)[(k+1)%n],choice(rr,palette));
 }
 mound(CX,CZ,radius,height,seed+401121);
 if(mass>2.2){
   const off=.47+radius*.10;
   const u=CX+Math.cos(angle)*off,v=CZ+Math.sin(angle)*off;
   mound(u,v,radius*.64,height*.65,seed+903319);
 }
 function heapY(u,v){
  let h=sampleTerrainHeight(u,v,cells,seed);
  for(const [p,q,r] of core){
   const U=q[0]-p[0],V=q[2]-p[2],X=r[0]-p[0],Z=r[2]-p[2],den=U*Z-V*X;if(Math.abs(den)<1e-8)continue;
   const a=((u-p[0])*Z-(v-p[2])*X)/den,b=(U*(v-p[2])-V*(u-p[0]))/den;
   if(a>=-1e-5&&b>=-1e-5&&a+b<=1.00001)h=Math.max(h,p[1]+a*(q[1]-p[1])+b*(r[1]-p[1]));
  }return h;
 }
 const placed=[];
 for(const [j,entry] of visible.entries()){
  const id=entry.uid??entry.shape??j,pr=rand(c.x,c.y,seed+39121+id*719),fuel=clamp(entry.fuel??1),heat=clamp(Math.max(burn,1-fuel));
  const hero=wasteType(entry,pr),count=3+Math.floor(fuel*3);
  for(let k=0;k<count;k++){
   const rr=rand(c.x,c.y,seed+96217+id*767+k*257),baseAngle=angle+j*TAU/Math.max(1,visible.length)+k*2.399963,outer=k===0? .58+rr()*.17:k===1?.18+rr()*.25:k===2?.82+rr()*.15:.38+rr()*.52;
   const type=k===0?hero:k===1?choice(rr,[0,1,2,4,8,9]):k===2?choice(rr,[4,6,7,9]):choice(rr,[4,5,7,8,10,11]);
   const baseSize=(k===0?1.32+rr()*.45:k===1?1.03+rr()*.28:k===2?.88+rr()*.37:.51+rr()*.38);
   const size=baseSize*(.73+.27*fuel)*(.70+.30*headFuel),objRad=[.43,.35,.32,.44,.46,.36,.38,.42,.36,.43,.40,.30][type]*size;
   let best=null;
   for(let a=0;a<15;a++){
    const ang=baseAngle+(a===0?0:(rr()-.5)*TAU),rad=radius*outer*(.85+.26*rr());
    let u=CX+Math.cos(ang)*rad,v=CZ+Math.sin(ang)*rad;
    if(Math.max(Math.abs(u-x),Math.abs(v-z))+objRad>1.84)continue;
    const h=heapY(u,v);
    const sep=placed.length?Math.min(...placed.map(p=>{
      const horizontal=Math.hypot(p.u-u,p.v-v)-p.radius-objRad;
      return Math.max(horizontal,Math.abs(h-p.h)*.85-.15);
    })):1;
    const score=sep-(a*.007);if(!best||score>best.score)best={u,v,h,score};
    if(score>.015)break;
   }
   if(!best||(k>1&&best.score<-.34))continue;
   const {u,v,h}=best,tilt=(rr()-.5)*(k===1?.55:.36);
   placed.push({u,v,h,radius:objRad});
   scrapObject(B,u,h-.055,v,rr,size,type,heat,tilt);
  }
 }
 // A low ground-level apron of fragments visibly tapers away from the
 // accumulated mass. It is part of this same load pile, not new inventory.
 // Long plates and torn polymer drape over the compressed faces. This
 // breaks up the underlying core into a dense irregular junk silhouette.
 const skins=Math.min(liteVisual?11:15,Math.ceil(mass*(liteVisual?2.4:2.8)));
 for(let i=0;i<skins;i++){
   const rr=rand(c.x,c.y,seed+55213+i*801),a=angle+i*2.399963,R=radius*(.47+.36*rr()),U=CX+Math.cos(a)*R,V=CZ+Math.sin(a)*R;
   if(Math.max(Math.abs(U-x),Math.abs(V-z))>1.46)continue;
   const Y=heapY(U,V),sz=.67+rr()*.44;
   scrapObject(B,U,Y-.045,V,rr,sz,choice(rr,[4,4,7,9,10]),burn,(rr()-.5)*.62);
 }
 const fringe=Math.min(liteVisual?16:20,Math.ceil(mass*(liteVisual?3.6:4.2)));
 for(let i=0;i<fringe;i++){
  const rr=rand(c.x,c.y,seed+33859+i*1823),a=angle+i*2.399963,R=radius*(1.02+rr()*.16),U=CX+Math.cos(a)*R,V=CZ+Math.sin(a)*R;
  if(Math.max(Math.abs(U-x),Math.abs(V-z))>1.71)continue;
  const Y=heapY(U,V);scrapObject(B,U,Y-.016,V,rr,.32+rr()*.47,choice(rr,[4,7,10,11]),burn,(rr()-.5)*.16);
 }
}
function shelterDistance(x,z,s){
 const ax=s.entrance.x*TILE,az=s.entrance.y*TILE,bx=s.inside.x*TILE,bz=s.inside.y*TILE,dx=bx-ax,dz=bz-az;
 const t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),-.27,1.47);
 return Math.hypot(x-ax-t*dx,z-az-t*dz);
}
// Burrow-like openings beneath collapsed junk against real foundations.
// The same persisted record directs the animal and this physical tunnel.
function drawShelter(B,s,cells,seed,support){
 const ex=s.entrance.x*TILE,ez=s.entrance.y*TILE,ix=s.inside.x*TILE,iz=s.inside.y*TILE,dx=ix-ex,dz=iz-ez,L=Math.hypot(dx,dz);
 if(L<.2||!Number.isFinite(L))return;
 const ux=dx/L,uz=dz/L,vx=-uz,vz=ux,w=.208,depth=L+.35;
 const P=(t,o,h)=>{const x=ex+ux*t+vx*o,z=ez+uz*t+vz*o;return [x,sampleTerrainHeight(x,z,cells,seed)+h,z];};
 const r=rand(s.buildingX,s.buildingY,seed+551277+Math.round(ex*23+ez*41)),black='#242a26';
 // The entrance-to-inside corridor stays genuinely open. The grate-black
 // floor, side pockets and hood provide occlusion without a painted hole.
 B.poly('detail',[P(-.065,-w,.006),P(depth,-w,.006),P(depth,w,.006),P(-.065,w,.006)],'#252b27');
 B.poly('detail',[P(depth,-w,0),P(depth,w,0),P(depth,w,.315),P(depth,-w,.315)],black);
 const roofs=[];
 for(const sign of [-1,1]){
  const I=sign*w,O=sign*(w+.105);
  const a=P(-.07,I,0),b=P(depth,I,0),d=P(depth,O,0),e=P(-.07,O,0);
  B.poly('metal',[a,b,P(depth,I,.30),P(-.07,I,.30)],'#463f32');
  B.poly('metal',[e,d,P(depth,O,.32),P(-.07,O,.32)],'#706052');
  B.poly('metal',[a,e,P(-.07,O,.32),P(-.07,I,.30)],'#4b4f44');
  B.poly('metal',[b,d,P(depth,O,.32),P(depth,I,.30)],'#585344');
  B.poly('metal',[P(-.07,I,.30),P(depth,I,.30),P(depth,O,.32),P(-.07,O,.32)],'#777063');
 }
 // A fractured corrugated lid rests across both walls; bent front edge and
 // broken ribs remain identifiable as junk instead of an artificial animal hut.
 const l=P(-.11,-w-.115,.335),m=P(-.07,0,.35),n=P(-.095,w+.112,.338),a=P(depth+.05,-w-.095,.33),b=P(depth+.07,0,.37),d=P(depth+.025,w+.11,.333);
 for(const f of [[l,a,b],[l,b,m],[m,b,d],[m,d,n]]){B.tri('metal',...f,'#635d4f');roofs.push(f);}
 for(let j=0;j<6;j++){const off=-.26+j*.104;B.rod('detail',P(-.08,off,.363),P(depth+.02,off,.363),.013,choice(r,['#786d5b','#5b5448','#84715a']),3);}
 for(const side of [-1,1]){
  for(let k=0;k<2;k++){
   const along=.12+k*.34,o=side*(w+.20+r()*.08),p=P(along,o,-.013);
   scrapObject(B,...p,r,.49+r()*.24,choice(r,[4,7,8,10]),.22,(r()-.5)*.19);
  }
 }
 // Register actual hood triangles as low contact support. The crawler's
 // height query sees the surface if it drives into the shoulder, not a hole.
 const vertices=roofs.flat();support.push({xmin:Math.min(...vertices.map(v=>v[0])),xmax:Math.max(...vertices.map(v=>v[0])),zmin:Math.min(...vertices.map(v=>v[2])),zmax:Math.max(...vertices.map(v=>v[2])),tris:roofs});
}
function drawBuildingBanks(B,c,cells,seed,shelters,support){
 const x=c.x*TILE,z=c.y*TILE,corners=rand(c.x,c.y,seed+719527);
 // At least one substantial linked refuse bank against every available
 // building corner. Larger cases sit on an occupied footing, not a new
 // playable/salvage tile. Small debris tapers out toward the service lane.
 const choices=[];
 for(let side=0;side<4;side++){
  const [nx,nz]=DIR[side],n=get(cells,c.x+nx,c.y+nz);
  if(n&&(n.t>=0||n.pile||n.site))continue;
  for(const sideSign of [-1,1]){
   const along=sideSign*1.13,X=x+nx*1.52+nz*along,Z=z+nz*1.52-nx*along;
   if(shelters.some(s=>shelterDistance(X,Z,s)<.68))continue;
   choices.push({side,sideSign,nx,nz,n,rank:corners()+(n?.24:0)});
  }
 }
 const chosen=choices.sort((a,b)=>b.rank-a.rank).slice(0,3);
 for(const [j,{side,sideSign,nx,nz,n}] of chosen.entries()){
  const rr=rand(c.x,c.y,seed+372883+side*1731+j*1279),sign=sideSign,face=Math.atan2(-nx,nz);
  const P=(along,normal,level=0)=>{const X=x+nx*normal+nz*sign*along,Z=z+nz*normal-nx*sign*along;return [X,sampleTerrainHeight(X,Z,cells,seed)+level,Z];};
  const safe=p=>shelters.every(s=>shelterDistance(p[0],p[2],s)>.58);
  // Actual lower support objects, deliberately intersecting one another only
  // where blocks are densely compressed against the wall. Visible CRT face
  // points outward, dented drums and broken panels nest at different levels.
  const group=[
    [1.17,1.63,-.020,1.24,9,.03],[.83,1.70,-.01,1.18,8,.09],
    [1.58,1.62,-.012,1.20,6,.04],[1.19,1.65,.25,1.62,0,.10],
    [1.56,1.63,.28,1.38,1,.06],[.79,1.66,.25,1.37,4,.93],
    [1.24,1.82,-.01,1.07,2,.08],[1.67,1.71,-.01,.98,7,.15],
    [1.10,1.58,.52,.96,8,.09],[1.48,1.53,.48,1.05,4,.48]
  ];
  for(const [along,normal,h,sz,type,tilt] of group){const p=P(along,normal,h);if(!safe(p))continue;
    scrapObject(B,...p,rr,sz*(.86+rr()*.17),type,.26+rr()*.12,tilt*(rr()<.5?-1:1),face+(rr()-.5)*.50);
  }
  // Layered lower aprons at the foot of the junk bank, with snapped wire,
  // crushed canisters and flattened sheets across the actual terrain.
  for(let k=0;k<(liteVisual?8:12);k++){
   const along=.78+rr()*.92,normal=1.69+rr()*(n?.43:.13),p=P(along,normal,-.009);
   if(!safe(p)||normal>1.83&&route(p[0],p[2],n?roadsFor(n,cells,seed):[])[0]>.16)continue;
   scrapObject(B,...p,rr,.40+rr()*.40,choice(rr,[4,5,7,10,11]),.24+rr()*.14,(rr()-.5)*.16);
  }
 }
 for(let side=0;side<4;side++){
  const [nx,nz]=DIR[side],n=get(cells,c.x+nx,c.y+nz);
  // Leave other occupied lots, new construction and the centre of every
  // service approach unobstructed. Side corners become compact junk banks.
  if(n&&(n.t>=0||n.pile||n.site))continue;
  const nr=n?roadsFor(n,cells,seed):[];
  for(const sign of [-1,1]){
   const density=noise((x+nx*2+nz*sign)*.31,(z+nz*2-nx*sign)*.31,seed+19343);
   if(corners()>.50+density*.43)continue;
   const count=(liteVisual?4:6)+Math.floor(density*3);
   for(let k=0;k<count;k++){
    const rr=rand(c.x,c.y,seed+90511+side*1913+(sign+1)*819+k*159),along=sign*(1.05+rr()*.63),dist=k<2?1.57+rr()*.23:1.75+rr()*(n?.49:.10);
    const X=x+nx*dist+nz*along,Z=z+nz*dist-nx*along;
    if(shelters.some(s=>shelterDistance(X,Z,s)<.55)||route(X,Z,nr)[0]>.19)continue;
    const Y=sampleTerrainHeight(X,Z,cells,seed),sz=k<2?.76+rr()*.31:.45+rr()*.39;
    // Bulky drum/case sits on the occupied foundation; any loose piece on
    // a traversable adjoining tile is thin and cannot impede a crawler.
    const type=dist<1.81&&k<2?choice(rr,[0,1,2,6,8,9]):choice(rr,[4,5,7,10,11]);
    scrapObject(B,X,Y-.012,Z,rr,sz,type,.22+rr()*.15,(rr()-.5)*.20);
   }
  }
 }
 for(const s of shelters)drawShelter(B,s,cells,seed,support);
}
function damageTone(x,z,seed,c){
 const hurt=clamp(1-(c.integrity??1)),fire=clamp(Math.max(c.fire||0,c.fireCollapsedAt!==undefined?.75:0,c.coolUntil>0?hurt*.65:0,c.pile?1-(c.pile.fuel??1):0));
 const dx=x-c.x*TILE,dz=z-c.y*TILE,patch=noise(x*.91,z*.91,seed+940);
 const char=fire*clamp(1-Math.hypot(dx,dz)*.47+patch*.49);
 return {hurt,fire,char};
}
function terrainTone(x,z,seed,c,roads,b){
 const s=noise(x*.21,z*.21,seed+389),s2=noise(x*.62,z*.62,seed+71),s3=noise(x*4.7,z*4.7,seed+139),[road,rut]=route(x,z,roads);
 const deposit=noise(x*.38+3.1,z*.38-8.4,seed+801),edgeMoist=1-smooth((basinDist(x,z,b)-.78)/.84);
 const wet=clamp((.73-s*.53-s2*.28)*1.70+rut*.25+edgeMoist*.32+deposit*.09);
 const damp=wet*.85,grit=s3*(1-road)*.9;
 const acid=clamp(c.contamination||0),{hurt:dead,char}=damageTone(x,z,seed,c);
 const moss=clamp((noise(x*.49,z*.49,seed+678)-.36)*2.1)*(.12+(c.weeds||.03)*.79)*(1-road)*1.3;
 const salt=clamp((deposit-.58)*2.4)*(1-wet)*(1-road)*.9,stain=clamp((.47-deposit)*2.6)*(c.pile?.65:.30)*(1-road);
 const mottled=.70+.30*noise(x*2.1,z*2.1,seed+441);const base=mix(73,97,s)+grit*7-damp*27-edgeMoist*9-road*5*mottled-rut*13*mottled-dead*12-char*30+salt*11-stain*15;
 return rgb(base+5+acid*7-moss*12+char*4+stain*9,base+4+acid*8+moss*10-stain*4,base-3+wet*7-acid*3-moss*14-char*3-stain*5);
}
export function terrainTile(B,c,cells,seed,{trash,weeds,state}={}){
 const x=c.x*TILE,z=c.y*TILE,R=rand(c.x,c.y,seed+913),deck=c.born!==undefined,ns=DIR.map(([dx,dz])=>get(cells,c.x+dx,c.y+dz));
 let support=supportCache.get(cells);if(!support||support.seed!==seed){support={seed,tiles:new Map()};supportCache.set(cells,support);}const shoulderSupport=[];support.tiles.set(c.x+','+c.y,shoulderSupport);
 const roads=roadsFor(c,cells,seed),b=getBasin(c,cells,seed),level=foundationHeight(c,cells,seed);
 const allShelters=(state?.wildlifeShelters??[]).filter(s=>s.entrance&&s.inside);
 const localShelters=allShelters.filter(s=>Math.abs(s.entrance.x*TILE-x)<3.2&&Math.abs(s.entrance.y*TILE-z)<3.2);
 const clearShelter=(u,v,margin=.47)=>localShelters.every(s=>shelterDistance(u,v,s)>margin);

 const group=hexMesh(cells,seed).groups.get(hexKey(c.x,c.y)),groundTris=group?.upper||[];
 for(const {h,tris} of group?.hexes||[]){
  if(h.ring!==0)continue;
  const patch=H(h.q,h.r,seed+55119),rough=noise(h.x*.43,h.z*.43,seed+3821);
  // Physical hex cells are subtly distinguished by strata/compacted
  // aggregate rather than outlined with artificial grid lines.
  for(const tri of tris){
   const cx=tri.reduce((n,p)=>n+p[0]/3,0),cz=tri.reduce((n,p)=>n+p[2]/3,0);
   if(deck){
    const {hurt,char}=damageTone(cx,cz,seed,c),rust=clamp((noise(cx*.94,cz*.94,seed+1288)-.44)*3)*hurt,oxide=clamp(noise(cx*2.3,cz*2.3,seed+1197)-.31)*rust;
    const col=rgb(72+patch*11+rust*23-char*26,72+patch*9-rust*11-char*29,65+patch*8-oxide*22-char*26);B.tri('metal',...tri,col);
   }else{
    const tone=terrainTone(cx,cz,seed,c,roads,b),v=[1,3,5].map(i=>parseInt(tone.slice(i,i+2),16)),d=(patch-.5)*5+(rough-.5)*4;
    B.tri('soil',...tri,rgb(v[0]+d,v[1]+d,v[2]+d));
   }
  }
 }
 if(c.t<0&&!c.pile)drawTracks(B,groundTris,roads,seed,c,deck);
 // Puddle surfaces fill a small real depression; the local terrain can cut across
 // them at the edges, leaving disconnected damp pockets rather than perfect discs.
 if(b){
   let brim=Infinity;for(let i=0;i<24;i++){
    const a=i/24*TAU,u=Math.cos(a)*b.rx*1.05,v=Math.sin(a)*b.rz*1.05,X=b.x+u*Math.cos(b.angle)-v*Math.sin(b.angle),Z=b.z+u*Math.sin(b.angle)+v*Math.cos(b.angle);
    brim=Math.min(brim,sampleTerrainHeight(X,Z,cells,seed));
   }
   const floor=sampleTerrainHeight(b.x,b.z,cells,seed),waterY=Math.min(brim-.008,b.level-.008);
   // Clip the water polygon to the actual terrain plane, and to the basin.
   // There can be several pools after drainage. No flat painted decal above the ground.
   const clip=(pts,signed)=>{const out=[];for(let i=0;i<pts.length;i++){
     const p=pts[i],q=pts[(i+1)%pts.length],a=signed(p),d=signed(q);
     if(a<=0)out.push(p);if((a<0)!=(d<0)){const t=clamp(a/(a-d));out.push(p.map((v,i)=>mix(v,q[i],t)));}
   }return out;};
   if(waterY>floor+.012)for(const tri of groundTris){
    const near=tri.some(p=>basinDist(p[0],p[2],b)<1.16);if(!near)continue;
    const under=clip(clip(tri,p=>p[1]-waterY),p=>basinDist(p[0],p[2],b)-1.08);
    if(under.length>=3)B.poly('wet',under.map(p=>[p[0],waterY+.0015,p[2]]),'#454640');
   }
 }
 // Damp rims collect short reeds and washed gravel. The water itself remains
 // a mesh clipped to the concave ground; nothing gets scattered over the pool.
 if(b&&!deck){
   const rr=rand(c.x,c.y,seed+77103);
   for(let j=0;j<18;j++){
    const a=TAU*j/18+rr()*.25,R=1.09+rr()*.19,u=Math.cos(a)*b.rx*R,v=Math.sin(a)*b.rz*R;
    const X=b.x+u*Math.cos(b.angle)-v*Math.sin(b.angle),Z=b.z+u*Math.sin(b.angle)+v*Math.cos(b.angle);
    if(Math.abs(X-x)>1.76||Math.abs(Z-z)>1.76||route(X,Z,roads)[0]>.28)continue;
    const Y=sampleTerrainHeight(X,Z,cells,seed),m=.035+rr()*.07;
    if(j%3===0)tuft(B,X,Y+.003,Z,rr,.15+(c.weeds||.03)*.55,true,false,damageTone(X,Z,seed,c).char);
    else stone(B,X,Y-.012,Z,m*1.35,m*.33,m*.85,rr,choice(rr,PEBBLE),'detail');
   }
 }
 // A continuous staggered hex mantle, not a vertical square extrusion.
 // Lower cells share the exact upper vertex and continue through submerged
 // basalt. The outer waterline is computed directly from the same lattice.
 for(const {h,tris} of group?.hexes||[]){
  if(h.ring===0)continue;
  const rr=rand(h.q,h.r,seed+77931),bedrock=noise(h.x*.22,h.z*.22,seed+913);
  for(const tri of tris){
   const X=tri.reduce((n,p)=>n+p[0]/3,0),Z=tri.reduce((n,p)=>n+p[2]/3,0),Y=tri.reduce((n,p)=>n+p[1]/3,0),layer=noise(X*.45,Z*.45,seed+11355),d=(layer-.5)*9;
   const base=terrainTone(X,Z,seed,c,roads,null),tone=[1,3,5].map(i=>parseInt(base.slice(i,i+2),16));
   const wet=smooth((Y+1.53)/2.40),value=mix(42,69,wet)*(.89+.20*bedrock);
   B.tri('rock',...tri,rgb(mix(value+d+2,tone[0],wet*.68),mix(value+d,tone[1],wet*.68),mix(value+d-2,tone[2],wet*.68)));
  }
  // Massive angular shore rock, nested rubble shelves and abandoned
  // materials are grounded on this actual slope (no floating decals).
  if(h.ring<=2&&rr()<.33+noise(h.x*.28,h.z*.28,seed+85077)*.55){
    const X=h.x+(rr()-.5)*.54,Z=h.z+(rr()-.5)*.54,Y=sampleTerrainHeight(X,Z,cells,seed),m=(.24+rr()*.90)*(h.ring===1?1.13:.76),solid=[];
    stone(B,X,Y-m*.25,Z,m*(1.07+rr()*.61),m*(.42+rr()*.75),m*(.74+rr()*.48),rr,choice(rr,ROCK),'rock',solid);
    for(const o of solid)for(const tri of o.tris)indexApron(cells,seed,tri);
    if(h.ring===1&&rr()<.55){const X=h.x+(rr()-.5)*.7,Z=h.z+(rr()-.5)*.7,Y=sampleTerrainHeight(X,Z,cells,seed);scrapObject(B,X,Y-.04,Z,rr,.68+rr()*.67,choice(rr,[0,1,2,4,6,7,8,9,10]),.28,(rr()-.5)*.52);}
  }
 }
 // Reclaimed decks meet the natural rock mantle with corroded foundation
 // pilings at exposed ports; their top is itself a staggered hex surface.
 if(deck)for(let side=0;side<4;side++)if(!ns[side]){
   const [nx,nz]=DIR[side];for(const t of [-1.40,1.40]){
    const X=x+nx*1.62+nz*t,Z=z+nz*1.62-nx*t,ht=sampleTerrainHeight(X,Z,cells,seed);
    B.box('metal',X-.12,ht-.58,Z-.12,.24,.58,.24,'#5f4d40');
   }
 }
 if(deck){
   // Slab seams and repair strips, physical bolt heads, irregularly weathered
   // galvanised panel edges; not bright safety-yellow decoration.
   for(let j=0;j<4;j++){
    const X=x-1.98+j*.99;
    for(let k=0;k<6;k++){const Z=z-1.92+k*.64,ZZ=Z+.64,Y=sampleTerrainHeight(X,Z,cells,seed),YY=sampleTerrainHeight(X,ZZ,cells,seed);B.rod('detail',[X,Y+.012,Z],[X,YY+.012,ZZ],.012,'#343b39',3);}
    for(const v of [-1.74,1.74])B.box('metal',X+.038,sampleTerrainHeight(X,z+v,cells,seed)+.007,z+v,.055,.026,.055,'#7c7766');
   }
 }
 if(c.t<0&&!c.pile){
  // Gravel forms deposits and tide lines; leave compressed travel paths clear.
  for(let j=0;j<82;j++){
   const R=rand(c.x,c.y,seed+70001+j*211),u=x+(R()-.5)*3.76,v=z+(R()-.5)*3.76,[track]=route(u,v,roads),density=noise(u*1.38,v*1.38,seed+212);
   if(R()<track*.83||R()>density*.92||basinDist(u,v,b)<.85||!clearShelter(u,v,.27))continue;
   const size=.023+Math.pow(R(),2.4)*.095,y=sampleTerrainHeight(u,v,cells,seed);
   stone(B,u,y-.009,v,size*(1+R()*.75),size*(.23+R()*.32),size*(.73+R()*.54),R,choice(R,PEBBLE),'detail');
  }
  // At the edge of each real travel route, small fractured aggregate has
  // been pushed out by repeated track passes. A low rubble shoulder appears
  // gradually with traffic; individual flakes align imperfectly with the path.
  for(const {hub,end,wear,width} of roads){
    const dx=end[0]-hub[0],dz=end[1]-hub[1],len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len;
    for(let j=0;j<16;j++){
      const R=rand(c.x,c.y,seed+94007+j*109+Math.round(end[0]*37+end[1]*41)),t=(j+.45*R())/17,sg=R()<.5?-1:1,k=sg*(width+.04+R()*.18);
      const u=mix(hub[0],end[0],t)+nx*k,v=mix(hub[1],end[1],t)+nz*k;
      if(R()>wear*.75||basinDist(u,v,b)<.95)continue;
      const h=sampleTerrainHeight(u,v,cells,seed),m=.025+R()*.043;
      stone(B,u,h-.006,v,m*1.8,m*.42,m*.91,R,choice(R,PEBBLE),'detail');
    }
  }
  // Settled slate sheets and low scree deposits collect at the shoulders;
  // they are grounded in the real relief and avoid traffic, water and
  // service entrances. Scale is comparable to the palm of a crawler.
  if(!deck)for(let j=0;j<7;j++){
    const R=rand(c.x,c.y,seed+110009+j*431),ang=(j%4+.5)*Math.PI/2+(R()-.5)*.70,radius=1.45+R()*.40,u=x+radius*Math.cos(ang),v=z+radius*Math.sin(ang);
    if(route(u,v,roads)[0]>.15||basinDist(u,v,b)<1.1||R()>.73)continue;
    const fringe=ns.some((q,i)=>!q&&(DIR[i][0]*(u-x)+DIR[i][1]*(v-z)>1));
    if(!fringe&&noise(u*.25,v*.25,seed+389)<.39)continue;
    for(let k=0;k<(fringe?8:6);k++){
      const pu=u+(R()-.5)*.67,pv=v+(R()-.5)*.61,py=sampleTerrainHeight(pu,pv,cells,seed);
      if(!clearShelter(pu,pv,.66)||route(pu,pv,roads)[0]>.25||Math.abs(pu-x)>1.91||Math.abs(pv-z)>1.91||Math.min(Math.abs(pu-x),Math.abs(pv-z))<.66)continue;
      const m=.13+Math.pow(R(),1.5)*.37;
      stone(B,pu,py-.018,pv,m*(1.35+R()*.67),m*(.31+R()*.27),m*(.73+R()*.57),R,choice(R,ROCK),'rock',shoulderSupport);
    }
  }
  // Tangible damaged material collects in corners, not arbitrarily atop routes.
  if(!deck)for(let j=0;j<28;j++){
   const R=rand(c.x,c.y,seed+43081+j*177),u=x+(R()-.5)*3.52,v=z+(R()-.5)*3.52,[track]=route(u,v,roads),dist=basinDist(u,v,b);
   const coast=ns.some((q,i)=>!q&&DIR[i][0]*(u-x)+DIR[i][1]*(v-z)>1.05),damp=dist<1.85,area=noise(u*.90,v*.90,seed+931);
   const hazard=clamp(c.weeds||0),burn=damageTone(u,v,seed,c).char;
   const recentlyCleared=c.lastVisit>0&&hazard<.035&&numAge(state?.age,c.lastVisit)<18;
   const density=clamp((recentlyCleared?.03:.12)+hazard*1.13+area*.24+(coast?.15:0)+(damp?.13:0))*(1-clamp(track/.48))*(1-burn*.80);
   if(dist<1.08||R()>density)continue;
   const growth=clamp(.18+hazard*.83+area*.16+(damp?.11:0))*(1-.52*burn),bushy=hazard>.34||((coast||damp)&&hazard>.12)||R()<(.20+.44*hazard)*area;
   for(let k=0;k<(bushy?3:1);k++){
    const U=u+(R()-.5)*(.14+growth*.20),V=v+(R()-.5)*(.14+growth*.20);
    if(!clearShelter(U,V,.31)||dist<1.08||Math.abs(U-x)>1.84||Math.abs(V-z)>1.84||route(U,V,roads)[0]>.39||basinDist(U,V,b)<1.04)continue;
    tuft(B,U,sampleTerrainHeight(U,V,cells,seed)+.003,V,R,growth,damp,bushy,burn);
   }
  }
  // Dense scrub colonies are contiguous rather than uniformly seeded grass.
  // Mature salt brush, reeds and dry stems occupy neglected rock shoulders;
  // travelled approaches and recently cleared ground remain visibly open.
  if(!deck)for(let j=0;j<4;j++){
   const R=rand(c.x,c.y,seed+102303+j*1879),angle=(j+.5)*Math.PI/2+(R()-.5)*.5,U=x+Math.cos(angle)*1.53,V=z+Math.sin(angle)*1.53;
   const damp=basinDist(U,V,b)<2.2,shore=ns.some((q,i)=>!q&&DIR[i][0]*(U-x)+DIR[i][1]*(V-z)>.8),area=noise(U*.29,V*.29,seed+931),hazard=clamp(c.weeds||0);
   const burned=damageTone(U,V,seed,c).char,cleared=c.lastVisit>0&&hazard<.035&&numAge(state?.age,c.lastVisit)<18;
   if(cleared||route(U,V,roads)[0]>.22||basinDist(U,V,b)<1.12||R()>.24+area*.27+(shore?.21:0)+(damp?.14:0)+hazard*.25||burned>.65)continue;
   const n=3+Math.floor(R()*5),growth=clamp(.28+area*.17+hazard*.44+(damp?.08:0));
   for(let k=0;k<n;k++){
    const X=U+(R()-.5)*.58,Z=V+(R()-.5)*.48;
    if(!clearShelter(X,Z,.31)||Math.max(Math.abs(X-x),Math.abs(Z-z))>1.77||Math.min(Math.abs(X-x),Math.abs(Z-z))<.65||route(X,Z,roads)[0]>.25||basinDist(X,Z,b)<1.09)continue;
    const Y=sampleTerrainHeight(X,Z,cells,seed);
    tuft(B,X,Y+.004,Z,R,growth*(.63+.35*R()),damp,k%3!==1,burned);
   }
  }
  // The abandoned island is a dump, not a clean quarry. Broad coherent
  // waste banks are generated across the actual walkable surface. A cheap
  // faceted layer of compacted refuse anchors overlapping bent plates,
  // torn rubber, shards, rebar and occasional recognisable appliances.
  // None of this decorative residue enters stock, and the central paths,
  // utility corridors, basins and shelter mouths stay clear of tall clutter.
  const bankPalette=['#5d4f41','#705642','#4d4438','#505751','#68604f','#454b43','#60564d','#746657','#4a3e34','#737971'];
  const metalPalette=['#987454','#935f3f','#ae9074','#566a64','#969181','#455d54','#8c7760','#4b5144','#b0a28a','#73807c'];
  const litterSafe=(U,V,pad=.12)=>Math.max(Math.abs(U-x),Math.abs(V-z))+pad<1.88&&clearShelter(U,V,.45+pad)&&basinDist(U,V,b)>1.04+pad*.35;
  const lane=(U,V)=>Math.min(Math.abs(U-x),Math.abs(V-z))<.63||route(U,V,roads)[0]>.21;
  const embers=damageTone(x,z,seed,c).char;
  for(let j=0;j<4;j++){
   const R=rand(c.x,c.y,seed+121001+j*1031),ang=(j+.5)*Math.PI/2+(R()-.5)*.36;
   const U=x+Math.cos(ang)*(1.53+R()*.17),V=z+Math.sin(ang)*(1.53+R()*.17);
   const patch=noise(U*.17+3.8,V*.17-4.2,seed+801),local=noise(U*.39,V*.39,seed+31843),shore=ns.some((q,i)=>!q&&DIR[i][0]*(U-x)+DIR[i][1]*(V-z)>.68);
   if(!litterSafe(U,V,.14)||lane(U,V)||R()<.04+(1-patch)*.10+(deck?.37:0))continue;
   // Variable-height rubble rather than a set of identical single objects.
   // Each edge vertex is tied to the local terrain support, avoiding floats.
   const rx=.72+patch*.39,rz=.66+local*.39,rise=.08+.10*patch+(shore?.050:0),n=8,base=[],crest=[];
   const rot=R()*TAU,cs=Math.cos(rot),sn=Math.sin(rot),G=(u,v,h)=>[u,sampleTerrainHeight(u,v,cells,seed)+h,v];
   const at=(a,f)=>[U+Math.cos(a)*rx*f*cs-Math.sin(a)*rz*f*sn,V+Math.cos(a)*rx*f*sn+Math.sin(a)*rz*f*cs];
   for(let k=0;k<n;k++){
    const a=k*TAU/n,f=.67+R()*.37,p=at(a,f),q=at(a,f*.54);
    // Contour is truncated at safe placement constraints, not laid over a
    // puddle or traversable service line as a flat decal.
    const safe=(p,h)=>{if(!litterSafe(...p,.025)||lane(...p))p=[mix(U,p[0],.48),mix(V,p[1],.48)];return G(...p,h);};
    base.push(safe(p,-.004));crest.push(safe(q,rise*(.65+R()*.28)));
   }
   const crown=G(U,V,rise),faces=[];for(let k=0;k<n;k++){
    const next=(k+1)%n,shade=choice(R,bankPalette);for(const f of [[base[k],crest[k],base[next]],[base[next],crest[k],crest[next]],[crest[k],crown,crest[next]]]){B.tri('detail',...f,shade);faces.push(f);}
   }
   const verts=faces.flat();shoulderSupport.push({xmin:Math.min(...verts.map(p=>p[0])),xmax:Math.max(...verts.map(p=>p[0])),zmin:Math.min(...verts.map(p=>p[2])),zmax:Math.max(...verts.map(p=>p[2])),tris:faces});
   const heightAt=(u,v)=>{let h=sampleTerrainHeight(u,v,cells,seed);
    for(const [a,d,e] of faces){const dx=d[0]-a[0],dz=d[2]-a[2],ex=e[0]-a[0],ez=e[2]-a[2],den=dx*ez-dz*ex;if(Math.abs(den)<1e-7)continue;
     const f=((u-a[0])*ez-(v-a[2])*ex)/den,g=(dx*(v-a[2])-dz*(u-a[0]))/den;if(f>=0&&g>=0&&f+g<=1)h=Math.max(h,a[1]+f*(d[1]-a[1])+g*(e[1]-a[1]));}return h;};
   // Major identifiable objects belong to distinct deposits: a snapped TV,
   // hose and tires one place, oxidized industrial drums/rebar another.
   // Low, half-sunken material does not become a phantom collision obstacle.
   const family=local<.38?[0,2,5,13]:local<.65?[1,4,7,12]:[6,8,9,10],large=liteVisual?3:4;
   for(let k=0;k<large;k++){
    const a=R()*TAU,d=k===0?0:.22+.32*R(),u=U+Math.cos(a)*d,v=V+Math.sin(a)*d;
    if(!litterSafe(u,v,.28)||lane(u,v))continue;
    const type=k===0?choice(R,local<.38?[0,2]:local<.65?[1,12]:[6,9]):choice(R,family),size=(k===0?1.32+R()*.24:.70+R()*.36)*(deck?.75:1);
    scrapObject(B,u,heightAt(u,v)-.092,v,R,size,type,Math.max(.18,embers),(R()-.5)*.13);
   }
   // Dominant material is a tightly overlapped mass of fractured scraps,
   // jagged metal fragments and faded polymer. Triangles are inexpensive
   // and use vertex-color/material batches, so this is dense on phones too.
   const count=(liteVisual?29:39)+Math.floor(patch*17);
   for(let k=0;k<count;k++){
    const a=R()*TAU,f=Math.sqrt(R()),p=at(a,f*.99),u=p[0],v=p[1],size=.07+Math.pow(R(),1.6)*.28;
    if(!litterSafe(u,v,size*.52)||lane(u,v))continue;
    const yaw=R()*TAU,co=Math.cos(yaw),si=Math.sin(yaw),span=size*(.38+R()*.67),layer=.004+(k%4)*.004;
    const P=(dx,dz,h)=>{const X=u+co*dx-si*dz,Z=v+si*dx+co*dz;return [X,heightAt(X,Z)+layer+h,Z];};
    const n=5+Math.floor(R()*3),edge=[],shade=choice(R,metalPalette),kind=k%4===0?'detail':'metal',center=P((R()-.5)*size*.4,(R()-.5)*span*.4,.015+size*(.06+R()*.13));
    for(let i=0;i<n;i++){const a=i*TAU/n+(R()-.5)*.26,rad=.48+R()*.50;edge.push(P(Math.cos(a)*size*rad,Math.sin(a)*span*rad,.002+R()*.014));}
    for(let i=0;i<n;i++)B.tri(kind,edge[i],edge[(i+1)%n],center,i%3?shade:choice(R,[shade,shade,'#675344','#5a6057']));
    if(k%4===0&&size>.13){B.rod('detail',edge[0],edge[Math.floor(n/2)],.009,choice(R,['#32362e','#987b5c','#6d756c']),3);}
    if(k%8===0&&size>.19){const A=edge[1],D=edge[2],F=[A[0],A[1]-.023,A[2]],G=[D[0],D[1]-.022,D[2]];B.poly('metal',[A,D,G,F],'#4c4d42');}
   }
   // Larger fringe remnants bridge one pile to its neighbour rather than
   // repeating an artificial grid of isolated compact pyramids.
   for(let k=0;k<(liteVisual?8:12);k++){
    const a=R()*TAU,f=.85+.36*R(),p=at(a,f),u=p[0],v=p[1],size=.34+R()*.35;
    if(!litterSafe(u,v,.17)||lane(u,v))continue;
    scrapObject(B,u,heightAt(u,v)-.030,v,R,size,choice(R,[4,5,7,10,11,12,13]),Math.max(.21,embers),(R()-.5)*.09);
   }
  }
  // Embedded chip-sized garbage between banks, not just along an outer
  // perimeter. Everything stays almost flush with the supporting mesh;
  // travel tracks retain open width and existing network interactions.
  for(let k=0;k<(liteVisual?42:56);k++){
   const R=rand(c.x,c.y,seed+193503+k*519),u=x+(R()-.5)*3.56,v=z+(R()-.5)*3.56;
   if(!litterSafe(u,v,.06)||R()<route(u,v,roads)[0]*.82)continue;
   const sz=.035+R()*.095,a=R()*TAU,co=Math.cos(a),si=Math.sin(a),P=(dx,dz,h)=>{const X=u+dx*co-dz*si,Z=v+dx*si+dz*co;return [X,sampleTerrainHeight(X,Z,cells,seed)+h,Z];};
   B.tri(k%2?'detail':'metal',P(-sz,-sz*.32,.005),P(sz,-sz*.18,.006),P(sz*.25,sz*.47,.018),choice(R,metalPalette));
  }
  const facing=ns.findIndex(q=>q?.t>=0&&!q.site);
  if(facing>=0){
   const [nx,nz]=DIR[facing],P=(u,t,h)=>{const X=x+nx*t+nz*u,Z=z+nz*t-nx*u;return [X,sampleTerrainHeight(X,Z,cells,seed)+h,Z];};
   const p=[P(-1.1,1.43,.014),P(1.1,1.43,.014),P(1.1,1.79,.014),P(-1.1,1.79,.014)];
   B.poly('metal',p,'#333c38');for(let i=0;i<19;i++){const u=-1.05+i*.116;B.rod('metal',P(u,1.43,.031),P(u,1.79,.031),.014,'#646c62',4);}
   for(let j=0;j<5;j++){const R=rand(c.x,c.y,seed+75101+j*583),p=P((j%2?1:-1)*(1.00+R()*.48),1.24+R()*.41,.005);if(!clearShelter(p[0],p[2],.55)||basinDist(p[0],p[2],b)<1.05)continue;scrapObject(B,...p,R,.39+R()*.43,choice(R,[4,5,7,10,11]),damageTone(p[0],p[2],seed,c).char);}
  }else if(H(c.x,c.y,seed+55007)<.80){
   for(let j=0;j<5;j++){const R=rand(c.x,c.y,seed+98071+j*163),u=x+(R()<.5?-1:1)*(1.04+R()*.46),v=z+(R()<.5?-1:1)*(1.04+R()*.46);
    // Fixed quadrant props never pop back onto a road when its visual wear
    // erodes: only weeds/grit and the actual stored loads respond to traffic.
    if(clearShelter(u,v,.42)&&basinDist(u,v,b)>1.13){const type=j%3===0?choice(R,[4,7,10,11]):[4,5,7][Math.floor(R()*3)],size=.28+R()*.38;scrapObject(B,u,sampleTerrainHeight(u,v,cells,seed)-.007,v,R,size,type,damageTone(u,v,seed,c).char);}
   }
  }
 }
 // Occupied salvage piles have a stable cluster per stored load uid/shape.
 // Loading, harvesting, burning or collapse changes only actual represented
 // mass/condition. Loose decoration is never an economy input.
 if(c.pile){
  drawHeap(B,c,cells,seed);
  if(!deck){const pr=rand(c.x,c.y,seed+551119),growth=clamp(.21+(c.weeds||0)*.79),burn=damageTone(x,z,seed,c).char;
   for(let j=0;j<17;j++){const a=j*2.399963+pr()*.3,dist=1.40+pr()*.29,U=x+Math.cos(a)*dist,V=z+Math.sin(a)*dist;
     if(Math.max(Math.abs(U-x),Math.abs(V-z))>1.77||pr()>.46+growth*.40)continue;
     const Y=sampleTerrainHeight(U,V,cells,seed);tuft(B,U,Y+.004,V,pr,growth*.7,false,growth>.35,burn);
   }
  }
 }else if((c.wrecked&&(c.health??0)<=0)||c.site){
   const count=c.site?5:c.salvaged?8:18,pr=rand(c.x,c.y,seed+90881+(c.look?.seed??0)),burn=clamp(Math.max(c.fire||0,c.fireCollapsedAt!==undefined?.85:0,c.wrecked?.22:0));
   for(let j=0;j<count;j++){const U=x+(pr()-.5)*2.6,V=z+(pr()-.5)*2.5,size=c.site?.42+pr()*.50:c.salvaged?.37+pr()*.52:.65+pr()*1.07,Y=sampleTerrainHeight(U,V,cells,seed)-.008;
    const type=j===0&&!c.site?6:[1,2,4,6,7][Math.floor(pr()*5)];scrapObject(B,U,Y,V,pr,size,type,burn);}
 }
 if(!c.pile&&!(c.wrecked&&(c.health??0)<=0)&&state?.scrap){
  for(const q of state.scrap.filter(q=>Math.round(q.x)===c.x&&Math.round(q.y)===c.y)){
   if(q.source==='robot'&&state.bots?.some(b=>b.unitId===q.sourceId&&(b.health??1)<=0&&!b.salvaged))continue;
   if(q.source==='building'&&c.wrecked&&(c.health??0)<=0)continue;
   const pr=rand(c.x,c.y,seed+(q.uid??q.shape??0)*121),angle=pr()*TAU,U=x+Math.cos(angle)*1.17,V=z+Math.sin(angle)*1.17;
   scrapObject(B,U,sampleTerrainHeight(U,V,cells,seed)-.006,V,pr,.76,q.source==='robot'?3:6,c.fire||0);
  }
 }
 const attachedShelters=allShelters.filter(s=>s.buildingX===c.x&&s.buildingY===c.y);
 if(c.t>=0&&!c.site&&(c.health??1)>0)drawBuildingBanks(B,c,cells,seed,attachedShelters,shoulderSupport);
 else for(const s of attachedShelters)drawShelter(B,s,cells,seed,shoulderSupport);
 // Keep the simulation's network edges, including repairs/loss.
 for(const [dx,dz] of [[1,0],[0,1]]){
  const n=get(cells,c.x+dx,c.y+dz);if(!n)continue;
  const P=(f,off,h)=>{const X=x+off+f*dx*TILE,Z=z+off+f*dz*TILE;return [X,sampleTerrainHeight(X,Z,cells,seed)+h,Z];};
  const pipeA=clamp(c.pipeLine||0),pipeB=clamp(n.pipeLine||0),lineA=clamp(c.powerLine||0),lineB=clamp(n.powerLine||0);
  if(c.pipeLine!==undefined&&n.pipeLine!==undefined&&(pipeA>0||pipeB>0)){
   const first=pipeA>0?0:2,last=pipeB>0?4:2,health=Math.min(pipeA||pipeB,pipeB||pipeA),rust=1-health;
   const col=rgb(96+rust*24,104-rust*25,93-rust*30);
   for(let j=first;j<last;j++){
    const a=P(j/4,.46,.15),d=P((j+1)/4,.46,.15);
    B.rod('metal',a,d,.106,col,9);
    const l=a.map((v,i)=>mix(v,d[i],.12)),r=a.map((v,i)=>mix(v,d[i],.18));B.rod('metal',l,r,.136,health>.55?'#655e4f':'#775337',8);
    B.box('metal',a[0]-.14,a[1]-.15,a[2]-.14,.28,.05,.28,health>.45?'#62594a':'#594438');
   }
   if(pipeA<=0||pipeB<=0){const at=P(.5,.46,.15),direction=pipeA>0?1:-1,q=[at[0]+dx*.025*direction,at[1],at[2]+dz*.025*direction];B.rod('metal',at,q,.109,'#614635',9);B.rod('detail',q,[q[0]+dx*.008*direction,q[1],q[2]+dz*.008*direction],.078,'#252d29',9);}
  }
  if(c.powerLine!==undefined&&n.powerLine!==undefined&&(lineA>0||lineB>0)){
   const first=lineA>0?0:2,last=lineB>0?4:2,health=Math.min(lineA||lineB,lineB||lineA);
   for(let j=first;j<last;j++){
    const a=P(j/4,-.69,.075),d=P((j+1)/4,-.69,.075);
    B.cord('detail',a,d,.018+(1-health)*.015,.026,health>.5?'#2e3734':'#655842');
    B.box('detail',a[0]-.045,a[1]-.075,a[2]-.045,.09,.06,.09,health>.45?'#554d40':'#6f5942');
   }
   if(lineA<=0||lineB<=0){const a=P(.5,-.69,.075),q=[a[0]+dx*.053,a[1]+.022,a[2]+dz*.053];B.rod('detail',a,q,.013,'#98795a',5);}
  }
 }
}
