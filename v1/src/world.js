import {terrainTile,createLandfillSeating,sampleTerrainHeight,sampleCrawlerHeight,foundationHeight,scrapObject,sampleApronHeight,unpackTerrainSupport} from './terrain.js?v=performance4';
import {landfillTextures} from './landfill-material.js?v=1';
import {createEcologyView} from './ecology-view.js?v=organic1';
import {createFireView} from './fire-view.js?v=lifecycle4';
// All positions derive from the running colony: one simulation tile is four metres.
// No baked backdrop or art-board sprites. Batches retain actual depth in every direction.
const T=4, PI=Math.PI, TAU=PI*2, DIR=[[1,0],[0,1],[-1,0],[0,-1]];
const add=(a,b)=>a.map((n,i)=>n+b[i]), sub=(a,b)=>a.map((n,i)=>n-b[i]), mul=(a,s)=>a.map(n=>n*s),
  cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  unit=(a)=>mul(a,1/(Math.hypot(...a)||1)), mix=(a,b,t)=>a+(b-a)*t, clamp=(a,l=0,h=1)=>Math.min(h,Math.max(l,a));
function hash(x,y,z=0){let n=Math.imul(x,1597334677)^Math.imul(y,3812015801)^Math.imul(z,2798796415);n=Math.imul(n^(n>>>16),2246822507);return ((n^(n>>>13))>>>0)/4294967296;}
function random(x,y,z){let n=(hash(x,y,z)*4294967296)>>>0;return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);}
function noise(x,y,period,seed){x=((x%period)+period)%period;y=((y%period)+period)%period;const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;const u=a*a*(3-2*a),v=b*b*(3-2*b);return mix(mix(hash(i,j,seed),hash((i+1)%period,j,seed),u),mix(hash(i,(j+1)%period,seed),hash((i+1)%period,(j+1)%period,seed),u),v);}
// The same wave model as the sea shader: a float is buoyant, rather than
// sliding at an arbitrary Y independently of the rendered storm.
const seaAt=(x,z,t,storm)=>{const a=x*.22+z*.13,b=-x*.12+z*.33;
 return -1.5+(.66+storm*1.32)*(.30*Math.sin(a-t*1.17+.55*Math.sin(b*.39+t*.14))+
 .18*Math.sin(b-t*1.48+.43*Math.sin(a*.42))+.095*Math.sin(x*.49-z*.37-t*1.93));};
const smoothHaul=u=>{u=clamp(u);return u*u*(3-2*u);};
function debrisXZ(d){
 if(d.drift)return [d.drift.u*T,d.drift.v*T];
 if(Number.isFinite(d.x)&&Number.isFinite(d.y))return [(d.x/32+d.y/16)*T,(d.y/16-d.x/32)*T];
 if(Number.isFinite(d.shoreX)){const v=DIR[d.shoreSide||0];return[(d.shoreX+.65*v[0])*T,(d.shoreY+.65*v[1])*T];}
 return null;
}
const choice=(r,arr)=>arr[Math.floor(r()*arr.length)];
const wearStage=(h=1,salvaged=false)=>h<=0?(salvaged?5:4):h<.22?3:h<.46?2:h<.72?1:0;
function mixHex(a,b,f){const x=a.replace('#',''),z=b.replace('#','');return '#'+[0,2,4].map(i=>Math.round(mix(parseInt(x.slice(i,i+2),16),parseInt(z.slice(i,i+2),16),f)).toString(16).padStart(2,'0')).join('');}

