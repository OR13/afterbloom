// Metres, Y-up. Shared global lattice, so adjacent generated tiles cannot open
// cracks during growth. Physical relief, foundations, and crawler support share
// this exact surface, not independent visual and collision heightfields.
const liteVisual=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;
const TILE=4, N=14, STEP=TILE/N, TAU=Math.PI*2, DIR=[[0,-1],[1,0],[0,1],[-1,0]];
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
const floorTile=v=>Math.floor((v+N/2)/N);
function cellAround(cells,i,j){return get(cells,floorTile(i),floorTile(j));}
// Neighbouring land on all sides is considered, not merely the current tile.
// At convex corners this yields a diagonally splayed rock bench; at concave
// corners it closes the cove smoothly.
function boundaryNormal(cells,i,j){
 let nx=0,nz=0;
 for(const [x,z] of [[-.25,-.25],[.25,-.25],[.25,.25],[-.25,.25]]){
   if(!cellAround(cells,i+x,j+z)){nx+=x;nz+=z;}
 }
 const l=Math.hypot(nx,nz);return l>1e-4?[nx/l,nz/l]:[0,0];
}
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
 const p=noise(x*.076,z*.076,seed+1631),q=noise(x*.147+6.3,z*.147-2.9,seed+389);
 const contour=noise(x*.107+1.4*noise(x*.067,z*.067,seed+33),z*.107,seed+278);
 const ridge=1-Math.abs(contour-.54)*1.74;
 const h=1.24+(p-.50)*3.25+(q-.5)*.89+(ridge-.52)*.62;
 const shelf=h/.56,k=Math.floor(shelf),t=shelf-k;
 // Mostly smooth across centimetre/microdetail; terraces broaden the basin
 // bottoms without making any discontinuous step in the sampled surface.
 const softened=(k+.18*t+.82*smooth(t))*.56;
 return clamp(mix(h,softened,.53),.08,3.20);
}
export function foundationHeight(c,cells,seed){
 return c?relief(c.x*TILE,c.y*TILE,seed):0;
}
function basin(c,seed){
 if(!c||c.t>=0||c.pile||c.site||c.born!==undefined||H(c.x,c.y,seed+887)>.94)return null;
 const r=rand(c.x,c.y,seed+981),angle=r()*TAU,rx=.72+r()*.38,rz=.48+r()*.31,phase=r()*TAU;
 // Prefer natural lee pockets at the shoulders, keeping primary traversal
 // lines open. Evaluate all four quadrants in the actual coarse relief.
 let best=null;
 for(const sx of [-1,1])for(const sz of [-1,1]){
   const x=c.x*TILE+sx*(.67+r()*.13),z=c.y*TILE+sz*(.67+r()*.13);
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
function yAt(x,z,cells,seed){
 const cx=Math.floor(x/TILE+.5),cz=Math.floor(z/TILE+.5),c=get(cells,cx,cz);
 const b=noise(x*.81,z*.81,seed+59),a=noise(x*.33,z*.33,seed+22),broad=noise(x*.29,z*.29,seed+389);
 const [track,rut]=c?route(x,z,roadsFor(c,cells,seed)):[0,0];
 const shoulder=c?DIR.reduce((n,[dx,dz])=>get(cells,c.x+dx,c.y+dz)?n:Math.max(n,clamp((dx*(x-c.x*TILE)+dz*(z-c.y*TILE)-.92)/1.08)),0):0;
 const main=relief(x,z,seed),micro=(a-.5)*.095+(b-.5)*.035+shoulder*(.04+.12*broad);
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
   const q=get(cells,i,j);if(!q||(q.t<0&&q.born===undefined))continue;
   const d=Math.max(Math.abs(x-i*TILE),Math.abs(z-j*TILE)),flat=q.born!==undefined&&q.t<0?1.43:1.79;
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
 return y;
}
// Exact lattice points are cached for the Map that backs a fixed terrain mesh.
const latticeCache=new WeakMap(),supportCache=new WeakMap();
function point(i,j,cells,seed){
 let lattice=latticeCache.get(cells);
 if(!lattice||lattice.seed!==seed){lattice={seed,points:new Map()};latticeCache.set(cells,lattice);}
 const key=i+','+j;const cached=lattice.points.get(key);if(cached)return cached;
 const n=boundaryNormal(cells,i,j),x=i*STEP,z=j*STEP;
 // Edges at exact tile boundaries are shared by all neighbouring triangulations.
 let xx=x+(H(i,j,seed+93)-.5)*.15,zz=z+(H(j,i,seed+98)-.5)*.15;
 // An actual broad, irregular upper boundary grows beyond the nominal
 // simulation cell. The shared top triangles bend into rounded headlands or
 // broken reclamation margins. Interior and concave corners remain shared;
 // no part of the original square walking footprint is removed.
 const profile=(n[0]||n[1])?edgeProfile(cells,i,j,seed):{top:0};
 if(n[0])xx=x+n[0]*profile.top;
 if(n[1])zz=z+n[1]*profile.top;
 if(!n[0]&&!n[1]&&riskCorner(cells,i,j)){xx=x;zz=z;}
 // Buildings/decks have a level footing; blend all four cells around a joint.
 const deckMargin=touchingDeck(cells,i,j)&&profile.top>0;
 const vals=[[-.2,-.2],[.2,-.2],[-.2,.2],[.2,.2]].map(([a,b])=>yAt((deckMargin?x:xx)+a*STEP,(deckMargin?z:zz)+b*STEP,cells,seed));
 // The widened margin is a sloping unstable geological/reclaimed shoulder
 // rather than pretending to extend the nominal collision floor. The
 // crawler still reaches every nominal coordinate on the shared mesh.
 const shoulderDrop=profile.top>0?Math.min(.57,profile.top*(deckMargin?.30:.21)):0;
 const y=vals.reduce((a,b)=>a+b,0)/4-shoulderDrop;
 const value=[xx,y,zz];lattice.points.set(key,value);return value;
}
// The tile simulation is deliberately discrete, but the island geology
// isn't. A continuous, shared outer contour wraps exposed edges with irregular
// headlands, stepped shelves, washed shingle and eroded basalt. The original
// occupied footprint never shrinks, so this non-traversable apron cannot open
// a hole beneath a crawler or change gameplay.
const coastCache=new WeakMap();
function touchingDeck(cells,i,j){
 return [[-.25,-.25],[.25,-.25],[.25,.25],[-.25,.25]].some(([x,z])=>cellAround(cells,i+x,j+z)?.born!==undefined);
}
function smoothedNormal(cells,i,j){
 const base=boundaryNormal(cells,i,j);
 if(Math.hypot(...base)<.01)return base;
 let a=base[0]*2.8,b=base[1]*2.8;
 for(let k=1;k<=3;k++)for(const [di,dj] of [[k,0],[-k,0],[0,k],[0,-k]]){
   const n=boundaryNormal(cells,i+di,j+dj),dot=n[0]*base[0]+n[1]*base[1];
   if(dot>0){const f=(1-k/4)*.92;a+=n[0]*f;b+=n[1]*f;}
 }
 const l=Math.hypot(a,b)||1;return [a/l,b/l];
}
function riskCorner(cells,i,j){
 const q=[[-.25,-.25],[.25,-.25],[.25,.25],[-.25,.25]].map(([x,z])=>!!cellAround(cells,i+x,j+z));
 const count=q.filter(Boolean).length;
 return count===3||(count===2&&q[0]===q[2]&&q[1]===q[3]);
}
function cornerClearance(cells,i,j){
 let cap=Infinity;
 const edgeI=(i+N/2)%N===0,edgeJ=(j+N/2)%N===0;
 const lower=v=>Math.floor((v+N/2)/N)*N-N/2,upper=v=>Math.ceil((v+N/2)/N)*N-N/2;
 // Adjacent concave bays receive tapered banks rather than crossing mitres.
 // Two diagonally touching tiles share the same unexpanded corner.
 if(edgeI)for(const J of [lower(j),upper(j)])if(riskCorner(cells,i,J))cap=Math.min(cap,Math.abs(j-J)*STEP*.40);
 if(edgeJ)for(const I of [lower(i),upper(i)])if(riskCorner(cells,I,j))cap=Math.min(cap,Math.abs(i-I)*STEP*.40);
 return cap;
}
// One seed-coherent cross-section defines both the high walking rim and the
// submerged rock toe. No independent cosmetic apron can leave a ruler-
// straight plateau behind. Cap lateral expansion against opposing banks.
const profileCache=new WeakMap();
function edgeProfile(cells,i,j,seed){
 let cache=profileCache.get(cells);if(!cache||cache.seed!==seed){cache={seed,points:new Map()};profileCache.set(cells,cache);}
 const key=i+','+j;if(cache.points.has(key))return cache.points.get(key);
 const x=i*STEP,z=j*STEP,n=boundaryNormal(cells,i,j);
 const head=noise(x*.115+9.7,z*.115-14.2,seed+4327),bend=noise(x*.31,z*.31,seed+33017),fine=noise(x*.83,z*.83,seed+1349);
 const strata=noise(x*.18,z*.18,seed+4119),ledge=smooth((head-.18)/.67);
 // Upper rock shoulders are broad and winding. Coastal deck plating also
 // projects different amounts along its edges, with rounded mitres where
 // adjacent edges share one diagonal displaced corner.
 const deck=touchingDeck(cells,i,j),ripple=noise(x*.48+4.5,z*.48-9.1,seed+9743);
 let width=deck?.15+1.10*smooth((ripple-.19)/.62)+.26*(fine-.5)+.24*(bend-.5):1.10+2.7*ledge+.35*(fine-.5)+.35*(bend-.5);
 width=Math.min(width,cornerClearance(cells,i,j));
 const cx=Math.round(x/TILE),cz=Math.round(z/TILE);
 for(let j=cz-2;j<=cz+2;j++)for(let i=cx-2;i<=cx+2;i++){
  if(!get(cells,i,j))continue;
  const dx=i*TILE-x,dz=j*TILE-z;if(dx*n[0]+dz*n[1]<1.0)continue;
  const gap=Math.hypot(Math.max(0,Math.abs(dx)-TILE*.5),Math.max(0,Math.abs(dz)-TILE*.5));
  if(gap>.025)width=Math.min(width,gap*.36);
 }
 // Natural surfaces converge gradually to the reclaimed deck margin, not a
 // discontinuous rectangular terrace. Deck-corner junctions share the
 // same outer point all the way down.
 let nearDeck=deck?0:Infinity;
 for(const [a,b] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1],[i-2,j],[i+2,j],[i,j-2],[i,j+2],[i-3,j],[i+3,j],[i,j-3],[i,j+3],[i-4,j],[i+4,j],[i,j-4],[i,j+4]])if(touchingDeck(cells,a,b))nearDeck=Math.min(nearDeck,Math.abs(a-i)+Math.abs(b-j));
 if(!deck&&nearDeck<5)width=Math.min(width,.7+nearDeck*.48);
 const top=Math.max(0,deck?width:width*(.41+.18*ledge+.08*ripple));
 const remain=deck?0:Math.max(0,width-top)*smooth(nearDeck===Infinity?1:nearDeck/4.0);
 const p={n,top,remain,head,strata,fine,bend,ledge};cache.points.set(key,p);return p;
}
function coastalRing(cells,i,j,k,seed){
 if(k===0)return point(i,j,cells,seed);
 let cache=coastCache.get(cells);if(!cache||cache.seed!==seed){cache={seed,rings:new Map()};coastCache.set(cells,cache);}
 const key=i+','+j+','+k;if(cache.rings.has(key))return cache.rings.get(key);
 const p=point(i,j,cells,seed),x=p[0],z=p[2],profile=edgeProfile(cells,i,j,seed),n=profile.n;
 const {remain:width,fine,strata}=profile;
 const advance=[0,.29,.53,.77,1.0,1.08][k],sidestep=width*(.015+.01*k)*(noise(x*.76+k*.22,z*.76,seed+9201)-.5);
 const xx=x+n[0]*width*advance-n[1]*sidestep,zz=z+n[1]*width*advance+n[0]*sidestep;
 // Abrupt upper scarps alternate with sloped natural headlands. Low
 // tidal platforms are genuinely near sea level, with a submerged toe.
 const broadShore=smooth((width-.45)/1.6);
 const drop=[0,mix(.15+.13*strata,.035+.055*strata,broadShore),mix(.30+.16*strata,.13+.18*strata,broadShore),mix(.57+.14*strata,.39+.2*strata,broadShore),1,1][k];
 const y=k===4?-1.49+(fine-.5)*.16:k===5?-2.58+(fine-.5)*.31:mix(p[1],-1.49,drop)+(noise(x*.61+k*.2,z*.61-k*.1,seed+437)-.5)*(.12+.045*k);
 const result=[xx,y,zz];cache.rings.set(key,result);return result;
}
// Exact emitted off-grid apron and talus surfaces, indexed by 2 m spatial
// cells. Cargo/rope rendering may consult these solids; the nominal tile
// passability and crawler-height API are deliberately unchanged.
const apronCache=new WeakMap(),APRON_BIN=2;
function apronIndex(cells,seed,top=false){
 let a=apronCache.get(cells);if(!a||a.seed!==seed){a={seed,bins:new Map(),topBins:new Map()};apronCache.set(cells,a);}return top?a.topBins:a.bins;
}
function indexApron(cells,seed,tri,top=false){
 if(top)indexApron(cells,seed,tri,false);
 const bins=apronIndex(cells,seed,top),xs=tri.map(p=>p[0]),zs=tri.map(p=>p[2]),x0=Math.floor(Math.min(...xs)/APRON_BIN),x1=Math.floor(Math.max(...xs)/APRON_BIN),z0=Math.floor(Math.min(...zs)/APRON_BIN),z1=Math.floor(Math.max(...zs)/APRON_BIN);
 for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){const key=i+','+j,list=bins.get(key);if(list)list.push(tri);else bins.set(key,[tri]);}
}
/** Highest exact coastal solid surface at a world position, or null if no
 * emitted apron/talus triangle contains the point. Use only after terrain
 * has been batched with the same cells Map and seed. */
