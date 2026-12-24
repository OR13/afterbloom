import {terrainTile,sampleTerrainHeight,sampleCrawlerHeight} from './terrain.js?v=geometry2';
// All positions derive from the running colony: one simulation tile is four metres.
// No baked backdrop or art-board sprites. Batches retain actual depth in every direction.
const T=4, PI=Math.PI, TAU=PI*2, DIR=[[1,0],[0,1],[-1,0],[0,-1]];
const add=(a,b)=>a.map((n,i)=>n+b[i]), sub=(a,b)=>a.map((n,i)=>n-b[i]), mul=(a,s)=>a.map(n=>n*s),
  cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  unit=(a)=>mul(a,1/(Math.hypot(...a)||1)), mix=(a,b,t)=>a+(b-a)*t, clamp=(a,l=0,h=1)=>Math.min(h,Math.max(l,a));
function hash(x,y,z=0){let n=Math.imul(x,1597334677)^Math.imul(y,3812015801)^Math.imul(z,2798796415);n=Math.imul(n^(n>>>16),2246822507);return ((n^(n>>>13))>>>0)/4294967296;}
function random(x,y,z){let n=(hash(x,y,z)*4294967296)>>>0;return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);}
function noise(x,y,period,seed){x=((x%period)+period)%period;y=((y%period)+period)%period;const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;const u=a*a*(3-2*a),v=b*b*(3-2*b);return mix(mix(hash(i,j,seed),hash((i+1)%period,j,seed),u),mix(hash(i,(j+1)%period,seed),hash((i+1)%period,(j+1)%period,seed),u),v);}
const choice=(r,arr)=>arr[Math.floor(r()*arr.length)];
function materialDetail(THREE,kind){
  // Tileable hand-authored material recipe. Large damp patches and sharp, displaced
  // aggregate share a height field; the wet areas flatten and lose roughness together.
  const n=128, rgb=new Uint8Array(n*n*4), orm=new Uint8Array(n*n*4), normals=new Uint8Array(n*n*4), heights=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x),o=i*4,u=x/n,v=y/n;
    const a=noise(u*4,v*4,4,17),b=noise(u*12,v*12,12,23),c=noise(u*36,v*36,36,3),grain=hash(x,y,443);
    const grit=Math.max(0,c-.55)*1.5+Math.max(0,grain-.8)*.9, wet=clamp((.61-a*.8-b*.2)*3);
    const metal=kind==='metal', stone=kind==='stone';const bar=metal?noise(u*12,v*2,12,6)*.01:0;
    const crust=metal?clamp((a*.58+b*.3+c*.12-.53)*4):0, val=metal?.91+grain*.05-crust*.24:
      stone?.70+a*.15+b*.16+grit*.17:.78+.09*b+grit*.18+.06*a-.08*wet;
    rgb[o]=clamp(val+(metal?crust*.10:0))*255;rgb[o+1]=clamp(val-(metal?crust*.07:0))*255;rgb[o+2]=clamp(val-(metal?crust*.15:0))*255;rgb[o+3]=255;
    orm[o]=255;orm[o+1]=(metal?.54+crust*.4:stone?.69+.24*b:.68+.22*b-.18*wet)*255;orm[o+2]=(metal?.52*(1-crust):.03)*255;orm[o+3]=255;
    heights[i]=(metal?(b*.12+grain*.09+crust*.45+bar):((b*.6+c*.37+grain*.08+grit)*(1-.8*wet)));
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4,dx=heights[y*n+(x+1)%n]-heights[y*n+(x+n-1)%n],dy=heights[((y+1)%n)*n+x]-heights[((y+n-1)%n)*n+x],v=unit([-dx*1.3,-dy*1.3,1]);for(let j=0;j<3;j++)normals[i+j]=Math.round((.5+.5*v[j])*255);normals[i+3]=255;}
  function tex(data,srgb=false){const t=new THREE.DataTexture(data,n,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.needsUpdate=true;return t;}
  return {map:tex(rgb,true),roughnessMap:tex(orm),normalMap:tex(normals)};
}
function makeBatches(THREE,materials,colorCache){
 const buckets=new Map();
 const chan=(v)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
 function color(s){if(Array.isArray(s))return s;if(colorCache.has(s))return colorCache.get(s);let a=String(s||'#707573').replace('#','');if(a.length===3)a=a.split('').map(x=>x+x).join('');const alpha=a.length===8?parseInt(a.slice(6),16)/255:1;let rgb=[0,2,4].map((k)=>{const v=parseInt(a.slice(k,k+2),16)/255;return chan(Number.isFinite(v)?mix(.32,v,alpha):.38);});colorCache.set(s,rgb);return rgb;}
 function tri(k,p,q,r,col,at=null){
   const n=unit(cross(sub(q,p),sub(r,p)));if(!Number.isFinite(n[0])||Math.hypot(...n)<.5)return;
   let b=buckets.get(k);if(!b)buckets.set(k,b={p:[],n:[],c:[],uv:[]});const C=color(col);
   let axis=Math.abs(n[1])>.57?1:Math.abs(n[0])>Math.abs(n[2])?0:2;
   const sf=k==='soil'?1.32:k==='rock'?.85:.85;
   let i=0;for(const a of [p,q,r]){b.p.push(...a);b.n.push(...n);b.c.push(...C);b.uv.push(...(at?at[i++]:axis===1?[a[0]*sf,a[2]*sf]:axis===0?[a[2]*sf,a[1]*sf]:[a[0]*sf,a[1]*sf]));}
 }
 const poly=(k,pts,c)=>{for(let i=1;i<pts.length-1;i++)tri(k,pts[0],pts[i],pts[i+1],c);};
 function box(k,x,y,z,w,h,d,c){const X=x+w,Y=y+h,Z=z+d,a=[x,y,z],b=[X,y,z],e=[x,Y,z],f=[X,Y,z],g=[X,Y,Z],v=[X,y,Z],u=[x,y,Z],s=[x,Y,Z];for(const face of [[a,e,f,b],[u,v,g,s],[a,u,s,e],[b,f,g,v],[e,s,g,f],[a,b,v,u]])poly(k,face,c);}
 function rod(k,a,b,r,c,segments=5,r2=r){const ab=unit(sub(b,a)),n=unit(cross(ab,Math.abs(ab[1])<.8?[0,1,0]:[1,0,0])),v=cross(ab,n);if(!Math.hypot(...ab))return;
  const base=[],cap=[];for(let i=0;i<segments;i++){const off=add(mul(n,Math.cos(TAU*i/segments)),mul(v,Math.sin(TAU*i/segments)));base.push(add(a,mul(off,r)));cap.push(add(b,mul(off,r2)));}for(let i=0;i<segments;i++){let j=(i+1)%segments;poly(k,[base[i],base[j],cap[j],cap[i]],c);}if(segments>3){poly(k,cap,c);poly(k,[...base].reverse(),c);}
 }
 function cord(k,a,b,depth,r,c){let p=a;for(let i=1;i<=9;i++){const u=i/9,q=a.map((v,j)=>mix(v,b[j],u));q[1]-=depth*4*u*(1-u);rod(k,p,q,r,c,3);p=q;}}
 function finish(name){const group=new THREE.Group();group.name=name;for(const [k,b] of buckets){const geo=new THREE.BufferGeometry();for(const [attr,key,stride] of [['position','p',3],['normal','n',3],['color','c',3],['uv','uv',2]])geo.setAttribute(attr,new THREE.Float32BufferAttribute(b[key],stride));geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,materials[k]);mesh.name=name+' '+k;mesh.castShadow=k==='metal'||k==='rock'||k==='detail';mesh.receiveShadow=true;group.add(mesh);}return group;}
 return {tri,poly,box,rod,cord,finish};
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
export function architecture(B,c,sim,seed,fixtures,stacks,rotors){
 if(c.t<0||c.wrecked||c.site)return;
 const type=c.t,x=c.x*T,z=c.y*T,r=random(c.x+221,c.y+301,c.look?.seed??seed);
 const hood=choice(r,[['#57594c','#737568','#394441','#826047'],['#52605b','#7b8274','#394748','#7e5842'],['#5f5950','#83766a','#424847','#875b3c'],['#576068','#737a79','#3a474a','#745c4c']]);
 const [steel,light,dark,rust]=hood, trim='#a1987e',seal='#26312f',glass='#405c5d',black='#262b29';
 const ways=[[0,1],[1,0],[0,-1],[-1,0]],aisles=ways.filter(([dx,dz])=>{const d=sim.deck(c.x+dx,c.y+dz);return d&&d.t<0&&!d.pile&&!d.site});
 const path=choice(r,aisles.length?aisles:ways),idx=type===14?0:ways.indexOf(path),a=idx*PI/2,cos=Math.round(Math.cos(a)),sin=Math.round(Math.sin(a));
 const P=([u,v,w])=>[x+u*cos+w*sin,v,z-u*sin+w*cos];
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
  box(u,v,w+.058,W,H,.026,active?'#637364':glass);
  for(let k of [-.025,W+.003])box(u+k,v-.027,w+.081,.025,H+.053,.028,trim);
  for(let k of [-.026,H+.003])box(u,v+k,w+.081,W,.025,.028,trim);
 }
 function rearWindow(u,v,w,W,H){
  box(u-.035,v-.035,w-.075,W+.07,H+.07,.080,seal);
  box(u,v,w-.092,W,H,.021,glass);
  for(let k of [-.022,W+.001])box(u+k,v-.021,w-.112,.021,H+.042,.028,trim);
 }
 function sideWindow(u,v,w,W,H,s){
  const lo=s>0?u-.023:u-.058;box(lo,v-.035,w-.035,.081,H+.07,W+.07,seal);
  box(s>0?u+.058:u-.084,v,w,.026,H,W,glass);
  for(let k of [-.022,W+.002])box(s>0?u+.082:u-.106,v-.023,w+k,.025,H+.046,.022,trim);
 }
 function ribs(u,y,w,A,H,D,pitch=.22){
  // Replacement sheet panels end at real horizontal compression strips.
  // Corner stiles overlap from the exterior, not duplicate the wall at its plane.
  for(let k=.16;k<A-.06;k+=pitch){
   box(u+k,y+.09,w+D-.008,.037,H-.18,.053,k%(.7)<.15?rust:light);
   box(u+k,y+.09,w-.045,.035,H-.18,.051,steel);}
  for(let k=.16;k<D-.06;k+=pitch){
   box(u-.046,y+.09,w+k,.051,H-.18,.036,steel);
   box(u+A-.008,y+.09,w+k,.052,H-.18,.036,light);}
  for(const v of [y+.07,y+H-.135]){
   box(u-.042,v,w-.042,A+.084,.07,.067,dark);box(u-.042,v,w+D-.025,A+.084,.07,.067,dark);
   box(u-.043,v,w+.023,.068,.07,D-.046,dark);box(u+A-.025,v,w+.023,.068,.07,D-.046,dark);
  }
  for(const U of [u-.042,u+A-.038])for(const W of [w-.042,w+D-.038])box(U,y+.01,W,.08,H-.02,.08,light);
 }
 function hatch(u,v,w,A,H){
  box(u-.08,v-.025,w-.01,A+.16,H+.112,.11,dark);
  box(u,v,w+.102,A,H,.035,'#525852');
  for(let k=.13;k<H-.08;k+=.175)box(u+.025,v+k,w+.129,A-.05,.048,.051,dark);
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
  box(u-.117,v-.099,w+.195,.234,.035,.167,'#e5c493','bulb');for(let j of [-1,0,1])beam([u+j*.078,v-.102,w+.173],[u+j*.078,v-.102,w+.370],.009,steel);
  fixtures.push({c,pos:P([u,v-.17,w+.36]),color:0xffc08f});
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
  const door=type===6?.69:1.00;hatch(U+.19,base+.04,F,door,Math.min(H*.63,1.50));louver(U+A-.65,base+.20,F,.47,.68);
  porch(U+.14,base+Math.min(H*.63,1.50)+.16,F-.019,door+.23,.35);
  if(type!==8){let yy=base+H-.61;const n=Math.max(2,Math.round(A/.73));for(let i=0;i<n;i++)frontWindow(U+.12+i*(A-.20)/n,yy,F,(A-.20)/n-.14,.39);}
  for(const zz of [V+.26,V+Bd-.74])for(const side of [-1,1])sideWindow(side<0?U:U+A,base+H-.66,zz,.52,.38,side);
  if(type!==8)for(let j=.26;j<A-.35;j+=.78)rearWindow(U+j,base+H-.60,V,.52,.39);
  if(type===0||type===7||type===13){
   const TW=(type===7?1.60:1.38)+r()*.22,TD=1.59+r()*.21,tx=U+A-TW-.08,tz=V+.08+r()*.08,H2=(type===7?2.5:1.76)+r()*.58,y=base+H;
   attic(U,y,V,A,Bd);box(tx,y+.10,tz,TW,H2,TD,[light,dark,steel]);ribs(tx,y+.15,tz,TW,H2-.05,TD,.24);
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
 return {x,z,h:topH,c,anchor};
}
function smallMachines(THREE,mats,cache,kind,seed=0){
 const B=makeBatches(THREE,mats,cache),r=random(seed,73,91);
 if(kind==='bot'){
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
  ][tone],dark='#313e3a',iron='#505a53',steel='#788079',rust='#78563d';
  const lensTone=['#62bfb1','#a8c5ac','#8ebcca'][eye];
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
     const z=-.272+.060*k;B.box('detail',xx-.129,y,z-.026,.258,.036,.052,'#424844');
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
   bevel('metal',xx-.109,xx+.109,.329,.365,-.32,.32,.035,[edge,edge,paint]);
   for(let i=0;i<4;i++)B.rod('detail',[xx-.106,.367,-.24+i*.16],[xx-.106,.375,-.24+i*.16],.013,steel,6);
  }
  bevel('metal',-.287,.287,.19,.438,-.335,.335,.067,[dark,edge,paint]);
  bevel('metal',-.239,.239,.408,.580,-.243,.235,.055,[edge,paint,pale]);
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
  B.rod('optic',[.128,.748,-.301],[.128,.748,-.304],.016,'#61a7a4',9);
  for(const x of [-.130,.191])B.rod('optic',[x,.694,-.275],[x,.694,-.279],.013,'#c9d1b3',7);
  B.box('metal',-.119,.866,-.238,.294,.018,.23,'#756348');B.rod('detail',[-.142,.807,.138],[.197,.807,.138],.008,dark,4);
  B.box('metal',-.143,.698,.137,.317,.094,.016,'#444d43');
  for(let k=0;k<4;k++)B.box('detail',-.130,.711+k*.018,.155,.091,.009,.004,'#232e2a');
  B.box('optic',.078,.738,.156,.024,.009,.005,'#70b3a0');B.box('optic',.12,.738,.156,.011,.009,.005,'#bb784e');
  // Fine radio mast and flexible antenna strain relief.
  const radio=ear?.18:-.18, tip=radio*1.2;
  B.rod('metal',[radio,.574,.153],[radio,.628,.153],.026,iron,8);
  B.rod('metal',[radio,.628,.153],[tip,1.064,.218],.010,steel,5,.005);
  B.rod('detail',[tip,1.036,.214],[tip,1.068,.219],.011,paint,5);
  // Individual chassis have real different service assemblies. Low-profile
  // modules stay inside the crawler footprint and preserve its clearance.
  if(hull===0||hull===3){for(let j=0;j<4;j++)B.box('detail',-.142+j*.066,.87,-.19,.053,.032,.18,dark);}
  else if(hull===1||hull===4){for(const x of [-.20,.18]){B.rod('metal',[x,.62,-.18],[x,.87,-.18],.034,edge,6);B.rod('metal',[x,.87,-.18],[x,.87,.06],.034,steel,6);}}
  else {B.box('metal',-.20,.869,-.16,.394,.047,.18,paint);for(let j=0;j<4;j++)B.box('detail',-.165+j*.095,.917,-.138,.057,.008,.125,dark);}
  if(leg){for(const sg of [-1,1])B.rod('metal',[sg*.435,.239,-.18],[sg*.435,.239,.18],.018,edge,6);}
  // Rear recovery spool: wound steel rope, end flanges, retaining cage
  // and red position markers protected inside rubberized bumper corners.
  B.rod('metal',[-.198,.326,.340],[.198,.326,.340],.081,steel,12);
  B.rod('metal',[-.200,.326,.340],[-.167,.326,.340],.110,edge,12);
  B.rod('metal',[.167,.326,.340],[.200,.326,.340],.110,edge,12);
  for(let j=0;j<12;j++)B.rod('detail',[-.152+j*.026,.326,.340],[-.139+j*.026,.326,.340],.087,'#4e544f',10);
  B.rod('metal',[-.244,.235,.347],[-.244,.235,.443],.031,iron,7);B.rod('metal',[.244,.235,.347],[.244,.235,.443],.031,iron,7);
  B.rod('metal',[-.244,.235,.443],[.244,.235,.443],.023,steel,7);
  for(const x of [-.203,.203]){B.box('detail',x-.035,.425,.311,.070,.040,.034,dark);B.box('optic',x-.022,.434,.345,.044,.016,.006,'#b66643');}
  // High-contrast service marking is geometry, not a HUD label.
  // AB / crawler stripe and a punched stencil numeral 01 on the rear deck.
  B.box('metal',-.119,.461,.234,.238,.064,.005,'#343b33');
  const glyphs={'0':[1,1,1,0,1,1,1],'1':[0,0,1,0,0,1,0],'2':[1,0,1,1,1,0,1],'3':[1,0,1,1,0,1,1],'4':[0,1,1,1,0,1,0],'5':[1,1,0,1,0,1,1],'6':[1,1,0,1,1,1,1],'7':[1,0,1,0,0,1,0],'8':[1,1,1,1,1,1,1],'9':[1,1,1,1,0,1,1]},segments=[[0,2,1,2],[0,1,0,2],[1,1,1,2],[0,1,1,1],[0,0,0,1],[1,0,1,1],[0,0,1,0]];
  for(const [j,c] of [...String(unitId||1).padStart(2,'0')].entries())for(let i=0;i<7;i++)if(glyphs[c][i]){const [a,b,d,e]=segments[i],P=(u,v)=>[-.044+j*.06+u*.025,.468+v*.023,.240];B.rod('detail',P(a,b),P(d,e),.0048,'#c4b99a',3);}
  // Front arm, hydraulic cylinder, pincers and exposed winch fairlead.
  const shoulder=[.225,.475,-.076],elbow=[.355,.375,-.394],wr=[.265,.181,-.509];
  B.rod('metal',shoulder,elbow,.043,edge,7);B.rod('metal',add(shoulder,[0,.033,0]),add(elbow,[.012,.040,0]),.025,steel,7);
  B.rod('metal',elbow,wr,.034,paint,7);B.rod('metal',add(elbow,[.03,0,0]),add(wr,[.03,.030,0]),.017,steel,7);
  B.rod('detail',add(elbow,[-.034,0,0]),add(elbow,[.036,0,0]),.054,iron,9);
  B.box('metal',wr[0]-.058,wr[1]-.033,wr[2]-.058,.115,.072,.108,dark);
  for(const sg of [-1,1]){const u=wr[0]+sg*.04;B.rod('metal',[u,wr[1],wr[2]-.048],[u+sg*.022,wr[1]-.018,wr[2]-.124],.019,edge,5);
   B.rod('metal',[u+sg*.022,wr[1]-.018,wr[2]-.124],[u,wr[1]-.018,wr[2]-.162],.014,steel,5);}
  B.rod('metal',[-.204,.232,-.356],[.204,.232,-.356],.036,iron,8);
  B.rod('metal',[-.045,.305,-.343],[.073,.305,-.343],.035,edge,8);
  // Small chipped wear panels. The wear comes from actual exposed edges.
  for(const sg of [-1,1])for(let j=0;j<7;j++){const x=sg*(.16+r()*.049),z=(r()-.5)*.325;B.poly('detail',[[x,.600,z],[x-sg*.014,.600,z-.013],[x-sg*.026,.600,z+.026]],choice(r,[steel,rust,'#4b5148']));}
 }else if(kind==='cargo'){for(let i=0;i<2+(seed%3);i++)trash(B,(r()-.5)*.31,.02+(i%2)*.06,(r()-.5)*.29,r,.61+.40*r());}
 else if(kind==='rotor'){for(let i=0;i<3;i++){const a=TAU*i/3,side=[0,-Math.sin(a),Math.cos(a)],end=[0,Math.cos(a)*1.65,Math.sin(a)*1.65],base=[0,Math.cos(a)*.21,Math.sin(a)*.21];B.poly('metal',[add(base,mul(side,-.12)),add(base,mul(side,.13)),add(end,mul(side,.024)),sub(end,mul(side,.040))],'#b2b2a1');}B.rod('metal',[-.12,0,0],[.14,0,0],.16,'#787d6f',8);}
 return B.finish(kind);
}
export function createWorld({scene,THREE,sim}){
 const root=new THREE.Group(),moving=new THREE.Group();root.name='Afterbloom / live salvage colony';root.add(moving);scene.add(root);
 // A real sky fill, a raking sun, and the unit's own forward inspection lamp.
 // The same day curve drives the atmosphere; blackout never means black geometry.
 const ambient=new THREE.HemisphereLight(0xffe5c6,0x69746b,1.40),sun=new THREE.DirectionalLight(0xffd4a2,2.55);
 sun.castShadow=true;const size=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches?512:1024;sun.shadow.mapSize.set(size,size);
 Object.assign(sun.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:1,far:96});sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00028;sun.shadow.normalBias=.035;
 const torch=new THREE.SpotLight(0xc8f1eb,30,18,.57,.64,2);torch.castShadow=false;
 root.add(ambient,sun,sun.target,torch,torch.target);const nightTint=new THREE.Color(0x93b9c7),dayTint=new THREE.Color(0xf6deb4),skyNight=new THREE.Color(0x8caebe),skyDay=new THREE.Color(0xf2ddbd);
 const cache=new Map(),mats={},details={};
 for(const [kind,src] of [['metal','metal'],['rock','stone'],['soil','soil']]){const m=materialDetail(THREE,src);details[kind]=m;mats[kind]=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,...m,roughness:1,metalness:kind==='metal'?.31:.04,normalScale:new THREE.Vector2(kind==='soil'?.34:.65,kind==='soil'?.34:.65)});}
 mats.detail=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.74,metalness:.23});
 mats.wet=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.16,metalness:.18});
 const wetClock={value:0},wetSky={value:new THREE.Color(0x674e3c)};mats.wet.onBeforeCompile=s=>{
  s.uniforms.wetClock=wetClock;s.uniforms.wetSky=wetSky;
  s.vertexShader='varying vec2 basin;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbasin=position.xz;');
  s.fragmentShader='uniform float wetClock;uniform vec3 wetSky;varying vec2 basin;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`float v=abs(dot(normalize(normal),normalize(vViewPosition)));float ripple=sin(dot(basin,vec2(4.6,8.4))+wetClock*.31+sin(basin.y*3.0+wetClock*.5))*.048;
    float f=.045+.87*pow(1.-v,3.6);float skyBand=.72+.19*sin(basin.x*.47+basin.y*.63)+ripple;
    outgoingLight=mix(outgoingLight*.60,wetSky*skyBand,f);
    #include <opaque_fragment>`);};
 mats.bulb=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,color:0xfff6d8,toneMapped:false});
 mats.optic=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,toneMapped:false});
 const chart=signAtlas(THREE);mats.sign=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,map:chart,roughness:.79,metalness:.18});
 let terrainCells=new Map(),terrainSeed=0;const surfaceHeight=(x,z)=>sampleCrawlerHeight(x,z,terrainCells,terrainSeed);
 let fixed=null,staticKey=null,visualKey=null,visualRecheck=-1,worldState=null,recheck=-1,clock=0,fixtures=[],stacks=[],rotors=[],rotorMeshes=[];
 const cacheMesh=new Map(),actors=new Map(),cargo=new Map(),beacons=[],fireLamps=[];
 // Actual persistent wildlife records, not randomly spawning screen particles.
 // Each species (and each wing pair) costs one draw, even as the ecology grows.
 const wildlife={};for(const kind of ['rat','bird','wing','insect']){const B=makeBatches(THREE,mats,cache);
   if(kind==='rat'){const r=random(23,8,2);shard(B,0,.018,.05,.11,.18,.21,r,'#504c40','detail');B.rod('detail',[0,.14,-.08],[0,.10,-.26],.092,'#5e574b',6,.021);
    for(const x of [-.063,.063])B.rod('detail',[x,.174,-.105],[x*1.15,.232,-.095],.032,'#79675a',5,.013);
    B.rod('detail',[0,.10,.18],[.021,.034,.34],.018,'#715d50',4,.012);B.rod('detail',[.021,.034,.34],[.10,.013,.53],.011,'#715d50',4,.004);}
   else if(kind==='bird'){B.rod('detail',[0,.04,-.22],[0,0,.20],.07,'#9b9c8a',6,.034);B.rod('detail',[0,.052,-.23],[0,.047,-.31],.032,'#b59e6e',4,.008);B.poly('detail',[[-.07,0,.12],[.07,0,.12],[.06,.025,.29],[-.06,.025,.31]],'#454e47');}
   else if(kind==='wing'){B.poly('detail',[[0,0,-.13],[.24,.045,-.11],[.58,.004,.07],[.31,.027,.036],[.16,.034,.13],[0,0,.11]],'#757e74');B.poly('detail',[[.31,.027,.036],[.58,.004,.07],[.49,.001,.115],[.30,.02,.103]],'#424c48');}
   else {B.rod('detail',[0,0,-.024],[0,0,.023],.012,'#544c39',4);B.tri('detail',[0,0,0],[.039,.021,.021],[.021,.007,-.016],'#a6a28b');B.tri('detail',[0,0,0],[-.035,.016,.018],[-.019,.004,-.017],'#aaa58e');}
   const temp=B.finish(kind);const g=temp.children[0].geometry,inst=new THREE.InstancedMesh(g,mats.detail,48);inst.count=0;inst.frustumCulled=false;inst.name='Persistent ecology / '+kind;moving.add(inst);wildlife[kind]=inst;
  }
 const pose=new THREE.Object3D(),wingPose=new THREE.Object3D();
 function prefab(k,seed=0){const key=k+':'+seed;if(!cacheMesh.has(key))cacheMesh.set(key,smallMachines(THREE,mats,cache,k,seed));return cacheMesh.get(key).clone();}
 for(let i=0;i<2;i++){const l=new THREE.PointLight(0xffbe87,0,8,2);beacons.push(l);moving.add(l);}
 const fl=new THREE.PointLight(0xff6422,0,9,2);moving.add(fl);fireLamps.push(fl);
 const maxHaze=95,particles=new Float32Array(maxHaze*3),psize=new Float32Array(maxHaze),tint=new Float32Array(maxHaze*3),aOpacity=new Float32Array(maxHaze);
 const pgeo=new THREE.BufferGeometry();for(const [k,b,n] of [['position',particles,3],['radius',psize,1],['shade',tint,3],['strength',aOpacity,1]])pgeo.setAttribute(k,new THREE.BufferAttribute(b,n).setUsage(THREE.DynamicDrawUsage));
 const smokeMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{tick:{value:0}},vertexShader:`attribute float radius;attribute float strength;attribute vec3 shade;varying vec3 vc;varying float a;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(radius*310./max(1.,-mv.z),1.,110.);vc=shade;a=strength;}`,
 fragmentShader:`varying vec3 vc;varying float a;uniform float tick;float H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);}void main(){vec2 p=gl_PointCoord-.5;float n=N(p*7.+tick*.16)*.7+N(p*15.-tick*.23)*.3;float opacity=(1.-smoothstep(.12,.49,length(p)+(.55-n)*.20))*a;if(opacity<.009)discard;gl_FragColor=vec4(vc,opacity);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});const haze=new THREE.Points(pgeo,smokeMat);haze.frustumCulled=false;haze.renderOrder=3;moving.add(haze);
 const lineCoords=new Float32Array(4*13*2*3),lineGeo=new THREE.BufferGeometry(),lineMat=new THREE.LineBasicMaterial({color:0xb0a17a});
 lineGeo.setAttribute('position',new THREE.BufferAttribute(lineCoords,3).setUsage(THREE.DynamicDrawUsage));const ropes=new THREE.LineSegments(lineGeo,lineMat);ropes.frustumCulled=false;moving.add(ropes);
 const disposeGeo=g=>g?.traverse(o=>{if(o.geometry)o.geometry.dispose();});
 const signature=S=>[(S.art?.seed??0),...S.land.map(c=>[c.x,c.y,c.t,c.look?.seed??0,!!c.site,!!c.wrecked,!!c.pile,!!c.road,!!(c.integrity<=0),!!(c.powerLine>.02),!!(c.pipeLine>.02)].join(','))].join(';');
 const visualSignature=S=>S.land.map(c=>[Math.floor((c.weeds||0)*3),Math.floor((c.contamination||0)*4),Math.floor((c.integrity??1)*4),...(c.trail||[]).map(v=>Math.floor(v*4))].join(',')).join(';');
 function rebuild(S){
  const B=makeBatches(THREE,mats,cache),cells=new Map(S.land.map(c=>[c.x+','+c.y,c])),seed=S.art?.seed??0,masts=[];
  fixtures=[];stacks=[];rotors=[];
  for(const c of S.land){terrainTile(B,c,cells,seed,{trash,weeds});const b=architecture(B,c,sim,seed,fixtures,stacks,rotors);if(b?.anchor)masts.push(b);}
  // Each span terminates at a real building bracket. Limit span and degree to preserve routes and readable sky.
  const ends=new Map();for(const b of masts.slice(1)){const near=masts.filter(e=>e!==b&&Math.hypot(e.x-b.x,e.z-b.z)<11&&Math.hypot(e.x-b.x,e.z-b.z)>3&&(ends.get(e)||0)<2&&masts.indexOf(e)<masts.indexOf(b)).sort((e,f)=>Math.hypot(e.x-b.x,e.z-b.z)-Math.hypot(f.x-b.x,f.z-b.z))[0];if(!near)continue;
   const a=b.anchor,e=near.anchor;if(Math.min(a[1],e[1])<2.3)continue;
   // A free span never passes through a third building or reaches the yard.
   let clear=true;for(let i=1;i<12;i++){const f=i/12,xx=mix(a[0],e[0],f),zz=mix(a[2],e[2],f),tile=cells.get(Math.round(xx/T)+','+Math.round(zz/T));if(tile?.t>=0&&tile!==b.c&&tile!==near.c){clear=false;break;}}
   if(!clear)continue;
   B.cord('detail',a,e,.38,.021,'#303936');ends.set(near,(ends.get(near)||0)+1);}
  const newFixed=B.finish('Yard / steel, soil and basalt');terrainCells=cells;terrainSeed=seed;root.add(newFixed);if(fixed){root.remove(fixed);disposeGeo(fixed);}fixed=newFixed;
  for(const g of rotorMeshes)moving.remove(g);rotorMeshes=rotors.map(loc=>{const g=prefab('rotor');g.position.set(...loc);moving.add(g);return g;});
 }
 function update(dt,time){
  clock=Number.isFinite(time)?time:clock+(dt||0);const S=sim.state;if(!S?.land?.length)return;
  if(recheck<=clock||S!==worldState){
   if(S!==worldState){for(const g of actors.values())moving.remove(g);for(const g of cargo.values())moving.remove(g);actors.clear();cargo.clear();for(const [k,g] of cacheMesh){if(k.startsWith('bot:')){disposeGeo(g);cacheMesh.delete(k);}}}
   const sk=signature(S),structure=sk!==staticKey||S!==worldState;
   if(structure||visualRecheck<=clock){const vk=visualSignature(S);if(structure||vk!==visualKey){rebuild(S);staticKey=sk;visualKey=vk;}visualRecheck=clock+7.5;}
   worldState=S;recheck=clock+.75;
  }
  const b0=sim.player,px=(b0?.x||0)*T,pz=(b0?.y||0)*T,fs=fixtures.filter(f=>(f.c.health??1)>.12&&(!sim.networkStatus||(()=>{const n=sim.networkStatus(f.c);return !((n?.needsPower&&!n.powered)||(n?.needsPipe&&!n.piped));})())).sort((a,b)=>(a.pos[0]-px)**2+(a.pos[2]-pz)**2-((b.pos[0]-px)**2+(b.pos[2]-pz)**2));
  const daylight=clamp(((.5+.5*Math.sin((S.age||0)/240*TAU))-.13)/.74),day=daylight*daylight*(3-2*daylight),storm=clamp(S.weather?.severity||0);
  ambient.color.copy(skyNight).lerp(skyDay,day);ambient.intensity=(.88+day*.95)*(1-.16*storm);sun.color.copy(nightTint).lerp(dayTint,day);
  sun.intensity=(.62+2.3*day)*(1-.55*storm);sun.position.set(px+20,10+day*13,pz+15);sun.target.position.set(px,0,pz);
  wetClock.value=clock;if(scene.fog)wetSky.value.copy(scene.fog.color);const yaw=sim.manual?.yaw??b0?.v1Yaw??0;
  torch.visible=!!b0&&(b0.health??1)>0;torch.intensity=12+28*(1-day);torch.position.set(px-.17*Math.cos(yaw),surfaceHeight(px,pz)+.78,pz+.17*Math.sin(yaw));const tx=px-7*Math.sin(yaw),tz=pz-7*Math.cos(yaw);torch.target.position.set(tx,surfaceHeight(tx,tz)+.30,tz);
  beacons.forEach((l,i)=>{const f=fs[i];l.visible=!!f;if(f){l.position.set(...f.pos);l.color.setHex(f.color);l.intensity=8.5;}});
  for(const o of rotorMeshes)o.rotation.x=clock*.72;
  const bots=S.bots||[],units=new Set();for(const b of bots){const id=b.unitId??b;units.add(id);let g=actors.get(id);if(!g){const l=b.look||{},variant=(l.hull||0)+6*(l.tone||0)+36*(l.eye||0)+108*(l.leg||0)+216*(l.ear===1?1:0)+432*((b.unitId||1)%100);g=prefab('bot',variant);g.userData.prefab='bot:'+variant;g.userData.bx=b.x;g.userData.bz=b.y;actors.set(id,g);moving.add(g);}const dx=b.x-g.userData.bx,dz=b.y-g.userData.bz;
   if(b===b0&&Number.isFinite(b.v1Yaw)&&!b.job&&!S.v1Auto)g.rotation.y=b.v1Yaw;else if(Math.hypot(dx,dz)>.0001)g.rotation.y=Math.atan2(-dx,-dz);
   const health=b.health??1,x=b.x*T,z=b.y*T,gy=surfaceHeight(x,z),sin=Math.sin(g.rotation.y),cos=Math.cos(g.rotation.y),span=.34;
   const pitch=Math.atan2(surfaceHeight(x-span*sin,z-span*cos)-surfaceHeight(x+span*sin,z+span*cos),span*2);
   const roll=Math.atan2(surfaceHeight(x+span*cos,z-span*sin)-surfaceHeight(x-span*cos,z+span*sin),span*2);
   g.rotation.order='YXZ';g.rotation.x=clamp(pitch,-.35,.35);
   g.position.set(x,gy-.031+(health>0&&Math.hypot(dx,dz)>.0001?.007*Math.sin(clock*14):0),z);g.rotation.z=health>0?clamp(roll,-.35,.35)+.09*(1-health):.66;g.userData.bx=b.x;g.userData.bz=b.y;g.visible=b!==b0||!sim.firstPerson;}
  for(const [k,g] of actors)if(!units.has(k)){moving.remove(g);actors.delete(k);const ck=g.userData.prefab;if(ck&&![...actors.values()].some(o=>o.userData.prefab===ck)){disposeGeo(cacheMesh.get(ck));cacheMesh.delete(ck);}}
  let count=0,ropeCount=0;const put=(p,r,col,s)=>{if(count>=maxHaze)return;particles.set(p,count*3);tint.set(col,count*3);psize[count]=r;aOpacity[count]=s;count++;};
  for(const [j,p] of stacks.entries())for(let i=0;i<10;i++){let u=(clock*.14+i*.10+j*.17)%1;put([p[0]+u*u*2.5,p[1]+u*2.85,p[2]+u*.58+Math.sin(i*1.11+clock*.43)*u*.18],.45+u*1.35,[.12,.14,.132],.14*Math.sin(PI*u));}
  let fireCell=null;for(const c of S.land)if(c.fire>.04){const f=c.fire,x=c.x*T+.60,z=c.y*T+.29,y=sampleTerrainHeight(x,z,terrainCells,terrainSeed)+(c.t>=0?.43:.13);for(let j=0;j<7;j++){const u=(clock*(.36+.23*f)+j/7)%1;put([x+Math.sin(j*3.3)*.18+u*.23,y+u*(.86+f),z+Math.cos(j*4.7)*.22],(.27+.50*f)*(1-u*.59),[1,.18+u*.18,.018],.83*(1-u));}if(!fireCell||f>fireCell.f)fireCell={x,z,y,f};}
  fl.visible=!!fireCell;if(fireCell){fl.position.set(fireCell.x,fireCell.y+.38,fireCell.z);fl.intensity=(5+14*fireCell.f)*(.92+.08*Math.sin(clock*16));}
  for(const b of bots)if(b.phase==='work'&&['build','repair','pave','powerline','pipeline','fabricate'].includes(b.job?.kind)&&(Math.sin(clock*4.1+b.unitId)>0)){const ex=b.x*T,ez=b.y*T,ey=surfaceHeight(ex,ez);for(let j=0;j<4;j++){const u=(clock*1.8+j*.23)%1;put([ex+.28+u*.70*Math.cos(j*2.27),ey+.50+u*.5-u*u*.86,ez+.32+u*.49*Math.sin(j*2.27)],.04*(1-u*.6),[1,.57,.11],.85*(1-u));}}
  for(const i of Object.values(wildlife))i.count=0;
  for(const a of S.wildlife||[]){const i=wildlife[a.kind];if(!i||i.count>=48||a.consumedAt!==undefined)continue;
    const dead=a.state==='dead',ang=Math.atan2(-(a.dx||0),-(a.dy||0));pose.position.set(a.x*T,surfaceHeight(a.x*T,a.y*T)+Math.max(.012,(a.z||0)*.235),a.y*T);pose.rotation.set(0,ang,dead?.76:0);pose.scale.set(1,1,1);pose.updateMatrix();
    i.setMatrixAt(i.count++,pose.matrix);if(a.kind==='bird'){const wings=wildlife.wing;for(const sg of [-1,1]){wingPose.position.set(0,.027,0);const flight=!dead&&a.state!=='perch',flap=flight?(.12+.43*Math.sin(clock*7.8+(a.phase||0))):-.28;
      wingPose.rotation.set(0,0,sg*flap);wingPose.scale.set(sg*(flight?1:.35),1,flight?1:.64);wingPose.updateMatrix();const m=wingPose.matrix.premultiply(pose.matrix);wings.setMatrixAt(wings.count++,m);}}
  }for(const i of Object.values(wildlife))i.instanceMatrix.needsUpdate=true;
  const goods=new Set();for(const d of S.debris||[]){const id=d.uid??d;goods.add(id);let g=cargo.get(id);if(!g){g=prefab('cargo',(d.shape??d.uid??0)%9);cargo.set(id,g);moving.add(g);}
   let x=0,z=0;const drift=d.drift;if(drift){x=drift.u*T;z=drift.v*T;}else if(Number.isFinite(d.x)&&Number.isFinite(d.y)){x=(d.x/32+d.y/16)*T;z=(d.y/16-d.x/32)*T;}else if(Number.isFinite(d.shoreX)){const vec=DIR[d.shoreSide||0];x=(d.shoreX+.65*vec[0])*T;z=(d.shoreY+.65*vec[1])*T;}else{g.visible=false;continue;}
   const phase=clock+.23*(d.uid||0),w=-1.46+Math.sin(x*.22+z*.13-clock*1.17+.55*Math.sin((-x*.12+z*.33)*.39+clock*.14))*.24+.10*Math.sin(-x*.12+z*.33-clock*1.48);
   const b=d.hooked?bots.find(b=>b.job?.kind==='haul'&&b.job.uid===d.uid&&b.phase==='work'):null;let y=w;
   if(b&&ropeCount+13*2<=lineCoords.length/3){const k=clamp(((b.time||0)-.18)/.82),pull=k*k*(3-2*k),cast=clamp((b.time||0)/.18),dx=x-b.x*T,dz=z-b.y*T,l=Math.hypot(dx,dz)||1,gr=[b.x*T+dx/l*.39,surfaceHeight(b.x*T,b.y*T)+.40,b.y*T+dz/l*.39];x=mix(x,gr[0],pull);z=mix(z,gr[2],pull);y=mix(y,gr[1],pull);const end=[mix(gr[0],x,cast),mix(gr[1],y,cast),mix(gr[2],z,cast)];let p=gr;for(let j=1;j<=12;j++){let f=j/12,q=gr.map((a,i)=>mix(a,end[i],f));q[1]-=.16*(1-pull)*Math.sin(PI*f);lineCoords.set(p,ropeCount++*3);lineCoords.set(q,ropeCount++*3);p=q;}}
   g.visible=true;g.position.set(x,y,z);g.rotation.set(.09*Math.sin(phase*.74),.49*(d.shape??1),.095*Math.sin(phase*.64));}
  for(const [k,g] of cargo)if(!goods.has(k)){moving.remove(g);cargo.delete(k);}
  pgeo.setDrawRange(0,count);for(const k of Object.keys(pgeo.attributes))pgeo.attributes[k].needsUpdate=true;smokeMat.uniforms.tick.value=clock;
  lineGeo.setDrawRange(0,ropeCount);lineGeo.attributes.position.needsUpdate=true;
 }
 update(0,0);
 return {update,root,surfaceHeight,get fixtures(){return fixtures;},dispose(){scene.remove(root);disposeGeo(fixed);for(const o of Object.values(wildlife)){o.geometry.dispose();o.dispose();}for(const g of cacheMesh.values())disposeGeo(g);pgeo.dispose();lineGeo.dispose();smokeMat.dispose();lineMat.dispose();chart.dispose();for(const k of Object.values(details))for(const t of Object.values(k))t.dispose();for(const m of Object.values(mats))m.dispose();for(const l of [...beacons,fl,torch,sun,ambient])l.dispose();}};
}
