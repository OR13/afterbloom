// Metres, Y-up. Shared global lattice, so adjacent generated tiles cannot open
// cracks during growth. Surfaces remain within centimetres of the sim plane.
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
  const end=[x+dx*2-dz*h*.65,z+dz*2+dx*h*.65];
  roads.push({end,hub,wear:clamp(wear+(c.road?.72:0)),width:c.road&&n.road?.50:.29});
 }
 return roads;
}
function route(x,z,roads){
 let f=0,rut=0;
 for(const {end,hub,wear,width} of roads){
  const dx=end[0]-hub[0],dz=end[1]-hub[1],a=x-hub[0],b=z-hub[1],len=Math.hypot(dx,dz);
  const t=clamp((a*dx+b*dz)/(len*len)),d=Math.hypot(a-t*dx,b-t*dz);
  const f0=clamp((width+.19-d)/.28)*wear;
  f=Math.max(f,f0);rut=Math.max(rut,Math.max(0,1-Math.abs(d-width*.57)/.115)*wear);
 }return [f,rut];
}
function basin(c,seed){
 if(!c||c.t>=0||c.pile||c.born!==undefined||H(c.x,c.y,seed+887)>.45)return null;
 const r=rand(c.x,c.y,seed+981),angle=r()*TAU;
 return {x:c.x*TILE+(r()-.5)*1.7,z:c.y*TILE+(r()-.5)*1.5,angle,rx:.46+r()*.69,rz:.24+r()*.47,phase:r()*TAU};
}
function basinDist(x,z,b){
 if(!b)return 9;const u=x-b.x,v=z-b.z,p=(Math.cos(b.angle)*u+Math.sin(b.angle)*v)/b.rx,q=(-Math.sin(b.angle)*u+Math.cos(b.angle)*v)/b.rz,a=Math.atan2(q,p);
 return Math.hypot(p,q)/(.89+.10*Math.cos(a*3+b.phase)+.07*Math.sin(a*5-b.phase));
}
function yAt(x,z,cells,seed){
 const cx=Math.floor(x/TILE+.5),cz=Math.floor(z/TILE+.5),c=get(cells,cx,cz);
 const hard=c?.t>=0||c?.born!==undefined;
 if(hard)return -.009;
 const patch=basin(c,seed),dist=basinDist(x,z,patch),depress=clamp((1.12-dist)*2)*.054;
 const b=noise(x*.81,z*.81,seed+59),a=noise(x*.33,z*.33,seed+22);
 const [track,rut]=c?route(x,z,roadData(c,cells,seed)):[0,0];
 // Broad eroded ridges between inherited streams and raised shale shoulders.
 // Physical displacement, with coherent metres-scale features rather than
 // independent triangle noise. Flatten travelled lines and built foundations.
 const broad=noise(x*.16,z*.16,seed+389),contour=noise(x*.29+1.6*noise(x*.10,z*.10,seed+33),z*.29,seed+278);
 const ridge=Math.max(0,1-Math.abs(contour-.55)*2.65);
 const shoulder=c?DIR.reduce((n,[dx,dz])=>get(cells,c.x+dx,c.y+dz)?n:Math.max(n,clamp((dx*(x-c.x*TILE)+dz*(z-c.y*TILE)-.75)/1.25)),0):0;
 const relief=(broad-.48)*.44+(ridge-.50)*.22+(a-.5)*.075+(b-.5)*.026+shoulder*(.03+.11*broad);
 return mix(clamp(relief,-.155,.235),-.012-rut*.028,track*.92)-depress;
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
function terrainTone(x,z,seed,c,roads,b){
 const s=noise(x*.21,z*.21,seed+389),s2=noise(x*.62,z*.62,seed+71),s3=noise(x*4.7,z*4.7,seed+139),[road,rut]=route(x,z,roads);
 const wet=clamp((.70-s*.54-s2*.27)*1.68+rut*.24+(1-clamp(basinDist(x,z,b)))*.21);
 const damp=wet*.85,grit=s3*(1-road)*.9;
 const acid=clamp(c.contamination||0),dead=clamp(1-(c.integrity??1));
 const base=mix(78,98,s)+grit*7-damp*18-road*11-rut*7-dead*9;
 return rgb(base+5+acid*7,base+4+acid*8,base-3+wet*7-acid*3);
}
export function terrainTile(B,c,cells,seed,{trash,weeds}={}){
 const x=c.x*TILE,z=c.y*TILE,ix=c.x*N-N/2,iz=c.y*N-N/2,R=rand(c.x,c.y,seed+913),deck=c.born!==undefined,ns=DIR.map(([dx,dz])=>get(cells,c.x+dx,c.y+dz));
 let support=supportCache.get(cells);if(!support||support.seed!==seed){support={seed,tiles:new Map()};supportCache.set(cells,support);}const shoulderSupport=[];support.tiles.set(c.x+','+c.y,shoulderSupport);
 const roads=roadData(c,cells,seed),b=basin(c,seed);
 const groundTris=[];
 const pv=Array.from({length:N+1},(_,j)=>Array.from({length:N+1},(_,i)=>point(ix+i,iz+j,cells,seed)));
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const a=pv[j][i],d=pv[j+1][i],e=pv[j+1][i+1],f=pv[j][i+1];
  if(deck){
   const col=rgb(67+R()*14,68+R()*11,62+R()*9);B.tri('metal',a,d,f,col);B.tri('metal',d,e,f,col);
  }else{
   for(const tri of (H(ix+i,iz+j,seed+211)>.5?[[a,d,e],[a,e,f]]:[[a,d,f],[d,e,f]])){
    const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3,cz=(tri[0][2]+tri[1][2]+tri[2][2])/3;
    B.tri('soil',...tri,terrainTone(cx,cz,seed,c,roads,b));if(b)groundTris.push(tri);
   }
  }
 }
 // Puddle surfaces fill a small real depression; the local terrain can cut across
 // them at the edges, leaving disconnected damp pockets rather than perfect discs.
 if(b){
   let brim=Infinity;for(let i=0;i<24;i++){
    const a=i/24*TAU,u=Math.cos(a)*b.rx*1.05,v=Math.sin(a)*b.rz*1.05,X=b.x+u*Math.cos(b.angle)-v*Math.sin(b.angle),Z=b.z+u*Math.sin(b.angle)+v*Math.cos(b.angle);
    brim=Math.min(brim,sampleTerrainHeight(X,Z,cells,seed));
   }
   const floor=sampleTerrainHeight(b.x,b.z,cells,seed),waterY=Math.min(brim-.003,floor+.037);
   // Clip the water polygon to the actual terrain plane, and to the basin.
   // There can be several pools after drainage. No flat painted decal above the ground.
   const clip=(pts,signed)=>{const out=[];for(let i=0;i<pts.length;i++){
     const p=pts[i],q=pts[(i+1)%pts.length],a=signed(p),d=signed(q);
     if(a<=0)out.push(p);if((a<0)!=(d<0)){const t=clamp(a/(a-d));out.push(p.map((v,i)=>mix(v,q[i],t)));}
   }return out;};
   if(waterY>floor+.006)for(const tri of groundTris){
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
  const level=[0,-.25,-.62,-1.10,-1.62,-2.64][k],bench=[0,.09,.25,.52,.72,1.10][k];
  const nudge=(H(i,j,seed+343+k)-.5)*(.14+.10*k);
  return [p[0]+n[0]*(bench+nudge),level+(H(i,j,seed+270+k)-.5)*(.14+.055*k),p[2]+n[1]*(bench+nudge)];
 }
 for(let side=0;side<4;side++){
  if(ns[side])continue;
  const [nx,nz]=DIR[side],getEdge=k=>side===0?[ix+k,iz]:side===1?[ix+N,iz+k]:side===2?[ix+N-k,iz+N]:[ix,iz+N-k];
  for(let k=0;k<N;k++){
   const a=getEdge(k),d=getEdge(k+1);
   if(deck){
    const p=point(...a,cells,seed),q=point(...d,cells,seed);B.poly('metal',[p,q,[q[0],-.32,q[2]],[p[0],-.32,p[2]]],k%3===0?'#635141':'#4b4c43');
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
    B.box('metal',X-.11,-2.52,Z-.11,.22,2.35,.22,'#5f4d40');
    B.box('metal',X-.19,-.48,Z-.19,.38,.15,.38,'#747064');
   }
   const P=(t,h)=>[x+nx*1.82+nz*t,h,z+nz*1.82-nx*t];
   B.rod('metal',P(-1.68,-.24),P(1.68,-.24),.07,'#5b5043',4);
   B.rod('metal',P(-1.45,-1.70),P(1.45,-.42),.077,'#6b4b39',4);
   B.rod('metal',P(1.45,-1.70),P(-1.45,-.42),.077,'#53473e',4);
  }else{
   for(let k=0;k<8;k++){
    const along=(R()-.5)*3.95,out=.30+R()*1.22,px=x+nx*(2+out)+nz*along,pz=z+nz*(2+out)-nx*along;
    const h=.24+R()*.70,base=-2.13+R()*.51;
    stone(B,px,base,pz,.18+R()*.69,h,.18+R()*.61,R,choice(R,ROCK));
   }
   if(R()<.35){const p=[x+nx*1.77,0,z+nz*1.77];B.rod('metal',p,[p[0],.36,p[2]],.075,'#5d5b4f',7);B.rod('metal',[p[0],.29,p[2]],[p[0],.36,p[2]],.14,'#777067',7);}
  }
 }
 if(deck){
   // Slab seams and repair strips, physical bolt heads, irregularly weathered
   // galvanised panel edges; not bright safety-yellow decoration.
   for(let j=0;j<4;j++){
    const X=x-1.98+j*.99;
    B.box('detail',X-.008,-.001,z-1.93,.016,.012,3.86,'#343b39');
    for(const v of [-1.74,1.74])B.box('metal',X+.038,.005,z+v,.055,.026,.055,'#7c7766');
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
  for(let j=0;j<2+Math.floor((c.weeds||0)*9);j++){
   const R=rand(c.x,c.y,seed+43081+j*177),u=x+(R()-.5)*3.65,v=z+(R()-.5)*3.65,[track]=route(u,v,roads);
   if(track>.48||basinDist(u,v,b)<1.2)continue;
   weeds?.(B,u,sampleTerrainHeight(u,v,cells,seed)+.007,v,R,(c.weeds||R()*.45)*(1-track));
  }
  const facing=ns.findIndex(q=>q?.t>=0&&!q.site);
  if(facing>=0){
   const [nx,nz]=DIR[facing],P=(u,t,h)=>{const X=x+nx*t+nz*u,Z=z+nz*t-nx*u;return [X,sampleTerrainHeight(X,Z,cells,seed)+h,Z];};
   const p=[P(-1.1,1.43,.014),P(1.1,1.43,.014),P(1.1,1.79,.014),P(-1.1,1.79,.014)];
   B.poly('metal',p,'#333c38');for(let i=0;i<19;i++){const u=-1.05+i*.116;B.rod('metal',P(u,1.43,.031),P(u,1.79,.031),.014,'#646c62',4);}
   for(let j=0;j<3;j++){const R=rand(c.x,c.y,seed+75101+j*583),p=P((j%2?1:-1)*(1.05+R()*.55),1.35+R()*.3,.013);trash?.(B,...p,R,.38+R()*.55);}
  }else if(H(c.x,c.y,seed+55007)<.48){
   for(let j=0;j<3;j++){const R=rand(c.x,c.y,seed+98071+j*163),u=x+(R()-.5)*3.4,v=z+(R()-.5)*3.4;if(route(u,v,roads)[0]<.28&&basinDist(u,v,b)>1.05)trash?.(B,u,sampleTerrainHeight(u,v,cells,seed),v,R,.23+R()*.46);}
  }
 }
 if(c.pile||c.wrecked||c.site){
  const n=c.wrecked?24:c.site?8:17;for(let i=0;i<n;i++){const u=(R()-.5)*2.6,v=(R()-.5)*2.4;trash?.(B,x+u,sampleTerrainHeight(x+u,z+v,cells,seed)+.014+Math.max(0,.46-Math.hypot(u,v)*.43)*R(),z+v,R,.48+R()*1.0);}
 }
 // Keep the simulation's network edges, including repairs/loss.
 for(const [dx,dz] of [[1,0],[0,1]]){
  const n=get(cells,c.x+dx,c.y+dz);if(!n)continue;
  const P=(f,off,h)=>{const X=x+off+f*dx*TILE,Z=z+off+f*dz*TILE;return [X,sampleTerrainHeight(X,Z,cells,seed)+h,Z];};
  if(c.pipeLine>.02&&n.pipeLine>.02){
   for(let j=0;j<4;j++){
    const a=P(j/4,.46,.15),d=P((j+1)/4,.46,.15);
    B.rod('metal',a,d,.106,'#60685d',8);
    const l=a.map((v,i)=>mix(v,d[i],.12)),r=a.map((v,i)=>mix(v,d[i],.18));B.rod('metal',l,r,.136,'#635647',7);
    B.box('metal',a[0]-.14,a[1]-.15,a[2]-.14,.28,.05,.28,'#62594a');
   }
  }
  if(c.powerLine>.02&&n.powerLine>.02){
   for(let j=0;j<4;j++){const a=P(j/4,-.69,.075),d=P((j+1)/4,-.69,.075);B.cord('detail',a,d,.018,.026,'#2e3734');B.box('detail',a[0]-.045,a[1]-.075,a[2]-.045,.09,.06,.09,'#554d40');}
  }
 }
}
