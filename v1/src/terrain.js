// Metres, Y-up. Shared global lattice, so adjacent generated tiles cannot open
// cracks during growth. Physical relief, foundations, and crawler support share
// this exact surface, not independent visual and collision heightfields.
let liteVisual=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;
// Dedicated geometry worker has no matchMedia; use the caller's existing art density.
export function setTerrainCoarse(value){liteVisual=!!value;}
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
// Coordinate strings are immutable and reused by the terrain samplers.
const pointKeys=new Array(257);
function pointKey(i,j){
 if(i< -128||i>128||j< -128||j>128||!Number.isInteger(i)||!Number.isInteger(j))return i+','+j;
 let row=pointKeys[j+128];if(!row)row=pointKeys[j+128]=new Array(257);
 return row[i+128]??(row[i+128]=i+','+j);
}
const get=(cells,i,j)=>cells.get(pointKey(i,j));
function roadData(c,cells,seed){
 const x=c.x*TILE,z=c.y*TILE,hub=[x+(H(c.x,c.y,seed+401)-.5)*.76,z+(H(c.y,c.x,seed+402)-.5)*.76],roads=[];
 for(let i=0;i<4;i++){
  const [dx,dz]=DIR[i],n=get(cells,c.x+dx,c.y+dz);if(!n||n.site)continue;
  const wear=Math.max(c.trail?.[(i+3)%4]||0,n.trail?.[(i+1)%4]||0),h=H(c.x+Math.min(0,dx),c.y+Math.min(0,dz),seed+(dx?9:19))-.5;
  const end=[x+dx*2+(dz?h*.61:0),z+dz*2+(dx?h*.61:0)],strength=clamp(wear+(c.road&&n.road?.58:c.road?.37:0));
  const visible=(c.road&&n.road)||wear>.1||(c.road&&n.t>=0),len=Math.hypot(end[0]-hub[0],end[1]-hub[1]),control=[end[0]-dx*len*.49,end[1]-dz*len*.49];
  // Access corridors are geometry-placement reservations, not fabricated
  // traffic. Only real road/trail activity stains or carves a path.
  roads.push({end,hub,control,wear:visible?strength:0,width:.58,dir:[dx,dz],edge:[Math.min(c.x,n.x),Math.min(c.y,n.y),dx?1:2]});
 }
 return roads;
}
const roadSegments=new WeakMap();
function roadDistance(x,z,road){
 let segments=roadSegments.get(road);
 if(!segments){
  const {end,hub,control}=road,mid=control||[(hub[0]+end[0])*.5,(hub[1]+end[1])*.5];
  segments=[];let a=hub;
  for(let j=1;j<=5;j++){const t=j/5,f=1-t,b=[f*f*hub[0]+2*f*t*mid[0]+t*t*end[0],f*f*hub[1]+2*f*t*mid[1]+t*t*end[1]],dx=b[0]-a[0],dz=b[1]-a[1];segments.push(a[0],a[1],dx,dz,dx*dx+dz*dz||1);a=b;}
  roadSegments.set(road,segments);
 }
 let best=Infinity;
 for(let j=0;j<segments.length;j+=5){const a=segments[j],b=segments[j+1],dx=segments[j+2],dz=segments[j+3],g=clamp(((x-a)*dx+(z-b)*dz)/segments[j+4]);best=Math.min(best,Math.hypot(x-a-g*dx,z-b-g*dz));}
 return best;
}
function route(x,z,roads){
 let f=0,rut=0;
 for(const road of roads){const {wear,width}=road;if(wear<=0)continue;
  const d=roadDistance(x,z,road),f0=clamp((width+.16-d)/.35)*wear;
  f=Math.max(f,f0);rut=Math.max(rut,Math.max(0,1-Math.abs(d-.35)/.13)*wear);
 }return [f,rut];
}
function accessDistance(x,z,c,roads){return Math.min(Math.hypot(x-c.x*TILE,z-c.y*TILE),...roads.map(r=>roadDistance(x,z,r)));}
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
// Native coastal lots descend with the actual occupied footprint instead
// of retaining a plateau that breaks abruptly into sea. This smooth inward
// distance field also drives foundation elevations and route center grades;
// a reclaimed shore can be lower without displacing saved logical tiles.
const lotLevelCache=new WeakMap();
function coastInteriorDistance(x,z,cells){
 const cx=Math.round(x/TILE),cz=Math.round(z/TILE);if(!get(cells,cx,cz))return 0;
 let d=8.5;
 for(let j=cz-2;j<=cz+2;j++)for(let i=cx-2;i<=cx+2;i++)if(!get(cells,i,j)){
  d=Math.min(d,Math.hypot(Math.max(0,Math.abs(x-i*TILE)-2),Math.max(0,Math.abs(z-j*TILE)-2)));
 }
 return d;
}
function landElevation(x,z,cells,seed){
 const distance=coastInteriorDistance(x,z,cells),headland=smooth((noise(x*.088+6.1,z*.088-2.7,seed+79201)-.27)/.53);
 const foot=.36+.31*headland,blend=foot+(1-foot)*smooth(distance/(7.2+1.5*(1-headland)));
 const coast=.29+.58*noise(x*.14,z*.14,seed+9511);
 return mix(coast,relief(x,z,seed),blend);
}
function lotLevel(c,cells,seed){
 let a=lotLevelCache.get(cells);if(!a||a.seed!==seed){a={seed,values:new Map()};lotLevelCache.set(cells,a);}
 const key=c.x+','+c.y;if(!a.values.has(key))a.values.set(key,landElevation(c.x*TILE,c.y*TILE,cells,seed));return a.values.get(key);
}
export function foundationHeight(c,cells,seed){
 return c?lotLevel(c,cells,seed):0;
}
// The same continuous, asymmetric shore curve governs the actual
// depression, spill rim, wet sediment and reed placement. Two broad
// lobes plus smaller eroded indentations create channels and backwaters.
function basinRadius(a,b){
 return .88+.145*Math.cos(a*2+b.phase)+.125*Math.cos(a*3-b.phase*.73)+.074*Math.sin(a*5+b.phase*.61)+.045*Math.cos(a*7-b.phase);
}
function basinPoint(b,a,f=1){
 const r=basinRadius(a,b)*f,u=Math.cos(a)*b.rx*r,v=Math.sin(a)*b.rz*r;
 return [b.x+u*Math.cos(b.angle)-v*Math.sin(b.angle),b.z+u*Math.sin(b.angle)+v*Math.cos(b.angle)];
}
function basin(c,cells,seed){
 if(!c||c.t>=0||c.pile||c.site||c.born!==undefined||H(c.x,c.y,seed+887)>.94)return null;
 const r=rand(c.x,c.y,seed+981),angle=r()*TAU,rx=.67+r()*.28,rz=.47+r()*.26,phase=r()*TAU;
 // Prefer natural lee pockets, while keeping real access lines open.
 // Rotate long shallow lees and narrower elongated drainage pockets by seed.
 let best=null;
 for(const sx of [-1,1])for(const sz of [-1,1]){
   const x=c.x*TILE+sx*(.91+r()*.12),z=c.y*TILE+sz*(.91+r()*.12);
   const b={x,z,angle,rx,rz,phase};
   // Only the actual water rim stays clear of the nominal lot boundary;
   // its dry sediment and irregular bank feather beyond it. This avoids
   // overlapping different water levels or severing a pool at a tile edge.
   let extent=0;
   for(let i=0;i<32;i++){const [X,Z]=basinPoint(b,i*TAU/32,1.15);extent=Math.max(extent,Math.abs(X-c.x*TILE),Math.abs(Z-c.y*TILE));}
   const allowance=1.94-Math.max(Math.abs(x-c.x*TILE),Math.abs(z-c.y*TILE));
   const scale=Math.min(1,allowance/Math.max(.001,extent-Math.max(Math.abs(x-c.x*TILE),Math.abs(z-c.y*TILE))));
   b.rx*=scale;b.rz*=scale;
   let rim=Infinity,crest=-Infinity;
   for(let i=0;i<32;i++){
    const [X,Z]=basinPoint(b,i*TAU/32,1.07),yy=landElevation(X,Z,cells,seed);
    rim=Math.min(rim,yy);crest=Math.max(crest,yy);
   }
   const score=(crest-rim)+r()*.095;
   if(!best||score<best.score)best={...b,level:rim-.025,depth:.125+r()*.055,score};
 }
 return best.score>.79?null:best;
}
const basinCache=new WeakMap();
function getBasin(c,cells,seed){if(!c)return null;let rec=basinCache.get(cells);if(!rec||rec.seed!==seed){rec={seed,m:new Map()};basinCache.set(cells,rec);}
 const key=c.x+','+c.y;if(!rec.m.has(key))rec.m.set(key,basin(c,cells,seed));return rec.m.get(key);
}
function basinDist(x,z,b){
 if(!b)return 9;const u=x-b.x,v=z-b.z,p=(Math.cos(b.angle)*u+Math.sin(b.angle)*v)/b.rx,q=(-Math.sin(b.angle)*u+Math.cos(b.angle)*v)/b.rz,a=Math.atan2(q,p);
 return Math.hypot(p,q)/basinRadius(a,b);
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
   const X=i*TILE,Z=j*TILE,h=lotLevel(c,cells,seed);
   for(const [dx,dz] of [[1,0],[0,1]]){
     const other=get(cells,i+dx,j+dz);if(!traversable(other))continue;
     const t=clamp(((x-X)*dx+(z-Z)*dz)/TILE),u=X+t*dx*TILE,v=Z+t*dz*TILE,d=Math.hypot(x-u,z-v);
     const w=1-smooth((d-.49)/.82);if(w<=0)continue;
     const grade=mix(h,lotLevel(other,cells,seed),t),priority=w*w*w*Math.exp(-d*d/.11);
     sum+=priority*grade;weight+=priority;blend=Math.max(blend,w);
   }
 }
 return weight?{h:sum/weight,blend}:null;
}
// Cohesive buried landfill mass is part of the real terrain, not a
// painted plane or a pile of inaccessible collision geometry. The same
// deterministic broad deposit field drives its dressing below. Actual
// recoverable heaps are separate simulation records.
function landfillDensity(x,z,seed){
 const broad=noise(x*.096+4.2,z*.096-1.8,seed+31843),finger=noise(x*.22+5.1,z*.22-3.7,seed+801),grit=noise(x*.54,z*.54,seed+112889);
 return .14+.86*smooth((broad*.53+finger*.32+grit*.15-.16)/.64);
}
// Signed rounded rectangle, used only for natural transition fields.
// Manufactured foundations themselves remain exact support planes.
function roundedLotDistance(x,z,lot,half=1.66,radius=.23){
 const u=Math.abs(x-lot.x*TILE)-half+radius,v=Math.abs(z-lot.y*TILE)-half+radius;
 return Math.hypot(Math.max(u,0),Math.max(v,0))+Math.min(Math.max(u,v),0)-radius;
}
// No owner-tile switch at an arbitrary world coordinate: all nearby
// actual access edges participate in the same continuous field.
function naturalControls(x,z,cells,seed,detail=false){
 const cx=Math.round(x/TILE),cz=Math.round(z/TILE);
 let access=9,worn=0,rut=0,deck=1,apron=9,clearance=9,wet=9,mass=0;
 // Centers beyond the adjacent 3×3 neighborhood are at least six
 // metres away, outside both the 4.8m and 5.9m influence radii.
 for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++){
  const c=get(cells,i,j);if(!c)continue;
  const radius=Math.hypot(x-i*TILE,z-j*TILE);
  if(detail&&c.pile)mass=Math.max(mass,clamp((5.9-radius)/4.9));
  if(radius>4.8)continue;
  if(c.born!==undefined){
   const d=roundedLotDistance(x,z,c,1.90,.49);
   deck=Math.min(deck,.37+.63*smooth((d+.16)/.93));
  }
  const roads=roadsFor(c,cells,seed);
  access=Math.min(access,accessDistance(x,z,c,roads));
  const tr=route(x,z,roads);worn=Math.max(worn,tr[0]);rut=Math.max(rut,tr[1]);
  if(!detail)continue;
  if(c.t>=0||c.site||c.pile){
   const d=c.pile&&!c.site?radius-1.38:roundedLotDistance(x,z,c,c.site?1.72:1.64,.40);
   apron=Math.min(apron,d);
   // Tall scrap remains outside manufactured structures and service
   // pads; weathered fragments may still gather along their edges.
   clearance=Math.min(clearance,c.pile?radius-1.70:roundedLotDistance(x,z,c,1.88,.12));
  }
  wet=Math.min(wet,basinDist(x,z,getBasin(c,cells,seed)));
 }
 return {access,worn,rut,deck,apron,clearance,wet,mass};
}
function landfillRelief(x,z,cells,seed,controls){
 if(!get(cells,Math.round(x/TILE),Math.round(z/TILE)))return 0;
 const density=landfillDensity(x,z,seed),roll=noise(x*.18+8.1,z*.18-9.2,seed+44179);
 const {access,deck}=controls;
 // Rounded continuous hummocks, not one separate height calculation for
 // each former square. The authoritative lane grade and foundations follow.
 const depth=smooth((density-.17)/.70)*(1.20+.61*roll),shoulder=smooth((access-.39)/.99),coast=smooth(coastInteriorDistance(x,z,cells)/1.25);
 return depth*shoulder*coast*(.25+.75*(deck-.37)/.63);
}
// Shared geometric dressing field, independent of which physical triangle
// batch owns this coordinate. Exported for actual seam regression checks.
export function landfillField(x,z,cells,seed,shelters=[],pad=0,surface=true,controls=null){
 const q=controls||naturalControls(x,z,cells,seed,true);
 const native=get(cells,Math.round(x/TILE),Math.round(z/TILE)),nearest=native?{c:native,dist:0}:nearestLot(cells,x,z);
 if(!nearest.c)return 0;
 const clearance=.45+Math.min(.21,q.worn*.26);
 if((!surface&&(q.access<clearance+pad||q.clearance<pad))||q.wet<1.06+pad*.35)return 0;
 let refuge=1;
 for(const s of shelters){
  if(!s.entrance||!s.inside||Math.abs(s.entrance.x*TILE-x)>3.0||Math.abs(s.entrance.y*TILE-z)>3.0)continue;
  refuge=Math.min(refuge,smooth((shelterDistance(x,z,s)-.46-pad)/.26));
 }
 const fringe=1-smooth(nearest.dist/4.3),apron=smooth((q.apron-pad)/.60);
 const density=clamp(landfillDensity(x,z,seed)+q.mass*.56)*fringe*apron*q.deck;
 const edge=surface?1-clamp(q.worn*1.60):smooth((q.access-clearance-pad)/.57)*smooth((q.clearance-pad)/.45);
 const moist=smooth((q.wet-1.06-pad*.35)/.42);
 return clamp(density*edge*moist*refuge);
}
function yAt(x,z,cells,seed){
 const cx=Math.floor(x/TILE+.5),cz=Math.floor(z/TILE+.5),c=get(cells,cx,cz);
 const b=noise(x*.81,z*.81,seed+59),a=noise(x*.33,z*.33,seed+22),broad=noise(x*.29,z*.29,seed+389);
 const controls=naturalControls(x,z,cells,seed),track=controls.worn,rut=controls.rut;
 const shoulder=c?DIR.reduce((n,[dx,dz])=>get(cells,c.x+dx,c.y+dz)?n:Math.max(n,clamp((dx*(x-c.x*TILE)+dz*(z-c.y*TILE)-.92)/1.08)),0):0;
 const knoll=noise(x*.125+2.7,z*.155-1.3,seed+30021),cut=noise(x*.19+z*.045,z*.135,seed+5431),erosion=noise(x*.37,z*.29,seed+8605);
 // Rounded maritime hills and shallow eroded ditches among the paths,
 // rather than a narrow ridge function that builds near-vertical wedges.
 const hump=smooth((knoll-.29)/.52)*smooth((1-Math.abs(cut-.57)*2.25))*1.30;
 const runoff=noise(x*.14+1.25*noise(z*.08,x*.105,seed+155),z*.145,seed+86641);
 const cutChannel=(1-smooth(Math.abs(runoff-.50)/.125))*(.10+.16*noise(x*.19,z*.19,seed+62041));
 const ditch=Math.max(smooth((.39-erosion)/.31)*.22,cutChannel);
 const ridge=(hump-ditch)*(1-.72*track);
 const main=landElevation(x,z,cells,seed)+ridge*(.56+.44*smooth(coastInteriorDistance(x,z,cells)/4)),micro=(a-.5)*.095+(b-.5)*.035+shoulder*(.04+.12*broad);
 let y=main+micro*(1-.85*track)-rut*.056+landfillRelief(x,z,cells,seed,controls);
 // Each puddle's concave bed and its level are independent of triangle
 // noise; gently taper back to the true hillside beyond the rim.
 // Blend the banks from any nearby basin; the edge is the physical
 // concave erosion profile, not the square of the nominal plate.
 let patch=null,dist=9,bedSum=0,bedWeight=0,bestBlend=0;
 for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++){
  const bb=getBasin(get(cells,i,j),cells,seed);if(!bb)continue;
  const d=basinDist(x,z,bb);if(d<dist){patch=bb;dist=d;}
  if(d>=1.92)continue;
  const shoulder=1-smooth((d-.82)/1.10),weight=shoulder*shoulder;
  // The lowest part is uneven silt with a shallow shelf near the edge.
  // Outer rim rises above spill elevation even when natural hill is low.
  const silt=(noise(x*3.4+bb.phase,z*3.4,seed+57311)-.5)*.035*(1-smooth(d)),
    bed=bb.level-bb.depth*(1-smooth(d))+.065*smooth((d-.79)/.50)+silt;
  bedSum+=bed*weight;bedWeight+=weight;bestBlend=Math.max(bestBlend,shoulder);
 }
 if(bedWeight>0)y=mix(y,bedSum/bedWeight,bestBlend);
 // Buildings are level across their complete 3.47m footprint; ramps fan
 // out into neighboring terrain for another metre. At a joint the nearest
 // two platforms blend, without creating an invisible step in adjacent lanes.
 const hard=[];
 for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++){
   const q=get(cells,i,j);if(!q||q.t<0)continue;
   // Actual building footprint stays level, then rounded distance from
   // the foundation creates a continuous terraced slope instead of a
   // rectangular mesa. The corners beyond the manufactured pad erode.
   const u=Math.max(0,Math.abs(x-i*TILE)-1.74),v=Math.max(0,Math.abs(z-j*TILE)-1.74);
   const d=Math.hypot(u,v),flat=.075;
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
const hexKey=pointKey;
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
 const count=Math.max(1,cells.size),center=[...cells.values()].reduce((v,c)=>[v[0]+c.x*TILE/count,v[1]+c.y*TILE/count],[0,0]);
 const angle=H(43,87,seed+3321)*Math.PI,ax=Math.cos(angle),az=Math.sin(angle);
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
 // Select a continuous coastal reach from physical terrain rather than two
 // rigid offset bands. Wider beaches occupy low coves, taller exposed
 // crags receive long weathered talus slopes. A flood-fill ensures only
 // connected hexes enter the mantle; no disconnected square appendages.
 let frontier=[...hex.values()];
 for(let step=1;step<=6&&frontier.length;step++){
  const next=[];
  for(const h of frontier)for(const [dq,dr] of HEX_DIR){
    const q=h.q+dq,r=h.r+dr,key=hexKey(q,r);if(hex.has(key))continue;
    const [x,z]=hexXY(q,r),{c,dist}=nearestLot(cells,x,z);if(!c)continue;
    const width=noise(x*.085+5.3,z*.085-9.7,seed+99081),ragged=noise(x*.23,z*.23,seed+9137);
    const elevation=relief(x,z,seed);
    const ox=x-center[0],oz=z-center[1],len=Math.hypot(ox,oz)||1;
    const axis=Math.abs((ox*ax+oz*az)/len),shape=(axis*axis-.50)*1.60+noise(x*.07+1.3,z*.07,seed+8303)*.55;
    const a=Math.atan2(oz,ox)-angle,eroded=(.73*Math.sin(3*a+angle)+.45*Math.sin(5*a-angle*1.7))*(.62+.50*ragged);
    const reach=clamp(3.35+2.18*smooth((width-.21)/.64)+.34*elevation+.68*(ragged-.5)+shape+eroded,3.3,8.0);
    if(step>1&&dist>reach)continue;
    const item={q,r,x,z,c,ring:step===1?1:2};hex.set(key,item);next.push(item);
  }
  frontier=next;
 }
 // Add submerged toe along the actual irregular boundary.
 for(const h of [...hex.values()])for(const [dq,dr] of HEX_DIR){
  const q=h.q+dq,r=h.r+dr,key=hexKey(q,r);if(hex.has(key))continue;
  const [x,z]=hexXY(q,r),{c}=nearestLot(cells,x,z);if(c)hex.set(key,{q,r,x,z,c,ring:3});
 }
 for(const h of hex.values()){
   const key=hexKey(h.c.x,h.c.y);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(h);
 }
 cached={seed,hex,groups};hexTopoCache.set(cells,cached);return cached;
}
// Shoreline smoothing uses the actual directed hex boundary, not a painted
// polygon. The shared displacement is carried into nearby triangles so
// scalloped hex corners become continuous eroded rock curves without
// opening seams in the physical mesh.
function rawBoundary(topology,limit,seed){
 const segments=[];
 for(const h of topology.hex.values()){
  if(h.ring>limit)continue;
  for(let k=0;k<6;k++){
   const [dq,dr]=HEX_DIR[k],n=topology.hex.get(hexKey(h.q+dq,h.r+dr));if(n&&n.ring<=limit)continue;
   for(let j=0;j<HEX_N;j++){
    const p=hexVertex(h,k,HEX_N-j,j),q=hexVertex(h,k,HEX_N-j-1,j+1);
    segments.push({p,q,a:physicalXZ(...p,seed),b:physicalXZ(...q,seed)});
   }
  }
 }
 return segments;
}
function roundedShore(topology,seed){
 if(topology.rounded)return topology.rounded;
 const edges=rawBoundary(topology,2,seed),nodes=new Map(),bins=new Map(),BIN=1.15;
 for(const {p,q,a,b} of edges){
  const A=hexKey(...p),B=hexKey(...q);
  if(!nodes.has(A))nodes.set(A,{a,neighbors:new Set()});
  if(!nodes.has(B))nodes.set(B,{a:b,neighbors:new Set()});
  nodes.get(A).neighbors.add(B);nodes.get(B).neighbors.add(A);
 }
 for(const node of nodes.values())node.pos=node.a.slice();
 // Six-sided outlines are naturally bowed, with a long rounded curvature
 // instead of a direct staircase. Cap displacements to keep the nearby
 // physical cells from folding; every shared corner uses one value.
 for(let step=0;step<8;step++){
  const next=new Map();
  for(const [key,node] of nodes){
   if(node.neighbors.size!==2){next.set(key,node.pos);continue;}
   const [a,b]=[...node.neighbors].map(k=>nodes.get(k).pos);
   const x=node.pos[0]*.50+(a[0]+b[0])*.25,z=node.pos[1]*.50+(a[1]+b[1])*.25;
   const dx=x-node.a[0],dz=z-node.a[1],L=Math.hypot(dx,dz),cap=.31+.14*noise(node.a[0]*.15,node.a[1]*.15,seed+48913),f=Math.min(1,cap/(L||1));
   next.set(key,[node.a[0]+dx*f,node.a[1]+dz*f]);
  }
  for(const [key,pos] of next)nodes.get(key).pos=pos;
 }
 for(const node of nodes.values()){
  node.dx=node.pos[0]-node.a[0];node.dz=node.pos[1]-node.a[1];
  const key=hexKey(Math.floor(node.a[0]/BIN),Math.floor(node.a[1]/BIN));if(!bins.has(key))bins.set(key,[]);bins.get(key).push(node);
 }
 const contour=edges.map(({p,q})=>({a:nodes.get(hexKey(...p)).pos,b:nodes.get(hexKey(...q)).pos}));
 topology.rounded={nodes,bins,contour};return topology.rounded;
}
function coastXZ(i,j,topology,seed){
 const rounded=roundedShore(topology,seed),key=hexKey(i,j),node=rounded.nodes.get(key);if(node)return node.pos;
 const [x,z]=physicalXZ(i,j,seed),cx=Math.floor(x/1.15),cz=Math.floor(z/1.15);let dx=0,dz=0,w=0,best=Infinity;
 for(let v=cz-1;v<=cz+1;v++)for(let u=cx-1;u<=cx+1;u++)for(const a of rounded.bins.get(hexKey(u,v))||[]){
   const d=Math.hypot(x-a.a[0],z-a.a[1]);if(d>1.20)continue;
   const f=1/Math.max(.04,d*d);dx+=a.dx*f;dz+=a.dz*f;w+=f;best=Math.min(best,d);
 }
 if(!w)return [x,z];
 const taper=(1-smooth(best/1.20))*.88;
 return [x+dx/w*taper,z+dz/w*taper];
}
function distanceToCoast(x,z,contour){
 let d2=Infinity;
 for(const {a,b} of contour){
   const vx=b[0]-a[0],vz=b[1]-a[1],t=clamp(((x-a[0])*vx+(z-a[1])*vz)/(vx*vx+vz*vz||1)),u=x-a[0]-vx*t,v=z-a[1]-vz*t;
   d2=Math.min(d2,u*u+v*v);
 }
 return Math.sqrt(d2);
}
export function coastlineSegments(land,seed,upper=false){
 const cells=new Map(land.map(c=>[hexKey(c.x,c.y),c])),topology=hexTopology(cells,seed);
 if(!upper)return roundedShore(topology,seed).contour;
 return rawBoundary(topology,0,seed).map(({p,q})=>({a:coastXZ(...p,topology,seed),b:coastXZ(...q,topology,seed)}));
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
  if(!v){const [x,z]=coastXZ(a,b,topology,seed);v={p:[x,0,z],min:h.ring,max:h.ring};vertices.set(key,v);}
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
 // Single continuous slope envelope based on exact distance to the mean
 // shoreline and nominal land, NOT a separate height formula for each
 // hex row. It leaves all nominal lanes/foundations untouched, and carries
 // eroded shoulders gradually into broad coves. Every boundary vertex
 // lies on the same sea height as the atmosphere's contour.
 const contour=roundedShore(topology,seed).contour;
 for(const {p,min,max} of vertices.values()){
   const [x,,z]=p,{dist,c}=nearestLot(cells,x,z),base=yAt(x,z,cells,seed);
   if(min<3&&max>=3){p[1]=-1.50;continue;}
   if(dist<=.00001&&min<3){p[1]=base;continue;}
   const shore=distanceToCoast(x,z,contour);
   if(min===3){p[1]=-1.50-Math.min(1.20,.45*shore+.12*shore*noise(x*.73,z*.73,seed+913));continue;}
   const t=clamp(dist/(dist+shore||1)),profile=.37*t+.63*smooth(t),beach=smooth((.56-noise(x*.115+3.2,z*.115,seed+9721))/.34);
   const ease=1-Math.pow(1-profile,1+.46*beach);
   // Broad water-cut ledges and sediment pockets, fading to zero at
   // both ends. Variation is continuous across hex and logical edges.
   const splash=Math.sin(Math.PI*t),warp=noise(x*.14,z*.11,seed+2131)*2.6;
   const strata=noise(x*.64+z*.18+warp,z*.19-warp*.52,seed+9011),gully=noise(x*.43,z*.36,seed+7613);
   const rock=((strata-.5)*.79-(1-smooth((gully-.18)/.58))*.19)*splash*(1-.67*beach);
   p[1]=mix(base,-1.50,ease)+rock;
   // Land-facing surface stays above mean sea level until the actual
   // shoreline boundary, avoiding internal false islands or foam rings.
   p[1]=Math.max(-1.50+Math.min(.07,shore*.065),p[1]);
 }
 for(const g of groups.values())for(const t of [...g.upper,...g.shore]){
   const xs=t.map(v=>v[0]),zs=t.map(v=>v[2]);
   for(let j=Math.floor(Math.min(...zs)/BIN);j<=Math.floor(Math.max(...zs)/BIN);j++)for(let i=Math.floor(Math.min(...xs)/BIN);i<=Math.floor(Math.max(...xs)/BIN);i++){
    const key=hexKey(i,j);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(t);
   }
 }
 found={seed,groups,bins,fine:new Map()};hexMeshCache.set(cells,found);return found;
}
function heightOf(tris,x,z){
 let h=null;for(const [p,q,r] of tris){
   const vx=q[0]-p[0],vz=q[2]-p[2],ux=r[0]-p[0],uz=r[2]-p[2],den=vx*uz-vz*ux;
   if(Math.abs(den)<1e-9)continue;
   const X=x-p[0],Z=z-p[2],v=(X*uz-Z*ux)/den,u=(vx*Z-vz*X)/den;
   if(v>=-1e-7&&u>=-1e-7&&u+v<=1.0000001){const y=p[1]+v*(q[1]-p[1])+u*(r[1]-p[1]);h=h===null?y:Math.max(h,y);}
 }return h;
}
// The exact original two-metre support bin remains authoritative (also
// transferred to the renderer). Lazily split a queried parent bin into
// 4x4 subcells, retaining its exact triangle order; expand the triangle
// bounds beyond the barycentric acceptance tolerance at subcell edges.
const noTriangles=[];
function finerTriangles(mesh,x,z){
 const ix=Math.floor(x/2),iz=Math.floor(z/2),key=hexKey(ix,iz),tris=mesh.bins.get(key);
 if(!tris)return noTriangles;
 let fine=mesh.fine.get(key);
 if(!fine){
  fine=Array.from({length:16},()=>[]);
  for(const t of tris){const [a,b,c]=t,loX=Math.max(0,Math.floor((Math.min(a[0],b[0],c[0])-1e-5-ix*2)*2)),hiX=Math.min(3,Math.floor((Math.max(a[0],b[0],c[0])+1e-5-ix*2)*2)),loZ=Math.max(0,Math.floor((Math.min(a[2],b[2],c[2])-1e-5-iz*2)*2)),hiZ=Math.min(3,Math.floor((Math.max(a[2],b[2],c[2])+1e-5-iz*2)*2));
   for(let j=loZ;j<=hiZ;j++)for(let i=loX;i<=hiX;i++)fine[j*4+i].push(t);
  }
  mesh.fine.set(key,fine);
 }
 return fine[(Math.floor(z*2)-iz*4)*4+Math.floor(x*2)-ix*4];
}
function hexSample(x,z,cells,seed){if(!cells||!Number.isFinite(x+z))return null;const mesh=hexMesh(cells,seed);return heightOf(finerTriangles(mesh,x,z),x,z);}
export function terrainSurfaceTriangles(c,cells,seed){return hexMesh(cells,seed).groups.get(hexKey(c.x,c.y))?.upper||[];}
/** Inspect actual physical hex cells (including their triangulated mesh and
 * six three-segment side chains). The API is independent of logical saves. */