export function sampleApronHeight(x,z,cells,seed){return apronHeight(x,z,cells,seed,false);}
function apronHeight(x,z,cells,seed,top){
 if(!cells||!Number.isFinite(x+z))return null;
 const cache=apronCache.get(cells);if(!cache||cache.seed!==seed)return null;
 const list=(top?cache.topBins:cache.bins).get(Math.floor(x/APRON_BIN)+','+Math.floor(z/APRON_BIN));if(!list)return null;
 let h=null;
 for(const [p,q,r] of list){
  const dx=q[0]-p[0],dz=q[2]-p[2],ux=r[0]-p[0],uz=r[2]-p[2],den=dx*uz-dz*ux;
  if(Math.abs(den)<1e-9)continue;
  const X=x-p[0],Z=z-p[2],v=(X*uz-Z*ux)/den,u=(dx*Z-dz*X)/den;
  if(v>=-1e-6&&u>=-1e-6&&u+v<=1.000001){const y=p[1]+v*(q[1]-p[1])+u*(r[1]-p[1]);h=h===null?y:Math.max(h,y);}
 }
 return h;
}
function edgeNodes(c,side,k,N0=N){
 const ix=c.x*N-N/2,iz=c.y*N-N/2,t=k*N/N0;
 return side===0?[ix+t,iz]:side===1?[ix+N,iz+t]:side===2?[ix+N-t,iz+N]:[ix,iz+N-t];
}
// Barycentric sample of the exact rendered apron triangle, useful for
// stranded waste resting on it. This is intentionally NOT crawler support:
// the sim still treats land beyond the nominal tile as inaccessible water.
function apronPoint(c,side,t,v,cells,seed){
 const i=Math.min(N-1,Math.max(0,Math.floor(t*N))),u=clamp(t*N-i),h=Math.min(4,Math.max(0,Math.floor(v))),f=clamp(v-h);
 const a=edgeNodes(c,side,i),b=edgeNodes(c,side,i+1),p=coastalRing(cells,...a,h,seed),q=coastalRing(cells,...b,h,seed),r=coastalRing(cells,...a,h+1,seed),s=coastalRing(cells,...b,h+1,seed);
 const blend=(A,B,C,aa,bb,cc)=>A.map((x,k)=>x*aa+B[k]*bb+C[k]*cc);
 if(H(a[0],a[1],seed+414+h)>.5)return u>=f?blend(p,q,s,1-u,u-f,f):blend(p,r,s,1-f,f-u,u);
 return u+f<=1?blend(p,q,r,1-u-f,u,f):blend(q,s,r,1-f,u+f-1,1-u);
}
/** Actual outer shoreline at water height, in metres, for fog/wave masks.
 * Closed directed segments, including deck edges and shared natural corners.
 * No external state mutation or dependency on renderer/materials. */