function materialDetail(THREE,kind){
  // Tileable hand-authored material recipe. Large damp patches and sharp, displaced
  // aggregate share a height field; the wet areas flatten and lose roughness together.
  const n=kind==='stone'?256:128, rgb=new Uint8Array(n*n*4), orm=new Uint8Array(n*n*4), normals=new Uint8Array(n*n*4), heights=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x),o=i*4,u=x/n,v=y/n;
    const a=noise(u*4,v*4,4,17),b=noise(u*12,v*12,12,23),c=noise(u*36,v*36,36,3),grain=hash(x,y,443);
    const grit=Math.max(0,c-.55)*1.5+Math.max(0,grain-.8)*.9, wet=clamp((.61-a*.8-b*.2)*3);
    const metal=kind==='metal', stone=kind==='stone';const bar=metal?noise(u*12,v*2,12,6)*.01:0;
    const crust=metal?clamp((a*.58+b*.3+c*.12-.53)*4):0;
    // Fracture planes form fine discontinuous seams in stone, with a
    // secondary offset layer and mineral grain, not identical round blobs.
    const stratum=Math.abs(Math.sin((v+.12*(a-.5)+.075*(b-.5)+.027*(c-.5))*TAU*7));
    const breakLine=Math.abs(Math.sin((u+.075*(a-.5)+.09*noise(u*8,v*8,8,71))*TAU*3));
    const fissure=stone?noise(u*24,v*24,24,91):0,vein=stone?noise(u*7,v*7,7,144):0;
    const fracture=stone?Math.max(clamp((.14-stratum)*7)*clamp((b-.20)*2.3),clamp((.10-breakLine)*8)*clamp((c-.38)*2.4)):0;
    const fleck=stone?clamp((fissure-.67)*2.3)*(grain*.54+.46):0;
    const val=metal?.91+grain*.05-crust*.24:
      stone?.58+a*.20+b*.16+grit*.16-fissure*.06-fracture*.32+fleck*.13:.78+.09*b+grit*.18+.06*a-.08*wet;
    rgb[o]=clamp(val+(metal?crust*.10:stone?(vein-.5)*.075:0))*255;rgb[o+1]=clamp(val-(metal?crust*.07:stone?(vein-.5)*.025:0))*255;rgb[o+2]=clamp(val-(metal?crust*.15:stone?(vein-.5)*.07:0))*255;rgb[o+3]=255;
    orm[o]=255;orm[o+1]=(metal?.54+crust*.4:stone?.77+.14*b:.73+.19*b-.12*wet)*255;orm[o+2]=(metal?.52*(1-crust):.03)*255;orm[o+3]=255;
    heights[i]=(metal?(b*.12+grain*.09+crust*.45+bar):((b*.6+c*.37+grain*.08+grit-fracture*.66+(stone?fleck*.18:0))*(1-.65*wet)));
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4,dx=heights[y*n+(x+1)%n]-heights[y*n+(x+n-1)%n],dy=heights[((y+1)%n)*n+x]-heights[((y+n-1)%n)*n+x],v=unit([-dx*1.3,-dy*1.3,1]);for(let j=0;j<3;j++)normals[i+j]=Math.round((.5+.5*v[j])*255);normals[i+3]=255;}
  function tex(data,srgb=false){const t=new THREE.DataTexture(data,n,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.needsUpdate=true;return t;}
  return {map:tex(rgb,true),roughnessMap:tex(orm),normalMap:tex(normals)};
}
// Weathered dirty polymer / canvas. Fine directional creases modulate
// roughness and normals independently from the low-frequency mud stains.
function refuseFabric(THREE){
 const n=128,albedo=new Uint8Array(n*n*4),orm=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4),height=new Float32Array(n*n);
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
   const i=z*n+x,k=i*4,u=x/n,v=z/n,a=noise(u*4,v*4,4,497),b=noise(u*12,v*12,12,923),c=noise(u*32,v*32,32,535),grit=hash(x,z,765);
   const wave=Math.abs(Math.sin((u+v*2+.22*(a-.5)+.07*(b-.5))*TAU*5));
   const crease=Math.pow(Math.max(0,1-wave),5),mud=clamp((a*.57+b*.43-.31)*1.60);
   const shade=clamp(.93-.35*mud-.17*crease+(c-.5)*.14+(grit-.5)*.055,.36,.99);
   albedo[k]=Math.round(clamp(shade+mud*.037)*255);albedo[k+1]=Math.round(shade*255);albedo[k+2]=Math.round(clamp(shade-mud*.065)*255);albedo[k+3]=255;
   orm[k]=255;orm[k+1]=Math.round(clamp(.58+.32*mud+.10*crease)*255);orm[k+2]=0;orm[k+3]=255;
   height[i]=.18*b+.10*c-.18*crease+grit*.017;
 }
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){const k=(z*n+x)*4,dx=height[z*n+(x+1)%n]-height[z*n+(x+n-1)%n],dz=height[((z+1)%n)*n+x]-height[((z+n-1)%n)*n+x],N=unit([-dx*2.3,-dz*2.3,1]);for(let j=0;j<3;j++)normal[k+j]=Math.round((.5+.5*N[j])*255);normal[k+3]=255;}
 const tex=(data,srgb=false)=>{const t=new THREE.DataTexture(data,n,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.needsUpdate=true;return t;};
 return {map:tex(albedo,true),roughnessMap:tex(orm),normalMap:tex(normal)};
}
function makeBatches(THREE,materials,colorCache){
 const buckets=new Map();
 // Exact Float32 output, accumulated directly instead of growing four
 // boxed/double JavaScript arrays per material and converting at finish.
 function grow(b,need){
  if(b.p.length>=need*3)return;
  const capacity=Math.max(1024,b.p.length/3*2,need);
  for(const [k,stride] of [['p',3],['n',3],['c',3],['uv',2]]){const a=new Float32Array(capacity*stride);a.set(b[k]);b[k]=a;}
 }
 const chan=(v)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
 function color(s){if(Array.isArray(s))return s;if(colorCache.has(s))return colorCache.get(s);let a=String(s||'#707573').replace('#','');if(a.length===3)a=a.split('').map(x=>x+x).join('');const alpha=a.length===8?parseInt(a.slice(6),16)/255:1;let rgb=[0,2,4].map((k)=>{const v=parseInt(a.slice(k,k+2),16)/255;return chan(Number.isFinite(v)?mix(.32,v,alpha):.38);});colorCache.set(s,rgb);return rgb;}
 function tri(k,p,q,r,col,at=null,surface=null){
   // Same operation order as unit(cross(sub(q,p),sub(r,p))), without
   // allocating three intermediary vectors and spread copies per triangle.
   const ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];
   const cx=uy*vz-uz*vy,cy=uz*vx-ux*vz,cz=ux*vy-uy*vx,scale=1/(Math.hypot(cx,cy,cz)||1);
   const nx=cx*scale,ny=cy*scale,nz=cz*scale;if(!Number.isFinite(nx)||Math.hypot(nx,ny,nz)<.5)return;
   let b=buckets.get(k);if(!b)buckets.set(k,b={p:new Float32Array(0),n:new Float32Array(0),c:new Float32Array(0),uv:new Float32Array(0),count:0});grow(b,b.count+3);const C=color(col);
   const axis=Math.abs(ny)>.57?1:Math.abs(nx)>Math.abs(nz)?0:2,sf=k==='soil'?.31:k==='rock'?.43:k==='landfill'?.77:.85;
   for(let i=0;i<3;i++){
     const a=i===0?p:i===1?q:r,n=surface?.normals?.[i],c=surface?.tones?color(surface.tones[i]):C;
     const idx=(b.count+i)*3,uv=(b.count+i)*2;
     b.p[idx]=a[0];b.p[idx+1]=a[1];b.p[idx+2]=a[2];
     b.n[idx]=n?n[0]:nx;b.n[idx+1]=n?n[1]:ny;b.n[idx+2]=n?n[2]:nz;
     b.c[idx]=c[0];b.c[idx+1]=c[1];b.c[idx+2]=c[2];
     if(at){b.uv[uv]=at[i][0];b.uv[uv+1]=at[i][1];}
     else if(axis===1){b.uv[uv]=a[0]*sf;b.uv[uv+1]=a[2]*sf;}
     else if(axis===0){b.uv[uv]=a[2]*sf;b.uv[uv+1]=a[1]*sf;}
     else{b.uv[uv]=a[0]*sf;b.uv[uv+1]=a[1]*sf;}
   }
  b.count+=3;
 }
 const poly=(k,pts,c)=>{for(let i=1;i<pts.length-1;i++)tri(k,pts[0],pts[i],pts[i+1],c);};
 function box(k,x,y,z,w,h,d,c){const X=x+w,Y=y+h,Z=z+d,a=[x,y,z],b=[X,y,z],e=[x,Y,z],f=[X,Y,z],g=[X,Y,Z],v=[X,y,Z],u=[x,y,Z],s=[x,Y,Z];for(const face of [[a,e,f,b],[u,v,g,s],[a,u,s,e],[b,f,g,v],[e,s,g,f],[a,b,v,u]])poly(k,face,c);}
 function rod(k,a,b,r,c,segments=5,r2=r){const ab=unit(sub(b,a)),n=unit(cross(ab,Math.abs(ab[1])<.8?[0,1,0]:[1,0,0])),v=cross(ab,n);if(!Math.hypot(...ab))return;
  const base=[],cap=[];for(let i=0;i<segments;i++){const off=add(mul(n,Math.cos(TAU*i/segments)),mul(v,Math.sin(TAU*i/segments)));base.push(add(a,mul(off,r)));cap.push(add(b,mul(off,r2)));}for(let i=0;i<segments;i++){let j=(i+1)%segments;poly(k,[base[i],base[j],cap[j],cap[i]],c);}if(segments>3){poly(k,cap,c);poly(k,[...base].reverse(),c);}
 }
 function cord(k,a,b,depth,r,c){let p=a;for(let i=1;i<=9;i++){const u=i/9,q=a.map((v,j)=>mix(v,b[j],u));q[1]-=depth*4*u*(1-u);rod(k,p,q,r,c,3);p=q;}}
 function finishData(){return [...buckets].map(([k,b])=>({k,p:b.p.slice(0,b.count*3),n:b.n.slice(0,b.count*3),c:b.c.slice(0,b.count*3),uv:b.uv.slice(0,b.count*2)}));}
 function finish(name){return meshBatches(THREE,materials,name,finishData());}
 return {tri,poly,box,rod,cord,finish,finishData};
}
function meshBatches(THREE,materials,name,batches){
 const group=new THREE.Group();group.name=name;
 for(const {k,...b} of batches){
  const geo=new THREE.BufferGeometry();
  for(const [attr,key,stride] of [['position','p',3],['normal','n',3],['color','c',3],['uv','uv',2]])geo.setAttribute(attr,new THREE.BufferAttribute(b[key],stride));
  if(b.box)geo.boundingBox=new THREE.Box3(new THREE.Vector3(...b.box[0]),new THREE.Vector3(...b.box[1]));
  if(b.sphere)geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(...b.sphere[0]),b.sphere[1]);else geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,materials[k]);mesh.name=name+' '+k;
  mesh.castShadow=k==='metal'||k==='rock'||k==='detail'||k==='fabric'||k==='scrapmetal'||k==='soil'||k==='landfill';mesh.receiveShadow=true;if(b.id){mesh.userData.chunkId=b.id;mesh.userData.chunkHash=b.hash??null;mesh.userData.source=b.source??null;mesh.userData.kind=k;mesh.name=name+' '+b.id+' '+k;}group.add(mesh);
 }
 return group;
}
function signAtlas(THREE){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const q=canvas.getContext('2d'),names=['SORTING WORKS','BOILER HOUSE','DERRICK','WINCH 04','SLAG WORKS','SIGNAL MILL','DORMITORY','CONTROL','SHREDDER','ACID BATH','GLASS WORKS','ALLOY WORKS','CIRCUIT PRESS','TIDE STATION','WIND WORKS','SOLAR FIELD','WAVE MOTOR','SUPPLY YARD'];
 names.forEach((v,i)=>{const x=(i%2)*256,y=(i>>1)*52;q.fillStyle='#243330';q.fillRect(x,y,256,50);q.fillStyle='#737667';q.fillRect(x+3,y+3,250,2);q.fillRect(x+3,y+45,250,2);q.fillStyle='#ada989';q.font='bold 23px monospace';q.fillText(v,x+10,y+28,204);q.fillStyle='#a9754d';q.font='bold 12px monospace';q.fillText('AB / COASTAL WORKS   '+String(i+1).padStart(2,'0'),x+11,y+41);for(let j=0;j<72;j++){q.fillStyle=j%4?'rgba(22,21,18,.35)':'rgba(143,79,42,.7)';q.fillRect(x+hash(j,i,80)*254,y+hash(j,i,4)*47,1+hash(j,i,18)*9,1);}for(const b of [x+5,x+249])for(const t of [y+6,y+42]){q.fillStyle='#33312c';q.fillRect(b,t,3,3);}});
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=THREE.NearestFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;return tex;}
const SOILS=['#565549','#55554a','#514e43','#474d44','#555143'],BASALT=['#464b47','#3d4445','#565854','#36413f','#52554f','#625e50'],SCRAP=['#7c5b46','#645946','#464f4d','#8d7355','#444e51','#6d7970','#716f60'];
function shard(B,x,y,z,rx,ry,rz,r,col,kind='rock'){
 const ring=[],top=[],foot=[],a=r()*TAU,n=5+Math.floor(r()*3);
 for(let i=0;i<n;i++){const t=a+TAU*i/n,rad=.76+.25*r();ring.push([x+Math.cos(t)*rx*rad,y+ry*(.35+.25*r()),z+Math.sin(t)*rz*rad]);top.push([x+Math.cos(t)*rx*rad*(.50+.18*r()),y+ry*(.83+.17*r()),z+Math.sin(t)*rz*rad*(.46+.2*r())]);foot.push([x+Math.cos(t)*rx*.92,y,z+Math.sin(t)*rz*.92]);}
 for(let i=0;i<n;i++){const j=(i+1)%n;B.poly(kind,[foot[i],ring[i],ring[j],foot[j]],col);B.poly(kind,[ring[i],top[i],top[j],ring[j]],col);}B.poly(kind,top.slice().reverse(),col);
}
function weeds(B,x,y,z,r,strength){
 const stem=choice(r,['#686649','#596047','#5a604a','#777253']);for(let i=0;i<3+strength*6;i++){const a=r()*TAU,sz=(.08+.28*r())*(.7+strength),w=.009+r()*.018,b=[x+(r()-.5)*.14,y,z+(r()-.5)*.14],end=[b[0]+.38*sz*Math.cos(a),y+sz,b[2]+.38*sz*Math.sin(a)];B.tri('detail',[b[0]-w,b[1],b[2]-w*.4],[b[0]+w,b[1],b[2]+w*.4],end,stem);if(i%3===0)B.tri('detail',end,[end[0]+w,end[1]-.09,end[2]],[end[0]+.10*Math.cos(a),end[1]-.015,end[2]+.10*Math.sin(a)],'#6e6649');}
}
function trash(B,x,y,z,r,size=1){
 const t=Math.floor(r()*5),a=r()*TAU,ux=Math.cos(a),uz=Math.sin(a),col=choice(r,SCRAP),w=size;
 const P=(u,v,h)=>[x+(u*ux-v*uz)*w,y+h*w,z+(v*ux+u*uz)*w];
 if(t===0){const from=P(-.28,0,.16),to=P(.35,0,.12);B.rod('metal',from,to,.15*w,col,9);for(let q of [-.22,.24])B.rod('metal',P(q,0,.15),P(q+.027,0,.15),.158*w,'#353c37',9);}
 else if(t===1){const v=[P(-.4,-.21,.03),P(.26,-.21,.055),P(.36,.2,.005),P(-.32,.23,.10)];B.poly('metal',v,col);for(let g=0;g<5;g++){const h=g*.077-.15;B.rod('detail',P(-.32,h,.072),P(.30,h,.047),.012*w,'#5b5e55',3);}}
 else if(t===2){B.rod('metal',P(-.37,0,.12),P(.33,0,.15),.091*w,col,8);B.rod('detail',P(.33,0,.15),P(.342,0,.15),.066*w,'#1b2624',8);B.rod('metal',P(-.37,0,.12),P(-.31,.19,.08),.085*w,col,7);}
 else if(t===3){for(let j=0;j<2;j++){B.rod('metal',P(-.3,j*.24,.021),P(.2,j*.24,.05),.034*w,col,4);B.rod('metal',P(j*.48-.3,0,.06),P(j*.48-.3,.24,.055),.034*w,col,4);}B.rod('metal',P(-.3,0,.05),P(.2,.24,.12),.027*w,'#5a5e55',4);}
 else shard(B,x,y,z,w*.24,w*.32,w*.19,r,col,'detail');
}
// Geometry, detailing, and fixture positions come from the same local frames.
// No re-use of the painter's fractional depth offsets, hidden-face guesses,
// or hardcoded world-space sign positions.
export function architecture(B,c,sim,seed,fixtures,stacks,rotors,level=0){
 if(c.t<0||(c.health??1)<=0||c.site)return; // wrecked is a one-time salvage ledger flag, not the current condition
 const type=c.t,x=c.x*T,z=c.y*T,r=random(c.x+221,c.y+301,c.look?.seed??seed);
 const hood=choice(r,[['#57594c','#737568','#394441','#826047'],['#52605b','#7b8274','#394748','#7e5842'],['#5f5950','#83766a','#424847','#875b3c'],['#576068','#737a79','#3a474a','#745c4c']]);
 const wear=wearStage(c.health??1),damageSeed=(c.look?.seed??seed)>>>0;
 const [steel,light,dark,rust]=hood.map((color,i)=>wear?mixHex(color,i===2?'#292a26':'#655047',wear*(i===2?.09:.12)):color),
 trim=mixHex('#a1987e','#645849',wear*.18),seal='#26312f',glass=mixHex('#405c5d','#292e2a',wear*.17),black='#262b29';
 const scarring=(u,v,j=0)=>hash(Math.round(u*821)+j*37,Math.round(v*593),damageSeed);
 const scar=(u,v,w,A,H,side=1)=>{
   if(!wear||A<.09||H<.18)return;
   for(let j=0;j<Math.min(6,wear*2);j++){
    const x=u+A*(.08+.77*scarring(u,v,j*7)),y=v+H*(.08+.65*scarring(u,v,j*7+1)),width=.025+scarring(u,v,j*7+2)*Math.min(.18,A*.20),length=.11+scarring(u,v,j*7+3)*Math.min(H*.40,.75),z=w+side*.061;
    const col=j%3===0?'#40332c':j%3===1?'#76513b':'#8a6349';
    const pts=[[x,y,z],[x+width,y+.025,z],[x+width*.55,y+length,z],[x+width*.12,y+length*.68,z]].map(P);
    B.poly('detail',pts,col);
   }
 };
 const ways=[[0,1],[1,0],[0,-1],[-1,0]],aisles=ways.filter(([dx,dz])=>{const d=sim.deck(c.x+dx,c.y+dz);return d&&d.t<0&&!d.pile&&!d.site});
 const path=choice(r,aisles.length?aisles:ways),idx=type===14?0:ways.indexOf(path),a=idx*PI/2,cos=Math.round(Math.cos(a)),sin=Math.round(Math.sin(a));
 const P=([u,v,w])=>[x+u*cos+w*sin,v+level,z-u*sin+w*cos];
 let topH=0, anchor=null;
 function face(k,pts,col,cen){let points=pts.map(P);if(cen){const n=cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])),mid=pts.reduce((a,v)=>add(a,mul(v,1/pts.length)),[0,0,0]);if(n.reduce((n,v,i)=>n+v*(mid[i]-cen[i]),0)<0)points.reverse();}B.poly(k,points,col);}
 function solid(k,low,high,palette){
  B.beginSolid?.();const pts=[...low,...high],cen=pts.reduce((a,b)=>add(a,mul(b,1/pts.length)),[0,0,0]),n=low.length,colors=Array.isArray(palette)?palette:[palette];
  face(k,low,colors[0],cen);face(k,high,colors.at(-1),cen);
  for(let i=0;i<n;i++){const j=(i+1)%n;face(k,[low[i],low[j],high[j],high[i]],colors[i%Math.max(1,colors.length-1)],cen);}
  B.endSolid?.(P(cen));topH=Math.max(topH,...pts.map(v=>v[1]));
 }
 function box(u,v,w,A,H,D,col,k='metal'){
  const ring=h=>[[u,h,w],[u+A,h,w],[u+A,h,w+D],[u,h,w+D]];
  solid(k,ring(v),ring(v+H),col);
 }
 function beam(a,b,r,col,k='metal',s=7,rad=r){B.rod(k,P(a),P(b),r,col,s,rad);topH=Math.max(topH,a[1]+r,b[1]+rad);}
 function post(u,v,w,h,r,col=dark){beam([u,v,w],[u,v+h,w],r,col,'metal',4);}
 function cylinder(u,v,w,R,H,col,topR=R,n=14){
  const ring=(y,rad)=>Array.from({length:n},(_,i)=>[u+rad*Math.cos(TAU*i/n),y,w+rad*Math.sin(TAU*i/n)]);
  solid('metal',ring(v,R),ring(v+H,topR),col);
 }
 function panel(u,v,w,A,H,depth=.06,col=steel){box(u,v,w,A,H,depth,col);}
 // Frames have real thickness and step outward. No duplicate coplanar faces.
 function frontWindow(u,v,w,W,H,active=false){
  box(u-.046,v-.042,w-.020,W+.092,H+.084,.078,seal);
  const cracked=wear>=2&&scarring(u,v,9)<.72;
  box(u,v,w+.058,W,H,.026,cracked?'#282f2b':active?'#637364':glass);
  if(cracked){const z=w+.088;B.poly('detail',[[u,v,z],[u+W*.37,v,z],[u+W*.18,v+H*.55,z]].map(P),'#52615b');B.poly('detail',[[u+W*.52,v+H,z],[u+W,v+H,z],[u+W*.79,v+H*.31,z]].map(P),'#4d5a55');for(let j=0;j<2;j++)beam([u+.05+j*W*.37,v+H*.08,z],[u+W*(.45+j*.25),v+H*.88,z],.007,'#94a094','detail',3);}

  for(let k of [-.025,W+.003])box(u+k,v-.027,w+.081,.025,H+.053,.028,trim);
  for(let k of [-.026,H+.003])box(u,v+k,w+.081,W,.025,.028,trim);
 }
 function rearWindow(u,v,w,W,H){
  box(u-.035,v-.035,w-.075,W+.07,H+.07,.080,seal);
  box(u,v,w-.092,W,H,.021,wear>=2&&scarring(u,v,11)<.55?'#343a34':glass);
  for(let k of [-.022,W+.001])box(u+k,v-.021,w-.112,.021,H+.042,.028,trim);
 }
 function sideWindow(u,v,w,W,H,s){
  const lo=s>0?u-.023:u-.058;box(lo,v-.035,w-.035,.081,H+.07,W+.07,seal);
  box(s>0?u+.058:u-.084,v,w,.026,H,W,wear>=2&&scarring(u,w,12)<.55?'#343a34':glass);
  for(let k of [-.022,W+.002])box(s>0?u+.082:u-.106,v-.023,w+k,.025,H+.046,.022,trim);
 }
 function ribs(u,y,w,A,H,D,pitch=.22){
  // Replacement sheet panels end at real horizontal compression strips.
  // Corner stiles overlap from the exterior, not duplicate the wall at its plane.
  for(let k=.16;k<A-.06;k+=pitch){
   const lost=wear>=2&&scarring(u+k,y,16)<(wear===3?.32:.12);
   if(lost){box(u+k-.012,y+.09,w+D-.008,.048,Math.min(H-.18,.31),.048,rust);beam([u+k,y+Math.min(H-.12,.37),w+D+.034],[u+k+.09,y+Math.min(H-.15,.91),w+D+.041],.026,rust,'metal',4);}
   else box(u+k,y+.09,w+D-.008,.037,H-.18,.053,k%(.7)<.15?rust:light);
   box(u+k,y+.09,w-.045,.035,H-.18,.051,steel);}
  for(let k=.16;k<D-.06;k+=pitch){
   box(u-.046,y+.09,w+k,.051,H-.18,.036,steel);
   box(u+A-.008,y+.09,w+k,.052,H-.18,.036,light);}
  for(const v of [y+.07,y+H-.135]){
   box(u-.042,v,w-.042,A+.084,.07,.067,dark);box(u-.042,v,w+D-.025,A+.084,.07,.067,dark);
   box(u-.043,v,w+.023,.068,.07,D-.046,dark);box(u+A-.025,v,w+.023,.068,.07,D-.046,dark);
  }
  for(const U of [u-.042,u+A-.038])for(const W of [w-.042,w+D-.038])box(U,y+.01,W,.08,H-.02,.08,light);
  scar(u+.06,y+.12,w+D,A-.14,H-.24,1);scar(u+.06,y+.12,w,A-.14,H-.24,-1);

 }
 // Deliberately an assembly of replacement sheets, not another global rust
 // filter. Side walls only: the upper bound stops below window frames; the
 // lower edge and ends clear factory foundation and corner stiles. All choices
 // are coordinate/seed hashes, preserving the existing layout RNG.
 function repairCladding(u,y,w,A,H,D){
  if(H<1.65)return;
  const span=D-.36,h=H-.96;
  for(const side of [-1,1]){
   const wall=side<0?u:u+A,first=w+.18,last=w+D-.18;
   const hsh=j=>scarring(u+side*.37,y+w,j+136);
   const seams=[first,first+span*(.27+.13*hsh(1)),first+span*(.60+.12*hsh(2)),last];
   // The plate faces sit just outside the surviving side ribs (.044–.046m);
   // no new silhouette-scale protrusions or coplanar lap faces.
   const zdepth=.048,plane=(z,v,d)=>[wall+side*d,y+v,z];
   const tones=[mixHex(steel,'#676254',.35+.24*hsh(3)),mixHex(light,'#756451',.35+.30*hsh(4)),mixHex(steel,'#555248',.37+.16*hsh(5))];
   for(let i=0;i<3;i++){
    const a=seams[i]-(i?.026:0),b=seams[i+1],height=h-.11*hsh(10+i),bottom=.18+.025*hsh(14+i),top=bottom+height,
      n=.012+.012*hsh(18+i),d=zdepth+(i%2)*.002;
    const outline=[[a,bottom+n],[a+n,bottom],[b-.012,bottom],[b,bottom+.012],[b,top-.021],[b-.021,top],[a+.017,top-.017],[a,top-.034]];
    // A convex folded/clipped corner outline extruded across its thickness.
    const inner=outline.map(([z,v])=>plane(z,v,.001)),outer=outline.map(([z,v])=>plane(z,v,d));
    // Last face is the outward steel, shaded by original weathered metal
    // material. Each adjacent sheet has a small lap, staggered in depth.
    solid('metal',inner,outer,[mixHex(tones[i],dark,.35),tones[i]]);
    // A reclaimed wall contains different stock: one narrow rolled-steel
    // corrugation, one coarse folded industrial sheet, and one plain plate.
    // Shallow horizontal folded ridges break the monotonous stock ribs.
    const pattern=(i+Math.floor(hsh(6)*3))%3;
    if(pattern!==0){
     const step=pattern===1?.16:.28,shade=mixHex(tones[i],dark,.28),edge=mixHex(tones[i],light,.18);
     for(let v=bottom+.12;v<top-.105;v+=step){
      const z0=a+.026,z1=b-.029,drop=(hsh(61+i)-.5)*.037;
      const profile=[[v-.026,d],[v-.012,d+.009],[v+.018,d+.009],[v+.032,d]];
      const outer=profile.map(([vv,dd])=>plane(z0,vv,dd));
      const end=profile.map(([vv,dd])=>plane(z1,vv+drop,dd));
      solid('metal',outer,end,[shade,tones[i],edge,shade]);
     }
    }
    // Actual folded top flashing caps the patch and makes its irregular
    // edge readable at play scale without a bright decorative stripe.
    const flash=[[a+.022,top-.032],[a+.022,top-.007],[b-.023,top-.007],[b-.023,top-.032]];
    solid('metal',flash.map(([z,v])=>plane(z,v,d-.002)),flash.map(([z,v])=>plane(z,v,d+.006)),[mixHex(tones[i],dark,.44),mixHex(tones[i],light,.22)]);
    if(i){
     const lip=a+.008,lo=bottom+.035,hi=top-.065;
     // Raised lap seam, dark edge where the sheet bridges a previous panel.
     box(side<0?wall-d-.004:wall+d, y+lo,lip,.004,hi-lo,.014,mixHex(tones[i],dark,.56));
    }
    // Four fastening tabs and short localized drips, anchored immediately
    // below each fixing, never detached noise across an entire façade.
    for(const zz of [a+.044,b-.049])for(const v of [bottom+.065,top-.075]){
     const push=d+.004,rr=.023+.003*hsh(30+i);
     beam(plane(zz,v,d),plane(zz,v,push),rr,mixHex(trim,dark,.48),'metal',6);
     if(v>bottom+.2){
      const length=.09+.19*hsh(37+i),width=.018+.012*hsh(40+i),q=push-.001;
      B.poly('detail',[plane(zz-width*.5,v-.02,q),plane(zz+width*.5,v-.02,q),plane(zz+width*.1,v-length,q),plane(zz-width*.18,v-length*.61,q)],mixHex(rust,dark,.24+.21*hsh(44+i)));
     }
    }
   }
  }
 }
 function hatch(u,v,w,A,H){
  box(u-.08,v-.025,w-.01,A+.16,H+.112,.11,dark);
  box(u,v,w+.102,A,H,.035,'#525852');
  for(let k=.13;k<H-.08;k+=.175){
   if(wear>=2&&scarring(u+k,v,42)<wear*.12){beam([u+.025,v+k,w+.149],[u+A*.55,v+k-.075,w+.178],.023,rust,'metal',4);beam([u+A*.55,v+k-.075,w+.178],[u+A-.035,v+k,w+.151],.022,dark,'metal',4);}
   else box(u+.025,v+k,w+.129,A-.05,.048,.051,dark);
  }

  for(const j of [u-.058,u+A+.02])box(j,v,w+.065,.06,H+.04,.11,trim);
  box(u-.060,v+H+.025,w+.052,A+.12,.085,.147,edgeTone());
 }
 function edgeTone(){return choice(r,[dark,steel,light]);}
 function louver(u,v,w,A,H){
  box(u-.014,v-.014,w-.006,A+.028,H+.028,.075,dark);
  box(u+.030,v+.04,w+.071,A-.060,H-.08,.027,black);
  for(let k=.09;k<H-.032;k+=.095)box(u+.02,v+k,w+.095,A-.04,.031,.068,light);
 }
 function gable(u,y,w,A,D,R){
  // Gable end AND ridge/corrugated roof actually join. The roof section is
  // two closed extrusions with parallel inner/outer planes.
  const f=[[u,y,w],[u+A,y,w],[u+A/2,y+R,w]],b=f.map(p=>add(p,[0,0,D]));
  solid('metal',f,b,[steel,light,steel]);
  const over=.10,lo=u-over,hi=u+A+over,mid=u+A/2;
  for(const [L,M,Y0,Y1] of [[lo,mid,y-.025,y+R],[mid,hi,y+R,y-.025]]){
   const zz=w-over,th=.071,span=D+2*over;
   const a=[[L,Y0,zz],[M,Y1,zz],[M,Y1+th,zz],[L,Y0+th,zz]];
   solid('metal',a,a.map(p=>add(p,[0,0,span])),[rust,steel,light]);
   for(let s=.05;s<span-.04;s+=.23)beam([L,Y0+th+.009,zz+s],[M,Y1+th+.009,zz+s],.028,choice(r,[steel,rust,'#8b8171']),'metal',4);
  }
  box(mid-.032,y+R+.072,w-over,.064,.048,D+.20,light);
  for(const side of [lo,hi])beam([side,y-.02,w-over],[side,y-.02,w+D+over],.047,dark);
 }
 function attic(u,y,w,A,D){
  box(u-.05,y,w-.05,A+.10,.105,D+.10,[dark,rust,steel]);for(let i=.12;i<A-.10;i+=.31)beam([u+i,y+.115,w],[u+i,y+.115,w+D],.021,light,'metal',4);
 }
 function porch(u,y,w,A,D){
  // Each awning has a solid back wall support and two diagonal struts.
  box(u,y,w,A,.085,D,[dark,steel,light]);for(const i of [u+.10,u+A-.10])beam([i,y-.30,w],[i,y-.035,w+D-.08],.041,light,'metal',4);
 }
 function rail(u,v,w,A,D){
  for(const [a,b] of [[[u,w],[u+A,w]],[[u+A,w],[u+A,w+D]],[[u+A,w+D],[u,w+D]],[[u,w+D],[u,w]]]){
   const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/.58));
   for(let j=0;j<=n;j++)post(mix(a[0],b[0],j/n),v,mix(a[1],b[1],j/n),.46,.024,dark);
   for(const h of [.22,.46])beam([a[0],v+h,a[1]],[b[0],v+h,b[1]],.022,trim);
  }
 }
 function ladder(u,y,w,H){
  for(const x of [u,u+.34])beam([x,y,w],[x,y+H,w],.026,trim);
  for(let i=.15;i<H-.08;i+=.225){beam([u,y+i,w],[u+.34,y+i,w],.024,steel);if(i%.9<.24)for(const x of [u,u+.34])beam([x,y+i,w-.09],[x,y+i,w],.023,steel);}
 }
 function pipe(points,R,col=rust){
  for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],v=unit(sub(b,a));beam(a,b,R,col,'metal',12);
   if(i<points.length-1){const d=unit(sub(points[i+1],b)),corner=add(b,mul(d,R*.42));beam(add(b,mul(v,-R*.42)),corner,R,col,'metal',12);}}
  for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],d=unit(sub(b,a)),m=add(a,mul(sub(b,a),.54));beam(add(m,mul(d,-.033)),add(m,mul(d,.033)),R*1.19,steel,'metal',12);}
 }
 function stack(u,v,w,R,H){
  cylinder(u,v,w,R*1.16,.20,[dark,rust,steel],R);
  cylinder(u,v+.20,w,R,H-.46,[rust,steel,dark],R*.82);
  for(let h=.55;h<H-.30;h+=.66){const z=R*(1-.18*h/H);cylinder(u,v+h,w,z+.035,.065,[dark,steel,rust]);}
  cylinder(u,v+H-.22,w,R*.91,.22,[steel,rust,dark],R*.98);
  cylinder(u,v+H+.012,w,R*.69,.020,'#242b29'); // deep charcoal soot at the outlet
  stacks.push(P([u,v+H+.10,w]));
 }
 function tank(u,v,w,R,H,cap=true){
  cylinder(u,v,w,R*.87,.16,[dark,steel]);cylinder(u,v+.16,w,R,H-.26,[steel,light,dark],R);
  if(cap)cylinder(u,v+H-.10,w,R,.20,[steel,light],R*.66);else cylinder(u,v+H,w,R+.02,.095,[rust,steel,dark]);
  for(let t=.32;t<H-.06;t+=.62)cylinder(u,v+t,w,R+.023,.059,[rust,steel,light]);
  if(cap)cylinder(u,v+H+.10,w,R*.28,.095,[rust,steel,light]);
 }
 function sign(u,v,w,W=.96,H=.20){
  box(u-.045,v-.030,w-.007,W+.09,H+.06,.078,[dark,rust,steel]);const S=w+.075;
  const aa=P([u,v,S]),bb=P([u+W,v,S]),cc=P([u+W,v+H,S]),dd=P([u,v+H,S]),i=type%18,u0=((i%2)*256+.9)/512,u1=((i%2)*256+255)/512,v0=1-((i>>1)*52+49)/512,v1=1-((i>>1)*52+.5)/512;
  B.tri('sign',aa,bb,cc,'#ffffff',[[u0,v0],[u1,v0],[u1,v1]]);B.tri('sign',aa,cc,dd,'#ffffff',[[u0,v0],[u1,v1],[u0,v1]]);
 }
 function lamp(u,v,w){
  if(type!==0&&!sim.buildingFixtureOn?.(c))return;
  box(u-.11,v-.075,w-.041,.22,.15,.096,[dark,steel,light]);beam([u,v,w+.047],[u,v,w+.29],.036,dark);box(u-.152,v-.069,w+.16,.304,.088,.245,[steel,light,dark]);
  const lit=(c.health??1)>.18&&(!sim.operational||sim.operational(c));box(u-.117,v-.099,w+.195,.234,.035,.167,lit?'#e5c493':'#847e65',lit?'bulb':'metal');for(let j of [-1,0,1])beam([u+j*.078,v-.102,w+.173],[u+j*.078,v-.102,w+.370],.009,steel);
  fixtures.push({c,pos:P([u,v-.125,w+.30]),aim:P([u,Math.max(.10,v-1.17),w+.12]),color:0xffc594});
 }
 function insulator(u,y,w){
  box(u-.1,y,w-.10,.2,.09,.20,[dark,steel]);post(u,y+.09,w,.43,.036,steel);
  for(let j=0;j<3;j++)cylinder(u,y+.19+j*.10,w,.092,.035,[steel,'#a39571']);
  anchor=P([u,y+.49,w]);topH=Math.max(topH,y+.52);
 }
 // Foundation is deliberately low and wholly within the logical tile. Different
 // silhouettes cannot accidentally overrun the robot's adjacent driving lane.
 const W=2.74+r()*.18,D=2.64+r()*.24,u=-W/2,w=-D/2,base=.19;
 box(-1.70,-.028,-1.70,3.40,.177,3.40,['#454a45','#53504a','#626259'],'metal');
 box(-1.61,.132,-1.61,3.22,.06,3.22,[dark,steel,light]);
 for(const X of [-1.50,1.50])for(const Z of [-1.50,1.50])cylinder(X,.194,Z,.048,.032,trim,undefined,6);
 if(type===0||type===5||type===6||type===7||type===8||type===10||type===12||type===13){
  const H=(type===0?2.52:type===7?3.9:type===13?3.18:type===6?2.95:2.18)+r()*.55;
  const A=type===0?W*.86:W,Bd=type===0?D*.64:D*.87,U=type===0?u+.06:u,V=type===0?w+.30:w+.03,F=V+Bd;
  box(U,base,V,A,H,Bd,[steel,dark,steel]);ribs(U,base+.06,V,A,H-.08,Bd,type===6?.32:.22);
  if(type===0||type===7||type===13)repairCladding(U,base,V,A,H,Bd);
  const door=type===6?.69:1.00;hatch(U+.19,base+.04,F,door,Math.min(H*.63,1.50));louver(U+A-.65,base+.20,F,.47,.68);
  porch(U+.14,base+Math.min(H*.63,1.50)+.16,F-.019,door+.23,.35);
  if(type!==8){let yy=base+H-.61;const n=Math.max(2,Math.round(A/.73));for(let i=0;i<n;i++)frontWindow(U+.12+i*(A-.20)/n,yy,F,(A-.20)/n-.14,.39);}
  for(const zz of [V+.26,V+Bd-.74])for(const side of [-1,1])sideWindow(side<0?U:U+A,base+H-.66,zz,.52,.38,side);
  if(type!==8)for(let j=.26;j<A-.35;j+=.78)rearWindow(U+j,base+H-.60,V,.52,.39);
  if(type===0||type===7||type===13){
   const TW=(type===7?1.60:1.38)+r()*.22,TD=1.59+r()*.21,tx=U+A-TW-.08,tz=V+.08+r()*.08,H2=(type===7?2.5:1.76)+r()*.58,y=base+H;
   attic(U,y,V,A,Bd);box(tx,y+.10,tz,TW,H2,TD,[light,dark,steel]);ribs(tx,y+.15,tz,TW,H2-.05,TD,.24);repairCladding(tx,y+.10,tz,TW,H2,TD);
   for(const j of [tx+.15,tx+TW-.62])frontWindow(j,y+H2-.56,tz+TD,.48,.36);
   sideWindow(tx+TW,y+H2-.56,tz+.36,.66,.36,1);
   attic(tx,y+H2+.10,tz,TW,TD);rail(U+.08,y+.11,V+.08,Math.min(.68,tx-U-.08),Bd-.16);
   ladder(tx+TW-.50,base+H+.16,tz+TD+.105,H2-.04);insulator(tx+TW*.40,y+H2+.205,tz+TD*.55);
   if(type===0){box(U-.027,base+.06,F+.055,.14,.92,.16,rust);
    pipe([[U+.04,base+.98,F+.13],[U+.04,base+H-.72,F+.13],[U+.27,base+H-.72,F+.13],[U+.27,base+H-.72,F-.11]],.075);
    // External material elevator duct climbs the actual tier and feeds into
    // the sorting loft, with dark seam bands supporting the heavy steel casing.
    const X=tx-.18,Z=tz+.35,Y=y+.105;
    box(X,Y,Z,.32,H2*.77,.37,[dark,rust,steel]);for(let h=.26;h<H2*.72;h+=.43)box(X-.015,Y+h,Z-.015,.35,.065,.40,[dark,steel]);
    box(X,Y+H2*.77-.10,Z,.62,.24,.37,[steel,rust,light]);
   }
  }else if(type===8){attic(U,base+H,V,A,Bd);
    const a=U+.38,b=V+.32,AA=A-.76,BB=Bd-.64,hh=base+H+.105;
    const ring=(q,y)=>[[a+(1-q)*AA/2,y,b+(1-q)*BB/2],[a+AA-(1-q)*AA/2,y,b+(1-q)*BB/2],[a+AA-(1-q)*AA/2,y,b+BB-(1-q)*BB/2],[a+(1-q)*AA/2,y,b+BB-(1-q)*BB/2]];
    solid('metal',ring(.40,hh),ring(1,hh+.64),[dark,rust,steel]);
  }else{const ridge=type===6?.56:.40+r()*.34;gable(U,base+H,V,A,Bd,ridge);
   const Y=base+H+ridge+.12;
   if(type===5){insulator(U+A*.50,Y,V+Bd*.52);beam([U+A*.50,Y+.49,V+Bd*.52],[U+A*.50,Y+1.02,V+Bd*.52],.027,steel);
    beam([U+A*.50-.55,Y+.91,V+Bd*.52],[U+A*.50+.55,Y+.91,V+Bd*.52],.021,trim);
    for(const h of [.67,.90])beam([U+A*.50,Y+h,V+Bd*.52-.31],[U+A*.50,Y+h,V+Bd*.52+.31],.017,steel);
   }else if(type===12){insulator(U+A*.50,Y,V+Bd*.52);}
   // Glass separator: a raised, bolted roof intake array follows the real
   // left roof pitch rather than hovering above its corrugations.
   if(type===10){for(let j=0;j<2;j++){const U0=U+.27,U1=U+A*.47,W0=V+.30+j*(Bd*.43),W1=W0+.54;
    const rY=q=>base+H+ridge*(q-U)/(A*.5)+.085;
    const pts=[[U0,rY(U0),W0],[U1,rY(U1),W0],[U1,rY(U1),W1],[U0,rY(U0),W1]];
    solid('metal',pts,pts.map(p=>add(p,[0,.082,0])),[dark,glass,'#4d6665']);
    for(let j=0;j<=4;j++){const U2=mix(U0,U1,j/4);beam([U2,rY(U2)+.083,W0],[U2,rY(U2)+.083,W1],.017,trim);}
   }}
   if(type===6){for(const f of [.11,.42,.73])rearWindow(U+A*f,base+1.02,V,.42,.48);for(const side of [-1,1])sideWindow(side<0?U:U+A,base+1.03,V+Bd*.42,.45,.47,side);}
   if(type===12){const p=U+A*.67,zz=V+Bd+.006;box(p-.12,base+.08,zz,.28,.75,.22,[steel,dark,light]);pipe([[p,base+.83,zz+.10],[p,base+1.23,zz+.10],[p,base+1.23,zz-.14]],.057,steel);}

  }
  sign(U+A-.93,base+Math.min(H*.46,1.22),F,.75,.185);lamp(U+.62,base+Math.min(H*.63,1.50)+.10,F);ladder(U+A-.44,base+.18,V-.105,H-.30);
 }else if(type===1||type===4||type===11||type===9||type===17){
  // Process modules use same pressure equipment families: genuinely round
  // stepped cases, circumferential bands, raised valves and connected pipes.
  const R=.46+r()*.09,H=(type===9?1.19:type===17?1.75:2.40)+r()*.51,U=-.84,V=-.69;
  box(-1.42,base,-1.31,1.40,type===17?1.07:1.67,1.72,[dark,steel,light]);ribs(-1.42,base+.05,-1.31,1.40,type===17?.98:1.58,1.72,.24);
  attic(-1.42,base+(type===17?1.07:1.67),-1.31,1.40,1.72);
  hatch(-1.20,base+.05,.41,.76,type===17?.77:1.28);sign(-1.26,base+(type===17?.83:1.40),.41,.80,.15);lamp(-.90,base+(type===17?1.00:1.59),.41);
  tank(.74,base,-.56,R,H,type!==9);tank(.80,base,.75,type===9?.47:.38,type===9?1.0:1.37);
  pipe([[.74,base+H+.16,-.56],[.74,base+H+.32,-.56],[.74,base+H+.32,.75],[.74,base+1.31,.75]],.083,steel);
  const Y=base+.68;pipe([[.74,Y,-.56+R],[.74,Y,.17],[-.20,Y,.17],[-.20,Y,.37]],.095,rust);
  if(type===1||type===4||type===11){const bot=base+1.775,hh=(type===4?2.45:type===11?3.88:3.38)+r()*.90;stack(-.83,bot,-.72,(type===4?.46:.34)+r()*.08,hh);
   if(type===11){stack(-.52,bot,.04,.23,2.50+r()*.44);}
   if(type===4){pipe([[-1.12,base+.48,.45],[-1.12,base+.95,.45],[-.77,base+1.32,.45],[-.77,base+1.32,.21]],.127,rust);}
   ladder(-1.23,base+.08,-1.42,1.62);insulator(-.44,bot,-.08);}
  else if(type===17){insulator(-.91,base+1.19,-.43);}
  else {box(-.44,base+.04,.55,.27,.54,.28,steel);pipe([[-.30,base+.58,.69],[-.30,base+.93,.69],[.80,base+.93,.69]],.062);}
 }else if(type===2||type===3){
  // Salvage derrick / winch dock: true triangulated load paths.
  const H=(type===2?4.65:2.38)+r()*.54,xx=-.92,zz=-.73,R=.46;
  box(-1.36,base,-1.24,1.24,.28,1.23,[steel,dark,light]);
  for(const sx of [-1,1])for(const sz of [-1,1])post(xx+sx*R,base+.28,zz+sz*R,H,.064,rust);
  for(let v=base+.31;v<base+H+.12;v+=.52)for(const side of [0,1,2,3]){
   const a=ways[side],b=ways[(side+1)%4],A=[xx+(a[0]+b[0])*R,v,zz+(a[1]+b[1])*R],C=[xx+(a[0]-b[0])*R,v,zz+(a[1]-b[1])*R],next=Math.min(base+H+.28,v+.52);
   beam(A,C,.035,steel,'metal',4);beam(A,[C[0],next,C[2]],.035,light,'metal',4);
  }
  const Y=base+.28+H,L=1.40,back=xx-R,front=L;
  box(xx-.49,Y,zz-.49,.98,.18,.98,[dark,trim,steel]);box(xx-.35,Y+.18,zz-.28,.75,.32,.56,[steel,rust,light]);
  for(const sg of [-1,1]){let w=zz+sg*.24;beam([back,Y+.48,w],[front,Y+.11,w],.05,light,'metal',4);beam([back,Y+.18,w],[front,Y+.11,w],.045,rust,'metal',4);
   for(let i=0;i<5;i++){let f=i/5,g=(i+1)/5;beam([mix(back,front,f),mix(Y+.45,Y+.11,f),w],[mix(back,front,g),mix(Y+.18,Y+.11,g),w],.036,steel,'metal',4);}}
  beam([front,Y+.11,zz-.25],[front,Y+.11,zz+.25],.041,steel,'metal',5);
  beam([front,Y+.11,zz],[front,base+.95,zz],.014,dark,'detail',5);
  beam([front,base+.95,zz],[front-.11,base+.78,zz],.039,trim);beam([front-.11,base+.78,zz],[front-.27,base+.86,zz],.039,trim);
  box(-.36,base,.17,1.31,.94,1.16,[steel,dark,light]);gable(-.36,base+.94,.17,1.31,1.16,.25);hatch(-.19,base+.03,1.33,.62,.68);sign(-.24,base+.8,1.33,.80,.14);lamp(.72,base+.84,1.33);
  insulator(xx,Y+.50,zz); // attached to the mechanical tower cap
 }else if(type===14){
  const H=4.2+r()*.58;
  box(-.62,base,-.68,1.24,.60,1.36,[light,steel,dark]);ribs(-.62,base+.03,-.68,1.24,.55,1.36);
  cylinder(0,base+.60,0,.28,H,[light,steel,dark],.12,12);box(-.38,base+.55+H,-.24,.77,.29,.48,[steel,light,dark]);
  beam([.30,base+.70+H,0],[.56,base+.70+H,0],.115,dark,'metal',12);rotors.push(P([.56,base+.70+H,0]));
  sign(-.51,base+.34,.68,.87,.16);
 }else if(type===15){
  const panelW=.55+r()*.115,panelD=.47+r()*.095,spreadX=.68+r()*.10,spreadZ=.67+r()*.09,tilt=.22+r()*.19,y=.80+r()*.27;
  for(const [i,j] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const U=i*spreadX,V=j*spreadZ;
   const height=z=>y-tilt*(z-(V-panelD))/(panelD*2);
   for(const off of [-panelW*.72,panelW*.72])for(const side of [-1,1]){const pz=V+side*panelD*.68;post(U+off,base,pz,height(pz)-base,.037,side<0?steel:rust);}
   const L=[[U-panelW,height(V-panelD),V-panelD],[U+panelW,height(V-panelD),V-panelD],[U+panelW,height(V+panelD),V+panelD],[U-panelW,height(V+panelD),V+panelD]];
   solid('metal',L,L.map(p=>add(p,[0,.06,0])),[dark,'#4b6978',steel]);
   for(let k=0;k<=4;k++){const q=U-panelW+2*panelW*k/4;beam([q,height(V-panelD)+.062,V-panelD],[q,height(V+panelD)+.062,V+panelD],.013,trim,'detail',4);}
   for(let k=0;k<=4;k++){const q=V-panelD+2*panelD*k/4;beam([U-panelW,height(q)+.062,q],[U+panelW,height(q)+.062,q],.012,trim,'detail',4);}
  }
 }else if(type===16){
  const deckH=.35+r()*.12,H1=.73+r()*.29,H2=.55+r()*.30,R1=.34+r()*.12,R2=.31+r()*.10,U=base+deckH,top=Math.max(U+H1,U+H2+.195)+.19;
  box(-1.27,base,-1.1,2.54,deckH,2.20,[dark,steel,light]);rail(-1.23,U,-1.06,2.46,2.12);
  cylinder(-.63,U,-.27,R1,H1,[steel,rust,light]);tank(.65,U,-.31,R2,H2);
  pipe([[-.63,U+H1,-.27],[-.63,top,-.27],[.65,top,-.31],[.65,U+H2+.195,-.31]],.084);
  const H3=.44+r()*.21;box(-.36,U,.22,.72,H3,.66,[steel,dark,light]);sign(-.31,U+.16,.88,.62,.17);lamp(.32,U+H3-.05,.88);
  for(const u of [-.88,.88]){pipe([[u,U-.08,.96],[u,U-.08,1.31],[u,base-.20,1.31]],.103,rust);beam([u,base-.20,1.31],[u,base-.34,1.31],.132,steel,'metal',9);}
 }
 return {x,z,h:topH+level,c,anchor};
}
function smallMachines(THREE,mats,cache,kind,seed=0){
 const B=makeBatches(THREE,mats,cache),baseSeed=kind==='bot'?seed%43200:seed,r=random(baseSeed,73,91);let arm=null;
 if(kind==='bot'){
  const damage=Math.floor(seed/43200),wear=Math.min(4,damage),stripped=damage===5;seed=baseSeed;
  // Worn autonomous recovery crawler: the bumper bridges a protected dual-track
  // suspension, a compact power pack supports an offset sensor gimbal, and the
  // front manipulator reels the salvage in. Seeded salvage-fleet paint on actual
  // panel faces; exposed metal where it gets hit. Forward is -Z.
  function bevel(k,x0,x1,y0,y1,z0,z1,inset,colors){
    const ring=(y,r)=>[[x0+r,y,z0],[x1-r,y,z0],[x1,y,z0+r],[x1,y,z1-r],[x1-r,y,z1],[x0+r,y,z1],[x0,y,z1-r],[x0,y,z0+r]];
    const a=ring(y0,inset),v=ring(y1-inset*.52,inset),b=ring(y1,inset*1.52);
    for(let i=0;i<8;i++){const j=(i+1)%8;B.poly(k,[a[i],v[i],v[j],a[j]],colors[i%2]);B.poly(k,[v[i],b[i],b[j],v[j]],colors[2]);}
    B.poly(k,b.slice().reverse(),colors[2]);B.poly(k,a,colors[0]);
  }
  const hull=seed%6,tone=Math.floor(seed/6)%6,eye=Math.floor(seed/36)%3,leg=Math.floor(seed/108)%2,ear=Math.floor(seed/216)%2,unitId=Math.floor(seed/432)%100;
  const [paint,edge,pale]=[
    ['#b08a53','#65553e','#c5ac6e'],['#77827a','#4b5952','#9fa696'],['#996451','#5b473d','#b98e72'],
    ['#667c7c','#43595b','#8e9e96'],['#858052','#595841','#b1a777'],['#836d58','#594c41','#a4957e']
  ][tone].map((c,i)=>wear?mixHex(c,i===1?'#362e29':'#72503b',wear*(i===1?.135:.19)):c),dark='#313e3a',iron=mixHex('#505a53','#48372e',wear*.16),steel=mixHex('#788079','#4c3b31',wear*.15),rust='#78563d';
  const lensTone=wear>=3?'#263a39':['#62bfb1','#a8c5ac','#8ebcca'][eye],failedSide=ear?1:-1;
  for(const sg of [-1,1]){
   const xx=sg*.355;
   bevel('metal',xx-.114,xx+.114,.087,.302,-.420,.420,.064,[dark,'#292f2d',iron]);
   // Actual track belt loop: two sprockets/idlers, three weight-bearing wheels
   // and shoe links that wrap down the ends, not just rectangular strips.
   for(const [z,rad] of [[-.293,.118],[-.112,.088],[.105,.088],[.293,.118]]){
    B.rod('metal',[xx-.125,.174,z],[xx+.125,.174,z],rad,'#252f2e',12);
    B.rod('metal',[xx+sg*.123,.174,z],[xx+sg*.138,.174,z],rad*.72,iron,9);
    B.rod('detail',[xx+sg*.139,.174,z],[xx+sg*.142,.174,z],rad*.27,steel,6);
   }
   for(let k=0;k<10;k++)for(const y of [.295,.040]){
     const z=-.272+.060*k;
     if(wear>=3&&sg===failedSide&&(k===2||k===6||(wear===4&&k===5)))continue;
     B.box('detail',xx-.129,y,z-.026,.258,.036,.052,wear&&k%3===0?'#685041':'#424844');
     for(const u of [-.085,.085])B.box('detail',xx+u-.014,y+.035,z-.018,.028,.012,.036,'#697065');
   }
   for(const zz of [-.294,.294])for(let j=0;j<7;j++){const a=-PI/2+PI*j/6,m=zz>0?1:-1;const cy=.172+Math.sin(a)*.127,cz=zz+Math.cos(a)*.129*m;
    const V=(u,v)=>[xx+u,cy+Math.cos(a)*v,cz-Math.sin(a)*v*m];
    B.poly('detail',[V(-.128,-.024),V(.128,-.024),V(.128,.024),V(-.128,.024)],'#525a54');
    for(const u of [-.098,.098])B.rod('detail',V(u,-.024),V(u,.024),.008,steel,4);
   }
   // Outer suspension link and fender with exposed hinge bushings.
   const f=xx+sg*.112;B.rod('metal',[f,.23,-.23],[f,.14,.10],.019,edge,6);
   B.rod('metal',[f,.25,.26],[f,.14,.10],.021,edge,6);
   if(wear>=2&&sg===failedSide){bevel('metal',xx-.109,xx+.109,.329,.365,-.32,-.055,.035,[edge,edge,paint]);B.rod('metal',[xx-sg*.11,.335,-.05],[xx+sg*.09,.257,.19],.025,rust,5);B.rod('metal',[xx-sg*.08,.332,.25],[xx+sg*.09,.273,.31],.024,edge,5);}
   else {bevel('metal',xx-.109,xx+.109,.329,.365,-.32,.32,.035,[edge,edge,paint]);for(let i=0;i<4;i++)B.rod('detail',[xx-.106,.367,-.24+i*.16],[xx-.106,.375,-.24+i*.16],.013,steel,6);}

  }
  bevel('metal',-.287,.287,.19,.438,-.335,.335,.067,[dark,edge,paint]);
  bevel('metal',-.239,.239,.408,.580,-.243,.235,.055,[edge,paint,pale]);
  if(wear){for(let j=0;j<wear*4;j++){const rr=hash(j,seed,821),xx=(rr-.5)*.37,zz=(hash(j,seed,822)-.5)*.32,sz=.014+hash(j,seed,823)*.052;B.poly('detail',[[xx,.582,zz],[xx+sz,.582,zz-.012],[xx+sz*.7,.582,zz+sz*.7]],j%2?'#795642':'#4e4136');}}
  if(wear>=2){const sg=failedSide;B.box('detail',sg>0?.238:-.270,.437,-.11,.031,.109,.17,'#292d29');for(let i=0;i<4;i++){const zz=-.095+i*.04;B.rod('detail',[sg*.266,.45,zz],[sg*.270,.53,zz],.009,i%2?'#935a35':'#726852',4);}if(wear>=3)B.rod('metal',[sg*.269,.455,.07],[sg*.315,.406,.19],.017,'#8e5d3d',6);}

  // Offset round transmission access and raised battery lid, bolts and seams.
  B.box('metal',-.174,.578,-.145,.341,.018,.285,'#8b7250');
  B.box('detail',-.148,.597,-.12,.295,.011,.018,dark);
  for(const z of [-.103,.102])for(const x of [-.169,.169])B.rod('detail',[x,.595,z],[x,.612,z],.009,steel,6);
  for(let k=0;k<6;k++)B.box('detail',-.10,.593,.035+k*.017,.199,.004,.011,'#303a36');
  for(const sg of [-1,1]){
   const x=sg*.244;B.rod('metal',[x,.477,-.153],[x,.477,.103],.035,rust,8);B.rod('metal',[x,.477,.104],[x*.82,.477,.193],.035,edge,7);
   for(const z of [-.19,.19])B.rod('detail',[x,.471,z],[x+sg*.006,.471,z],.013,steel,6);
   const A=(h,z)=>[sg*.246,h,z];B.poly('metal',[A(.426,-.222),A(.426,-.123),A(.511,-.123),A(.511,-.222)],'#303a35');
   for(let i=0;i<3;i++)B.rod('detail',A(.446+i*.023,-.208),A(.446+i*.023,-.138),.008,steel,3);
  }
  // Sensor gimbal. Rounded corners, a contrasting gasket and shrouded
  // stereo lenses, flanked by subtly illuminated worklight lenses.
  B.rod('metal',[.045,.536,-.091],[.045,.672,-.091],.101,dark,12);
  B.rod('metal',[.045,.58,-.091],[.045,.603,-.091],.115,steel,12);
  bevel('metal',-.178,.235,.656,.873,-.252,.142,.071,[edge,paint,pale]);
  B.box('metal',-.150,.685,-.275,.35,.14,.023,'#353d37');
  B.rod('detail',[-.060,.748,-.274],[-.060,.748,-.296],.043,steel,12);
  B.rod('detail',[.128,.748,-.274],[.128,.748,-.296],.053,steel,12);
  B.rod('optic',[-.060,.748,-.296],[-.060,.748,-.301],.029,lensTone,12);
  B.rod('detail',[.128,.748,-.296],[.128,.748,-.301],.038,'#162c2e',12);
  B.rod(wear>=2?'detail':'optic',[.128,.748,-.301],[.128,.748,-.304],.016,wear>=2?'#352f2a':'#61a7a4',9);
  for(const x of [-.130,.191])B.rod(wear>=3?'detail':'optic',[x,.694,-.275],[x,.694,-.279],.013,wear>=3?'#4a4234':'#c9d1b3',7);
  B.box('metal',-.119,.866,-.238,.294,.018,.23,'#756348');B.rod('detail',[-.142,.807,.138],[.197,.807,.138],.008,dark,4);
  B.box('metal',-.143,.698,.137,.317,.094,.016,'#444d43');
  for(let k=0;k<4;k++)B.box('detail',-.130,.711+k*.018,.155,.091,.009,.004,'#232e2a');
  B.box(wear>=4?'detail':'optic',.078,.738,.156,.024,.009,.005,wear>=4?'#303733':wear>=2?'#c99755':'#70b3a0');B.box(wear>=4?'detail':'optic',.12,.738,.156,.011,.009,.005,wear>=4?'#3c332b':'#bb784e');
  // Fine radio mast and flexible antenna strain relief.
  const radio=ear?.18:-.18, tip=radio*1.2;
  B.rod('metal',[radio,.574,.153],[radio,.628,.153],.026,iron,8);
  if(wear>=2){B.rod('metal',[radio,.628,.153],[tip,.790,.215],.010,steel,5,.005);if(wear<4)B.rod('detail',[tip,.790,.215],[tip*1.29,.753,.275],.007,rust,5,.004);}
  else {B.rod('metal',[radio,.628,.153],[tip,1.064,.218],.010,steel,5,.005);B.rod('detail',[tip,1.036,.214],[tip,1.068,.219],.011,paint,5);}
  // Individual chassis have real different service assemblies. Low-profile
  // modules stay inside the crawler footprint and preserve its clearance.
  if(hull===0||hull===3){for(let j=0;j<4;j++)B.box('detail',-.142+j*.066,.87,-.19,.053,.032,.18,dark);}
  else if(hull===1||hull===4){for(const x of [-.20,.18]){B.rod('metal',[x,.62,-.18],[x,.87,-.18],.034,edge,6);B.rod('metal',[x,.87,-.18],[x,.87,.06],.034,steel,6);}}
  else {B.box('metal',-.20,.869,-.16,.394,.047,.18,paint);for(let j=0;j<4;j++)B.box('detail',-.165+j*.095,.917,-.138,.057,.008,.125,dark);}
  if(leg){for(const sg of [-1,1])B.rod('metal',[sg*.435,.239,-.18],[sg*.435,.239,.18],.018,edge,6);}
  // Rear recovery spool: wound steel rope, end flanges, retaining cage
  // and red position markers protected inside rubberized bumper corners.
  if(!stripped){B.rod('metal',[-.198,.326,.340],[.198,.326,.340],.081,steel,12);
  B.rod('metal',[-.200,.326,.340],[-.167,.326,.340],.110,edge,12);
  B.rod('metal',[.167,.326,.340],[.200,.326,.340],.110,edge,12);
  for(let j=0;j<12;j++)B.rod('detail',[-.152+j*.026,.326,.340],[-.139+j*.026,.326,.340],.087,'#4e544f',10);}else{B.rod('metal',[-.20,.326,.340],[.20,.326,.340],.023,'#443b34',7);B.box('detail',-.17,.257,.319,.34,.035,.043,'#302d28');}
  B.rod('metal',[-.244,.235,.347],[-.244,.235,.443],.031,iron,7);B.rod('metal',[.244,.235,.347],[.244,.235,.443],.031,iron,7);
  B.rod('metal',[-.244,.235,.443],[.244,.235,.443],.023,steel,7);
  for(const x of [-.203,.203]){B.box('detail',x-.035,.425,.311,.070,.040,.034,dark);B.box(wear>=4?'detail':'optic',x-.022,.434,.345,.044,.016,.006,wear>=4?'#352d27':'#b66643');}
  // High-contrast service marking is geometry, not a HUD label.
  // AB / crawler stripe and a punched stencil numeral 01 on the rear deck.
  B.box('metal',-.119,.461,.234,.238,.064,.005,'#343b33');
  const glyphs={'0':[1,1,1,0,1,1,1],'1':[0,0,1,0,0,1,0],'2':[1,0,1,1,1,0,1],'3':[1,0,1,1,0,1,1],'4':[0,1,1,1,0,1,0],'5':[1,1,0,1,0,1,1],'6':[1,1,0,1,1,1,1],'7':[1,0,1,0,0,1,0],'8':[1,1,1,1,1,1,1],'9':[1,1,1,1,0,1,1]},segments=[[0,2,1,2],[0,1,0,2],[1,1,1,2],[0,1,1,1],[0,0,0,1],[1,0,1,1],[0,0,1,0]];
  for(const [j,c] of [...String(unitId||1).padStart(2,'0')].entries())for(let i=0;i<7;i++)if(glyphs[c][i]){const [a,b,d,e]=segments[i],P=(u,v)=>[-.044+j*.06+u*.025,.468+v*.023,.240];B.rod('detail',P(a,b),P(d,e),.0048,'#c4b99a',3);}
  // Front arm, hydraulic cylinder, pincers and exposed winch fairlead.
  // Raised wrist carries the load above uneven ground; the matching
  // physical attachment below is at the tips of these same pincers.
  const shoulder=[.225,.475,-.076],elbow=[.355,.375,-.394],wr=[.265,.365,-.509],A=makeBatches(THREE,mats,cache);
  A.rod('metal',shoulder,elbow,.043,edge,7);A.rod('metal',add(shoulder,[0,.033,0]),add(elbow,[.012,.040,0]),.025,steel,7);
  A.rod('metal',elbow,wr,.034,paint,7);A.rod('metal',add(elbow,[.03,0,0]),add(wr,[.03,.030,0]),.017,steel,7);
  A.rod('detail',add(elbow,[-.034,0,0]),add(elbow,[.036,0,0]),.054,iron,9);
  A.box('metal',wr[0]-.058,wr[1]-.033,wr[2]-.058,.115,.072,.108,dark);
  for(const sg of [-1,1]){const u=wr[0]+sg*.04;A.rod('metal',[u,wr[1],wr[2]-.048],[u+sg*.022,wr[1]-.018,wr[2]-.124],.019,edge,5);
   A.rod('metal',[u+sg*.022,wr[1]-.018,wr[2]-.124],[u,wr[1]-.018,wr[2]-.162],.014,steel,5);}
  const armMesh=A.finish('Salvage manipulator');
  arm=new THREE.Group();arm.name='Manipulator hinge';arm.position.set(...shoulder);
  armMesh.position.set(-shoulder[0],-shoulder[1],-shoulder[2]);arm.add(armMesh);
  B.rod('metal',[shoulder[0]-.038,shoulder[1],shoulder[2]],[shoulder[0]+.038,shoulder[1],shoulder[2]],.060,iron,9);
  B.rod('metal',[-.204,.232,-.356],[.204,.232,-.356],.036,iron,8);
  B.rod('metal',[-.045,.305,-.343],[.073,.305,-.343],.035,edge,8);
  // Small chipped wear panels. The wear comes from actual exposed edges.
  for(const sg of [-1,1])for(let j=0;j<7;j++){const x=sg*(.16+r()*.049),z=(r()-.5)*.325;B.poly('detail',[[x,.600,z],[x-sg*.014,.600,z-.013],[x-sg*.026,.600,z+.026]],choice(r,[steel,rust,'#4b5148']));}
 }else if(kind==='assembly'){
   const stage=seed;
   B.box('metal',-.29,.12,-.30,.58,.16,.60,'#5d625b');
   for(const sg of [-1,1]){
    const x=sg*.34;B.box('metal',x-.10,.075,-.37,.2,.20,.74,'#454a45');
    for(const z of [-.26,0,.26])B.rod('metal',[x-.11,.15,z],[x+.11,.15,z],.096,'#333a34',10);
    for(let j=0;j<10;j++)B.box('detail',x-.10,.26,-.31+j*.064,.2,.028,.048,'#6c7268');
   }
   B.box('detail',-.22,.286,-.18,.44,.055,.36,'#73786d');
   if(stage>=1){B.box('metal',-.24,.34,-.23,.48,.22,.46,'#7d7e6d');for(const x of [-.19,.19])B.rod('metal',[x,.59,-.15],[x,.59,.15],.027,'#6b5947',6);}
   if(stage>=2){B.rod('metal',[0,.56,-.06],[0,.68,-.06],.088,'#555d56',9);B.box('metal',-.19,.67,-.22,.38,.19,.36,'#737b70');B.box('detail',-.14,.71,-.245,.28,.10,.027,'#343c37');}
   if(stage>=3){for(const x of [-.065,.065])B.rod('optic',[x,.75,-.244],[x,.75,-.260],.031,'#718f7e',9);B.rod('metal',[.23,.45,-.06],[.35,.24,-.44],.034,'#626b60',7);}
 }else if(kind==='cargo'){
   // Use the same recognizable junk family afloat, in the gripper and on shore;
   // the primary shape is purely visual, not a disclosure of its hidden yield.
   scrapObject(B,0,.015,0,r,.86+r()*.25,seed%8,0);
   if(seed%3!==1)scrapObject(B,(r()<.5?-.28:.28),.018,(r()-.5)*.4,r,.30+r()*.18,seed%2?4:7,0);
 }
 else if(kind==='rotor'){for(let i=0;i<3;i++){const a=TAU*i/3,side=[0,-Math.sin(a),Math.cos(a)],end=[0,Math.cos(a)*1.65,Math.sin(a)*1.65],base=[0,Math.cos(a)*.21,Math.sin(a)*.21];B.poly('metal',[add(base,mul(side,-.12)),add(base,mul(side,.13)),add(end,mul(side,.024)),sub(end,mul(side,.040))],'#b2b2a1');}B.rod('metal',[-.12,0,0],[.14,0,0],.16,'#787d6f',8);}
 const mesh=B.finish(kind);if(arm)mesh.add(arm);
 if(kind==='cargo'){
   // Choose an actual low shoulder / side vertex of the generated junk, not
   // its invisible centre. The very same attachment transfers into gripper.
   const anchor=[0,.10,.20];let best=Infinity,winner=null;
   mesh.traverse(o=>{const p=o.geometry?.attributes.position;if(!p)return;
     for(let i=0;i<p.count;i++){const a=[p.getX(i),p.getY(i),p.getZ(i)],d=(a[0]-anchor[0])**2+(a[1]-anchor[1])**2*4+(a[2]-anchor[2])**2;
       if(d<best){best=d;winner=a;}}});
   mesh.userData.haulAnchor=winner||anchor;
 }
 return mesh;
}
// Spatially index existing triangles, without duplicating their vertex
// attributes or changing the authoritative terrain. Conservative bin
// bounds let camera and both shadow frusta skip distant triangles on mobile.
export function yardRanges(p,binSize=10){
 const total=p.length/3;if(total<=18000)return [];
 const bins=new Map();
 for(let j=0;j<p.length;j+=9){
  const x=(p[j]+p[j+3]+p[j+6])/3,z=(p[j+2]+p[j+5]+p[j+8])/3,key=Math.floor(x/binSize)+','+Math.floor(z/binSize);
  let q=bins.get(key);if(!q){q={indices:[],lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};bins.set(key,q);}
  const first=j/3;q.indices.push(first,first+1,first+2);
  for(let k=j;k<j+9;k++) {const n=k%3;q.lo[n]=Math.min(q.lo[n],p[k]);q.hi[n]=Math.max(q.hi[n],p[k]);}
 }
 const out=[];
 for(const [key,q] of bins){
  const center=q.lo.map((v,i)=>(v+q.hi[i])/2);let r2=0;
  for(const index of q.indices){const j=index*3,x=p[j]-center[0],y=p[j+1]-center[1],z=p[j+2]-center[2];r2=Math.max(r2,x*x+y*y+z*z);}
  out.push({key,indices:new Uint32Array(q.indices),box:[q.lo,q.hi],sphere:[center,Math.sqrt(r2)+.0001]});
 }return out;
}
// Local non-indexed chunks own their actual vertex buffers. The source
// indices retain canonical order for exact regression/read-only inspection;
// they are never sent to GL or used as a different collision surface.
export function materialChunks(batches){
 const out=[];
 for(const b of batches){
  const ranges=b.ranges??[];
  if(!ranges.length){out.push({...b,id:b.k+':all',source:null,ranges:undefined});continue;}
  for(const r of ranges){
   const c={k:b.k,id:b.k+':'+r.key,source:r.indices,box:r.box,sphere:r.sphere};
   for(const [key,stride] of [['p',3],['n',3],['c',3],['uv',2]]){
    const a=b[key],src=new Uint32Array(a.buffer,a.byteOffset,a.length),dst=new Uint32Array(r.indices.length*stride);let j=0;
    for(const v of r.indices)for(let k=0;k<stride;k++)dst[j++]=src[v*stride+k];
    c[key]=new Float32Array(dst.buffer);
   }
   out.push(c);
  }
 }return out;
}
// Exact content identity for a complete local GPU chunk. The worker and
// the initial main-thread yard use the same algorithm; hashes are computed
// asynchronously and only used to reuse identical vertex buffers.
export async function hashChunkBuffers(chunk){
 if(!globalThis.crypto?.subtle)return null;
 const views=[chunk.p,chunk.n,chunk.c,chunk.uv].map(a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength));
 const bytes=new Uint8Array(views.reduce((n,v)=>n+v.length,0));let off=0;for(const v of views){bytes.set(v,off);off+=v.length;}
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return chunk.p.length+':'+Array.from(new Uint8Array(digest)).map(n=>n.toString(16).padStart(2,'0')).join('');
}
// Tight spatial boxes enclosing the exact above-water overview support.
// Every source vertex is enclosed; using box corners makes the camera
// projection conservative at arbitrary heading/aspect without rescanning
// millions of vertices on the animation thread after each yard swap.
export function overviewEnvelope(batches,binSize=.75){
 const bins=new Map();
 for(const b of batches){
  if(!['soil','rock','metal','landfill'].includes(b.k))continue;
  const p=b.p;
  for(let i=0;i<p.length;i+=3){
   const x=p[i],y=p[i+1],z=p[i+2];if(y< -1.5)continue;
   const key=Math.floor(x/binSize)+','+Math.floor(z/binSize);
   let q=bins.get(key);
   if(!q){q=[x,y,z,x,y,z];bins.set(key,q);}
   else{q[0]=Math.min(q[0],x);q[1]=Math.min(q[1],y);q[2]=Math.min(q[2],z);q[3]=Math.max(q[3],x);q[4]=Math.max(q[4],y);q[5]=Math.max(q[5],z);}
  }
 }
 const data=new Float32Array(bins.size*6);let i=0;for(const q of bins.values()){data.set(q,i);i+=6;}return data;
}
// The deterministic static geometry compiler has no renderer dependency.
export function compileYard(S,sim,cache=new Map(),spatial=true){
  const B=makeBatches(null,null,cache),cells=new Map(S.land.map(c=>[c.x+','+c.y,c])),seed=S.art?.seed??0,masts=[],seating=createLandfillSeating(cells,seed);
  const fixtures=[],stacks=[],rotors=[],buildingMeta=[];
  for(const c of S.land){
   terrainTile(B,c,cells,seed,{trash,weeds,state:S,seating});const level=foundationHeight(c,cells,seed),b=architecture(B,c,sim,seed,fixtures,stacks,rotors,level);
   if(b){buildingMeta.push({x:c.x,y:c.y,t:c.t,stage:wearStage(c.health??1),level,top:b.h});if(b.anchor)masts.push(b);}
  }
  seating.flush(B);
  // Each span terminates at a real building bracket. Limit span and degree to preserve routes and readable sky.
  const ends=new Map();for(const b of masts.slice(1)){const near=masts.filter(e=>e!==b&&Math.hypot(e.x-b.x,e.z-b.z)<11&&Math.hypot(e.x-b.x,e.z-b.z)>3&&(ends.get(e)||0)<2&&masts.indexOf(e)<masts.indexOf(b)).sort((e,f)=>Math.hypot(e.x-b.x,e.z-b.z)-Math.hypot(f.x-b.x,f.z-b.z))[0];if(!near)continue;
   const a=b.anchor,e=near.anchor;if(Math.min(a[1],e[1])<2.3)continue;
   // A free span never passes through a third building or reaches the yard.
   let clear=true;for(let i=1;i<12;i++){const f=i/12,xx=mix(a[0],e[0],f),zz=mix(a[2],e[2],f),tile=cells.get(Math.round(xx/T)+','+Math.round(zz/T));if((tile?.t>=0&&tile!==b.c&&tile!==near.c)||mix(a[1],e[1],f)-.38*4*f*(1-f)<sampleTerrainHeight(xx,zz,cells,seed)+1.25){clear=false;break;}}
   if(!clear)continue;
   B.cord('detail',a,e,.38,.021,'#303936');ends.set(near,(ends.get(near)||0)+1);}
  const batches=B.finishData();for(const b of batches)b.ranges=spatial?yardRanges(b.p):[];
  return {batches,cells,seed,fixtures,stacks,rotors,buildingMeta,overview:overviewEnvelope(batches)};
}
export function createWorld({scene,THREE,sim,renderer=null}){
 const root=new THREE.Group(),moving=new THREE.Group();root.name='Afterbloom / live salvage colony';root.add(moving);scene.add(root);
 // A real sky fill, a raking sun, and the unit's own forward inspection lamp.
 // The same day curve drives the atmosphere; blackout never means black geometry.
 const ambient=new THREE.HemisphereLight(0xffe5c6,0x6f756d,1.40),sun=new THREE.DirectionalLight(0xffd4a2,2.55);
 sun.name='Island sky key';sun.castShadow=true;const coarse=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches,size=coarse?768:1536;sun.shadow.mapSize.set(size,size);
 sun.shadow.bias=-.00010;sun.shadow.normalBias=.058;sun.shadow.radius=2;
 // Keep the entire colony in one stable, island-anchored shadow atlas. It
 // never slides after the player or drops the far end in an overview.
 let shadowBounds='';
 function fitSun(land,buildingMeta,mesh){
   const box=new THREE.Box3();
   for(const g of mesh?.children||[]){if(!/ (soil|rock|metal|landfill)$/.test(g.name)||!g.geometry)continue;if(!g.geometry.boundingBox)g.geometry.computeBoundingBox();box.union(g.geometry.boundingBox);}
   // Include the actual sloping hex shores in the stable atlas, rounding
   // the envelope outward to avoid shifting it with small weathering details.
   const loX=Math.floor(Math.min(box.min.x,Math.min(...land.map(c=>c.x*T))-3.8)/4)*4,hiX=Math.ceil(Math.max(box.max.x,Math.max(...land.map(c=>c.x*T))+3.8)/4)*4;
   const loZ=Math.floor(Math.min(box.min.z,Math.min(...land.map(c=>c.y*T))-3.8)/4)*4,hiZ=Math.ceil(Math.max(box.max.z,Math.max(...land.map(c=>c.y*T))+3.8)/4)*4;
   const top=Math.max(8,box.max.y,...buildingMeta.map(b=>(b.level||0)+(b.top||0)))+2,cx=(loX+hiX)*.5,cz=(loZ+hiZ)*.5;
   const radius=Math.ceil((Math.hypot(hiX-loX,hiZ-loZ)*.5+top*.80+4)/2)*2;
   const key=[loX,hiX,loZ,hiZ,Math.ceil(top/2)].join(':');if(key===shadowBounds)return;shadowBounds=key;
   const center=new THREE.Vector3(cx,top*.27,cz),dir=new THREE.Vector3(-.66,.48,-.57).normalize(),distance=radius+39;
   sun.target.position.copy(center);sun.position.copy(center).addScaledVector(dir,distance);
   Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:distance+radius+top+8});
   sun.shadow.camera.updateProjectionMatrix();sun.shadow.needsUpdate=true;
 }
 // A single physical, softly focused inspection lamp in front of the
 // robot's sensor housing. The beam is not a camera-space halo, cannot
 // shine through a wall or the chassis, and doesn't illuminate a far
 // water sample as if it were the aiming target.
 const torch=new THREE.SpotLight(0xe1e7df,10,11,.52,.82,2);torch.name='Unit inspection lamp';torch.castShadow=true;
 torch.shadow.mapSize.set(coarse?256:512,coarse?256:512);torch.shadow.camera.near=.18;torch.shadow.camera.far=11;torch.shadow.bias=-.00016;torch.shadow.normalBias=.026;torch.shadow.radius=2;
 root.add(ambient,sun,sun.target,torch,torch.target);const nightTint=new THREE.Color(0x9eafb5),dayTint=new THREE.Color(0xf1e0ca),skyNight=new THREE.Color(0x9eafb2),skyDay=new THREE.Color(0xd5e1db);
 const cache=new Map(),mats={},details={};
 for(const [kind,src] of [['metal','metal'],['rock','stone'],['soil','soil']]){const m=materialDetail(THREE,src);details[kind]=m;mats[kind]=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,...m,roughness:1,metalness:kind==='metal'?.31:.04,normalScale:new THREE.Vector2(kind==='soil'?.34:.65,kind==='soil'?.34:.65)});}
 mats.scrapmetal=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,map:details.metal.map,normalMap:details.metal.normalMap,roughness:.92,metalness:.12,normalScale:new THREE.Vector2(.7,.7)});
 mats.detail=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.74,metalness:.23});
 details.fabric=refuseFabric(THREE);mats.fabric=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,...details.fabric,roughness:1,metalness:0,normalScale:new THREE.Vector2(.7,.7)});
 details.landfill=landfillTextures(THREE);mats.landfill=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,...details.landfill,roughness:.91,metalness:.035,normalScale:new THREE.Vector2(.78,.78)});
 mats.wet=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.32,metalness:.035});
 const wetClock={value:0},wetSky={value:new THREE.Color(0x674e3c)},wetStorm={value:0},wetDay={value:.5};
 mats.wet.onBeforeCompile=s=>{
  s.uniforms.wetClock=wetClock;s.uniforms.wetSky=wetSky;s.uniforms.wetStorm=wetStorm;s.uniforms.wetDay=wetDay;
  s.vertexShader='varying vec3 basinPoint; varying vec2 basinBed;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbasinPoint=(modelMatrix*vec4(position,1.)).xyz; basinBed=uv;');
  s.fragmentShader=`uniform float wetClock;uniform vec3 wetSky;uniform float wetStorm;uniform float wetDay;varying vec3 basinPoint;varying vec2 basinBed;
  float waterHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float waterNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(waterHash(i),waterHash(i+vec2(1.,0.)),f.x),mix(waterHash(i+vec2(0.,1.)),waterHash(i+1.),f.x),f.y);}
  float rainRing(vec2 p,float off){
   vec2 q=p+vec2(off,off*.37),cell=floor(q*2.0),uv=fract(q*2.0);
   float h=waterHash(cell),t=fract(wetClock*(1.2+h*.5)+h*5.3);
   vec2 center=.24+.52*vec2(h,waterHash(cell+2.4));
   float d=length(uv-center)-t*.52;
   return (1.-smoothstep(.018,.052,abs(d)))*(1.-t)*smoothstep(.05,.16,t);
  }
  `+s.fragmentShader.replace('#include <opaque_fragment>',`
    // Dark water in the normal direction, a strong reflected sky at grazing
    // angles, world-locked thin response rings in actual rain only.
    float v=abs(dot(normalize(normal),normalize(vViewPosition)));
    vec2 basin=basinPoint.xz;
    // The UV records actual depth above the terrain triangle and the
    // shaped basin coordinate. Silt is visible at a shallow edge, while
    // only liquid reflects sky and reacts to rain.
    float depth=smoothstep(.003,.125,basinBed.x),liquid=smoothstep(.0005,.019,basinBed.x);
    float ripple=(rainRing(basin,0.)+rainRing(basin,2.66))*.5*wetStorm*liquid;
    vec3 R=reflect(normalize(basinPoint-cameraPosition),normalize(vec3(.022*sin(basin.x*7.2+wetClock*.7),1.,.019*cos(basin.y*6.4-wetClock*.55))));
    vec2 scud=R.xz/max(.22,R.y+.18)*2.8+basin*.044+vec2(wetClock*.012,wetClock*.003);
    float cloud=waterNoise(scud)*.64+waterNoise(scud*2.7)*.26+waterNoise(scud*6.0)*.10;
    // Even at normal incidence muddy water reflects diffuse storm sky;
    // the old grazing-only blend made near puddles look like holes.
    float f=mix(.055,.29,wetDay)+mix(.84,.53,wetDay)*pow(1.-v,3.2);
    f*=mix(.58,1.,liquid);
    vec3 reflectedSky=max(wetSky,vec3(.145,.140,.131)*wetDay);
    float cloudBand=smoothstep(.32,.67,cloud*.74+waterNoise(scud*.64+3.7)*.26);
    vec3 reflected=mix(reflectedSky*vec3(.36,.47,.58),reflectedSky*vec3(1.16,1.23,1.30),cloudBand)*(.74+wetDay*.26);
    // Variable reflection intensity follows the slanted cloud bank; isolated
    // rain glints emerge from the liquid surface, not from the mud around it.
    float shimmer=pow(clamp(.5+.5*sin(scud.x*7.1+scud.y*3.8+wetClock*.43),0.,1.),10.)*cloudBand;
    vec3 glint=vec3(.095,.11,.105)*(ripple*(.22+1.15*wetDay)+shimmer*(.03+.15*wetDay)*f);
    float silt=waterNoise(basin*11.3)*.58+waterNoise(basin*29.)*.42;
    vec3 muddy=outgoingLight*vec3(1.02,1.,.83)*(0.49+0.36*silt);
    vec3 submerged=outgoingLight*vec3(.28,.36,.35);
    vec3 bed=mix(muddy,submerged,depth);
    float shallowFilm=(1.-smoothstep(.008,.045,basinBed.x))*smoothstep(.48,.80,silt);
    outgoingLight=mix(bed,reflected,f)+glint*.58+vec3(.019,.016,.010)*shallowFilm*wetDay;
    #include <opaque_fragment>`);};

 mats.bulb=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,color:0xffe6b6,toneMapped:true});
 mats.optic=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,toneMapped:false});
 const chart=signAtlas(THREE);mats.sign=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,map:chart,roughness:.79,metalness:.18});
 let terrainCells=new Map(),terrainSeed=0,terrainSupport=null;
 const surfaceHeight=(x,z)=>terrainSupport?terrainSupport.crawler(x,z):sampleCrawlerHeight(x,z,terrainCells,terrainSeed);
 const terrainHeight=(x,z)=>terrainSupport?terrainSupport.terrain(x,z):sampleTerrainHeight(x,z,terrainCells,terrainSeed);
 let fixed=null,staticKey=null,topologyKey=null,visualKey=null,visualRecheck=-1,worldState=null,recheck=-1,clock=0,fixtures=[],stacks=[],rotors=[],rotorMeshes=[],buildingMeta=[];
 const cacheMesh=new Map(),actors=new Map(),cargo=new Map(),carried=new Map(),assembly=new Map(),beacons=[];
 // Anatomical, articulated animals render persistent simulation IDs, independent
 // of resource production and using batched Three.js instancing.
 const ecology=createEcologyView({THREE,parent:moving,sim,surfaceHeight,groundHeight:terrainHeight});
 function prefab(k,seed=0){const key=k+':'+seed;if(!cacheMesh.has(key))cacheMesh.set(key,smallMachines(THREE,mats,cache,k,seed));return cacheMesh.get(key).clone();}
 // A bounded slot pool. Physical fixtures keep their identity across player
 // motion, day/night, and static mesh refreshes. Failed lamps fade in place;
 // a new fixture receives a free slot instead of teleporting a pool of light.
 let lightingState=null;
 for(let i=0;i<6;i++){
   const l=new THREE.SpotLight(0xffc594,0,4.8,.82,.72,2);l.name='Practical maintenance lamp '+i;l.userData.practicalLamp=true;
   beacons.push(l);moving.add(l,l.target);
 }
 const fireView=createFireView({THREE,parent:moving,sim,surfaceHeight,terrainHeight,getCargoPosition:d=>cargo.get(d.uid??d)?.position});
 const maxHaze=95,particles=new Float32Array(maxHaze*3),psize=new Float32Array(maxHaze),tint=new Float32Array(maxHaze*3),aOpacity=new Float32Array(maxHaze);
 const pgeo=new THREE.BufferGeometry();for(const [k,b,n] of [['position',particles,3],['radius',psize,1],['shade',tint,3],['strength',aOpacity,1]])pgeo.setAttribute(k,new THREE.BufferAttribute(b,n).setUsage(THREE.DynamicDrawUsage));
 const smokeMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{tick:{value:0}},vertexShader:`attribute float radius;attribute float strength;attribute vec3 shade;varying vec3 vc;varying float a;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(radius*310./max(1.,-mv.z),1.,110.);vc=shade;a=strength;}`,
 fragmentShader:`varying vec3 vc;varying float a;uniform float tick;float H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);}void main(){vec2 p=gl_PointCoord-.5;float n=N(p*7.+tick*.16)*.7+N(p*15.-tick*.23)*.3;float opacity=(1.-smoothstep(.12,.49,length(p)+(.55-n)*.20))*a;if(opacity<.009)discard;gl_FragColor=vec4(vc,opacity);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});const haze=new THREE.Points(pgeo,smokeMat);haze.frustumCulled=false;haze.renderOrder=3;moving.add(haze);
 // A real wet wire rope: bounded dynamic tube with transported frames, not
 // a screen-space one-pixel line. The tube follows the checked sagged,
 // support-constrained centreline exactly. Radius fits its ground clearance.
 const maxHauls=16,ropeSections=24,ropeSides=8,cargoScale=.65,ropeRadius=.0125;
 const ringCount=ropeSections+1,ropeVertices=maxHauls*ringCount*ropeSides;
 const ropePos=new Float32Array(ropeVertices*3),ropeNorm=new Float32Array(ropeVertices*3),ropeTint=new Float32Array(ropeVertices*3);
 const ropeGeo=new THREE.BufferGeometry(),ropeIndex=[];
 for(let k=0;k<maxHauls;k++)for(let j=0;j<ropeSections;j++)for(let i=0;i<ropeSides;i++){
   const a=(k*ringCount+j)*ropeSides+i,b=(k*ringCount+j)*ropeSides+(i+1)%ropeSides,c=a+ropeSides,d=b+ropeSides;
   ropeIndex.push(a,b,c,b,d,c);
 }
 ropeGeo.setIndex(ropeIndex);
 for(const [name,buffer] of [['position',ropePos],['normal',ropeNorm],['color',ropeTint]])ropeGeo.setAttribute(name,new THREE.BufferAttribute(buffer,3).setUsage(THREE.DynamicDrawUsage));
 const ropeMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65,metalness:.48});
 const ropes=new THREE.Mesh(ropeGeo,ropeMat);ropes.name='Braided recovery cable';ropes.frustumCulled=false;moving.add(ropes);
 function writeRope(k,points){
   let normal=null,distance=0;const tangent=new THREE.Vector3(),binormal=new THREE.Vector3(),offset=new THREE.Vector3();
   for(let j=0;j<points.length;j++){
     const p=points[j];tangent.subVectors(points[Math.min(j+1,points.length-1)],points[Math.max(j-1,0)]).normalize();
     if(tangent.lengthSq()<.001)tangent.set(0,1,0);
     if(j)distance+=p.distanceTo(points[j-1]);
     // Parallel transport keeps the strand direction coherent across bends.
     if(normal)normal.addScaledVector(tangent,-normal.dot(tangent)).normalize();
     if(!normal||normal.lengthSq()<.1){normal=new THREE.Vector3().crossVectors(tangent,Math.abs(tangent.y)>.92?new THREE.Vector3(1,0,0):up).normalize();}
     binormal.crossVectors(tangent,normal).normalize();
     for(let i=0;i<ropeSides;i++){
       const a=i/ropeSides*TAU,twist=a*3-distance*44.0,r=ropeRadius*(.93+.07*Math.cos(twist));
       offset.copy(normal).multiplyScalar(Math.cos(a)).addScaledVector(binormal,Math.sin(a));
       const q=((k*ringCount+j)*ropeSides+i)*3;
       ropePos[q]=p.x+offset.x*r;ropePos[q+1]=p.y+offset.y*r;ropePos[q+2]=p.z+offset.z*r;offset.toArray(ropeNorm,q);
       const tone=.44+.12*Math.cos(twist)+.025*Math.sin(distance*13);
       ropeTint[q]=tone*.98;ropeTint[q+1]=tone;ropeTint[q+2]=tone*.91;
     }
   }
 }
 const hookMat=new THREE.MeshStandardMaterial({color:0x998f7b,roughness:.58,metalness:.65});
 const hookPath=new THREE.CatmullRomCurve3([[0,0,0],[-.05,.014,0],[-.067,.06,0],[-.018,.097,0],[.018,.073,0],[.018,.145,0]].map(p=>new THREE.Vector3(...p)));
 const hookGeo=new THREE.TubeGeometry(hookPath,18,.020,7,false),eyeGeo=new THREE.TorusGeometry(.026,.011,7,14);
 const latchGeo=new THREE.CylinderGeometry(.008,.010,.079,6),latchMat=new THREE.MeshStandardMaterial({color:0x68645b,roughness:.62,metalness:.60});
 const hooks=Array.from({length:maxHauls},()=>{const g=new THREE.Group(),j=new THREE.Mesh(hookGeo,hookMat),eye=new THREE.Mesh(eyeGeo,hookMat);
   eye.position.set(.018,.161,0);const latch=new THREE.Mesh(latchGeo,latchMat);latch.position.set(-.023,.048,0);latch.rotation.z=-.90;g.add(j,eye,latch);g.name='Salvage grappling hook';g.visible=false;moving.add(g);return g;});
 const eyeLocal=new THREE.Vector3(.018,.161,0),gripLocal=new THREE.Vector3(.265-.225,.347-.475,-.671+.076),up=new THREE.Vector3(0,1,0);
 const hauls=[],haulSupportCache=new WeakMap();
 function gripping(g){g.updateMatrixWorld(true);const arm=g.getObjectByName('Manipulator hinge');return arm?arm.localToWorld(gripLocal.clone()):g.localToWorld(new THREE.Vector3(.265,.347,-.671));}
 function groundAt(x,z){
   // Off-grid shelves are real collision surfaces for cargo/cables, but
   // not new robot-traversable tiles. Avoid treating outside-map 0 as land.
   const cx=Math.round(x/T),cz=Math.round(z/T),shelf=terrainSupport?terrainSupport.apron(x,z):sampleApronHeight(x,z,terrainCells,terrainSeed);
   const nominal=terrainCells.has(cx+','+cz)?surfaceHeight(x,z):-Infinity;
   return Math.max(nominal,shelf??-Infinity);
 }
 function supportAt(x,z,t,storm){return Math.max(groundAt(x,z)+.014,seaAt(x,z,t,storm)+.035);}
 function carryPose(model,robot){
   const grip=gripping(robot);
   model.scale.setScalar(cargoScale);
   model.rotation.set(0,robot.rotation.y,0);
   const anchor=new THREE.Vector3(...model.userData.haulAnchor).multiplyScalar(cargoScale).applyQuaternion(model.quaternion);
   return {grip,center:grip.clone().sub(anchor)};
 }
 // Welding is a separate hot emissive effect, not part of the smoke
 // particle budget. Two tapered crossed ribbons per ember read from
 // different views; trajectories are deterministic, short ballistic arcs.
 const weldJobs=new Set(['build','repair','pave','powerline','pipeline','utilityRepair','fabricate','extend']);
 const maxSparks=320,sparkPos=new Float32Array(maxSparks*3*3),sparkTint=new Float32Array(maxSparks*3*3),sparkGeo=new THREE.BufferGeometry();
 for(const [k,b] of [['position',sparkPos],['color',sparkTint]])sparkGeo.setAttribute(k,new THREE.BufferAttribute(b,3).setUsage(THREE.DynamicDrawUsage));
 const sparkMat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
 const sparks=new THREE.Mesh(sparkGeo,sparkMat);sparks.name='Welding / ballistic incandescent metal';sparks.frustumCulled=false;moving.add(sparks);
 let sparkCount=0;const welding=[];
 const ribbon=(head,tail,width,hot)=>{
   if(sparkCount>=maxSparks-1)return;
   const dir=head.clone().sub(tail).normalize();
   const side=new THREE.Vector3().crossVectors(dir,Math.abs(dir.y)>.94?new THREE.Vector3(1,0,0):up).normalize().multiplyScalar(width);
   const second=new THREE.Vector3().crossVectors(dir,side).normalize().multiplyScalar(width);
   const glow=[2.7+2.7*hot,.30+2.9*hot*hot,.035+1.8*hot*hot*hot],cool=[.42+.7*hot,.055+.55*hot,.008+.1*hot];
   for(const v of [side,second]){
     const offset=sparkCount*9;
     tail.toArray(sparkPos,offset);head.clone().add(v).toArray(sparkPos,offset+3);head.clone().sub(v).toArray(sparkPos,offset+6);
     sparkTint.set([...cool,...glow,...glow],offset);
     sparkCount++;
   }
 };
 function drawWeld(b,robot){
   const source=gripping(robot),yaw=robot.rotation.y,axis=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),side=new THREE.Vector3(-axis.z,0,axis.x);
   const key=b.unitId||1,cycle=clock*3.8+key*.31,gate=(cycle%1)<.68,first=sparkCount;
   // Irregular bursts with short overlap; each particle's lifetime is
   // tied to its launch tick, not render frame rate.
   const tick=Math.floor(clock*38);
   for(let n=0;n<12&&sparkCount<maxSparks-2;n++){
     const birth=tick-n,t=clock-birth/38,r=random(birth,key,774),phase=(birth/38*3.8+key*.31)%1;
     if(phase>=.68||phase<0||t<0||t>.16+r()*.17)continue;
     const velocity=axis.clone().multiplyScalar(.4+r()*1.6).addScaledVector(side,(r()-.5)*2.3);velocity.y=.7+r()*2.1;
     const at=u=>source.clone().addScaledVector(velocity,u).addScaledVector(up,-4.9*u*u);
     const head=at(t),tail=at(Math.max(0,t-.018-r()*.025));
     if(head.y<surfaceHeight(head.x,head.z)+.012)continue;
     const hot=clamp(1-t/.32);ribbon(head,tail,.008+.009*hot,hot);
   }
   // A compact white-hot fork at the working claw, only during arc-on.
   if(gate&&sparkCount<maxSparks-2){
     const jitter=.018+.018*hash(tick,key,996),head=source.clone().addScaledVector(axis,jitter).addScaledVector(up,.009);
     ribbon(head,source.clone().addScaledVector(axis,-.025),.022,1);
   }
   welding.push({unit:b.unitId,kind:b.job.kind,source:source.toArray(),arc:gate,triangles:sparkCount-first});
 }
 const disposeGeo=g=>g?.traverse(o=>{if(o.geometry)o.geometry.dispose();});
 const pileCount=c=>c.pile?1+(c.pile.more?.length||0):0;
 const signature=S=>[(S.art?.seed??0),...S.land.map(c=>[c.x,c.y,c.t,c.look?.seed??0,!!c.site,!!c.wrecked,!!c.salvaged,pileCount(c),c.pile?[c.pile,...(c.pile.more||[])].map(q=>q.uid??q.shape??0).join(':'):'',!!c.road,!!(c.integrity<=0),wearStage(c.health??1),!!(c.powerLine>.02),!!(c.pipeLine>.02)].join(',')),...(S.scrap||[]).map(q=>[q.uid,q.x,q.y,q.sourceId].join(',')),...(S.wildlifeShelters||[]).map(q=>q.id).sort(),...S.bots.filter(b=>(b.health??1)<=0).map(b=>[b.unitId,!!b.salvaged].join(','))].join(';');
 // Accessible land, occupied foundations and walkability are critical:
 // hold simulation at the event until the matching worker artifact is
 // installed. Cosmetic wear and partial heap removal need no barrier.
 const topologySignature=S=>[S.art?.seed??0,...S.land.map(c=>[c.x,c.y,c.t,!!c.site,!!c.pile,c.born!==undefined,!!(c.integrity<=0),!!(c.health<=0),!!sim.isWalkable(c)].join(','))].join(';');
 const visualSignature=S=>S.land.map(c=>[Math.floor((c.weeds||0)*5),Math.floor((c.contamination||0)*4),Math.floor((c.integrity??1)*5),Math.floor((c.fire||0)*5),!!c.fireCollapsedAt,Math.floor((c.health??1)*5),c.pile?[c.pile,...(c.pile.more||[])].map(q=>Math.floor((q.fuel??1)*4)).join(':'):'',Math.floor((c.powerLine||0)*5),Math.floor((c.pipeLine||0)*5),...(c.trail||[]).map(v=>Math.floor(v*7))].join(',')).join(';');
 let follow=null,followWorker=null;
 let replayWorker=null,replayBusy=false,replayDeadline=0,nextForecast=-1,forecastDisabled=false,forecastStarted=0,forecastHits=0,forecastReady=0,forecastMissed=0;
 let yardWorker=null,workerDisabled=false,epoch=0,pending=null,readyArtifact=null,weatherGuide=null,overviewData=null,stagedYard=null,warm=null,warmFrames=0,warmBytes=0,workerMs=0,installMs=0,workerSwaps=0,workerDiscarded=0,discardStreak=0,criticalSwaps=0,barrierMs=0,reusedMeshes=0,changedMeshes=0;let materialCache=new Map();
 const yardName='Yard / steel, soil and basalt';
 const chunkMap=()=>new Map((fixed?.children??[]).filter(m=>m.userData.chunkId).map(m=>[m.userData.chunkId,m]));
 async function seedChunkHashes(yard){
  // Sign the already-published initial/reset scene in small asynchronous
  // pieces; cancellation/reset cannot let an old hash label a new mesh.
  for(const m of yard.children){
   if(fixed!==yard||m.parent!==yard)return;
   if(!m.userData.chunkId||m.userData.chunkHash)continue;
   const a=m.geometry.attributes;
   try{
    const hash=await hashChunkBuffers({p:a.position.array,n:a.normal.array,c:a.color.array,uv:a.uv.array});
    if(fixed===yard&&m.parent===yard)m.userData.chunkHash=hash;
   }catch{return;}
  }
 }
 function installYard(S,artifact,preparedMesh=null){
  const start=performance.now(),entries=artifact.chunks??artifact.batches;
  const changed=entries.filter(e=>!e.reuse);
  const newFixed=preparedMesh??meshBatches(THREE,mats,yardName,changed);
  if(artifact.chunks){
   const existing=chunkMap(),newMeshes=new Map(newFixed.children.map(m=>[m.userData.chunkId,m]));
   // Only the final, validated commit may move reused meshes out of the old
   // yard. Staging/cancellation owns changed meshes exclusively.
   const ordered=entries.map(e=>{
    const m=e.reuse?existing.get(e.id):newMeshes.get(e.id);
    if(!m||e.reuse&&m.userData.chunkHash!==e.hash)throw Error('yard chunk identity mismatch '+e.id);
    m.userData.source=e.source??null;m.userData.chunkHash=e.hash??null;return m;
   });
   for(const m of ordered)newFixed.add(m);
   reusedMeshes=entries.length-changed.length;changedMeshes=changed.length;
  }else{reusedMeshes=0;changedMeshes=entries.length;}
  const cells=artifact.cells??new Map(pending.snapshot.land.map(c=>[c.x+','+c.y,c]));
  const live=new Map(S.land.map(c=>[c.x+','+c.y,c]));
  fixtures=artifact.fixtures.map(f=>({...f,c:live.get(f.c.x+','+f.c.y)??f.c}));
  stacks=artifact.stacks;rotors=artifact.rotors;buildingMeta=artifact.buildingMeta;
  terrainSupport=artifact.support?unpackTerrainSupport(artifact.support,cells):null;weatherGuide=artifact.guide??null;overviewData=artifact.overview??null;
  terrainCells=cells;terrainSeed=artifact.seed;fitSun(S.land,buildingMeta,newFixed);
  root.add(newFixed);if(fixed){root.remove(fixed);disposeGeo(fixed);}fixed=newFixed;
  for(const m of materialCache.values())if(m.userData.aggregate)m.geometry.dispose();materialCache.clear();
  for(const g of rotorMeshes)moving.remove(g);rotorMeshes=rotors.map(loc=>{const g=prefab('rotor');g.position.set(...loc);moving.add(g);return g;});
  installMs=performance.now()-start;
  if(artifact.chunks&&!artifact.support)void seedChunkHashes(newFixed);
 }
 // Read-only canonical reconstruction of actual visible chunks, used only
 // by regression tools. The rendering path never allocates this aggregate.
 function materialMesh(kind){
  if(materialCache.has(kind))return materialCache.get(kind);
  const meshes=(fixed?.children??[]).filter(m=>m.name.endsWith(' '+kind));
  if(!meshes.length)return null;
  if(meshes.length===1&&!meshes[0].userData.source)return meshes[0];
  const count=meshes.reduce((n,m)=>n+m.geometry.attributes.position.count,0),geo=new THREE.BufferGeometry();
  for(const [name,stride] of [['position',3],['normal',3],['color',3],['uv',2]]){
   const bits=new Uint32Array(count*stride);
   for(const m of meshes){
    const a=m.geometry.attributes[name].array,src=new Uint32Array(a.buffer,a.byteOffset,a.length),order=m.userData.source;
    if(order){let j=0;for(const v of order)for(let k=0;k<stride;k++)bits[v*stride+k]=src[j++];}else bits.set(src);
   }
   geo.setAttribute(name,new THREE.BufferAttribute(new Float32Array(bits.buffer),stride));
  }
  const mesh=new THREE.Mesh(geo,meshes[0].material);mesh.name=yardName+' '+kind;mesh.castShadow=meshes[0].castShadow;mesh.receiveShadow=meshes[0].receiveShadow;mesh.userData.aggregate=true;
  materialCache.set(kind,mesh);return mesh;
 }
 // The real renderer caches GL buffers by BufferAttribute identity. A
 // tiny offscreen draw warms the exact attribute with the staged geometry
 // as owner, with no second copy or shared-old-mesh ownership,
 // while the existing full yard stays visible. Split uploads by byte budget
 // so a single frame doesn't submit the entire ~80 MB replacement.
 function initWarm(){
  if(!renderer||renderer.getContext().isContextLost()||(typeof navigator!=='undefined'&&navigator.deviceMemory&&navigator.deviceMemory<4))return null;
  if(warm)return warm;
  const target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false});
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2);camera.position.z=1;
  const geometry=new THREE.BufferGeometry();geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1);geometry.setDrawRange(0,3);
  const material=new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false}),proxy=new THREE.Mesh(geometry,material);proxy.frustumCulled=false;scene.add(proxy);
  warm={target,scene,camera,geometry,material,proxy};return warm;
 }
 function beginStage(artifact,limit=112*1024*1024){
  const entries=(artifact.chunks??artifact.batches).filter(e=>!e.reuse);
  const bytes=entries.reduce((n,b)=>n+b.p.byteLength+b.n.byteLength+b.c.byteLength+b.uv.byteLength,0);
  if(bytes>limit||!initWarm())return null;
  const g=meshBatches(THREE,mats,yardName,entries);
  const attributes=artifact.chunks?g.children.map(m=>({geo:m.geometry,chunk:true,bytes:Object.values(m.geometry.attributes).reduce((n,a)=>n+a.array.byteLength,0)})):
   g.children.flatMap(m=>Object.values(m.geometry.attributes).map(attr=>({geo:m.geometry,attr,bytes:attr.array.byteLength})));
  return {g,attributes,index:0,bytes:0,totalBytes:bytes};
 }
 function warmStep(q=stagedYard){
  const w=warm;if(!q||!w)return true;
  // WebGLGeometries.update uploads all current attributes; each proxy
  // only references one buffer, with the staged real geometry as owner.
  const original=renderer.getRenderTarget(),viewport=renderer.getViewport(new THREE.Vector4()),scissor=renderer.getScissor(new THREE.Vector4()),scissorTest=renderer.getScissorTest(),start=performance.now();let submitted=0;
  try{
   renderer.setRenderTarget(w.target);
   do{
    const task=q.attributes[q.index++];
    if(!task)break;
    const {geo,attr}=task,oldAttributes=geo.attributes,range={...geo.drawRange};
    // Register the actual geometry as owner of the uploads so cancellation
    // or later replacement disposes every buffer through normal Three APIs.
    // The staged mesh isn't in the visible scene yet.
    try{
     if(!task.chunk)geo.attributes={position:attr};geo.setDrawRange(0,3);
     w.proxy.geometry=geo;renderer.render(w.scene,w.camera);
    }finally{geo.attributes=oldAttributes;geo.setDrawRange(range.start,range.count);w.proxy.geometry=w.geometry;}
    submitted+=task.bytes;q.bytes+=task.bytes;
   }while(q.index<q.attributes.length&&submitted<4*1024*1024&&performance.now()-start<4);
  }finally{renderer.setRenderTarget(original);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);}
  warmFrames++;warmBytes+=submitted;
  return q.index>=q.attributes.length;
 }
 // Forecast is optional. A rejected replay never writes live simulation
 // state; cancel the speculative buffers and fall back to the normal barrier.
 function cancelReplay(){replayBusy=false;if(replayWorker){replayWorker.terminate();replayWorker=null;}}
 function cancelFollow(){if(followWorker){followWorker.terminate();followWorker=null;}if(follow?.stage)disposeGeo(follow.stage.g);follow=null;}
 function cancelYard(){
  cancelFollow();cancelReplay();
  if(pending?.predicted)forecastMissed++;
  if(pending?.future){visualRecheck=-1;recheck=-1;}
  else if(pending)workerDiscarded++;
  ++epoch;pending=null;readyArtifact=null;
  if(stagedYard){disposeGeo(stagedYard.g);stagedYard=null;}
  if(yardWorker){yardWorker.terminate();yardWorker=null;}
 }
 function disableWorker(){cancelYard();workerDisabled=true;visualRecheck=-1;recheck=-1;}
 function rebuild(S){const artifact=compileYard(S,sim,cache,coarse);if(coarse)artifact.chunks=materialChunks(artifact.batches);installYard(S,artifact);discardStreak=0;}
 const yardConfig=()=>({coarse:matchMedia('(pointer: coarse)').matches,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches});
 // Exact comparison, not the intentionally coarse cosmetic signature.
 // Compare the entire colony snapshot except the two camera angles
 // updated every display frame by auto-follow. All other state, including
 // landscape, resources, weather, wildlife and robot movement must agree.
 // No future simulation state is committed.
 function sameValue(a,b){
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const ka=Object.keys(a),kb=Object.keys(b);
  return ka.length===kb.length&&ka.every((k,i)=>k===kb[i]&&sameValue(a[k],b[k]));
 }
 const exactYardState=(a,b)=>{
  const {v1Yaw:ay,v1Pitch:ap,...actual}=a,{v1Yaw:by,v1Pitch:bp,...predicted}=b;
  return sameValue(actual,predicted);
 };
 const tileKey=c=>c.x+','+c.y;
 const powered=S=>S.land.filter(c=>sim.operational?.(c)??true).map(tileKey);
 const lampKeys=S=>S.land.filter(c=>sim.buildingFixtureOn?.(c)).map(tileKey);
 function requestYard(S,sk,vk,tk,critical=false,future=null){
  if(workerDisabled||typeof Worker==='undefined')return false;
  // One pending snapshot; topology and catch-up builds use a simulation
  // barrier while the renderer and camera continue to animate.
  if(pending)return true;
  cancelReplay();
  try{
   if(!yardWorker){
    yardWorker=new Worker(new URL('./yard-worker.js?v=performance7',import.meta.url),{type:'module'});
    yardWorker.onmessage=({data})=>{if(!pending||data.epoch!==pending.epoch)return;if(data.error){console.warn('Yard worker:',data.error);if(pending.future){forecastDisabled=true;cancelYard();return;}disableWorker();return;}readyArtifact=data;yardWorker?.terminate();yardWorker=null;};
    yardWorker.onerror=e=>{e.preventDefault();console.warn('Yard worker unavailable:',e.message);if(pending?.future){forecastDisabled=true;cancelYard();}else disableWorker();};
   }
   const snapshot=future?.state??structuredClone(S),op=future?.operational??powered(S),lamps=future?.fixtures??lampKeys(S),config=yardConfig();
   pending={epoch:++epoch,snapshot,sk,vk,tk,critical,state:S,start:performance.now(),future:!!future,predicted:!!future,originTk:topologyKey,op,lamps,config};
   yardWorker.postMessage({epoch,state:snapshot,...config,fullCoast:critical||!!future,operational:op,fixtures:lamps,previous:[...chunkMap()].map(([id,m])=>[id,m.userData.chunkHash]).filter(([,hash])=>hash)});
   return true;
  }catch(e){console.warn('Yard worker setup:',e);if(future){forecastDisabled=true;cancelYard();}else disableWorker();return false;}
 }
 // A pair is speculative until each real transition independently passes
 // the same complete state and resident chunk checks. Only one compiler
 // runs at a time; the second may reuse chunks from the first artifact.
 function beginFollow(){
  if(!follow||follow.started||!readyArtifact||!stagedYard?.warmed||!pending?.future)return;
  if(!readyArtifact.artifact.chunks){cancelFollow();return;}
  const q=follow; q.started=true;
  try{
   const worker=new Worker(new URL('./yard-worker.js?v=performance7',import.meta.url),{type:'module'});followWorker=worker;
   worker.onmessage=({data})=>{
    if(follow!==q||data.epoch!==q.epoch||followWorker!==worker)return;
    worker.terminate();followWorker=null;
    if(data.error){cancelFollow();return;}
    q.artifact=data;
   };
   worker.onerror=e=>{e.preventDefault();if(follow===q)cancelFollow();};
   worker.postMessage({epoch:q.epoch,state:q.state,...pending.config,fullCoast:true,operational:q.operational,fixtures:q.fixtures,previous:readyArtifact.artifact.chunks.map(c=>[c.id,c.hash]).filter(([,hash])=>hash)});
  }catch{cancelFollow();}
 }
 function forecastAllowed(S,interactive){
  return interactive&&S.v1Auto&&!S.ended&&!workerDisabled&&!forecastDisabled&&typeof Worker!=='undefined'&&
   (typeof navigator==='undefined'||((navigator.hardwareConcurrency??4)>=4&&(navigator.deviceMemory??4)>=4));
 }
 function maybeForecast(S,interactive){
  if(!forecastAllowed(S,interactive)||pending||replayBusy||S.age<nextForecast)return;
  nextForecast=S.age+1.7;
  try{
   const worker=replayWorker??new Worker(new URL('./forecast-worker.js?v=performance7',import.meta.url));replayWorker=worker;replayBusy=true;replayDeadline=performance.now()+3000;
   const original=S,tk=topologySignature(S),pair=coarse&&(navigator.deviceMemory??8)>=8;
   worker.onmessage=({data})=>{
    if(replayWorker!==worker||!replayBusy)return;replayBusy=false;
    if(data.error){console.warn('Yard forecast unavailable:',data.error);forecastDisabled=true;cancelReplay();return;}
    // Unavailable canvas decoding or a missing forecast is routine, not
    // an error. The real state still has to match every predicted field.
    if(!data.state||pending||sim.state!==original||!forecastAllowed(original,true)||topologySignature(original)!==tk||data.state.age<=original.age)return;
    const t=topologySignature(data.state);
    if(t===tk)return;
    forecastStarted++;
    requestYard(original,signature(data.state),visualSignature(data.state),t,false,data);
    if(pending?.future&&data.follow&&data.follow.state.age>data.state.age&&pair){
     follow={...data.follow,epoch:pending.epoch,config:pending.config,originTk:t,created:performance.now()};
    }
   };
   worker.onerror=e=>{if(replayWorker===worker){e.preventDefault();console.warn('Yard forecast unavailable:',e.message);forecastDisabled=true;cancelReplay();}};
   worker.postMessage({state:S,steps:pair?240:160,follow:pair});
  }catch{forecastDisabled=true;cancelReplay();}
 }
 function update(dt,time,interactive=false){
  clock=Number.isFinite(time)?time:clock+(dt||0);const S=sim.state;if(!S?.land?.length)return;

  const tk=topologySignature(S),newWorld=S!==worldState;
  const critical=tk!==topologyKey;
  if(newWorld){nextForecast=-1;cancelReplay();}
  if(replayBusy&&performance.now()>replayDeadline){forecastDisabled=true;cancelReplay();}
  if(!forecastAllowed(S,interactive))cancelReplay();
  if(pending?.future){
   const q=pending;
   if(newWorld||!forecastAllowed(S,interactive)||q.originTk!==topologyKey||!sameValue(q.config,yardConfig())||S.age>q.snapshot.age||(!critical&&S.age>=q.snapshot.age)){
    cancelYard();
   }else if(critical){
    if(q.tk===tk&&S.age===q.snapshot.age&&exactYardState(q.snapshot,S)&&sameValue(q.op,powered(S))&&sameValue(q.lamps,lampKeys(S))){
     // Real event already occurred in the live simulation: only now
     // promote its artifact. If still compiling, hold at the real event.
     q.future=false;q.critical=true;q.start=performance.now();q.preparedAtEvent=!!stagedYard?.warmed;
    }else cancelYard();
   }
  }
  if(newWorld||critical||recheck<=clock){
   if(newWorld){for(const g of actors.values())moving.remove(g);for(const g of cargo.values())moving.remove(g);for(const o of carried.values())moving.remove(o.g);for(const o of assembly.values())moving.remove(o.g);actors.clear();cargo.clear();carried.clear();assembly.clear();for(const [k,g] of cacheMesh){if(k.startsWith('bot:')){disposeGeo(g);cacheMesh.delete(k);}}}
   const sk=signature(S),vk=visualSignature(S),structure=sk!==staticKey;
   if(newWorld||!fixed){cancelYard();rebuild(S);staticKey=sk;topologyKey=tk;visualKey=vk;visualRecheck=clock+7.5;}
   else if(critical){
    if(!pending?.critical||pending.tk!==tk){cancelYard();}
    if(!interactive||!requestYard(S,sk,vk,tk,true)){cancelYard();rebuild(S);staticKey=sk;topologyKey=tk;visualKey=vk;}
    visualRecheck=clock+7.5;
   }else if(structure||visualRecheck<=clock){
    if((structure||vk!==visualKey)&&(!interactive||!requestYard(S,sk,vk,tk))){cancelYard();rebuild(S);staticKey=sk;visualKey=vk;}
    visualRecheck=clock+7.5;
   }
   worldState=S;recheck=clock+.75;
  }
  // Commit only in the animation update, never from a worker callback.
  // The previous yard/support remain coherent. During a critical or
  // catch-up epoch, the main loop holds simulation time at the event.
  if(pending&&!interactive){
   const sk=signature(S),vk=visualSignature(S);cancelYard();
   if(vk!==visualKey||staticKey!==sk||topologyKey!==tk){rebuild(S);staticKey=sk;visualKey=vk;topologyKey=tk;visualRecheck=clock+7.5;}
  }else if(pending?.future){
   // Prepare only changed buffers, with the actual old yard still visible.
   // No future topology, support, weather, or fixture is installed here.
   if(readyArtifact){
    try{
     if(!pending.warmStarted){pending.warmStarted=true;stagedYard=beginStage(readyArtifact.artifact);}
     if(stagedYard&&!stagedYard.warmed)stagedYard.warmed=warmStep();
     else if(stagedYard?.warmed&&follow){
      beginFollow();
      // Bound staged new vertex attributes; compiler heaps, CPU
      // metadata and resident GPU buffers are separate costs.
      if(follow?.artifact&&!follow.stage){
       follow.stage=beginStage(follow.artifact.artifact,112*1024*1024-stagedYard.totalBytes);
       if(!follow.stage)cancelFollow();
      }
      if(follow?.stage&&!follow.stage.warmed)follow.stage.warmed=warmStep(follow.stage);
     }
    }catch{forecastDisabled=true;cancelYard();}
   }
   if(pending&&performance.now()-pending.start>30000)cancelYard();
  }else if(readyArtifact&&pending){
   const sk=signature(S),installed=chunkMap();
   if(pending.state!==S||pending.tk!==tk||pending.sk!==sk||pending.predicted&&(!exactYardState(pending.snapshot,S)||!sameValue(pending.config,yardConfig())||!sameValue(pending.op,powered(S))||!sameValue(pending.lamps,lampKeys(S)))||readyArtifact.artifact.chunks?.some(c=>c.reuse&&installed.get(c.id)?.userData.chunkHash!==c.hash)){
    const wasCritical=pending.critical;cancelYard();recheck=-1;
    // Frequent changes cannot indefinitely starve the published yard.
    // Hold simulation for one worker compile rather than freeze the UI.
    if(wasCritical||++discardStreak>=3){
     const vk=visualSignature(S);
     if(!requestYard(S,sk,vk,tk,true)){rebuild(S);staticKey=sk;topologyKey=tk;visualKey=vk;}
     visualRecheck=clock+7.5;
    }
   }else{
    // Stage the incoming GL buffers over ordinary rendered frames. The
    // state/epoch check above is repeated before every chunk and commit.
    let complete=true;
    if(!pending.warmStarted){pending.warmStarted=true;stagedYard=beginStage(readyArtifact.artifact);}
    if(stagedYard){
     try{if(stagedYard.warmed)complete=true;else{stagedYard.warmed=warmStep();complete=false;}}catch(error){console.warn('Yard upload staging unavailable:',error);complete=true;}
    }
    if(complete){
     const prepared=stagedYard?.g??null;stagedYard=null;
     workerMs=readyArtifact.compileMs;installYard(S,readyArtifact.artifact,prepared);visualKey=pending.vk;staticKey=pending.sk;topologyKey=tk;
     if(pending.critical){criticalSwaps++;barrierMs=performance.now()-pending.start;}
     if(pending.predicted){forecastHits++;if(pending.preparedAtEvent)forecastReady++;}
     const committed=pending;pending=null;readyArtifact=null;workerSwaps++;discardStreak=0;
     yardWorker?.terminate();yardWorker=null;
     if(committed.predicted&&follow?.stage?.warmed&&follow.originTk===tk&&follow.state.age>S.age&&sameValue(follow.config,yardConfig())){
      const q=follow;follow=null;
      pending={epoch:q.epoch,snapshot:q.state,sk:signature(q.state),vk:visualSignature(q.state),tk:topologySignature(q.state),critical:false,state:S,start:q.created,future:true,predicted:true,originTk:tk,op:q.operational,lamps:q.fixtures,config:q.config,warmStarted:true};
      readyArtifact=q.artifact;stagedYard=q.stage;forecastStarted++;
     }else cancelFollow();
    }
   }
  }else if(pending&&performance.now()-pending.start>30000){disableWorker();}
  maybeForecast(S,interactive);
  const b0=sim.player,px=(b0?.x||0)*T,pz=(b0?.y||0)*T;
  const daylight=clamp(((.5+.5*Math.sin((S.age||0)/240*TAU))-.13)/.74),day=daylight*daylight*(3-2*daylight),storm=clamp(S.weather?.severity||0);
  ambient.color.copy(skyNight).lerp(skyDay,day);ambient.intensity=(1.23+day*.86)*(1-.21*storm);sun.color.copy(nightTint).lerp(dayTint,day);
  sun.intensity=(.84+2.65*day)*(1-.42*storm);
  wetClock.value=clock;wetStorm.value=storm;wetDay.value=day;if(scene.fog)wetSky.value.copy(scene.fog.color);
  const desired=fixtures.filter(f=>(f.c.health??1)>.18&&(!sim.operational||sim.operational(f.c))).map(f=>({f,key:f.c.x+','+f.c.y+','+f.c.t+','+(f.c.born??0)}));
  desired.sort((a,b)=>(a.f.c.t===0?-1:0)-(b.f.c.t===0?-1:0)||hash(a.f.c.x,a.f.c.y,S.art?.seed??0)-hash(b.f.c.x,b.f.c.y,S.art?.seed??0));
  const selected=new Map(desired.slice(0,beacons.length).map(q=>[q.key,q.f])),reset=lightingState!==S;lightingState=S;
  if(reset)for(const l of beacons){l.userData.fixtureKey=null;l.intensity=0;}
  const fade=1-Math.exp(-8*clamp(dt||0,0,.12));
  function applyFixture(l,f,key){l.userData.fixtureKey=key;l.position.set(...f.pos);l.target.position.set(...f.aim);l.color.setHex(f.color);l.visible=true;
    const intensity=(6.3-1.7*day)*(.54+.46*(f.c.health??1));l.intensity=reset?intensity:mix(l.intensity,intensity,fade);}
  for(const l of beacons){const f=selected.get(l.userData.fixtureKey);if(f){applyFixture(l,f,l.userData.fixtureKey);selected.delete(l.userData.fixtureKey);}
    else{l.intensity=reset?0:mix(l.intensity,0,fade);if(l.intensity<.015){l.userData.fixtureKey=null;l.intensity=0;l.visible=false;}}}
  for(const [key,f] of selected){const l=beacons.find(q=>q.userData.fixtureKey===null);if(!l)break;applyFixture(l,f,key);}
  for(const o of rotorMeshes)o.rotation.x=clock*.72;
  const bots=S.bots||[],units=new Set(),loadIds=new Set(),assemblyIds=new Set();
  const retire=g=>{if(!g)return;moving.remove(g);const ck=g.userData.prefab;if(ck&&![...actors.values()].some(o=>o.userData.prefab===ck)){disposeGeo(cacheMesh.get(ck));cacheMesh.delete(ck);}};
  for(const b of bots){
   const id=b.unitId??b,health=b.health??1,l=b.look||{},stage=wearStage(health,b.salvaged);
   const variant=(l.hull||0)+6*(l.tone||0)+36*(l.eye||0)+108*(l.leg||0)+216*(l.ear===1?1:0)+432*((b.unitId||1)%100)+43200*stage,key='bot:'+variant;
   units.add(id);let g=actors.get(id);
   if(!g||g.userData.prefab!==key){
     const old=g;g=prefab('bot',variant);g.userData.prefab=key;g.userData.stage=stage;g.userData.unitId=b.unitId;g.userData.bx=old?.userData.bx??b.x;g.userData.bz=old?.userData.bz??b.y;if(old)g.rotation.copy(old.rotation);actors.set(id,g);moving.add(g);retire(old);
   }
   const dx=b.x-g.userData.bx,dz=b.y-g.userData.bz,movingNow=Math.hypot(dx,dz)>.0001;
   if(b===b0&&Number.isFinite(b.v1Yaw)&&!b.job&&!S.v1Auto)g.rotation.y=b.v1Yaw;else if(movingNow)g.rotation.y=Math.atan2(-dx,-dz);
   if(b.job?.kind==='haul'&&b.phase==='work'&&health>0){
    const d=S.debris.find(q=>q.uid===b.job.uid&&q.hooked),p=d&&debrisXZ(d);
    if(p)g.rotation.y=Math.atan2(b.x*T-p[0],b.y*T-p[1]);
   }
   const x=b.x*T,z=b.y*T,gy=surfaceHeight(x,z),sn=Math.sin(g.rotation.y),cs=Math.cos(g.rotation.y),span=.34,side=l.ear===1?1:-1;
   const pitch=Math.atan2(surfaceHeight(x-span*sn,z-span*cs)-surfaceHeight(x+span*sn,z+span*cs),span*2);
   const roll=Math.atan2(surfaceHeight(x+span*cs,z-span*sn)-surfaceHeight(x-span*cs,z+span*sn),span*2);
   const limp=health>0&&movingNow?Math.sin(clock*(6+health*8)+b.unitId*.37)*(.007+.045*Math.max(0,.7-health)):0;
   g.rotation.order='YXZ';g.rotation.x=clamp(pitch,-.35,.35)+(health<=0?-.12:limp*.7);
   g.position.set(x,gy-.031+(health>0&&movingNow?Math.max(-.008,limp*.35):health<=0?-.04:0),z);
   g.rotation.z=health>0?clamp(roll,-.35,.35)+side*(.15*(1-health)+limp):side*.66;
   g.userData.bx=b.x;g.userData.bz=b.y;g.visible=b!==b0||!sim.firstPerson||health<=0||!!((S.v1Auto||sim.manual.pending==="auto")&&S.v1AutoZoom>0);
   // Actual hinged manipulator rises to lift rubbish over the irregular
   // banks, then keeps that pose during handoff and carriage. Its claw is
   // the same geometric endpoint used by the hook and loaded object.
   const hinge=g.getObjectByName('Manipulator hinge');
   if(hinge){
     const hauling=b.job?.kind==='haul'&&b.phase==='work';
     hinge.rotation.x=health>0?(b.load?.uid!==undefined||b.load?1.03:hauling?1.03*smoothHaul(clamp((b.time||0)/.17)):.04):0;
   }
   // Carried finite material is attached to the actual working gripper, not
   // an extra resource object. The load vanishes only when the ledger moves it.
   if(health>0&&b.load){
    loadIds.add(id);const raw=(b.load.shape??b.load.uid??0)%32,shape=b.load.source==='robot'?raw-raw%8+3:b.load.source==='building'?raw-raw%8+6:raw,uid=b.load.uid??b.load.shape??0;let o=carried.get(id);
    if(!o||o.uid!==uid){if(o)moving.remove(o.g);const model=prefab('cargo',shape);o={g:model,uid};carried.set(id,o);moving.add(model);}
    const pose=carryPose(o.g,g);o.g.position.copy(pose.center);
    // First-person camera needs the same physical gripped load, even though
    // its own chassis is purposefully hidden in sensor view.
    o.g.visible=true;
   }
   // Actual paid fabrication work gradually assembles a neutral chassis on
   // the real accessible deck; it becomes a uniquely designed unit only
   // when addBot in the simulation commissions it.
   if(health>0&&b.job?.kind==='fabricate'&&b.phase==='work'){
    const c=sim.deck(b.job.x,b.job.y),order=[[1,0],[0,1],[-1,0],[0,-1]],slot=c&&order.map(([u,v])=>sim.deck(c.x+u,c.y+v)).find(q=>sim.isWalkable(q));
    if(slot){assemblyIds.add(id);const phase=clamp(Math.floor((b.time||0)*4),0,3);let o=assembly.get(id);
     if(!o||o.phase!==phase){if(o)moving.remove(o.g);o={g:prefab('assembly',phase),phase};o.g.name='Commissioning chassis';assembly.set(id,o);moving.add(o.g);}
     const near=Math.hypot(slot.x-b.x,slot.y-b.y)<.35,off=near?.82:0;
     const ax=slot.x*T+(c.y-slot.y)*off,az=slot.y*T-(c.x-slot.x)*off;o.g.position.set(ax,surfaceHeight(ax,az)-.01,az);o.g.rotation.y=Math.atan2(slot.x-c.x,slot.y-c.y);
    }
   }
  }
  const actor=b0?actors.get(b0.unitId??b0):null,manualYaw=sim.manual?.yaw??b0?.v1Yaw??0;
  const yaw=(b0?.job||S.v1Auto)?actor?.rotation.y??manualYaw:manualYaw,dx=-Math.sin(yaw),dz=-Math.cos(yaw);
  const ground=surfaceHeight(px,pz),nearX=px+dx*2.5,nearZ=pz+dz*2.5,nearCell=sim.deck(Math.round(nearX/T),Math.round(nearZ/T));
  const slope=nearCell&&nearCell.t<0?clamp((surfaceHeight(nearX,nearZ)-ground)*.47,-.48,.53):0;
  const gimbal=sim.firstPerson?clamp(sim.manual?.pitch??0,-.19,.11):-.04;
  const lampY=ground+.85;torch.visible=!!b0&&(b0.health??1)>0;
  torch.intensity=(3.5+11.2*(1-day)+.8*storm)*(.37+.63*(b0?.health??1));
  torch.position.set(px+dx*.48,lampY,pz+dz*.48);
  torch.target.position.set(px+dx*5.2,lampY-.56+slope+gimbal*2.0,pz+dz*5.2);
  for(const [k,g] of actors)if(!units.has(k)){actors.delete(k);retire(g);}
  for(const [k,o] of carried)if(!loadIds.has(k)){moving.remove(o.g);carried.delete(k);}
  for(const [k,o] of assembly)if(!assemblyIds.has(k)){moving.remove(o.g);assembly.delete(k);}
  let count=0,ropeCount=0,hookCount=0;sparkCount=0;welding.length=0;hauls.length=0;for(const h of hooks)h.visible=false;const put=(p,r,col,s)=>{if(count>=maxHaze)return;particles.set(p,count*3);tint.set(col,count*3);psize[count]=r;aOpacity[count]=s;count++;};
  for(const [j,p] of stacks.entries())for(let i=0;i<10;i++){let u=(clock*.14+i*.10+j*.17)%1;put([p[0]+u*u*2.5,p[1]+u*2.85,p[2]+u*.58+Math.sin(i*1.11+clock*.43)*u*.18],.45+u*1.35,[.12,.14,.132],.14*Math.sin(PI*u));}
  for(const b of bots)if((b.health??1)>0&&b.phase==='work'&&weldJobs.has(b.job?.kind)){const robot=actors.get(b.unitId??b);if(robot)drawWeld(b,robot); }
  for(const b of bots)if((b.health??1)>0&&(b.health??1)<.46&&b.job){
   const h=b.health,x=b.x*T,z=b.y*T,y=surfaceHeight(x,z);
   const pulse=Math.max(0,Math.sin(clock*5.2+b.unitId*.71)-(.71+h*.45));
   if(pulse>0){for(let j=0;j<3;j++){const u=(clock*2.8+j*.30)%1;put([x+.35+.22*u,y+.25+u*.33-u*u*.55,z+.1+.17*Math.sin(j*2.5)],.025,[1,.46,.08],pulse*(1-u));}}
   if(h<.22)for(let j=0;j<3;j++){const u=(clock*.58+j/3)%1;put([x+u*.42,y+.44+u*.73,z+u*.27],.11+u*.12,[.13,.15,.13],.18*(1-u));}
  }
  ecology.update(clock);
  const goods=new Set();for(const d of S.debris||[]){const id=d.uid??d;goods.add(id);let g=cargo.get(id);if(!g){g=prefab('cargo',(d.shape??d.uid??0)%32);cargo.set(id,g);moving.add(g);}
   const origin=debrisXZ(d);if(!origin){g.visible=false;continue;}
   const [sx,sz]=origin,phase=clock+.23*(d.uid||0),rot=.49*(d.shape??1);
   g.scale.setScalar(cargoScale);g.rotation.set(.055*Math.sin(phase*.74),rot,.068*Math.sin(phase*.64));
   // Stranded floating salvage rests on the real irregular outer shelf
   // instead of sinking into a rock. Offshore cargo remains buoyant.
   let shelf=-Infinity;for(const [ox,oz] of [[0,0],[.18,0],[-.18,0],[0,.18],[0,-.18]])shelf=Math.max(shelf,groundAt(sx+ox,sz+oz));
   g.position.set(sx,Math.max(seaAt(sx,sz,clock,storm)-.025,shelf+.035),sz);g.visible=true;
   const b=d.hooked?bots.find(b=>b.job?.kind==='haul'&&b.job.uid===d.uid&&b.phase==='work'&&(b.health??1)>0):null;
   const robot=b&&actors.get(b.unitId??b);
   if(!robot||hookCount>=maxHauls)continue;
   const progress=clamp(b.time||0),castEnd=.17,cast=clamp(progress/castEnd),pull=smoothHaul((progress-.49)/.51);
   // A single stable, actual robot transform supplies the winch mouth.
   // Debris remains stationary during hook payout; only a latched line moves it.
   const originalRotation=g.quaternion.clone(),initialY=g.position.y,dest=carryPose(g,robot),start=new THREE.Vector3(sx,initialY,sz);
   const finishRotation=g.quaternion.clone();g.quaternion.copy(originalRotation).slerp(finishRotation,pull);
   g.position.copy(start).lerp(dest.center,pull);
   // The shore is a tall basalt / steel edge, so reel first lifts the
   // bundle vertically against the face before dragging it across the deck.
   // Evaluate the swept footprint along the pull path *before* crossing the
   // edge instead of switching instantly from ocean Y to deck Y.
   const vx=dest.center.x-sx,vz=dest.center.z-sz,L=Math.hypot(vx,vz)||1;
   // Static terrain and origin stay fixed during a haul. Recompute only
   // after terrain replacement or a meaningful change to the gripper.
   let record=haulSupportCache.get(d);
   if(!record||record.terrain!==terrainCells||Math.hypot(vx-record.vx,vz-record.vz)>.035){
     let ground=-Infinity;
     for(let j=0;j<=8;j++)for(const side of [-.28,0,.28]){
       const f=j/8,a=sx+vx*f-vz/L*side,c=sz+vz*f+vx/L*side;
       ground=Math.max(ground,groundAt(a,c));
     }
     record={terrain:terrainCells,vx,vz,ground};haulSupportCache.set(d,record);
   }
   const ground=record.ground;
   const highest=Math.max(dest.center.y+.065,Number.isFinite(ground)?ground+.24:dest.center.y);
   const hoist=smoothHaul((progress-castEnd)/(.54-castEnd));
   const settle=smoothHaul((progress-.86)/.14);
   const supportY=mix(initialY,highest,hoist);
   g.position.y=mix(supportY,dest.center.y,settle);
   // Match the exact mesh vertex throughout casting, tension and transfer.
   g.updateMatrixWorld(true);const attach=g.localToWorld(new THREE.Vector3(...g.userData.haulAnchor)),grip=dest.grip;
   const hook=hooks[hookCount++],tip=grip.clone().lerp(attach,smoothHaul(cast));
   if(progress<castEnd)tip.y+=Math.sin(PI*cast)*Math.min(.45,.18+grip.distanceTo(attach)*.10);
   hook.position.copy(tip);const toward=grip.clone().sub(tip);
   hook.quaternion.setFromUnitVectors(up,toward.lengthSq()>1e-7?toward.normalize():up);
   hook.visible=progress>.002&&progress<.9999;hook.updateMatrixWorld(true);
   const eye=hook.localToWorld(eyeLocal.clone());
   // Catenary-like slack at payout, drawn taut during loaded drag; a wet
   // cable can sag to, but not cut through, the rendered ground or water.
   const span=grip.distanceTo(eye),sag=span*(progress<castEnd?.15*(1-cast)+.045:.012+.025*(1-hoist));
   const points=[grip],cable=[];
   if(hook.visible&&span>.02)for(let j=1;j<=ropeSections;j++){
     const f=j/ropeSections,q=grip.clone().lerp(eye,f);
     const free=q.y-4*f*(1-f)*sag;
     // Endpoints are exact attachment transforms; no artificial floor lift
     // at the two endpoints. Only intermediate cable is constrained.
     if(j<ropeSections)q.y=Math.max(free,supportAt(q.x,q.z,clock,storm));
     cable.push(q.toArray());points.push(q);
   }
   if(points.length===ringCount)writeRope(ropeCount++,points);
   hauls.push({uid:d.uid,robot:b.unitId,progress,pull,grip:grip.toArray(),hook:tip.toArray(),anchor:attach.toArray(),eye:eye.toArray(),cargo:g.position.toArray(),target:dest.center.toArray(),span,sag,ground,castEnd,cable});
  }
  for(const [k,g] of cargo)if(!goods.has(k)){moving.remove(g);cargo.delete(k);}
  fireView.update(clock);
  pgeo.setDrawRange(0,count);for(const k of Object.keys(pgeo.attributes))pgeo.attributes[k].needsUpdate=true;smokeMat.uniforms.tick.value=clock;
  ropeGeo.setDrawRange(0,ropeCount*ropeSections*ropeSides*6);for(const a of Object.values(ropeGeo.attributes))a.needsUpdate=true;
  sparkGeo.setDrawRange(0,sparkCount*3);for(const a of Object.values(sparkGeo.attributes))a.needsUpdate=true;
 }
 update(0,0);
 return {update,root,surfaceHeight,coastalSupport:groundAt,ecology,fireView,materialMesh,get spatialCulling(){return {enabled:coarse,chunks:fixed?.children.length??0};},get weatherGuide(){return weatherGuide;},get overviewEnvelope(){return overviewData;},needsTopologyRefresh(){return topologySignature(sim.state)!==topologyKey;},get performance(){return {pending:!!pending&&!pending.future,forecastStarted,forecastHits,forecastReady,forecastMissed,forecastDisabled,forecasting:replayBusy||!!pending?.future,criticalPending:!!pending?.critical,workerDisabled,workerMs,installMs,workerSwaps,workerDiscarded,criticalSwaps,barrierMs,uploadPending:!!stagedYard,warmFrames,warmBytes,reusedMeshes,changedMeshes};},get haulPhysics(){return hauls.map(h=>({...h}));},get weldingEffects(){return welding.map(w=>({...w}));},get lifecycle(){return {units:[...actors.values()].map(g=>({id:g.userData.unitId,stage:g.userData.stage,variant:g.userData.prefab,visible:g.visible})),carried:carried.size,assembly:[...assembly.values()].map(o=>o.phase),buildings:buildingMeta.map(b=>({...b}))};},get fixtures(){return fixtures;},dispose(){cancelYard();for(const m of materialCache.values())if(m.userData.aggregate)m.geometry.dispose();materialCache.clear();if(warm){warm.geometry.deleteAttribute('position');warm.geometry.dispose();warm.material.dispose();warm.target.dispose();warm=null;}scene.remove(root);disposeGeo(fixed);ecology.dispose();fireView.dispose();for(const g of cacheMesh.values())disposeGeo(g);pgeo.dispose();ropeGeo.dispose();ropeMat.dispose();sparkGeo.dispose();sparkMat.dispose();hookGeo.dispose();eyeGeo.dispose();latchGeo.dispose();hookMat.dispose();latchMat.dispose();smokeMat.dispose();chart.dispose();for(const k of Object.values(details))for(const t of Object.values(k))t.dispose();for(const m of Object.values(mats))m.dispose();for(const l of [...beacons,torch,sun,ambient])l.dispose();}};
}