export function terrainPhysicalHexes(c,cells,seed){
 return (hexMesh(cells,seed).groups.get(hexKey(c.x,c.y))?.hexes||[]).map(({h,tris})=>({
  q:h.q,r:h.r,ring:h.ring,triangles:tris,sides:Array.from({length:6},(_,k)=>Array.from({length:HEX_N+1},(_,j)=>coastXZ(...hexVertex(h,k,HEX_N-j,j),hexTopology(cells,seed),seed)))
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
// Individual maritime outcrops are continuous irregular rock masses with
// rounded weathered shoulders and staggered strata. Their base samples the
// actual sloping terrain at every vertex; cap and flanks are also indexed
// for off-grid cargo/rope support. No detached decorative boulders hover.
function crag(B,x,z,rx,rz,rise,angle,r,cells,seed){
 const n=10+Math.floor(r()*4),phase=r()*TAU,A=[],M=[],U=[],T=[],tones=['#716c60','#747368','#62675f','#69645a','#7b7262','#595e57'];
 const center=hexSample(x,z,cells,seed)??-2.65,co=Math.cos(angle),si=Math.sin(angle),lifts=new Map();
 const pos=(u,v,lift)=>{const X=x+co*u-si*v,Z=z+si*u+co*v,p=[X,(hexSample(X,Z,cells,seed)??-2.65)+lift,Z];lifts.set(p,lift);return p;};
 for(let k=0;k<n;k++){
  const a=phase+k*TAU/n,f=.78+.22*r(),u=Math.cos(a)*rx*f,v=Math.sin(a)*rz*f;
  A.push(pos(u,v,-.10-rise*.12));
  M.push(pos(u*(.86+.12*r()),v*(.87+.11*r()),rise*(.22+.19*r())));
  U.push(pos(u*(.60+.14*r())+.035*rx,v*(.58+.18*r()),rise*(.56+.19*r())));
  T.push(pos(u*(.31+.18*r())+.07*rx,v*(.30+.16*r()),rise*(.79+.15*r())));
 }
 // Chamfer the irregular radial corners; the four nested rims remain
 // separate strata, but no longer have identical hard vertical edges.
 // The foot is re-seated against the exact coast at both new points.
 const chamfer=(ring,foot=false)=>ring.flatMap((p,k)=>[ring[(k+n-1)%n],ring[(k+1)%n]].map(q=>{
   const t=.19,point=p.map((v,i)=>mix(v,q[i],t));
   if(foot)point[1]=(hexSample(point[0],point[2],cells,seed)??-2.65)-.10-rise*.12;
   lifts.set(point,foot?-.10-rise*.12:mix(lifts.get(p),lifts.get(q),t));
   return point;
 }));
 const rings=[chamfer(A,true),chamfer(M),chamfer(U),chamfer(T)],count=n*2;
 const cap=[x+.05*rx*co,center+rise*.96,z+.05*rx*si],base=choice(r,tones);lifts.set(cap,rise*.96);
 // Retain the preceding generator's palette draws so adjacent outcrop and
 // shingle placement remain deterministic, independent of vertex detail.
 const hues=Array.from({length:n},(_,k)=>{const side=k%3===0?choice(r,tones):base;return k%4===0?choice(r,tones):side;});
 const baseRGB=[1,3,5].map(i=>parseInt(base.slice(i,i+2),16)),hueRGB=hues.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))),faces=[];
 const add=(p,q,v)=>faces.push([p,v,q]); // outward winding (Y-up)
 for(let k=0;k<count;k++){
  const j=(k+1)%count;
  for(let l=0;l<3;l++){const L=rings[l],H=rings[l+1];add(L[k],L[j],H[j]);add(L[k],H[j],H[k]);}
  add(rings[3][k],rings[3][j],cap);
 }
 const norm=(p,q,v)=>{const a=q.map((n,i)=>n-p[i]),b=v.map((n,i)=>n-p[i]);return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];};
 const unit=v=>{const l=Math.hypot(...v)||1;return v.map(n=>n/l);};
 const accum=new Map(),facets=[];
 for(const f of faces){const raw=norm(...f);if(Math.hypot(...raw)<1e-9)continue;const normal=unit(raw);facets.push({f,normal});
   for(const p of f){const old=accum.get(p)||[0,0,0];for(let i=0;i<3;i++)old[i]+=raw[i];accum.set(p,old);}
 }
 const appearance=new Map();
 function look(p){
  let a=appearance.get(p);if(a)return a;
  const normal=unit(accum.get(p)||[0,1,0]),X=p[0],Y=p[1],Z=p[2];
  const lift=lifts.get(p)??0;
  // The same geological inclination across nearby rocks; salt, damp
  // intertidal stains and lichen continue across chamfered faces.
  const rockNoise=noise(X*.54+Y*.22,Z*.54-Y*.09,seed+6917),grain=noise(X*2.2+Y*.48,Z*2.2-Y*.67,seed+8621);
  const warp=noise(X*.18,Z*.20,seed+7521)*.67;
  const layer=Math.sin((Y+X*.16-Z*.105+warp)*7.6),vein=Math.pow(Math.max(0,layer),5);
  const wet=1-smooth((Y+1.36+(rockNoise-.5)*.32)/1.12);
  const moss=smooth((rockNoise*.68+grain*.32-.46)/.29)*smooth((Y+1.24)/.46)*(.24+.60*Math.max(0,normal[1]));
  const salt=smooth((Y+1.59)/.46)*(1-smooth((Y+.42)/.74))*smooth((rockNoise-.50)/.34);
  const yNorm=clamp(lift/Math.max(.20,rise)),variant=(rockNoise-.5)*18+(grain-.5)*7-vein*13+yNorm*7;
  const dx=X-x,dz=Z-z,f=(((Math.atan2((-si*dx+co*dz)/rz,(co*dx+si*dz)/rx)-phase)/TAU*n)%n+n)%n,k=Math.floor(f);
  const toneRGB=baseRGB.map((v,i)=>mix(v,mix(hueRGB[k][i],hueRGB[(k+1)%n][i],f-k),.26));
  const dye=toneRGB.map((v,i)=>mix((v*.89+variant)*(1-wet*.29),[65,79,54][i],moss*.65)+salt*[7,9,6][i]);
  // UVs project through one common tilted geological plane, instead of
  // jumping between world axes at each individual triangle.
  const uv=[(X*.86+Z*.51)*1.07,(Y*.88-X*.29+Z*.49)*1.07];
  a={normal,tone:rgb(...dye),uv};appearance.set(p,a);return a;
 }
 for(const {f,normal} of facets){
   const a=f.map(look),ns=a.map(o=>{
     const d=o.normal.reduce((s,v,i)=>s+v*normal[i],0);
     // Keep the sharper fracture edge rather than averaging a normal
     // across a concave or nearly perpendicular step.
     const w=.43*smooth((d-.04)/.72);
     return unit(normal.map((v,i)=>mix(v,o.normal[i],w)));
   });
   B.tri('rock',...f,base,a.map(o=>o.uv),{normals:ns,tones:a.map(o=>o.tone)});
   indexApron(cells,seed,f);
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
// Transfer exact double-precision support triangles along with their rendered
// mesh. A tile/triangle bin never consults mutable simulation fields.
function packSupportBins(bins){
 const keys=[...bins.keys()],offsets=new Uint32Array(keys.length+1);
 for(let i=0;i<keys.length;i++)offsets[i+1]=offsets[i]+bins.get(keys[i]).length*9;
 const data=new Float64Array(offsets.at(-1));
 for(let i=0;i<keys.length;i++){let pos=offsets[i];for(const tri of bins.get(keys[i]))for(const pt of tri)for(const v of pt)data[pos++]=v;}
 return {keys,offsets,data};
}
// A second exact binary bin format for settled shoulder facets. Passing
// the old nested rock/triangle/point JS object graph through postMessage
// required deserializing thousands of arrays on the render thread. Store
// bounds and point coordinates at their original Float64 precision, in
// the original rock/triangle order. The bin's end offset and each rock's
// coordinate count delimit the records; no object reconstruction.
function packRockSupport(tiles){
 const keys=[...tiles.keys()],offsets=new Uint32Array(keys.length+1);
 for(let i=0;i<keys.length;i++)for(const rock of tiles.get(keys[i]))offsets[i+1]+=5+rock.tris.length*9;
 for(let i=0;i<keys.length;i++)offsets[i+1]+=offsets[i];
 const data=new Float64Array(offsets.at(-1));
 for(let i=0;i<keys.length;i++){let pos=offsets[i];for(const rock of tiles.get(keys[i])){
  data[pos++]=rock.xmin;data[pos++]=rock.xmax;data[pos++]=rock.zmin;data[pos++]=rock.zmax;data[pos++]=rock.tris.length*9;
  for(const tri of rock.tris)for(const pt of tri)for(const v of pt)data[pos++]=v;
 }}
 return {keys,offsets,data};
}
export function packTerrainSupport(cells,seed){
 const exact=hexMesh(cells,seed),apron=apronCache.get(cells),rocks=supportCache.get(cells);
 return {hex:packSupportBins(exact.bins),apron:packSupportBins(apron?.seed===seed?apron.bins:new Map()),
  rocks:packRockSupport(rocks?.seed===seed?rocks.tiles:new Map())};
}
function packedHeightOf(bins,map,key,x,z){
 const i=map.get(key);if(i===undefined)return null;
 const a=bins.data;let h=null;
 for(let k=bins.offsets[i];k<bins.offsets[i+1];k+=9){
  const px=a[k],pz=a[k+2],vx=a[k+3]-px,vz=a[k+5]-pz,ux=a[k+6]-px,uz=a[k+8]-pz,den=vx*uz-vz*ux;
  if(Math.abs(den)<1e-9)continue;
  const X=x-px,Z=z-pz,v=(X*uz-Z*ux)/den,u=(vx*Z-vz*X)/den;
  if(v>=-1e-7&&u>=-1e-7&&u+v<=1.0000001){const y=a[k+1]+v*(a[k+4]-a[k+1])+u*(a[k+7]-a[k+1]);h=h===null?y:Math.max(h,y);}
 }
 return h;
}
export function unpackTerrainSupport(artifact,cells){
 const hexMap=new Map(artifact.hex.keys.map((k,i)=>[k,i])),apronMap=new Map(artifact.apron.keys.map((k,i)=>[k,i])),rockMap=new Map(artifact.rocks.keys.map((k,i)=>[k,i]));
 const hex=(x,z)=>Number.isFinite(x+z)?packedHeightOf(artifact.hex,hexMap,hexKey(Math.floor(x/2),Math.floor(z/2)),x,z):null;
 const terrain=(x,z)=>hex(x,z)??0;
 const apron=(x,z)=>{
  if(!Number.isFinite(x+z))return null;
  const base=cells.has(hexKey(Math.round(x/TILE),Math.round(z/TILE)))?null:hex(x,z),rock=packedHeightOf(artifact.apron,apronMap,hexKey(Math.floor(x/APRON_BIN),Math.floor(z/APRON_BIN)),x,z);
  return base===null?rock:rock===null?base:Math.max(base,rock);
 };
 const crawler=(x,z)=>{
  let h=terrain(x,z);const cx=Math.round(x/TILE),cz=Math.round(z/TILE);
  const rocks=artifact.rocks,a=rocks.data;
  for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++){
   const bin=rockMap.get(hexKey(i,j));if(bin===undefined)continue;
   for(let k=rocks.offsets[bin];k<rocks.offsets[bin+1];){
    const end=k+5+a[k+4],inside=!(x<a[k]||x>a[k+1]||z<a[k+2]||z>a[k+3]);k+=5;
    if(!inside){k=end;continue;}
    for(;k<end;k+=9){
     const vx=a[k+3]-a[k],vz=a[k+5]-a[k+2],ux=a[k+6]-a[k],uz=a[k+8]-a[k+2],den=vx*uz-vz*ux;
     if(Math.abs(den)<1e-9)continue;const X=x-a[k],Z=z-a[k+2],v=(X*uz-Z*ux)/den,u=(vx*Z-vz*X)/den;
     if(v>=-1e-6&&u>=-1e-6&&v+u<=1.000001)h=Math.max(h,a[k+1]+v*(a[k+4]-a[k+1])+u*(a[k+7]-a[k+1]));
    }
   }
  }return h;
 };
 return {terrain,apron,crawler};
}
// Real layered foliage rather than single floating triangles. Leaves have a
// spine, bent tips, and folded width; shoots stay rooted while density and
// height reflect the persistent weed hazard and the local puddle moisture.
function tuft(B,x,y,z,r,strength,wet,overgrown,burn=0){
 const stemColors=burn>.30?['#51483b','#494638','#444839','#5a5141']:wet?['#596848','#536742','#657552','#40543a']:['#69674a','#60714d','#556547','#747355'];
 const leafColors=burn>.30?['#63523b','#5c573c','#4b4b34','#7a674b']:wet?['#647b4f','#5c704c','#46633f','#858251']:['#71804f','#807959','#526942','#8b7950'];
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
    const taper=roads.filter(r=>r.wear>.09).length===1?smooth((t+.066)/.22):1;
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
export function scrapObject(B,x,y,z,r,size=1,type=0,burn=0,tilt=0,yaw=null,surfaceAt=null,seat=false,battered=false){
 const a=Number.isFinite(yaw)?yaw:r()*TAU,co=Math.cos(a),si=Math.sin(a),ct=Math.cos(seat?tilt*.38:tilt),st=Math.sin(seat?tilt*.38:tilt);
 // Static heap debris sits in the local surface frame, not in an arbitrary
 // upright frame. Rigid rotation preserves the object shape; the separate
 // seating pass below chooses its final contact height. Cargo is unchanged.
 let frame=null;
 if(seat&&surfaceAt&&type!==10){
  const d=Math.max(.16,size*.33),gx=(surfaceAt(x+d,z)-surfaceAt(x-d,z))/(2*d),gz=(surfaceAt(x,z+d)-surfaceAt(x,z-d))/(2*d),
   k=Math.min(1,.76/(Math.hypot(gx,gz)||1)),g=[gx*k,gz*k],unit=v=>{const n=Math.hypot(...v)||1;return v.map(q=>q/n);},
   N=unit([-g[0],1,-g[1]]),X=unit([co,g[0]*co+g[1]*si,si]),Z=[X[1]*N[2]-X[2]*N[1],X[2]*N[0]-X[0]*N[2],X[0]*N[1]-X[1]*N[0]];
  frame=[X,N,Z];
 }
 const P=([u,h,v])=>{const Y=h*ct-v*st,V=h*st+v*ct;
  if(frame){const [X,N,Z]=frame;return [x+size*(u*X[0]+Y*N[0]+V*Z[0]),y+size*(u*X[1]+Y*N[1]+V*Z[1]),z+size*(u*X[2]+Y*N[2]+V*Z[2])];}
  return [x+size*(u*co-V*si),y+size*Y,z+size*(u*si+V*co)];
 };
 const oxide=burn>.45?'#493d33':choice(r,['#82604b','#846b53','#7c8076','#6f7776','#667e87','#495f6c','#7e9090','#a19e8c','#7e776e']);
 const trim=burn>.45?'#35332c':'#77766a',dark='#333c39',rubber='#242b29',black='#202623';
 function solid(k,A,C,col){const pts=[...A,...C],mid=pts.reduce((a,b)=>a.map((v,i)=>v+b[i]/pts.length),[0,0,0]);
  const polygon=pp=>{const u=pp[1].map((n,i)=>n-pp[0][i]),v=pp[2].map((n,i)=>n-pp[0][i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],p=pp.reduce((a,b)=>a.map((v,i)=>v+b[i]/pp.length),[0,0,0]);const front=n.reduce((f,v,i)=>f+v*(p[i]-mid[i]),0);B.poly(k,(front<0?pp.slice().reverse():pp).map(P),col);};
  polygon(A);polygon(C);for(let i=0;i<A.length;i++){const j=(i+1)%A.length;polygon([A[i],A[j],C[j],C[i]]);}
 }
 function box(u,h,v,W,H,D,col,k='metal'){const A=[[u,h,v],[u+W,h,v],[u+W,h,v+D],[u,h,v+D]],C=A.map(p=>[p[0],p[1]+H,p[2]]);solid(k,A,C,col);}
 function rod(a,b,w,col,n=7,k='metal'){B.rod(k,P(a),P(b),w*size,col,n);}
 const torus=(R,w,h)=>{const n=12,ring=(R,H)=>Array.from({length:n},(_,i)=>[Math.cos(TAU*i/n)*R,H,Math.sin(TAU*i/n)*R]);const A=ring(R,h),B0=ring(R*.91,h+w),C=ring(R*.53,h+w),D=ring(R*.46,h);for(let i=0;i<n;i++){let j=(i+1)%n;for(const f of [[A[i],A[j],B0[j],B0[i]],[B0[i],B0[j],C[j],C[i]],[C[i],C[j],D[j],D[i]],[D[i],D[j],A[j],A[i]]])B.poly('detail',f.map(P),rubber);if(i%2===0)rod(A[i],B0[i],.012,'#46504a',4,'detail');}};
 // Shared weathered-plastic family. Its outline, crease depth, welded
 // folds and neck differ per seed, but stay inside the old prop envelope.
 // Per-vertex pigment and limited normal blending preserve the crumples
 // without turning saturated flat triangles into smooth featureless blobs.
 function clothMesh(faces,base,transform=P){
  const rows=[],points=new Map(),norms=new Map();
  const toWorld=p=>{if(!points.has(p))points.set(p,transform(p));return points.get(p);};
  const norm=(a,b,c)=>{const u=b.map((v,i)=>v-a[i]),v=c.map((q,i)=>q-a[i]);return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];};
  const unit=p=>{const n=Math.hypot(...p)||1;return p.map(v=>v/n);};
  for(const f of faces){
   const out=f.map(toWorld),N=norm(...out);
   if(Math.hypot(...N)<1e-10)continue;
   rows.push({f,out,n:unit(N)});
   for(const p of f){const sum=norms.get(p)||[0,0,0];for(let i=0;i<3;i++)sum[i]+=N[i];norms.set(p,sum);}
  }
  const shade=new Map(),hue=[1,3,5].map(i=>parseInt(base.slice(i,i+2),16)),ox= Math.round(x*137),oz=Math.round(z*137),seed=(ox^oz^Math.round(size*139))|0;
  function look(p){
   if(shade.has(p))return shade.get(p);
   const [u,h,v]=p,grain=noise(u*5.1+h*1.7,v*5.1-h*.8,seed+2881),soil=noise(u*2.8+3,v*3.1-2,seed+9011);
   const dirt=clamp((soil-.30)*.58+(1-smooth((h+.02)/.18))*.24),m=burn>.45?.76:.94;
   const color=hue.map((q,i)=>mix(q*m+(grain-.5)*13,[66,59,47][i],dirt*.63));
   const a={n:unit(norms.get(p)),uv:[u*1.55+h*.58+x*.13,v*1.55+h*1.09+z*.13],tone:rgb(...color)};
   shade.set(p,a);return a;
  }
  for(const {f,out,n} of rows){
   const a=f.map(look),ns=a.map(v=>{const d=v.n.reduce((s,q,i)=>s+q*n[i],0);const w=.57*smooth((d-.2)/.63);return unit(n.map((q,i)=>mix(q,v.n[i],w)));});
   B.tri('fabric',...out,base,a.map(q=>q.uv),{normals:ns,tones:a.map(q=>q.tone)});
  }
 }
 function bag(wide){
  const R=wide?.43:.285,Q=wide?.31:.225,H=wide?.255:.245,n=12,phase=r()*TAU,
   sx=(r()-.5)*R*.44,sz=(r()-.5)*Q*.45,asym=.64+r()*.26,
   base=burn>.45?'#39352e':choice(r,['#42463c','#4e5045','#3b4545','#48595b','#525956','#625f55','#79786a','#696259']),
   ribs=Array.from({length:n},()=>.80+r()*.20),folds=Array.from({length:n},()=>r()),rings=[];
  const levels=[.02,.075,.128,.196,H],radius=[.72,.99,1,.68,.12];
  for(let j=0;j<levels.length;j++){
   const f=radius[j],s=j/(levels.length-1),ring=[];
   for(let k=0;k<n;k++){
    const a=phase+k*TAU/n,crease=(k%3===0?.76:.99)+(folds[k]-.5)*.14,
     distortion=j===0?1:1+(crease-1)*(j===1?.48:j===2?1:.82),
     u=sx*s+Math.cos(a)*R*f*ribs[k]*distortion,
     v=sz*s+Math.sin(a)*Q*f*ribs[k]*(.90+.10*asym)*distortion,
     h=levels[j]+(j===0?0:(folds[k]-.5)*(.020+j*.009))+(j===3?.025*Math.sin(a*2+.6):0);
    ring.push([u,Math.max(.014,h),v]);
   }
   rings.push(ring);
  }
  // The neck pinches off centre. A short fold is caught under a tied
  // strip rather than a cylindrical cork or upright rod.
  const neck=rings.at(-1),lid=[sx+.008,H+.046,sz-.007],faces=[];
  for(let i=0;i<n;i++){
   const k=(i+1)%n;
   for(let j=0;j<rings.length-1;j++){
    const A=rings[j],C=rings[j+1];faces.push([A[i],C[i],C[k]],[A[i],C[k],A[k]]);
   }
   faces.push([neck[i],lid,neck[k]]);
   if(i>0&&i<n-1)faces.push([rings[0][0],rings[0][i],rings[0][k]]);
  }
  clothMesh(faces,base);
  // Low welded band on one irregular seam and split tie ends. They
  // follow the seam's actual points, including the folded shoulder.
  const seam=Math.floor(r()*n),s0=rings[1][seam],s1=rings[2][seam],s2=rings[3][(seam+1)%n];
  const seamTone=burn>.45?'#39362f':'#514f43';
  rod(s0,s1,.0045,seamTone,3,'detail');rod(s1,s2,.0045,seamTone,3,'detail');
  const tie='#5f5947';
  rod([sx-.035,H+.007,sz],[sx+.035,H+.009,sz-.008],.008,tie,4,'detail');
  rod([sx+.025,H+.009,sz-.008],[sx+.061,H+.002,sz+.019],.006,tie,3,'detail');
  rod([sx+.061,H+.002,sz+.019],[sx+.084,H-.008,sz+.029],.005,tie,3,'detail');
 }
 function tarp(){
  const base=burn>.45?'#423a30':choice(r,['#585b4e','#64675a','#49585a','#4e6065','#757469','#827b65','#77786e']),
   edge=[[-.39,-.19],[-.24,-.24],[-.13,-.18],[.04,-.26],[.28,-.20],[.39,-.05],[.31,.02],[.40,.10],[.22,.24],[.06,.18],[-.09,.28],[-.31,.18],[-.36,.05],[-.26,-.01]],
   warp=(r()-.5)*.19,cx=(r()-.5)*.12,cz=(r()-.5)*.09,
   A=edge.map(([u,v],i)=>[u*(.82+.16*r()),.012+.022*r()+(i%5===0?.021:0),v*(.82+.16*r())]),
   M=A.map(([u,h,v],i)=>[mix(cx,u,.58),.041+.042*r()+.021*Math.sin(i*1.65+warp),mix(cz,v,.54)]),
   center=[cx,.072+r()*.025,cz],faces=[];
  // Drape low fabric over the exact landfill/heap height when available.
  const drape=p=>{const q=P(p),bed=surfaceAt?.(q[0],q[2]);if(Number.isFinite(bed))q[1]=bed+Math.max(.006,p[1]*size*.70);return q;};
  for(let k=0;k<A.length;k++){
   const j=(k+1)%A.length;faces.push([A[k],M[k],M[j]],[A[k],M[j],A[j]],[M[k],center,M[j]]);
  }
  clothMesh(faces,base,drape);
  // Stitched, torn hem survives on a few discontinuous outer segments.
  for(const i of [0,4,8,11]){const j=(i+1)%A.length,p0=drape(A[i]),p1=drape(A[j]);p0[1]+=.005*size;p1[1]+=.005*size;B.rod('detail',p0,p1,.0045*size,'#5c5546',3);}
 }
 if(type===0){ // discarded CRT — recognizable glass/bezel, vented tapered case and snapped power lead
  const h=.23,lo=[[-.28,.018,-.23],[.28,.018,-.23],[.28,.018,.22],[-.28,.018,.22]],hi=[[-.23,h,-.19],[.23,h,-.19],[.23,h,.14],[-.23,h,.14]];solid('metal',lo,hi,oxide);
  box(-.25,.08,.215,.50,.145,.045,trim);box(-.213,.101,.26,.33,.106,.022,'#293b3d');
  box(.136,.105,.261,.070,.096,.019,dark);
  for(let j=0;j<4;j++)box(.148,.119+j*.019,.281,.038,.006,.014,'#9a8f72');
  for(let j=0;j<5;j++)box(-.154,.234,-.15+j*.045,.31,.011,.013,dark);
  rod([.16,.035,-.22],[.31,.024,-.35],.012,rubber,5,'detail');rod([.31,.024,-.35],[.39,.01,-.31],.012,rubber,5,'detail');
 }else if(type===1&&battered){ // crushed, oxidised drum in exhausted landfill
  const R=rand(Math.round(x*173+a*311),Math.round(z*197+size*211),14841),n=14,phase=R()*TAU,
   dents=Array.from({length:n},()=>.76+R()*.24),crush=.73+R()*.22,
   levels=[-.30,-.27,-.17,-.035,.012,.16,.27,.30],radii=[.16,.175,.157,.178,.174,.151,.174,.154],rings=[];
  for(let j=0;j<levels.length;j++){
   const ring=[];for(let k=0;k<n;k++){const t=k*TAU/n+phase,d=dents[k]*(1-.12*Math.sin(j*.8+k*.62)),h=Math.sin(t)*radii[j]*d*crush,
     v=Math.cos(t)*radii[j]*d;ring.push([levels[j]+.016*Math.sin(k*1.8+j),.163+h,v+(j-3.5)*.008]);}rings.push(ring);
  }
  const color=[1,3,5].map(i=>parseInt(oxide.slice(i,i+2),16)),style=new Map();
  const look=p=>{if(!style.has(p)){const [u,h,v]=p,w=clamp(.28+.78*noise(u*17+h*6,v*19,14841+Math.round(a*164))),gr=noise(u*32,v*32+h*9,17911);
   style.set(p,rgb(...color.map((q,i)=>mix(q*.88,[109,66,42][i],w*.73)+(gr-.5)*12)));}return style.get(p);};
  const face=(a,b,c)=>B.tri('scrapmetal',...([a,b,c].map(P)),oxide,null,{tones:[a,b,c].map(look)});
  for(let j=0;j<rings.length-1;j++)for(let k=0;k<n;k++){const m=(k+1)%n;face(rings[j][k],rings[j+1][k],rings[j+1][m]);face(rings[j][k],rings[j+1][m],rings[j][m]);}
  // One end has a dished, partially folded dark cap; rim and dents are
  // geometry, not an unnaturally perfect cylinder with uniform bands.
  for(const j of [0,rings.length-1]){const ring=rings[j],sink=ring.map(([u,h,v])=>[u+(j===0?.029:-.032),.163+(h-.163)*.83,v*.83]),center=[levels[j]+(j===0?.040:-.045),.163,0];
    for(let k=0;k<n;k++){const m=(k+1)%n;if(j===0){face(ring[k],ring[m],sink[m]);face(ring[k],sink[m],sink[k]);face(sink[k],sink[m],center);}else{face(ring[m],ring[k],sink[m]);face(sink[m],ring[k],sink[k]);face(sink[m],sink[k],center);}}}
 }else if(type===1){ // toppled corrosion-stained drum, banded and rimmed
  const start=[-.28,.176,0],stop=[.31,.176,0];rod(start,stop,.173,oxide,12);
  for(const u of [-.265,-.02,.276])rod([u-.020,.176,0],[u+.020,.176,0],.184,trim,12);
  rod([.307,.176,0],[.332,.176,0],.159,dark,12);rod([.332,.217,.045],[.342,.217,.045],.031,trim,7);
 }else if(type===2&&battered){
  const R=rand(Math.round(x*173+a*311),Math.round(z*197+size*211),97141),n=16,phase=R()*TAU,squash=.66+R()*.28,
   kinks=Array.from({length:n},()=>.78+R()*.22),rings=[];
  for(const [radius,h] of [[.278,.019],[.30,.045],[.286,.103],[.252,.119],[.161,.095],[.145,.034]]){
   rings.push(Array.from({length:n},(_,i)=>{const t=i*TAU/n+phase,d=kinks[i];return [Math.cos(t)*radius*d,h*(.84+.16*d)+.012*Math.sin(t*3),Math.sin(t)*radius*d*squash];}));
  }
  for(let j=0;j<rings.length;j++)for(let k=0;k<n;k++){
   const i=(j+1)%rings.length,m=(k+1)%n,shade=j===1&&k%3===0?'#3f4139':j===3?'#333a32':'#282e29';
   B.poly('detail',[rings[j][k],rings[i][k],rings[i][m],rings[j][m]].map(P),shade);
  }
  if(r()<.50){box(-.18,.024,-.14,.35,.035,.24,oxidE());}
 }else if(type===2){torus(.30,.135,.019);if(r()<.50){box(-.18,.024,-.14,.35,.035,.24,oxidE());}}
 else if(type===3){ // scrap chassis with disconnected steel tracks, idle wheel hubs and snapped frame
  box(-.28,.018,-.23,.56,.09,.48,oxide);box(-.16,.105,-.14,.31,.115,.30,trim);
  for(const side of [-1,1]){const xx=side*.31;box(xx-.09,.035,-.28,.18,.108,.56,rubber,'detail');for(let j=0;j<6;j++)box(xx-.092,.143,-.25+j*.094,.184,.024,.057,dark,'detail');
   for(const u of [-.19,.05,.20])rod([xx-.092,.093,u],[xx+.092,.093,u],.077,trim,8);}
  rod([.20,.22,.07],[.31,.29,.23],.025,oxide);rod([.31,.29,.23],[.43,.19,.29],.021,trim);
 }else if(type===4){ // thin, torn, corrugated roofing with real buckled ribs
  // A private shape stream preserves all existing caller RNG consumption,
  // including drifting cargo placement. Stay inside the old cargo envelope.
  const R=rand(Math.round(x*173+a*311),Math.round(z*197+size*211),4191),length=.74+R()*.06,width=.43+R()*.055,
   bend=(R()-.5)*.044,ends=Array.from({length:11},()=>[R(),R()]),rows=[],bottom=[];
  for(let i=0;i<4;i++){const t=i/3,row=[];
   for(let j=0;j<11;j++){
    const f=j/10,edge=j%2===0?0:1,notch=(ends[j][0]>.72?.072:.015)+ends[j][1]*.024,
     // Torn ends are neither parallel nor regular; intermediate folds have
     // coherent ridge crests so the object reads as one crumpled steel sheet.
     u=mix(-length*.5+notch,length*.5-notch*(.35+ends[j][1]),t)+(i===1?bend:i===2?-bend*.55:0),
     v=(f-.5)*width+Math.sin(t*3.5+f*3.8)*.020+(i===0||i===3?(ends[j][1]-.5)*.014:0),
     y0=.021+.030*(1-t)+.044*Math.max(0,(t-.55)/.45)*(1-f)+.018*Math.sin(t*3.2+f*4.8)+bend*.22*Math.cos(f*9.3),
     h=clamp(y0+edge*(.024+.014*Math.sin(t*2.9+f*5)),.016,.116);
    row.push([u,h,v]);
   }
   rows.push(row);bottom.push(row.map(([u,h,v])=>[u,h-.010,v]));
  }
  const color=[1,3,5].map(i=>parseInt(oxide.slice(i,i+2),16)),style=new Map();
  function look(p){
   if(!style.has(p)){const [u,h,v]=p,grain=noise(u*9,v*9,4191+Math.round(a*193)),oxidation=clamp(.32+.67*noise(u*5+1.3,v*6-1.7,8363+Math.round(a*89)));
    const tint=burn>.45?[52,45,36]:[111,67,40];
    style.set(p,{uv:[u*2.1+x*.13,v*2.1+z*.13],tone:rgb(...color.map((n,i)=>mix(n*.94+(grain-.5)*20,tint[i],oxidation*.66)))});
   }return style.get(p);
  }
  const face=(a,b,c)=>{const f=[a,b,c],st=f.map(look);B.tri('scrapmetal',...f.map(P),oxide,st.map(s=>s.uv),{tones:st.map(s=>s.tone)});};
  const quad=(a,b,c,d)=>{face(a,b,c);face(a,c,d);};
  for(let i=0;i<3;i++)for(let j=0;j<10;j++){
   quad(rows[i][j],rows[i][j+1],rows[i+1][j+1],rows[i+1][j]);
   quad(bottom[i][j],bottom[i+1][j],bottom[i+1][j+1],bottom[i][j+1]);
  }
  for(let j=0;j<10;j++){quad(rows[0][j],bottom[0][j],bottom[0][j+1],rows[0][j+1]);quad(rows[3][j+1],bottom[3][j+1],bottom[3][j],rows[3][j]);}
  for(let i=0;i<3;i++){quad(rows[i+1][0],bottom[i+1][0],bottom[i][0],rows[i][0]);quad(rows[i][10],bottom[i][10],bottom[i+1][10],rows[i+1][10]);}
 }else if(type===5){ // old circuit / utility assembly with solder traces and broken enclosure
  box(-.30,.018,-.19,.60,.035,.39,oxidE());box(-.23,.052,-.15,.42,.025,.31,'#40534a');
  for(let j=0;j<4;j++){const u=-.19+j*.10;box(u,.076,-.095,.063,.034,.073,dark);rod([u,.082,-.025],[u,.082,.125],.006,'#887958',3,'detail');}
  for(const z of [-.16,.16])rod([-.25,.074,z],[.25,.074,z],.009,trim,4,'detail');
 }else if(type===6){ // crates/vent cassette, bent strap
  box(-.29,.018,-.23,.58,.28,.46,oxide);box(-.23,.298,-.18,.46,.022,.36,trim);
  for(let j=0;j<3;j++)box(-.24,.067+j*.074,.229,.48,.023,.025,dark);
  for(const u of [-.171,.171])rod([u,.015,.22],[u,.321,.23],.017,dark,4);
 }else if(type===8){ // collapsed small synthetic bag
  bag(false);
 }else if(type===9){ // split, hollow enamel appliance carcass
  const enamel=choice(r,['#77796d','#706b59','#626a61']),R=rand(Math.round(x*173+a*311),Math.round(z*197+size*211),9271);
  // Clockwise in top view (CCW x/z coordinates). A caved-in front,
  // bevelled corners and split uneven rim leave a real dark interior.
  const footprint=[[-.36,-.19],[-.27,-.245],[.22,-.23],[.37,-.15],[.37,.15],[.25,.225],[-.22,.23],[-.36,.13]],
   radius=footprint.map(()=>.91+R()*.09),height=[.25,.30,.24,.17,.07,.055,.11,.27],
   base=footprint.map(([u,v],i)=>[u*radius[i],.017,v*radius[i]]),
   rim=base.map(([u,h,v],i)=>[u*(.73+R()*.23),height[i]+(R()-.5)*.045,v*(.77+R()*.17)]),
   floor=base.map(([u,h,v])=>[u*.92,.040,v*.90]),
   inrim=rim.map(([u,h,v])=>[u*.92,h-.006,v*.90]);
  const center=[-.012,.017,0],inside=[-.012,.040,0],shades=[enamel,oxide,'#675747','#5b584a','#514941'];
  for(let i=0;i<8;i++){const j=(i+1)%8,col=shades[Math.floor(R()*shades.length)];
   B.poly('scrapmetal',[base[i],rim[i],rim[j],base[j]].map(P),col);
   B.poly('scrapmetal',[rim[i],inrim[i],inrim[j],rim[j]].map(P),'#78664f');
   B.poly('scrapmetal',[floor[j],inrim[j],inrim[i],floor[i]].map(P),'#403d33');
   B.tri('scrapmetal',...([base[i],base[j],center].map(P)),oxide);
   B.tri('scrapmetal',...([floor[j],floor[i],inside].map(P)),'#373a32');
  }
  // Broken grille remains in one low corner, inset into the open casing.
  for(let i=0;i<4;i++){const u=-.17+i*.08,ht=.085+R()*.045;rod([u,.043,.158],[u+(R()-.5)*.065,ht,.18],.011,trim,3,'scrapmetal');}
  rod([-.20,.10,.185],[.07,.076,.18],.012,oxide,4,'scrapmetal');
 }else if(type===10){ // ragged sheet, creased and rooted on waste
  tarp();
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
 }else if(type===14){ // waterlogged wide collapsed rubbish sack
  bag(true);
 }else if(type===16){ // Decorative discarded volute on a bent skid; no recoverable load.
  // Axis is upright on the heap, so the open inlet reads from chase view.
  // This stays inside the type-0 case envelope even at its original tilt.
  // The caller's RNG draws remain identical to the replaced CRT.
  const n=12,center=[-.015,0,-.025],A=burn>.45?'#49463f':oxide,C=burn>.45?'#493d33':'#777a70',rim='#8f8170',rust='#805639';
  const ring=(r,h,spiral=0)=>Array.from({length:n},(_,i)=>{
   const t=i*TAU/n,f=1+spiral*i/(n-1);
   return [center[0]+Math.cos(t)*r*f,h,center[2]+Math.sin(t)*r*f];
  });
  // The cast spiral grows toward the tangential neck. The eye is not
  // a black decal: a finite wall, stepped flange and recessed bottom.
  const L=ring(.172,.040,.13),S=ring(.192,.084,.12),U=ring(.180,.148,.10),
   F=ring(.156,.183),I=ring(.114,.183),J=ring(.100,.104),K=ring(.090,.069);
  const quad=(a,b,c,d,col)=>B.poly('scrapmetal',[a,b,c,d].map(P),col);
  for(let i=0;i<n;i++){const j=(i+1)%n;
   quad(L[i],S[i],S[j],L[j],i%4===0?oxide:A);
   quad(S[i],U[i],U[j],S[j],i%3===0?C:A);
   quad(U[i],F[i],F[j],U[j],C);
   quad(F[i],I[i],I[j],F[j],i%3===0?rust:rim);
   quad(I[i],J[i],J[j],I[j],dark);
   quad(J[i],K[i],K[j],J[j],black);
   B.tri('scrapmetal',P(K[j]),P(K[i]),P([center[0],.069,center[2]]),'#332f2a');
   B.tri('scrapmetal',P(L[i]),P(L[j]),P([center[0],.040,center[2]]),A);
   if(i%2===0){const t=i*TAU/n,X=center[0]+Math.cos(t)*.137,Z=center[2]+Math.sin(t)*.137;
    rod([X,.184,Z],[X,.197,Z],.013,i%4===0?rust:trim,6,'scrapmetal');}
  }
  // Fractured impeller still has a small shaft and two bent remnants.
  rod([center[0],.071,center[2]],[center[0],.118,center[2]],.028,oxide,8,'scrapmetal');
  for(const t of [1.2,4.4]){const u=Math.cos(t),v=Math.sin(t);
   B.poly('scrapmetal',[[center[0]+u*.025,.089,center[2]+v*.025],[center[0]+u*.083,.091,center[2]+v*.083],
    [center[0]+u*.077-v*.018,.133,center[2]+v*.077+u*.018],[center[0]+u*.031,.110,center[2]+v*.031]].map(P),rust);}
  // Cut-off tangential discharge: dark open end recessed inside collar.
  const tubeRing=(u,r)=>Array.from({length:10},(_,i)=>{const t=TAU*i/10;return [u,.108+Math.cos(t)*r,-.125+Math.sin(t)*r];});
  const a0=tubeRing(.114,.058),a1=tubeRing(.219,.058),a2=tubeRing(.219,.069),a3=tubeRing(.251,.069),
    a4=tubeRing(.251,.044),a5=tubeRing(.193,.044);
  for(let i=0;i<10;i++){const j=(i+1)%10;
   for(const [from,to,col] of [[a0,a1,A],[a1,a2,rust],[a2,a3,C],[a3,a4,rim],[a4,a5,dark]])quad(from[i],from[j],to[j],to[i],col);
   B.tri('scrapmetal',P(a5[i]),P(a5[j]),P([.193,.108,-.125]),black);
   B.tri('scrapmetal',P(a0[j]),P(a0[i]),P([.114,.108,-.125]),A);
  }
  // Thin battered feet, close to the old CRT's contact plane and lower
  // case. Tiny rust marks follow mounting hardware rather than random dots.
  for(const v of [-.17,.10]){box(-.25,.013,v,.49,.025,.042,oxide,'scrapmetal');
   box(-.22,.037,v+.003,.10,.030,.038,rust,'scrapmetal');}
  for(const u of [-.205,.15])box(u,.018,-.18,.042,.027,.33,A,'scrapmetal');
 }else if(type===17){ // Abandoned electric motor; no attached wiring or active facility.
  // Old vent-cassette envelope, with a real broken shaft, flanged
  // motor body, individual cooling ribs, and bent mounting feet.
  const body=oxide,cap=burn>.45?'#51443a':'#6c7168',rust='#805d40';
  rod([-.195,.146,0],[.18,.146,0],.118,body,12,'scrapmetal');
  rod([-.224,.146,0],[-.195,.146,0],.126,cap,12,'scrapmetal');
  rod([.18,.146,0],[.220,.146,0],.127,cap,12,'scrapmetal');
  for(let i=0;i<10;i++){
   const a=TAU*i/10,Y=.146+Math.cos(a)*.119,Z=Math.sin(a)*.119;
   const q=[-.172,Y,Z],v=[.161,Y,Z];
   rod(q,v,.013,i%3===0?rust:cap,4,'scrapmetal');
  }
  // Broken end shield and exposed shaft/coupling.
  rod([.220,.146,0],[.236,.146,0],.068,dark,9,'scrapmetal');
  rod([.235,.146,0],[.279,.149,-.006],.034,rust,8,'scrapmetal');
  rod([-.225,.146,0],[-.244,.146,0],.084,dark,10,'scrapmetal');
  for(let i=0;i<8;i++){
   const a=TAU*i/8,Y=.146+Math.cos(a)*.097,Z=Math.sin(a)*.097;
   rod([-.244,Y,Z],[-.250,Y,Z],.011,rust,5,'scrapmetal');
  }
  // Empty terminal case, missing cover and short snapped wires.
  box(-.06,.243,-.063,.145,.039,.126,cap,'scrapmetal');
  box(-.055,.282,-.062,.135,.012,.019,rust,'scrapmetal');
  box(-.055,.282,.042,.135,.012,.019,cap,'scrapmetal');
  box(-.055,.282,-.042,.017,.012,.085,cap,'scrapmetal');
  box(.062,.282,-.042,.017,.012,.085,cap,'scrapmetal');
  rod([-.022,.282,-.006],[.014,.304,.036],.008,rubber,4,'detail');
  rod([.040,.282,.006],[.057,.295,.042],.008,rust,4,'detail');
  for(const v of [-.15,.105]){box(-.23,.014,v,.46,.035,.045,cap,'scrapmetal');
   for(const u of [-.16,.10])box(u,.049,v+.005,.062,.036,.035,rust,'scrapmetal');}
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
// Seat static scrap in the actual triangulated pile. Measure its emitted
// rigid shell (and rod extremities) against the same support used for the
// heap. A small percentile-based inset lets irregular edges nest into the
// refuse without making the entire prop hover on a single high point.
// No economy or collision entry is created.
export function settleHeapScrap(B,x,y,z,r,size,type,burn,tilt,heapY,yaw=null,battered=false){
 if(type===10){scrapObject(B,x,y,z,r,size,type,burn,tilt,yaw,heapY);return null;} // already draped to each bed vertex
 const calls=[],gaps=[],cache=new Map();
 function gap(p,radius=0){const key=p[0]+','+p[2];let h=cache.get(key);if(h===undefined){h=heapY(p[0],p[2]);cache.set(key,h);}gaps.push(p[1]-h-radius);}
 const C={
  tri(k,p,q,v,col,uv,surf){calls.push(['tri',k,[p,q,v],col,uv,surf]);gap(p);gap(q);gap(v);},
  poly(k,pts,col){calls.push(['poly',k,pts,col]);for(const p of pts)gap(p);},
  rod(k,p,q,radius,col,n,r2=radius){calls.push(['rod',k,[p,q],radius,col,n,r2]);gap(p,radius);gap(q,r2);},
 };
 scrapObject(C,x,y,z,r,size,type,burn,tilt,yaw,heapY,true,battered);
 gaps.sort((a,b)=>a-b);
 const low=gaps[0]??0,contact=gaps[Math.floor(gaps.length*.09)]??0;
 let shift=clamp(-contact-.040*size,-.22*size,.115*size);
 if(low>0)shift=Math.min(shift,-low-.012*size);
 const move=p=>[p[0],p[1]+shift,p[2]];
 for(const [method,k,pts,...args] of calls){const q=pts.map(move);if(method==='poly')B.poly(k,q,...args);else B[method](k,...q,...args);}
 return {size,type,shift,minGap:low+shift,contactGap:contact+shift,maxGap:(gaps.at(-1)??0)+shift,samples:gaps.length};
}
export function drawHeap(B,c,cells,seed){
 const x=c.x*TILE,z=c.y*TILE,entries=[c.pile,...(c.pile.more||[])];
 const actual=entries.filter(Boolean),headFuel=clamp(c.pile.fuel??1),mass=actual.reduce((n,q)=>n+Math.max(.12,clamp(q.fuel??1))*(.45+.55*headFuel),0);
 const visible=actual.slice(0,8),scale=clamp(Math.sqrt(mass),.42,2.62),radius=clamp(.44+scale*.59,.56,1.63),height=clamp(.16+Math.pow(mass,.81)*.30,.20,1.46);
 const r=rand(c.x,c.y,seed+345032),angle=r()*TAU,CX=x+(r()-.5)*.16,CZ=z+(r()-.5)*.16;
 const burn=clamp(Math.max(c.fire||0,1-headFuel)),core=[],toneCache=new Map();
 function vertexTone(p){
   if(!toneCache.has(p)){const a=noise(p[0]*1.6,p[2]*1.7,seed+19291),b=noise(p[0]*4.3,p[2]*4.1,seed+71931),
    wet=clamp((a-.45)*.9),q=mix(218,155,wet)+18*(b-.5),heat=burn*.52;
    toneCache.set(p,rgb(mix(q+4,122,heat),mix(q+1,111,heat),mix(q-9,99,heat)));
   }return toneCache.get(p);
 }
 function face(a,b,d){
   // Continuous vertex pigment controls damp patches across the heap;
   // the original compressed-landfill texture supplies high-frequency detail.
   B.tri('landfill',a,b,d,'#dedad0',null,{tones:[a,b,d].map(vertexTone)});core.push([a,b,d]);
   const fragments=liteVisual?3:4;
   for(let k=0;k<fragments;k++){
    const u=.12+r()*.57,v=.07+r()*(.81-u),span=.06+r()*.17;
    const P=(j,l,h=.008)=>[a[0]+(b[0]-a[0])*j+(d[0]-a[0])*l,a[1]+(b[1]-a[1])*j+(d[1]-a[1])*l+h,a[2]+(b[2]-a[2])*j+(d[2]-a[2])*l];
    const U=Math.min(.86-v,u+span),V=Math.min(.90-U,v+span*.72);
    if(U<=u||V<=v)continue;
    const p0=P(u,v),p1=P(U,v+.009),p2=P(U-.012,V,.021),p3=P(u+.01,V);
    const shard=burn>.45?choice(r,['#333a33','#413d34','#514537','#62513e']):choice(r,['#3d4646','#71614d','#647c82','#a5a79d','#714e37','#667789','#bac0b5','#556b75','#8e8f87','#7c9297']);
    B.tri('metal',p0,p1,p2,shard);B.tri('metal',p0,p2,p3,shard);
   }
 }
 // One continuous, non-overlapping terrain mantle, with broad slumped lobes
 // instead of two hard cone meshes. The footprint is ragged and anisotropic;
 // crest position and its low runnels vary coherently within the same heap.
 // More actual stored material spreads and raises the mound. Burn/load
 // depletion therefore reduces its envelope without a disconnected visual.
 const rr=rand(c.x,c.y,seed+401121),n=18,phase=rr()*TAU,elong=.78+rr()*.16,
   rings=[],rs=[.19,.40,.63,.82,1],lobes=[],
   rays=Array.from({length:n},(_,k)=>.88+.10*Math.sin(k*TAU/n*3+phase)+.07*Math.sin(k*TAU/n*5-phase*.7)+rr()*.045);
 for(let k=0;k<3;k++){const a=phase+k*TAU/3+(rr()-.5)*.46;lobes.push({u:Math.cos(a)*(.22+rr()*.24),v:Math.sin(a)*(.22+rr()*.24),w:.18+rr()*.16,h:.69+rr()*.29});}
 function vertex(u,v,rho){
   const ux=u*Math.cos(angle)-v*Math.sin(angle),uz=u*Math.sin(angle)+v*Math.cos(angle),
    x1=CX+ux,z1=CZ+uz,du=u/radius,dv=v/radius,lobe=Math.max(...lobes.map(l=>l.h*Math.exp(-((du-l.u)**2+(dv-l.v)**2)/l.w))),
    groove=noise(du*5.1+4.7,dv*5.1-1.2,seed+81921),feather=1-smooth((rho-.30)/.70),
    relief=height*feather*(.46+.44*lobe+.11*(groove-.5)),
    bed=sampleTerrainHeight(x1,z1,cells,seed);
   return [x1,bed+(rho===1?-.018:relief-.014),z1];
 }
 for(const t of rs){
   const ring=[];
   for(let i=0;i<n;i++){
    const a=phase+TAU*i/n,rad=Math.min(1.69,radius*rays[i])*t;
    ring.push(vertex(rad*Math.cos(a),rad*Math.sin(a)*elong,t));
   }
   rings.push(ring);
 }
 const center=vertex(0,0,0);
 for(let i=0;i<n;i++){const j=(i+1)%n;face(rings[0][i],center,rings[0][j]);}
 for(let k=0;k<rings.length-1;k++)for(let i=0;i<n;i++){
  const j=(i+1)%n,a=rings[k+1][i],b=rings[k+1][j],d=rings[k][i],e=rings[k][j];
  face(a,d,b);face(b,d,e);
 }
 function heapY(u,v){
  let h=sampleTerrainHeight(u,v,cells,seed);
  for(const [p,q,r] of core){
   const U=q[0]-p[0],V=q[2]-p[2],X=r[0]-p[0],Z=r[2]-p[2],den=U*Z-V*X;if(Math.abs(den)<1e-8)continue;
   const a=((u-p[0])*Z-(v-p[2])*X)/den,b=(U*(v-p[2])-V*(u-p[0]))/den;
   if(a>=-1e-5&&b>=-1e-5&&a+b<=1.00001)h=Math.max(h,p[1]+a*(q[1]-p[1])+b*(r[1]-p[1]));
  }return h;
 }
 const placed=[],contacts=[];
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
   const seat=settleHeapScrap(B,u,h-.055,v,rr,size,type,heat,tilt,heapY);if(seat)contacts.push(seat);
  }
 }
 // A low ground-level apron of fragments visibly tapers away from the
 // accumulated mass. It is part of this same load pile, not new inventory.
 // Long plates and torn polymer drape over the compressed faces. This
 // breaks up the underlying core into a dense irregular junk silhouette.
 const skins=Math.min(liteVisual?15:20,Math.ceil(mass*(liteVisual?3.2:4.2)));
 for(let i=0;i<skins;i++){
   const rr=rand(c.x,c.y,seed+55213+i*801),a=angle+i*2.399963,R=radius*(.47+.36*rr()),U=CX+Math.cos(a)*R,V=CZ+Math.sin(a)*R;
   if(Math.max(Math.abs(U-x),Math.abs(V-z))>1.46)continue;
   const Y=heapY(U,V),sz=.67+rr()*.44;
   const seat=settleHeapScrap(B,U,Y-.045,V,rr,sz,choice(rr,[4,7,9,10,10,12,13]),burn,(rr()-.5)*.62,heapY);if(seat)contacts.push(seat);
 }
 const fringe=Math.min(liteVisual?22:28,Math.ceil(mass*(liteVisual?4.4:5.6)));
 for(let i=0;i<fringe;i++){
  const rr=rand(c.x,c.y,seed+33859+i*1823),a=angle+i*2.399963,R=radius*(1.02+rr()*.16),U=CX+Math.cos(a)*R,V=CZ+Math.sin(a)*R;
  if(Math.max(Math.abs(U-x),Math.abs(V-z))>1.71)continue;
  const Y=heapY(U,V),seat=settleHeapScrap(B,U,Y-.016,V,rr,.32+rr()*.47,choice(rr,[4,7,10,11,12,13]),burn,(rr()-.5)*.16,heapY);if(seat)contacts.push(seat);
 }
 // Integrate the shallow, damp toe with the existing weeds and mineral
 // scrap. This is not a load and never crosses the blocked lot boundary.
 for(let i=0;i<Math.min(18,Math.ceil(mass*4));i++){
   const pr=rand(c.x,c.y,seed+61773+i*1317),a=angle+i*2.399963,r=radius*(.86+.19*pr()),u=CX+Math.cos(a)*r,v=CZ+Math.sin(a)*r;
   if(Math.max(Math.abs(u-x),Math.abs(v-z))>1.67)continue;
   const Y=heapY(u,v),sz=.07+pr()*.08;
   if(burn<.65&&pr()<.34)tuft(B,u,Y+.004,v,pr,.30+.35*(c.weeds||0),false,false,burn);
   else stone(B,u,Y-.008,v,sz,.028+pr()*.055,sz*(.68+pr()*.25),pr,choice(pr,PEBBLE),'rock');
 }
 return {core,heapY,mass,radius,height,contacts};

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
    // Vary the existing repair banks with disused pump and motor castings
    // in the same checked footprints, leaving the other scrap undisturbed.
    const repair=[0,1,7,13].includes(c.t),variant=H(c.x*4+side,c.y*4+j,seed+51901);
    const kind=repair&&type===0&&(j===0||variant<.36)?16:repair&&type===6&&variant>.38?17:type;
    scrapObject(B,...p,rr,sz*(.86+rr()*.17),kind,.26+rr()*.12,tilt*(rr()<.5?-1:1),face+(rr()-.5)*.50);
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
// Damp reclamation ecology uses world-space fields, not lot edges. Broad
// hollows receive darker silt and damp scrub, while exposed tongues of
// mineral rubble stay relatively barren. Small irregular rivulets break
// up their borders. Only art uses this field; hazards still come from sim.
export function wetlandField(x,z,seed,basinDistance=Infinity){
 const broad=noise(x*.092+11.1,z*.092-7.3,seed+69013),
   crinkle=noise(x*.27-5.4,z*.27+8.1,seed+69041),
   grit=noise(x*1.19,z*1.19,seed+69103),
   veins=noise(x*.16+crinkle*.85,z*.16-crinkle*.64,seed+69203),
   rim=1-smooth((basinDistance-1.05)/1.27),
   wet=smooth((broad*.61+veins*.25+crinkle*.14+rim*.29-.35)/.36),
   mud=wet*smooth((veins*.52+crinkle*.30+grit*.18+rim*.15-.35)/.40),
   growth=smooth((broad*.54+crinkle*.30+rim*.27+grit*.16-.33)/.38),
   stone=smooth(((1-broad)*.43+veins*.31+crinkle*.22+grit*.12-.40)/.35);
 return {wet,mud,growth,stone,rim};
}
function terrainTone(x,z,seed,c,roads,b){
 const s=noise(x*.17,z*.17,seed+389),s2=noise(x*.62,z*.62,seed+71),s3=noise(x*3.7,z*3.7,seed+139),[road,rut]=route(x,z,roads);
 const deposit=noise(x*.27+3.1,z*.27-8.4,seed+801),edgeMoist=1-smooth((basinDist(x,z,b)-.78)/.84);
 const biome=wetlandField(x,z,seed,basinDist(x,z,b)),wet=clamp((.70-s*.48-s2*.29)*1.35+rut*.26+edgeMoist*.22+deposit*.09+biome.wet*.28),{hurt:dead,char}=damageTone(x,z,seed,c),acid=clamp(c.contamination||0);
 // Broad continuous ecological patches pass through physical hex boundaries.
 // Lichen and green salt brush, gray sediment/bedrock, ochre compacted soil:
 // no random colour step at each logical or physical cell.
 const reach=accessDistance(x,z,c,roads),slopepatch=noise(x*.105+8.6,z*.105-5.2,seed+91307),strata=noise(x*.31+3.5,z*.31-11.6,seed+27839),fine=noise(x*1.26,z*1.26,seed+931);
 const green=smooth((slopepatch*.58+strata*.28+fine*.14-.30)/.42)*(.22+.44*(c.weeds||0)+.48*biome.growth)*(1-road)*(1-clamp(wet*.18))*(1-char),stone=smooth((s*.42+s2*.24+(1-deposit)*.19+biome.stone*.25-.46)/.38)*(1-green*.85)*(1-road*.90);
 const oldLane=c.road||c.t>=0?.38:0,open=(1-smooth((reach-.30)/.88))*oldLane,track=clamp(Math.max(open,road*1.24));
 const mud=biome.mud*(1-green*.39),dark=wet*19+mud*17+edgeMoist*3+dead*12+char*32,grit=(s3-.5)*13+(fine-.5)*6;
 let red=88+18*stone-24*green+9*track,gr=83+18*stone+17*green-6*track,blue=70+24*stone-17*green-21*track;
 const silt=clamp(.35+.65*noise(x*1.8,z*1.8,seed+22817))*edgeMoist;
 red+=deposit*8+acid*6-dark+grit-rut*9+7*silt+mud*7;gr+=deposit*2+acid*8-dark+grit-rut*10+5*silt+mud*2;blue+=wet*5-dark+grit-rut*11+4*silt-mud*4;
 return rgb(red,gr,blue);
}
const landfillVertexCache=new WeakMap(),basinWaterLevels=new WeakMap();
// Two-pass decorative seating: first index the exact emitted landfill
// triangles across every physical hex group, then place the large exhausted
// objects. The logical owner lot is not a valid bound on physical support.
export function createLandfillSeating(cells,seed){
 const bins=new Map(),queue=[],BIN=.75,key=(u,v)=>Math.floor(u/BIN)+','+Math.floor(v/BIN);
 return {
  add(pts){
   const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[2]);
   for(let j=Math.floor(Math.min(...zs)/BIN);j<=Math.floor(Math.max(...zs)/BIN);j++)
    for(let i=Math.floor(Math.min(...xs)/BIN);i<=Math.floor(Math.max(...xs)/BIN);i++){
     const k=i+','+j;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(pts);
    }
  },
  defer(fn){queue.push(fn);},
  flush(B){
   const surface=(u,v)=>{const h=heightOf(bins.get(key(u,v))||[],u,v),bed=sampleTerrainHeight(u,v,cells,seed);return h===null?bed:Math.max(h,bed);};
   const contacts=[];for(const fn of queue){const q=fn(B,surface);if(q)contacts.push(q);}queue.length=0;return contacts;
  }
 };
}
export function terrainTile(B,c,cells,seed,{trash,weeds,state,seating}={}){
 const x=c.x*TILE,z=c.y*TILE,R=rand(c.x,c.y,seed+913),deck=c.born!==undefined,ns=DIR.map(([dx,dz])=>get(cells,c.x+dx,c.y+dz));
 let support=supportCache.get(cells);if(!support||support.seed!==seed){support={seed,tiles:new Map()};supportCache.set(cells,support);}const shoulderSupport=[];support.tiles.set(c.x+','+c.y,shoulderSupport);
 const roads=roadsFor(c,cells,seed),b=getBasin(c,cells,seed),level=foundationHeight(c,cells,seed);
 const basins=[];for(let j=c.y-1;j<=c.y+1;j++)for(let i=c.x-1;i<=c.x+1;i++){
  const q=getBasin(get(cells,i,j),cells,seed);if(q)basins.push(q);
 }
 const wetBank=(X,Z)=>{let d=9,chosen=null;for(const p of basins){const q=basinDist(X,Z,p);if(q<d){d=q;chosen=p;}}return chosen;};
 const allShelters=(state?.wildlifeShelters??[]).filter(s=>s.entrance&&s.inside);
 const localShelters=allShelters.filter(s=>Math.abs(s.entrance.x*TILE-x)<3.2&&Math.abs(s.entrance.y*TILE-z)<3.2);
 const clearShelter=(u,v,margin=.47)=>localShelters.every(s=>shelterDistance(u,v,s)>margin);

 const group=hexMesh(cells,seed).groups.get(hexKey(c.x,c.y)),groundTris=group?.upper||[];
 for(const {h,tris} of group?.hexes||[]){
  if(h.ring!==0)continue;
  const patch=noise(h.x*.39,h.z*.39,seed+55119);
  // Physical hex cells are subtly distinguished by strata/compacted
  // aggregate rather than outlined with artificial grid lines.
  for(const tri of tris){
   const cx=tri.reduce((n,p)=>n+p[0]/3,0),cz=tri.reduce((n,p)=>n+p[2]/3,0);
   if(deck){
    const {hurt,char}=damageTone(cx,cz,seed,c),rust=clamp((noise(cx*.94,cz*.94,seed+1288)-.44)*3)*hurt,oxide=clamp(noise(cx*2.3,cz*2.3,seed+1197)-.31)*rust;
    const col=[72+patch*11+rust*23-char*26,72+patch*9-rust*11-char*29,65+patch*8-oxide*22-char*26];
    const dx=Math.abs(cx-x),dz=Math.abs(cz-z),rim=Math.hypot(Math.max(0,dx-1.55),Math.max(0,dz-1.55));
    const blend=smooth((rim-.16+(noise(cx*.7,cz*.7,seed+1122)-.5)*.15)/.76);
    const earth=terrainTone(cx,cz,seed,c,roads,wetBank(cx,cz)),soil=[1,3,5].map(i=>parseInt(earth.slice(i,i+2),16));
    B.tri(blend>.6?'soil':'metal',...tri,rgb(...col.map((v,i)=>mix(v,soil[i],blend))));
   }else{
    const [a,d,e]=tri,A=d.map((v,i)=>v-a[i]),D=e.map((v,i)=>v-a[i]),n=[A[1]*D[2]-A[2]*D[1],A[2]*D[0]-A[0]*D[2],A[0]*D[1]-A[1]*D[0]],steep=1-Math.abs(n[1])/(Math.hypot(...n)||1);
    // Naturally exposed off-grid slopes are weathered stone. This avoids
    // smearing the same soil texture down a sheer face or coloring a lot.
    if(steep>.12&&!get(cells,Math.round(cx/TILE),Math.round(cz/TILE))&&nearestLot(cells,cx,cz).dist>.35){
     const mineral=noise(cx*.27,cz*.27,seed+8511),seam=noise(cx*.83+4.5,cz*.83-2.1,seed+14453),lichen=noise(cx*.17+7.2,cz*.17,seed+9021),v=79+mineral*30+(seam-.5)*18;
     B.tri('rock',...tri,rgb(v+lichen*8,v+lichen*4,v-lichen*7));
    }else B.tri('soil',...tri,terrainTone(cx,cz,seed,c,roads,wetBank(cx,cz)));
   }
  }
 }
 if(c.t<0&&!c.pile)drawTracks(B,groundTris,roads,seed,c,deck);
 // Pool levels derive from their irregular spill contours. Each group
 // projects onto its actual triangulated support, including adjacent
 // physical hexes. No decal, floating plane or extra material inventory.
 const clip=(pts,signed)=>{const out=[];for(let i=0;i<pts.length;i++){
   const p=pts[i],q=pts[(i+1)%pts.length],a=signed(p),d=signed(q);
   if(a<=0)out.push(p);if((a<0)!=(d<0)){const t=clamp(a/(a-d));out.push(p.map((v,i)=>mix(v,q[i],t)));}
 }return out;};
 for(const q of basins){
  let info=basinWaterLevels.get(q);
  if(!info){
   let brim=Infinity;for(let k=0;k<40;k++){const [X,Z]=basinPoint(q,k*TAU/40,1.10);brim=Math.min(brim,sampleTerrainHeight(X,Z,cells,seed));}
   info={floor:sampleTerrainHeight(q.x,q.z,cells,seed),waterY:Math.min(brim-.009,q.level-.008)};
   basinWaterLevels.set(q,info);
  }
  const {floor,waterY}=info;
  if(waterY<=floor+.012)continue;
  for(const tri of groundTris){
   if(!tri.some(p=>Math.abs(p[0]-q.x)<1.55&&Math.abs(p[2]-q.z)<1.55))continue;
   const under=clip(clip(tri,p=>p[1]-waterY),p=>basinDist(p[0],p[2],q)-1.045);
   if(under.length<3)continue;
   const vertex=p=>[p[0],waterY+.0018,p[2]],
     uv=p=>[clamp(waterY-p[1],0,.35),clamp(basinDist(p[0],p[2],q),0,1.1)];
   for(let k=1;k<under.length-1;k++){
     const p=under[0],r=under[k],s=under[k+1];
     B.tri('wet',vertex(p),vertex(r),vertex(s),'#48473e',[uv(p),uv(r),uv(s)]);
   }
  }
 }
 // Irregular silt/debris margins: a few clumped pockets rather than a
 // uniform halo of decorative stones or reeds. Follow exact slope, avoid
 // the water and keep established crawler paths clear.
 if(b&&!deck){
  const rr=rand(c.x,c.y,seed+77103);
  for(let j=0;j<33;j++){
   const a=TAU*j/33+rr()*.22,cluster=.26+.74*noise(b.x*.65+Math.cos(a)*1.9,b.z*.65+Math.sin(a)*1.9,seed+77491);
   const d=1.08+rr()*.40,[X,Z]=basinPoint(b,a,d);
   if(Math.abs(X-x)>1.92||Math.abs(Z-z)>1.92||route(X,Z,roads)[0]>.22||accessDistance(X,Z,c,roads)<.59||rr()>cluster)continue;
   const Y=sampleTerrainHeight(X,Z,cells,seed),m=.035+rr()*.10,char=damageTone(X,Z,seed,c).char;
   if(j%3===0&&char<.48&&cluster>.34)tuft(B,X,Y+.003,Z,rr,.32+(c.weeds||.03)*.42+cluster*.33,true,cluster>.51,char);
   else if(j%3===1)stone(B,X,Y-.032,Z,m*1.8,m*.48,m*.94,rr,choice(rr,PEBBLE),'detail');
   else {const ang=rr()*TAU,co=Math.cos(ang),si=Math.sin(ang),P=(u,v,h)=>{let U=X+u*co-v*si,V=Z+u*si+v*co;return[U,sampleTerrainHeight(U,V,cells,seed)+h,V];};
    B.tri('detail',P(-m,-m*.48,.008),P(m*.70,-m*.24,.012),P(m*.24,m*.84,.010),choice(rr,['#6e7368','#575f59','#6b6252','#716450']));
   }
  }
 }
 // Continuous maritime rock and shingle: altitude, slope and coherent
 // geologic strata determine material, not axial row labels. Exposed slopes
 // receive interlocking large outcrops; quiet coves receive washed pebbles.
 for(const {h,tris} of group?.hexes||[]){
  if(h.ring===0&&nearestLot(cells,h.x,h.z).dist<.95)continue;
  const rr=rand(h.q,h.r,seed+77931),bedrock=noise(h.x*.14+h.z*.045,h.z*.15,seed+913),beach=noise(h.x*.115+3.2,h.z*.115,seed+9721);
  if(h.ring!==0)for(const tri of tris){
   const X=tri.reduce((n,p)=>n+p[0]/3,0),Z=tri.reduce((n,p)=>n+p[2]/3,0),Y=tri.reduce((n,p)=>n+p[1]/3,0);
   const [a,b,d]=tri,u=b.map((v,i)=>v-a[i]),v=d.map((v,i)=>v-a[i]),nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0],slope=1-Math.abs(ny)/(Math.hypot(nx,ny,nz)||1);
   const warp=noise(X*.14,Z*.11,seed+2131)*2.6,layer=noise(X*.64+Z*.18+warp,Z*.19-warp*.52,seed+9011),dye=(layer-.5)*18;
   const base=terrainTone(X,Z,seed,c,roads,null),tone=[1,3,5].map(i=>parseInt(base.slice(i,i+2),16));
   const dry=smooth((Y+1.6)/1.8),shingle=smooth((.58-beach)/.31)*smooth((Y+1.67)/.32)*(1-smooth((Y+.58)/1.05))*(1-smooth((slope-.18)/.48));
   const value=mix(50,91,dry)*(.88+.22*bedrock),ledge=smooth((bedrock-.28)/.48),rock=[value+dye+6,value+dye+3,value+dye-2];
   const soilMix=dry*(1-ledge)*.67,gravel=[113,108,96].map((n,i)=>n*(.74+.24*dry)+dye*.55);
   const C=rock.map((n,i)=>mix(mix(n,tone[i],soilMix),gravel[i],shingle*.82));
   B.tri('rock',...tri,rgb(...C));
  }
  const X=h.x+(rr()-.5)*.68,Z=h.z+(rr()-.5)*.68,Y=hexSample(X,Z,cells,seed),gap=nearestLot(cells,X,Z).dist;if(Y===null)continue;
  // Large connected rock tongues are concentrated coherently, not a
  // uniform array of isolated identical polygon stones. Each crag anchors
  // every base vertex to the true slope and supports ropes/floating cargo.
  const hard=smooth((bedrock-.27)/.49),rocky=hard>.14&&rr()<.43+.46*hard+(h.ring===0?.12:0);
  if(gap>.95&&rocky&&Y>-2.10&&h.ring<=3){
   const dir=rr()*TAU,major=Math.min(.83+rr()*1.02,gap*.61),minor=major*(.56+rr()*.36),rise=(.39+rr()*.78)*(Y< -1.28?.95:1.1);
   if(major>.40){
     crag(B,X,Z,major,minor,rise,dir,rr,cells,seed);
     if(rr()<.82){
      const u=X+Math.cos(dir)*major*.72,v=Z+Math.sin(dir)*major*.72,g=nearestLot(cells,u,v).dist;
      if(g>.92)crag(B,u,v,Math.min(major*.78,g*.56),minor*.73,rise*(.62+.18*rr()),dir+(rr()-.5)*.32,rr,cells,seed);
     }
   }
  }else if(h.ring<=2&&Y>-1.43&&Y<.72&&gap>1.12){
   // Wide low shingle coves at water level. Pebbles are a finite grouped
   // geometry layer, darker and flatter where breaking waves wet them.
   const count=(liteVisual?5:8)+Math.floor(rr()*4);
   for(let k=0;k<count;k++){
    const u=X+(rr()-.5)*1.07,v=Z+(rr()-.5)*.97,y=hexSample(u,v,cells,seed),m=.045+Math.pow(rr(),1.75)*.19;
    if(y===null||y< -1.54||nearestLot(cells,u,v).dist<.8)continue;
    stone(B,u,y-.008,v,m*(1.08+rr()*.43),m*(.27+rr()*.32),m*(.70+rr()*.38),rr,choice(rr,['#77786b','#696e67','#828173','#626e69','#776d5d']),'rock');
   }
  }
  // Scrub colonizes damp crevices between boulders and exhausted
  // debris, well outside the reserved crawler lanes. Root on actual
  // apron geometry (not a decorative layer above the water).
  if(h.ring<=1&&Y>-.72&&gap>1.28){
   const vegetation=rand(h.q,h.r,seed+882731),lichen=noise(X*.28+2,Z*.25,seed+7719);
   if(lichen>.48&&vegetation()<.24+lichen*.36){
    for(let k=0;k<3;k++){
     const u=X+(vegetation()-.5)*.48,v=Z+(vegetation()-.5)*.51;
     if(nearestLot(cells,u,v).dist<1.10)continue;
     const y=sampleApronHeight(u,v,cells,seed);
     if(y===null||y<-.53||y>Y+.62)continue;
     tuft(B,u,y+.006,v,vegetation,.23+lichen*.18,true,false);
    }
   }
  }
  // Salt-washed pockets of small exhausted fragments gather in the
  // crevices above the breaking wave line. Drape every fragment onto
  // the emitted stone/soil support; skip steep faces and submerged
  // points. They are surface litter, not new pickable resources.
  if(h.ring<=2&&Y>-.45&&gap>1.12){
   const strand=rand(h.q,h.r,seed+788931),patch=noise(X*.47+2,Z*.39,seed+9033);
   const cluster=smooth((patch-.31)/.52);
   if(strand()<.36+cluster*.51){
    const count=2+Math.floor(cluster*7);
    for(let k=0;k<count;k++){
     const u=X+(strand()-.5)*.92,v=Z+(strand()-.5)*.83;
     if(nearestLot(cells,u,v).dist<1.02)continue;
     const m=.036+Math.pow(strand(),1.5)*.105,ang=strand()*TAU,cs=Math.cos(ang),sn=Math.sin(ang);
     const pts=[[-1,-.42],[.42,-.66],[.91,.19],[-.35,.68]].map(([dx,dz])=>{
      const x=u+(dx*cs-dz*sn)*m,z=v+(dx*sn+dz*cs)*m,y=sampleApronHeight(x,z,cells,seed);
      return y===null?null:[x,y+.012+.005*strand(),z];
     });
     if(pts.some(p=>p===null||p[1]<-.48)||Math.max(...pts.map(p=>p[1]))-Math.min(...pts.map(p=>p[1]))>m*.98)continue;
     const col=choice(strand,['#706951','#8b775c','#78796d','#54676b','#9c9b88','#675d50','#525851']);
     B.poly('detail',pts,col);
    }
   }
  }
  if(h.ring<=2&&Y>-.92&&gap>1.10&&rr()<.41){
    const u=X+(rr()-.5)*.72,v=Z+(rr()-.5)*.72,y=hexSample(u,v,cells,seed);if(y===null)continue;
    scrapObject(B,u,y-.04,v,rr,.61+rr()*.77,choice(rr,[0,1,2,4,6,7,8,9,10]),.28,(rr()-.5)*.48);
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
      const m=.13+Math.pow(R(),1.5)*.32;
      const rx=m*(1.35+R()*.67),ry=m*(.28+R()*.23),rz=m*(.73+R()*.57),tone=choice(R,ROCK);
      // Seat each low slate chunk in the sloping soil, not on a horizontal
      // plane hovering over the downslope side. Avoid a tall invisible step.
      let bed=py;for(let i=0;i<8;i++){const a=i*TAU/8;bed=Math.min(bed,sampleTerrainHeight(pu+rx*Math.cos(a),pv+rz*Math.sin(a),cells,seed));}
      stone(B,pu,Math.min(py,bed+.15)-.018,pv,rx,ry,rz,R,tone,'rock',shoulderSupport);
    }
  }
  // Tangible damaged material collects in corners, not arbitrarily atop routes.
  if(!deck)for(let j=0;j<28;j++){
   const R=rand(c.x,c.y,seed+43081+j*177),u=x+(R()-.5)*3.52,v=z+(R()-.5)*3.52,[track]=route(u,v,roads),dist=basinDist(u,v,b);
   const coast=ns.some((q,i)=>!q&&DIR[i][0]*(u-x)+DIR[i][1]*(v-z)>1.05),damp=dist<1.85,area=noise(u*.90,v*.90,seed+931);
   const hazard=clamp(c.weeds||0),burn=damageTone(u,v,seed,c).char;
   const recentlyCleared=c.lastVisit>0&&hazard<.035&&numAge(state?.age,c.lastVisit)<18;
   const green=noise(u*.16+5.7,v*.16-4.1,seed+91307),density=clamp((recentlyCleared?.03:.09)+hazard*1.12+green*.39+area*.17+(coast?.16:0)+(damp?.12:0))*(1-clamp(track/.48))*(1-burn*.80);
   if(dist<1.08||R()>density||accessDistance(u,v,c,roads)<.49)continue;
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
   const n=4+Math.floor(R()*5),growth=clamp(.35+area*.19+hazard*.44+(damp?.08:0));
   for(let k=0;k<n;k++){
    const X=U+(R()-.5)*.58,Z=V+(R()-.5)*.48;
    if(!clearShelter(X,Z,.31)||Math.max(Math.abs(X-x),Math.abs(Z-z))>1.77||Math.min(Math.abs(X-x),Math.abs(Z-z))<.65||route(X,Z,roads)[0]>.25||basinDist(X,Z,b)<1.09)continue;
    const Y=sampleTerrainHeight(X,Z,cells,seed);
    tuft(B,X,Y+.004,Z,R,growth*(.63+.35*R()),damp,k%3!==1,burned);
   }
  }
 }
 {
  // Continuous landfill. The same low-frequency deposit field is evaluated
  // at shared physical terrain vertices, so many neighbouring tiles form
  // one asymmetric garbage hill rather than a grid of isolated props.
  // Only the blocked c.pile heaps below represent recoverable stock. These
  // buried, oxidised remains are exhausted landfill; neither render nor
  // support changes counts, deposits or the work/repair ledger.
  const bankPalette=['#666c67','#747973','#696a62','#626e71','#716b61','#555e5d','#878b83'];
  const chips=['#85877c','#747f7b','#989c90','#ada99a','#818986','#596c73','#485e68','#63757a','#52646c','#9a8063','#81573c','#876c55','#3f4843','#697369','#776e5e','#858a82','#a09d8b'];
  const localMask=(U,V,pad=0,surface=false)=>landfillField(U,V,cells,seed,allShelters,pad,surface);
  const heat=damageTone(x,z,seed,c).char,offset=(f)=>Math.pow(f,1.18)*.26,faces=[],bins=new Map(),BIN=.65;
  const key=(u,v)=>`${Math.floor(u/BIN)},${Math.floor(v/BIN)}`;
  let rec=landfillVertexCache.get(cells);
  if(!rec||rec.seed!==seed){rec={seed,vertices:new WeakMap()};landfillVertexCache.set(cells,rec);}
  const fieldCache=rec.vertices,field=p=>{if(!fieldCache.has(p)){const dry=smooth((p[1]+1.33)/.88),q=naturalControls(p[0],p[2],cells,seed,true);fieldCache.set(p,[landfillField(p[0],p[2],cells,seed,allShelters,0,true,q)*dry,landfillField(p[0],p[2],cells,seed,allShelters,0,false,q)*dry]);}return fieldCache.get(p);};
  const addFace=(pts,shade)=>{
    B.tri('landfill',...pts,shade);faces.push(pts);seating?.add(pts);
    const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[2]);for(let j=Math.floor(Math.min(...zs)/BIN);j<=Math.floor(Math.max(...zs)/BIN);j++)for(let i=Math.floor(Math.min(...xs)/BIN);i<=Math.floor(Math.max(...xs)/BIN);i++){
      const k=`${i},${j}`;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(pts);
    }
  };
  const shadeAt=(R,u,v)=>{const patch=noise(u*.63,v*.63,seed+20712);return heat>.65?choice(R,['#42453e','#595044','#5b5a51','#565b58']):patch>.58?choice(R,[chips[5],chips[6],chips[7],chips[8],chips[4],chips[3]]):choice(R,chips);};
  // Exact mesh overlays: shared vertex heights and indexed supports create
  // genuinely raised, contiguous worn banks. The tallest decorative rise is
  // 26cm, under the existing low-rubble crawler support contract.
  for(const tri of [...groundTris,...(group?.shore||[]).filter(t=>t.some(p=>p[1]>-.95))]){
    const raw=tri.map(q=>{const [cover,rise]=field(q);return {p:q,cover,rise};}),poly=[];
    // Isoline clipping creates coherent, asymmetrical deposit edges. The
    // vertex samples agree across shared triangles and logical lot margins.
    const threshold=.12;for(let j=0;j<3;j++){
      const A=raw[j],D=raw[(j+1)%3],a=A.cover-threshold,d=D.cover-threshold;
      if(a>=0)poly.push(A);if((a<0)!==(d<0)){const f=a/(a-d);poly.push({p:A.p.map((v,i)=>mix(v,D.p[i],f)),cover:threshold,rise:mix(A.rise,D.rise,f)});}
    }
    if(poly.length<3)continue;
    for(let jj=1;jj<poly.length-1;jj++){
    const q=[poly[0],poly[jj],poly[jj+1]],f=q.map(p=>p.cover),mass=Math.max(...f),p=q.map(o=>[o.p[0],o.p[1]+Math.max(.003,offset(o.rise)*smooth((o.cover-threshold)/.30)),o.p[2]]),u=(p[0][0]+p[1][0]+p[2][0])/3,v=(p[0][2]+p[1][2]+p[2][2])/3;
    const RR=rand(Math.round(u*4096),Math.round(v*4096),seed+400713);
    // Soil-darkened edges, moss and old plastic all share patches of the
    // same continuous field. No abrupt unweathered white geometric border.
    const blend=smooth((f.reduce((n,q)=>n+q/3,0)-threshold)/.43),
      biome=wetlandField(u,v,seed,basinDist(u,v,wetBank(u,v))),
      moss=smooth((noise(u*.29+3.2,v*.29-4.1,seed+39843)-.46)/.42)*.30+.70*biome.growth,
      mud=biome.mud,coat=mix(.58,.98,blend)*(1-.21*moss-.21*mud);
    const tone=heat>.6?'#8e877e':rgb(209*coat+5*mud,207*coat+20*moss-5*mud,191*coat-15*moss-16*mud);addFace(p,tone);
    // Tiny shards belong to a compacted garbage surface. White fragments,
    // dull blue plastics and rusted sheet edges overlap each other in tight
    // clusters, rather than repeating a giant triangular motif.
    const area=Math.abs((p[1][0]-p[0][0])*(p[2][2]-p[0][2])-(p[1][2]-p[0][2])*(p[2][0]-p[0][0]))*.5;
    const n=Math.min(liteVisual?4:6,Math.floor(area*(liteVisual?52:77)*mass));
    for(let j=0;j<n;j++){
      let s=RR(),t=RR();if(s+t>1){s=1-s;t=1-t;}const F=f[0]*(1-s-t)+f[1]*s+f[2]*t;if(F<.18)continue;
      const sz=.105+RR()*.235,ang=RR()*TAU,l=Math.cos(ang)*sz,m=Math.sin(ang)*sz;
      const at=(a,b,h=.007)=>{a=clamp(a,.015,.96);b=clamp(b,.015,.97-a);return [p[0][0]+(p[1][0]-p[0][0])*a+(p[2][0]-p[0][0])*b,p[0][1]+(p[1][1]-p[0][1])*a+(p[2][1]-p[0][1])*b+h,p[0][2]+(p[1][2]-p[0][2])*a+(p[2][2]-p[0][2])*b];};
      const a=at(s-l,t-m,.005),b=at(s+m*.68,t-l*.76,.009),d=at(s+l*.82,t+m*.95,.007),e=at(s-m*.48,t+l*.68,.005),shade=shadeAt(RR,u,v),
        fold=at(s+l*.16,t+m*.12,.012+RR()*.017),parts=[1,3,5].map(i=>parseInt(shade.slice(i,i+2),16));
      // Mixed polymer/paper and metal fragments have dirty, torn edges.
      // Break the repetitive diamond silhouette without changing the
      // actual raised landfill mesh, support or number of fragment sites.
      const kind=H(Math.round(u*128)+j*13,Math.round(v*128),seed+77191),soft=kind<.55,
        mat=soft?'fabric':kind<.86?'metal':'detail',
        inward=(p,q,t,k)=>p.map((x,i)=>mix(mix(x,q[i],t),fold[i],k)),
        ring=soft?[a,inward(a,b,.56,.23),b,d,inward(d,e,.37,.18),e]:[a,b,d,e];
      const tone=k=>rgb(...parts.map((v,i)=>mix(v,[91,83,69][i],soft?.22:.11)*k));
      for(let q=0;q<ring.length;q++)B.tri(mat,ring[q],ring[(q+1)%ring.length],fold,tone([.87,1.0,1.06,.82,.95,.91][q]));

    }
    }
  }
  if(faces.length){const points=faces.flat();shoulderSupport.push({xmin:Math.min(...points.map(p=>p[0])),xmax:Math.max(...points.map(p=>p[0])),zmin:Math.min(...points.map(p=>p[2])),zmax:Math.max(...points.map(p=>p[2])),tris:faces});}
  const heightAt=(u,v)=>{const base=sampleTerrainHeight(u,v,cells,seed),h=heightOf(bins.get(key(u,v))||[],u,v);return h===null?base:Math.max(h,base);};
  // Recolonisation is interleaved with the actual compacted landfill,
  // not an independent green polygon atop a bare tile. Sprouts share
  // the mound height; damp clumps accumulate at pool rims.
  if(c.t<0&&!c.pile&&!c.site)for(let k=0;k<(liteVisual?38:54);k++){
    const R=rand(c.x,c.y,seed+544719+k*827),u=x+(R()-.5)*4.5,v=z+(R()-.5)*4.5,
      owner=get(cells,Math.round(u/TILE),Math.round(v/TILE)),density=localMask(u,v,.09),
      colonisation=noise(u*.23+3.2,v*.23-4.1,seed+39843),wetness=basinDist(u,v,getBasin(owner,cells,seed));
    if(!owner||owner.t>=0||owner.site||density<.18||R()>.22+.52*colonisation||wetness<1.03||heat>.65)continue;
    const y=heightAt(u,v),m=.09+R()*.23;
    if(k%5===0)stone(B,u,y-.045,v,m*(.9+R()),m*.37,m*.64,R,choice(R,ROCK),'detail');
    else {
      const vigour=clamp(.32+.54*colonisation+(wetness<1.75?.12:0));
      tuft(B,u,y-.004,v,R,vigour,wetness<1.75,k%3!==0,heat);
      // Mossy, irregular clusters share a root pocket among buried waste.
      if(colonisation>.60&&k%4===0)for(let j=0;j<2;j++){
        const U=u+(R()-.5)*.51,V=v+(R()-.5)*.51;
        if(localMask(U,V,.11)>.19)tuft(B,U,heightAt(U,V)-.004,V,R,vigour*.73,wetness<1.75,true,heat);
      }
    }
  }
  // Selected pockets of reclaimed wet rubbish support dense islands of
  // fresh growth and cobbles, leaving the existing traffic network open.
  if(c.t<0&&!c.pile&&!c.site)for(let k=0;k<(liteVisual?27:38);k++){
    const R=rand(c.x,c.y,seed+845117+k*1031),u=x+(R()-.5)*3.76,v=z+(R()-.5)*3.76,
      owner=get(cells,Math.round(u/TILE),Math.round(v/TILE)),density=localMask(u,v,.14),
      wetness=basinDist(u,v,wetBank(u,v)),biome=wetlandField(u,v,seed,wetness);
    if(!owner||owner.t>=0||owner.site||density<.18||wetness<1.12||heat>.65||
       accessDistance(u,v,c,roads)<.75||!clearShelter(u,v,.58))continue;
    const hazard=clamp(owner.weeds||0),cleared=owner.lastVisit>0&&hazard<.035&&numAge(state?.age,owner.lastVisit)<18;
    if(cleared)continue;
    // Rock and plant pockets overlap at transitions: roots colonise the
    // cracks between wet slate shards and partly buried landfill. Larger
    // rock bodies remain low (decorative relief, not new crawler support).
    const rockSite=k%3===0,likelihood=rockSite?.13+.74*biome.stone+.12*biome.rim:
      .045+.83*Math.pow(biome.growth,1.3)+hazard*.26+.13*biome.rim;
    if(R()>likelihood)continue;
    const y=heightAt(u,v),m=.12+Math.pow(R(),1.4)*.25;
    if(rockSite){
      const rx=m*(1.03+R()*.43),rz=m*(.70+R()*.36),ry=m*(.32+R()*.23);
      if(localMask(u,v,Math.max(rx,rz)+.13)<.13)continue;
      let ground=y;for(let j=0;j<8;j++){const a=j*TAU/8;ground=Math.min(ground,heightAt(u+rx*Math.cos(a),v+rz*Math.sin(a)));}
      stone(B,u,Math.min(y,ground+.075)-.018,v,rx,ry,rz,R,choice(R,ROCK),'detail');
    }else {
      const vigour=clamp(.35+.55*biome.growth+.12*biome.rim+.12*hazard);
      tuft(B,u,y-.004,v,R,vigour,biome.wet>.5,k%4!==0,heat);
      if(biome.growth>.65&&k%3===0)for(let j=0;j<2;j++){
        const U=u+(R()-.5)*.46,V=v+(R()-.5)*.42;
        if(Math.abs(U-x)<1.89&&Math.abs(V-z)<1.89&&localMask(U,V,.14)>.19&&clearShelter(U,V,.48)&&basinDist(U,V,wetBank(U,V))>1.12&&accessDistance(U,V,c,roads)>.75)
         tuft(B,U,heightAt(U,V)-.004,V,R,vigour*.88,biome.wet>.5,true,heat);
      }
    }
  }
  // Large mixed recognisable objects emerge from the compressed chips.
  // A coarse coherent field dictates concentration, with heavily loaded
  // neighbouring corners appearing as one huge continuous mound from above.
  const centers=[];for(let k=0;k<(liteVisual?167:221);k++){
    const R=rand(c.x,c.y,seed+121001+k*1031),u=x+(R()-.5)*3.7,v=z+(R()-.5)*3.7,field=localMask(u,v,.11);
    if(field<.17||R()>.25+field*.80)continue;
    const family=noise(u*.23+4.1,v*.23-8.7,seed+31843),big=field>.39&&centers.length<(liteVisual?16:21)&&!centers.some(p=>Math.hypot(p[0]-u,p[1]-v)<.51),sz=big?.94+R()*.78:.31+R()*.50;
    if(big&&localMask(u,v,.30)<.12)continue;
    const type=big?choice(R,family<.45?[0,1,2,6,9,12,13,14,14]:[0,2,3,6,8,9,12,14,14]):choice(R,[4,4,5,7,8,10,10,11,12,13,14,14]);
    if(big)centers.push([u,v]);
    const y=heightAt(u,v),angle=R()*TAU;
    // Half-buried bodies, tyres and broken appliances are deliberately
    // nested on the actual raised support instead of free-floating meshes.
    const tilt=(R()-.5)*(big?.18:.29),burn=Math.max(heat,.12);
    if(big&&seating){
     // The private random stream stays at the identical position. No
     // effect on world or gameplay RNG. Do not add decorative collision
     // or recoverable inventory.
     seating.defer((B,surface)=>{
      const y=surface(u,v)-.084;
      const variant=H(Math.round(u*71),Math.round(v*71),seed+51929);
      const kind=type===0&&variant<.44?16:type===6&&variant<.59?17:type;
      return settleHeapScrap(B,u,y,v,R,sz,kind,burn,tilt,surface,angle,true);
     });
    }else scrapObject(B,u,y-(big?.084:.023),v,R,sz,type,burn,tilt,angle,heightAt);
  }
  // Dense scattered plate, ceramic, paper and polymer chips around the
  // landfill faces. Keep them almost flush with the dirt on traffic lanes.
  for(let k=0;k<(liteVisual?155:210);k++){
   const R=rand(c.x,c.y,seed+193503+k*519),u=x+(R()-.5)*3.83,v=z+(R()-.5)*3.83,field=localMask(u,v,0,true),distance=accessDistance(u,v,c,roads);
   if(field<.08||!clearShelter(u,v,.35)||basinDist(u,v,b)<1.01||R()>.12+field*.80||distance<.48&&R()<.90)continue;
   const sz=.035+Math.pow(R(),.90)*.19,a=R()*TAU,co=Math.cos(a),si=Math.sin(a),P=(dx,dz,h)=>{const X=u+dx*co-dz*si,Z=v+dx*si+dz*co;return [X,heightAt(X,Z)+h,Z];};
   const A=P(-sz,-sz*.35,.012),D=P(sz*.74,-sz*.60,.014),E=P(sz*.83,sz*.46,.019),F=P(-sz*.47,sz*.59,.008),shade=shadeAt(R,u,v);
   // Flat worn paper and torn plastic have a missing corner, follow the
   // real mound at each vertex, and share the weathered material.
   if(H(Math.round(u*73),Math.round(v*73),seed+703)<.55){
    const N=P(sz*.25,sz*.21,.009),G=P(-sz*.15,-sz*.04,.013);
    B.tri('fabric',A,D,G,shade);B.tri('fabric',D,E,N,shade);B.tri('fabric',D,N,G,shade);B.tri('fabric',A,G,F,shade);
   }else {B.tri('metal',A,D,E,shade);B.tri('metal',A,E,F,shade);}
  }
 }
 if(c.t<0&&!c.pile){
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
