// Metres, Y-up. Shared global lattice, so adjacent generated tiles cannot open
// cracks during growth. Physical relief, foundations, and crawler support share
// this exact surface, not independent visual and collision heightfields.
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
 if(!c||c.t>=0||c.pile||c.site||c.born!==undefined||H(c.x,c.y,seed+887)>.88)return null;
 const r=rand(c.x,c.y,seed+981),angle=r()*TAU,rx=.65+r()*.29,rz=.42+r()*.24,phase=r()*TAU;
 // Prefer natural lee pockets at the shoulders, keeping primary traversal
 // lines open. Evaluate all four quadrants in the actual coarse relief.
 let best=null;
 for(const sx of [-1,1])for(const sz of [-1,1]){
   const x=c.x*TILE+sx*(.67+r()*.13),z=c.y*TILE+sz*(.67+r()*.13);
   let rim=Infinity,crest=-Infinity;
   for(let i=0;i<16;i++){const a=i*TAU/16,u=Math.cos(a)*rx*1.03,v=Math.sin(a)*rz*1.03,yy=relief(x+u*Math.cos(angle)-v*Math.sin(angle),z+u*Math.sin(angle)+v*Math.cos(angle),seed);rim=Math.min(rim,yy);crest=Math.max(crest,yy);}
   const score=(crest-rim)+r()*.095;if(!best||score<best.score)best={x,z,angle,rx,rz,phase,level:rim-.030,depth:.065+r()*.039,score};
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
 const xx=x+(H(i,j,seed+93)-.5)*.16+n[0]*(H(i,j,seed+100)-.35)*.15;
 const zz=z+(H(j,i,seed+98)-.5)*.16+n[1]*(H(j,i,seed+103)-.35)*.15;
 // Buildings/decks have a level footing; blend all four cells around a joint.
 const vals=[[-.2,-.2],[.2,-.2],[-.2,.2],[.2,.2]].map(([a,b])=>yAt(xx+a*STEP,zz+b*STEP,cells,seed));
 const y=vals.reduce((a,b)=>a+b,0)/4;
 const value=[xx,y,zz];lattice.points.set(key,value);return value;
}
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
 const count=overgrown?10+Math.floor(strength*6):6+Math.floor(strength*6),scale=overgrown?.26+.26*strength:.14+.27*strength;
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
 if(overgrown){for(let k=0;k<3;k++){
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
export function scrapObject(B,x,y,z,r,size=1,type=0,burn=0){
 const a=r()*TAU,co=Math.cos(a),si=Math.sin(a),P=([u,h,v])=>[x+size*(u*co-v*si),y+size*h,z+size*(u*si+v*co)];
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
 }else { // snapped tubular frame, flanges & loose cabling
  for(let j=0;j<3;j++){const z=-.23+j*.21;rod([-.37,.10,z],[.29,.13,z+.04],.047,oxide,7);rod([.29,.13,z+.04],[.315,.13,z+.04],.061,trim,8);}
  rod([-.28,.08,-.26],[-.23,.18,.23],.035,trim,5);rod([.14,.06,-.23],[.21,.115,.27],.027,dark,5);
 }
 function oxidE(){return burn>.45?'#493e32':trim;}
}
function damageTone(x,z,seed,c){
 const hurt=clamp(1-(c.integrity??1)),fire=clamp(Math.max(c.fire||0,c.fireCollapsedAt!==undefined?.75:0,c.coolUntil>0?hurt*.65:0,c.pile?1-(c.pile.fuel??1):0));
 const dx=x-c.x*TILE,dz=z-c.y*TILE,patch=noise(x*.91,z*.91,seed+940);
 const char=fire*clamp(1-Math.hypot(dx,dz)*.47+patch*.49);
 return {hurt,fire,char};
}
function terrainTone(x,z,seed,c,roads,b){
 const s=noise(x*.21,z*.21,seed+389),s2=noise(x*.62,z*.62,seed+71),s3=noise(x*4.7,z*4.7,seed+139),[road,rut]=route(x,z,roads);
 const wet=clamp((.70-s*.54-s2*.27)*1.68+rut*.24+(1-clamp(basinDist(x,z,b)))*.21);
 const damp=wet*.85,grit=s3*(1-road)*.9;
 const acid=clamp(c.contamination||0),{hurt:dead,char}=damageTone(x,z,seed,c);
 const moss=clamp((noise(x*.72,z*.72,seed+678)-.43)*2.1)*(c.weeds||.03)*(1-road)*1.3;
 const mottled=.70+.30*noise(x*2.1,z*2.1,seed+441);const base=mix(78,98,s)+grit*7-damp*18-road*5*mottled-rut*13*mottled-dead*12-char*30;
 return rgb(base+5+acid*7-moss*12+char*4,base+4+acid*8+moss*8,base-3+wet*7-acid*3-moss*14-char*3);
}
export function terrainTile(B,c,cells,seed,{trash,weeds,state}={}){
 const x=c.x*TILE,z=c.y*TILE,ix=c.x*N-N/2,iz=c.y*N-N/2,R=rand(c.x,c.y,seed+913),deck=c.born!==undefined,ns=DIR.map(([dx,dz])=>get(cells,c.x+dx,c.y+dz));
 let support=supportCache.get(cells);if(!support||support.seed!==seed){support={seed,tiles:new Map()};supportCache.set(cells,support);}const shoulderSupport=[];support.tiles.set(c.x+','+c.y,shoulderSupport);
 const roads=roadsFor(c,cells,seed),b=getBasin(c,cells,seed),level=foundationHeight(c,cells,seed);
 const groundTris=[];
 const pv=Array.from({length:N+1},(_,j)=>Array.from({length:N+1},(_,i)=>point(ix+i,iz+j,cells,seed)));
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const a=pv[j][i],d=pv[j+1][i],e=pv[j+1][i+1],f=pv[j][i+1];
  if(deck){
   const u=(a[0]+e[0])*.5,v=(a[2]+e[2])*.5,{hurt,char}=damageTone(u,v,seed,c),rust=clamp((noise(u*.91,v*.91,seed+1288)-.46)*3)*hurt,oxide=clamp(noise(u*2.3,v*2.3,seed+1197)-.31)*rust;
   const col=rgb(74+R()*8+rust*26-char*26,74+R()*7-rust*12-char*29,66+R()*7-oxide*22-char*26);B.tri('metal',a,d,f,col);B.tri('metal',d,e,f,col);groundTris.push([a,d,f],[d,e,f]);
  }else{
   for(const tri of (H(ix+i,iz+j,seed+211)>.5?[[a,d,e],[a,e,f]]:[[a,d,f],[d,e,f]])){
    const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3,cz=(tri[0][2]+tri[1][2]+tri[2][2])/3;
    B.tri('soil',...tri,terrainTone(cx,cz,seed,c,roads,b));groundTris.push(tri);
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
 // Exposed sides are connected faceted escarpments, with fractured bedrock
 // layers. Every ring vertex is generated from its shared global coordinates.
 function cliff(i,j,k){
  const p=point(i,j,cells,seed),n=boundaryNormal(cells,i,j);
  if(k===0)return p;
  const drop=[0,.13,.31,.53,.76,1][k],level=mix(p[1],-2.66,drop),bench=[0,.09,.25,.46,.68,1.10][k];
  const nudge=(H(i,j,seed+343+k)-.5)*(.14+.10*k);
  return [p[0]+n[0]*(bench+nudge),level+(H(i,j,seed+270+k)-.5)*(.11+.07*k),p[2]+n[1]*(bench+nudge)];
 }
 for(let side=0;side<4;side++){
  if(ns[side])continue;
  const [nx,nz]=DIR[side],getEdge=k=>side===0?[ix+k,iz]:side===1?[ix+N,iz+k]:side===2?[ix+N-k,iz+N]:[ix,iz+N-k];
  for(let k=0;k<N;k++){
   const a=getEdge(k),d=getEdge(k+1);
   if(deck){
    const p=point(...a,cells,seed),q=point(...d,cells,seed);B.poly('metal',[p,q,[q[0],q[1]-.28,q[2]],[p[0],p[1]-.28,p[2]]],k%3===0?'#635141':'#4b4c43');
   }else for(let h=0;h<5;h++){
    const p=cliff(...a,h),q=cliff(...d,h),u=cliff(...a,h+1),v=cliff(...d,h+1),r=H(a[0],a[1],seed+497+h);
    const C=h===0?'#554e41':h===3?'#2c3938':ROCK[Math.floor(r*ROCK.length)];
    B.tri('rock',p,q,v,C);B.tri('rock',p,v,u,r>.8&&h>0?'#3a4443':C);
   }
  }
  if(deck){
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
   for(let k=0;k<8;k++){
    const along=(R()-.5)*3.95,out=.30+R()*1.22,px=x+nx*(2+out)+nz*along,pz=z+nz*(2+out)-nx*along;
    const h=.24+R()*.70,base=-2.13+R()*.51;
    stone(B,px,base,pz,.18+R()*.69,h,.18+R()*.61,R,choice(R,ROCK));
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
   if(R()<track*.83||R()>density*.92||basinDist(u,v,b)<.85)continue;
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
  if(!deck)for(let j=0;j<5;j++){
    const R=rand(c.x,c.y,seed+110009+j*431),ang=TAU*R(),radius=1.37+R()*.39,u=x+radius*Math.cos(ang),v=z+radius*Math.sin(ang);
    if(route(u,v,roads)[0]>.15||basinDist(u,v,b)<1.1||R()>.55)continue;
    const fringe=ns.some((q,i)=>!q&&(DIR[i][0]*(u-x)+DIR[i][1]*(v-z)>1));
    if(!fringe&&noise(u*.35,v*.35,seed+389)<.46)continue;
    for(let k=0;k<(fringe?9:5);k++){
      const pu=u+(R()-.5)*.67,pv=v+(R()-.5)*.61,py=sampleTerrainHeight(pu,pv,cells,seed);
      if(route(pu,pv,roads)[0]>.25||Math.abs(pu-x)>1.91||Math.abs(pv-z)>1.91)continue;
      const m=.10+Math.pow(R(),1.4)*.32;
      stone(B,pu,py-.018,pv,m*(1.35+R()*.65),m*(.31+R()*.31),m*(.72+R()*.56),R,choice(R,ROCK),'rock',shoulderSupport);
    }
  }
  // Tangible damaged material collects in corners, not arbitrarily atop routes.
  if(!deck)for(let j=0;j<24;j++){
   const R=rand(c.x,c.y,seed+43081+j*177),u=x+(R()-.5)*3.52,v=z+(R()-.5)*3.52,[track]=route(u,v,roads),dist=basinDist(u,v,b);
   const coast=ns.some((q,i)=>!q&&DIR[i][0]*(u-x)+DIR[i][1]*(v-z)>1.05),damp=dist<1.85,area=noise(u*.90,v*.90,seed+931);
   const hazard=clamp(c.weeds||0),burn=damageTone(u,v,seed,c).char;
   const density=clamp(.045+hazard*1.20+area*.13+(coast?.13:0)+(damp?.08:0))*(1-clamp(track/.48))*(1-burn*.80);
   if(dist<1.08||R()>density)continue;
   const growth=clamp(.13+hazard*.83+area*.11+(damp?.09:0))*(1-.52*burn),bushy=hazard>.34||((coast||damp)&&hazard>.12)||R()<hazard*.55;
   for(let k=0;k<(bushy?3:1);k++){
    const U=u+(R()-.5)*(.14+growth*.20),V=v+(R()-.5)*(.14+growth*.20);
    if(dist<1.08||Math.abs(U-x)>1.84||Math.abs(V-z)>1.84||route(U,V,roads)[0]>.39||basinDist(U,V,b)<1.04)continue;
    tuft(B,U,sampleTerrainHeight(U,V,cells,seed)+.003,V,R,growth,damp,bushy,burn);
   }
  }
  const facing=ns.findIndex(q=>q?.t>=0&&!q.site);
  if(facing>=0){
   const [nx,nz]=DIR[facing],P=(u,t,h)=>{const X=x+nx*t+nz*u,Z=z+nz*t-nx*u;return [X,sampleTerrainHeight(X,Z,cells,seed)+h,Z];};
   const p=[P(-1.1,1.43,.014),P(1.1,1.43,.014),P(1.1,1.79,.014),P(-1.1,1.79,.014)];
   B.poly('metal',p,'#333c38');for(let i=0;i<19;i++){const u=-1.05+i*.116;B.rod('metal',P(u,1.43,.031),P(u,1.79,.031),.014,'#646c62',4);}
   for(let j=0;j<5;j++){const R=rand(c.x,c.y,seed+75101+j*583),p=P((j%2?1:-1)*(1.00+R()*.48),1.24+R()*.41,.005);if(basinDist(p[0],p[2],b)<1.05)continue;scrapObject(B,...p,R,.42+R()*.47,Math.floor(R()*8),damageTone(p[0],p[2],seed,c).char);}
  }else if(H(c.x,c.y,seed+55007)<.80){
   for(let j=0;j<5;j++){const R=rand(c.x,c.y,seed+98071+j*163),u=x+(R()<.5?-1:1)*(1.04+R()*.46),v=z+(R()<.5?-1:1)*(1.04+R()*.46);
    // Fixed quadrant props never pop back onto a road when its visual wear
    // erodes: only weeds/grit and the actual stored loads respond to traffic.
    if(basinDist(u,v,b)>1.13){const type=j%3===0?Math.floor(R()*8):[4,5,7][Math.floor(R()*3)],size=.30+R()*.40;scrapObject(B,u,sampleTerrainHeight(u,v,cells,seed)-.007,v,R,size,type,damageTone(u,v,seed,c).char);}
   }
  }
 }
 // Occupied salvage piles have a stable cluster per stored load uid/shape.
 // Loading, harvesting, burning or collapse changes only actual represented
 // mass/condition. Loose decoration is never an economy input.
 if(c.pile){
  const entries=[c.pile,...(c.pile.more||[])],n=Math.min(5,entries.length),placed=[];
  for(const [j,entry] of entries.slice(0,n).entries()){
   const ident=entry.uid??entry.shape??j,pr=rand(c.x,c.y,seed+81021+ident*719),burn=clamp(Math.max(c.fire||0,1-(entry.fuel??1),1-(c.pile.fuel??1))),origin=entry.origin;
   const a=pr()*TAU,reach=.16+.20*j,px=x+Math.cos(a)*reach,pz=z+Math.sin(a)*reach;
   const count=3+Math.floor(Math.min(entry.fuel??1,c.pile.fuel??1)*3);
   for(let k=0;k<count;k++){
     const ir=rand(c.x,c.y,seed+91201+ident*719+k*5567),
       type=k===0&&origin==='robot'?3:k===0&&origin==='building'?6:k===0?Math.floor(ir()*4):k%2?Math.floor(ir()*8):4,original=k===0?1.24:.49+ir()*.60,
       radius=[.39,.35,.30,.46,.47,.35,.38,.41][type]*original,small=type===4||type===5;
     // Reserve ground footprints, so bulky salvaged drums/CRT cases cannot
     // inexplicably intersect another large case through its centre. Flat
     // sheets are allowed slightly under the edge of an adjacent item.
     let best=null;for(let t=0;t<20;t++){
      const u=t<5?px+(ir()-.5)*1.7:x+(ir()-.5)*2.62,v=t<5?pz+(ir()-.5)*1.7:z+(ir()-.5)*2.62;
      if(Math.max(Math.abs(u-x),Math.abs(v-z))+radius>1.78)continue;
      const sep=placed.length?Math.min(...placed.map(p=>Math.hypot(p.u-u,p.v-v)-p.radius-radius)):1;
      const score=sep+(small?.12:.03);
      if(!best||score>best.score)best={u,v,score};
      if(score>.02)break;
     }
     if(!best||(best.score<-.18&&k>0))continue;
     const {u:U,v:V}=best,Y=sampleTerrainHeight(U,V,cells,seed)-.006;
     placed.push({u:U,v:V,radius});scrapObject(B,U,Y,V,ir,original*(1-.35*burn),type,burn);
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