export function coastlineSegments(land,seed,upper=false){
 const cells=new Map(land.map(c=>[c.x+','+c.y,c])),segments=[];
 for(const c of land)for(let side=0;side<4;side++){
  const [dx,dz]=DIR[side];if(get(cells,c.x+dx,c.y+dz))continue;
  for(let k=0;k<N;k++){
   const p=edgeNodes(c,side,k),q=edgeNodes(c,side,k+1);
   const a=upper||c.born!==undefined?point(...p,cells,seed):coastalRing(cells,...p,4,seed);
   const b=upper||c.born!==undefined?point(...q,cells,seed):coastalRing(cells,...q,4,seed);
   if(Math.hypot(a[0]-b[0],a[2]-b[2])>1e-5)segments.push({a:[a[0],a[2]],b:[b[0],b[2]]});
  }
 }
 return segments;
}
export const upperCoastlineSegments=(land,seed)=>coastlineSegments(land,seed,true);
// Triangulated support-height query. The 3x3 search includes neighbouring
// jittered edges. Interior samples are barycentric on the very triangles sent
// to Three.js; callers can reuse the static Map throughout a simulation frame.
export function sampleTerrainHeight(x,z,cells,seed){
 if(!cells||!Number.isFinite(x)||!Number.isFinite(z))return 0;
 const gx=Math.floor(x/STEP),gz=Math.floor(z/STEP);let near=null,dist=Infinity;
 for(let j=gz-1;j<=gz+1;j++)for(let i=gx-1;i<=gx+1;i++){
  const c=cellAround(cells,i+.5,j+.5);if(!c)continue;
  const a=point(i,j,cells,seed),d=point(i,j+1,cells,seed),e=point(i+1,j+1,cells,seed),f=point(i+1,j,cells,seed);
  const tris=(c.born!==undefined||H(i,j,seed+211)<=.5)?[[a,d,f],[d,e,f]]:[[a,d,e],[a,e,f]];
  for(const [p,q,r] of tris){
   const vx=q[0]-p[0],vz=q[2]-p[2],ux=r[0]-p[0],uz=r[2]-p[2],den=vx*uz-vz*ux;
   if(Math.abs(den)<1e-7)continue;
   const X=x-p[0],Z=z-p[2],v=(X*uz-Z*ux)/den,u=(vx*Z-vz*X)/den;
   if(v>=-1e-5&&u>=-1e-5&&v+u<=1.00001)return p[1]+v*(q[1]-p[1])+u*(r[1]-p[1]);
   for(const P of [p,q,r]){const dd=(P[0]-x)**2+(P[2]-z)**2;if(dd<dist){dist=dd;near=P[1];}}
  }
 }
 const apron=apronHeight(x,z,cells,seed,true);if(apron!==null)return apron;
 // Exact fallback for displaced edge triangles before a new terrain batch
 // is complete (or after an independent seed query invalidates the index).
 // Scan only exposed boundary strips of the nearest tiles, not interiors.
 const cx=Math.round(x/TILE),cz=Math.round(z/TILE);
 for(let m=cz-1;m<=cz+1;m++)for(let n=cx-1;n<=cx+1;n++){
  const c=get(cells,n,m);if(!c)continue;
  for(let side=0;side<4;side++){
   const [dx,dz]=DIR[side];if(get(cells,n+dx,m+dz))continue;
   const normal=(x-n*TILE)*dx+(z-m*TILE)*dz;if(normal<1.5||normal>4.3)continue;
   const ix=n*N-N/2,iz=m*N-N/2;
   for(let k=0;k<N;k++){
    const i=ix+(side===1?N-1:side===3?0:k),j=iz+(side===0?0:side===2?N-1:k);
    const a=point(i,j,cells,seed),d=point(i,j+1,cells,seed),e=point(i+1,j+1,cells,seed),f=point(i+1,j,cells,seed);
    for(const [p,q,r] of (c.born!==undefined||H(i,j,seed+211)<=.5)?[[a,d,f],[d,e,f]]:[[a,d,e],[a,e,f]]){
     const vx=q[0]-p[0],vz=q[2]-p[2],ux=r[0]-p[0],uz=r[2]-p[2],den=vx*uz-vz*ux;if(Math.abs(den)<1e-9)continue;
     const X=x-p[0],Z=z-p[2],v=(X*uz-Z*ux)/den,u=(vx*Z-vz*X)/den;
     if(v>=-1e-6&&u>=-1e-6&&u+v<=1.000001)return p[1]+v*(q[1]-p[1])+u*(r[1]-p[1]);
   }}
  }
 }
 return dist<STEP*STEP?near:0;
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
 const x=c.x*TILE,z=c.y*TILE,ix=c.x*N-N/2,iz=c.y*N-N/2,R=rand(c.x,c.y,seed+913),deck=c.born!==undefined,ns=DIR.map(([dx,dz])=>get(cells,c.x+dx,c.y+dz));
 let support=supportCache.get(cells);if(!support||support.seed!==seed){support={seed,tiles:new Map()};supportCache.set(cells,support);}const shoulderSupport=[];support.tiles.set(c.x+','+c.y,shoulderSupport);
 const roads=roadsFor(c,cells,seed),b=getBasin(c,cells,seed),level=foundationHeight(c,cells,seed);
 const allShelters=(state?.wildlifeShelters??[]).filter(s=>s.entrance&&s.inside);
 const localShelters=allShelters.filter(s=>Math.abs(s.entrance.x*TILE-x)<3.2&&Math.abs(s.entrance.y*TILE-z)<3.2);
 const clearShelter=(u,v,margin=.47)=>localShelters.every(s=>shelterDistance(u,v,s)>margin);

 const groundTris=[];
 const pv=Array.from({length:N+1},(_,j)=>Array.from({length:N+1},(_,i)=>point(ix+i,iz+j,cells,seed)));
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const a=pv[j][i],d=pv[j+1][i],e=pv[j+1][i+1],f=pv[j][i+1];
  if(deck){
   const u=(a[0]+e[0])*.5,v=(a[2]+e[2])*.5,{hurt,char}=damageTone(u,v,seed,c),rust=clamp((noise(u*.91,v*.91,seed+1288)-.46)*3)*hurt,oxide=clamp(noise(u*2.3,v*2.3,seed+1197)-.31)*rust;
   let col=rgb(74+R()*8+rust*26-char*26,74+R()*7-rust*12-char*29,66+R()*7-oxide*22-char*26);
   // Weathered, mismatched reclaimed steel patches form the actual exposed
   // upper rim. Group adjacent facets into larger plates, not TV-static
   // noise or a clean single rounded rectangle. Edges remain physically
   // supported by the same triangles used by the crawler.
   const outer=(!ns[0]&&j===0)||(!ns[1]&&i===N-1)||(!ns[2]&&j===N-1)||(!ns[3]&&i===0);
   if(outer){
    const panel=noise(u*.91+2.6,v*.91-5.1,seed+53821),pits=noise(u*2.1,v*2.1,seed+595);
    const crust=smooth((panel-.16)/.68),weathering=.88+.12*crust,r=3+crust*8+rust*7;
    col=rgb((73+panel*7+r)*weathering-char*22,(70+panel*7-r*.12)*weathering-char*21,(63+panel*5-r*.18)*weathering-char*24);
   }
   B.tri('metal',a,d,f,col);B.tri('metal',d,e,f,col);groundTris.push([a,d,f],[d,e,f]);
  }else{
   for(const tri of (H(ix+i,iz+j,seed+211)>.5?[[a,d,e],[a,e,f]]:[[a,d,f],[d,e,f]])){
    const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3,cz=(tri[0][2]+tri[1][2]+tri[2][2])/3;
    B.tri('soil',...tri,terrainTone(cx,cz,seed,c,roads,b));groundTris.push(tri);
   }
  }
 }
 if(ns.some(n=>!n))for(const tri of groundTris)if(tri.some(p=>Math.abs(p[0]-x)>2.001||Math.abs(p[2]-z)>2.001))indexApron(cells,seed,tri,true);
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
 // Exposed sides are connected faceted escarpments, with fractured bedrock
 // layers. Every ring vertex is generated from its shared global coordinates.
 function cliff(i,j,k){return coastalRing(cells,i,j,k,seed);}
 for(let side=0;side<4;side++){
  if(ns[side])continue;
  const [nx,nz]=DIR[side],getEdge=k=>side===0?[ix+k,iz]:side===1?[ix+N,iz+k]:side===2?[ix+N-k,iz+N]:[ix,iz+N-k];
  for(let k=0;k<N;k++){
   const a=getEdge(k),d=getEdge(k+1);
   if(deck){
    const p=point(...a,cells,seed),q=point(...d,cells,seed);
    const bottom=(P,node)=>{const a=H(node[0],node[1],seed+33028),depth=.24+.14*a;return [P[0]-nx*.055,P[1]-depth,P[2]-nz*.055];};
    const P=bottom(p,a),Q=bottom(q,d),t=H(a[0],a[1],seed+33031);
    B.tri('metal',p,q,Q,rgb(65+t*26,61+t*12,51+t*10));B.tri('metal',p,Q,P,rgb(56+t*22,51+t*11,45+t*7));
    // The top edge is the shared, displaced walking mesh; these finite
    // rusted steel flanges are below it, not another detached platform.
    if(t>.56){const u=.04+.065*t,A=[mix(P[0],p[0],.30)+nx*u,mix(P[1],p[1],.30),mix(P[2],p[2],.30)+nz*u],D=[mix(Q[0],q[0],.30)+nx*u,mix(Q[1],q[1],.30),mix(Q[2],q[2],.30)+nz*u];B.poly('metal',[p,q,D,A],'#675548');indexApron(cells,seed,[p,q,D]);indexApron(cells,seed,[p,D,A]);}
   }else for(let h=0;h<5;h++){
    const p=cliff(...a,h),q=cliff(...d,h),u=cliff(...a,h+1),v=cliff(...d,h+1);
    const X=(p[0]+q[0]+u[0]+v[0])*.25,Z=(p[2]+q[2]+u[2]+v[2])*.25;
    const layer=noise(X*.29,Z*.29,seed+1299+h*11),oxide=noise(X*.12,Z*.12,seed+793),weathered=.78+.28*layer;
    let value=(h===0?80:h===1?67:h===2?57:h===3?44:38)*weathered;
    const rust=h<2?Math.max(0,oxide-.42)*31:0,wet=h>=3?5:0;
    let C=rgb(value+rust,value+2-wet,value-wet-rust*.37),E=rgb(value+rust*.85+3,value+3-wet,value-wet-rust*.48+2),kind='rock';
    const i0=cliff(...a,0),i4=cliff(...a,4),width=Math.hypot(i0[0]-i4[0],i0[2]-i4[2]);
    // At broad natural shoulders the soil mantle extends across the upper
    // shelf with underlying basalt only exposed lower down. This makes
    // the top silhouette organic, not a rectangular plateau above a trim.
    if(h===0&&width>.08||h===1&&width>.65&&layer>.32){C=terrainTone(X,Z,seed,c,roads,b);E=C;}
    if(H(a[0],a[1],seed+414+h)>.5){B.tri(kind,p,q,v,C);B.tri(kind,p,v,u,E);indexApron(cells,seed,[p,q,v]);indexApron(cells,seed,[p,v,u]);}else{B.tri(kind,p,q,u,C);B.tri(kind,q,v,u,E);indexApron(cells,seed,[p,q,u]);indexApron(cells,seed,[q,v,u]);}
   }
  }
  if(deck){
   // Actual exposed edge relief includes torn girder flanges and uneven
   // overlapping salvaged plating seams. Faceted rails are only local
   // remnants, never a continuous geometrical rectangle around the deck.
   for(let k=1;k<N-1;k+=2){
    const a=getEdge(k),q=getEdge(k+1),U=point(...a,cells,seed),V=point(...q,cells,seed),rr=rand(a[0],a[1],seed+91239);
    if(rr()<.58)continue;
    const W=[U[0]-nx*(.26+rr()*.33),U[1],U[2]-nz*(.26+rr()*.33)],X=[V[0]-nx*(.22+rr()*.49),V[1],V[2]-nz*(.22+rr()*.49)];
    const strip=[U,V,X,W].map(p=>[p[0],p[2]]);
    paintPatch(B,groundTris,strip,choice(rr,['#544e43','#514d44','#5a5043','#55534b']),'metal',.004);
    const f=rr()*.25+.35,bx=mix(U[0],V[0],f)-nx*.11,bz=mix(U[2],V[2],f)-nz*.11,by=sampleTerrainHeight(bx,bz,cells,seed);
    B.box('metal',bx-.026,by+.002,bz-.026,.052,.021,.052,'#817764');
   }
   // Marine decking: pilings, cross braces, corroded girders below the deck.
   for(const t of [-1.45,1.45]){
    const X=x+nx*1.68+nz*t,Z=z+nz*1.68-nx*t;
    const ht=sampleTerrainHeight(X,Z,cells,seed);B.box('metal',X-.11,-2.52,Z-.11,.22,ht+2.40,.22,'#5f4d40');
    B.box('metal',X-.19,ht-.48,Z-.19,.38,.15,.38,'#747064');
   }
   const P=(t,h)=>{const X=x+nx*1.82+nz*t,Z=z+nz*1.82-nx*t;return [X,sampleTerrainHeight(X,Z,cells,seed)+h,Z];};
   B.rod('metal',P(-1.68,-.24),P(1.68,-.24),.07,'#5b5043',4);
   B.rod('metal',P(-1.45,-1.70),P(1.45,-.42),.077,'#6b4b39',4);
   B.rod('metal',P(1.45,-1.70),P(-1.45,-.42),.077,'#53473e',4);
  }else{
   // Talus really sits on the outer ledges. Cluster uneven angular
   // slabs at the high scarp and wave-cut toe, with coves left open.
   for(let k=0;k<12;k++){
    const rr=rand(c.x,c.y,seed+77101+side*941+k*271),idx=1+Math.floor(rr()*(N-2)),node=edgeNodes(c,side,idx);
    const band=k<4?1:k<9?3:4,p=cliff(...node,band),q=cliff(...edgeNodes(c,side,idx+1),band),f=rr(),X=mix(p[0],q[0],f),Y=mix(p[1],q[1],f),Z=mix(p[2],q[2],f);
    const inner=cliff(...node,0),outer=cliff(...node,4),shelfWidth=Math.hypot(outer[0]-inner[0],outer[2]-inner[2]);if(shelfWidth<.30)continue;
    const rocky=noise(X*.26,Z*.26,seed+42071);if(rr()>.45+rocky*.50)continue;
    const m=Math.min(.21+Math.pow(rr(),1.3)*.49,shelfWidth*.42),rx=m*(1.12+rr()*.63),rz=m*(.69+rr()*.44),ry=m*(band===4?.72+rr()*.75:.56+rr()*.52);
    const solid=[];stone(B,X,Y-ry*.42-.058,Z,rx,ry,rz,rr,choice(rr,ROCK),'rock',solid);for(const o of solid)for(const tri of o.tris)indexApron(cells,seed,tri);
   }
   if(R()<.35){const X=x+nx*1.77,Z=z+nz*1.77,Y=sampleTerrainHeight(X,Z,cells,seed),p=[X,Y,Z];B.rod('metal',p,[X,Y+.36,Z],.075,'#5d5b4f',7);B.rod('metal',[X,Y+.29,Z],[X,Y+.36,Z],.14,'#777067',7);}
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
  // Weather-beaten surface litter in two or three coherent washes per tile.
  // These are tiny flat noninteractive fragments, deliberately unlike the
  // large sortable heaps; no future route is blocked or stocked by them.
  if(!deck)for(let j=0;j<4;j++){
   const R=rand(c.x,c.y,seed+121001+j*1031),angle=(j+.5)*Math.PI/2+(R()-.5)*.55,u=x+Math.cos(angle)*1.62,v=z+Math.sin(angle)*1.62;
   const patch=noise(u*.36,v*.36,seed+801);if(patch<.32||basinDist(u,v,b)<1.13)continue;
   const n=Math.floor((4+patch*6)*(liteVisual?.76:1));
   for(let k=0;k<n;k++){
    const U=u+(R()-.5)*.88,V=v+(R()-.5)*.74;
    if(!clearShelter(U,V,.41)||Math.min(Math.abs(U-x),Math.abs(V-z))<.64||Math.max(Math.abs(U-x),Math.abs(V-z))>1.78||route(U,V,roads)[0]>.30||basinDist(U,V,b)<1.10)continue;
    const Y=sampleTerrainHeight(U,V,cells,seed),size=k<2?.56+R()*.25:.26+R()*.37;
    const type=k<2?choice(R,[4,5,10]):choice(R,[4,10,10,11]);
    scrapObject(B,U,Y-.007,V,R,size,type,Math.max(.16,damageTone(U,V,seed,c).char),(R()-.5)*.09);
   }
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
