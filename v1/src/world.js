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
      stone?.70+a*.15+b*.16+grit*.17:.66+.22*b+grit*.42+.14*a-.18*wet;
    rgb[o]=clamp(val+(metal?crust*.10:0))*255;rgb[o+1]=clamp(val-(metal?crust*.07:0))*255;rgb[o+2]=clamp(val-(metal?crust*.15:0))*255;rgb[o+3]=255;
    orm[o]=255;orm[o+1]=(metal?.54+crust*.4:stone?.69+.24*b:.54+.41*b-.34*wet)*255;orm[o+2]=(metal?.52*(1-crust):.03)*255;orm[o+3]=255;
    heights[i]=(metal?(b*.12+grain*.09+crust*.45+bar):((b*.6+c*.37+grain*.08+grit)*(1-.8*wet)));
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4,dx=heights[y*n+(x+1)%n]-heights[y*n+(x+n-1)%n],dy=heights[((y+1)%n)*n+x]-heights[((y+n-1)%n)*n+x],v=unit([-dx*1.3,-dy*1.3,1]);for(let j=0;j<3;j++)normals[i+j]=Math.round((.5+.5*v[j])*255);normals[i+3]=255;}
  function tex(data,srgb=false){const t=new THREE.DataTexture(data,n,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.needsUpdate=true;return t;}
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
   const sf=k==='soil'?.42:k==='rock'?.67:.85;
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
function tile(B,c,cells,seed){
 const {x:ix,y:iz}=c,x=ix*T,z=iz*T,r=random(ix+293,iz+184,seed),deck=c.born!==undefined;
 const corner=(i,j)=>[(i-.5)*T+(hash(i,j,seed)-.5)*.48,-.01,(j-.5)*T+(hash(j,i,seed^77)-.5)*.48];
 const points=[corner(ix,iz),corner(ix+1,iz),corner(ix+1,iz+1),corner(ix,iz+1)],lookup=(dx,dz)=>cells.get((ix+dx)+','+(iz+dz));
 const ns=[lookup(0,-1),lookup(1,0),lookup(0,1),lookup(-1,0)],topTone=deck?'#5b5b50':choice(r,SOILS);
 const top=[];for(let i=0;i<4;i++){const a=points[i],b=points[(i+1)%4],next=ns[i],n=[[0,-1],[1,0],[0,1],[-1,0]][i];top.push(a);
   if(!next){const mid=[(a[0]+b[0])/2,0,(a[2]+b[2])/2],out=deck?.01:.04+.39*r();
    mid[0]+=out*n[0];mid[2]+=out*n[1];top.push(mid);
    for(const [u,v] of [[a,mid],[mid,b]]){
     const e=[u[0]+n[0]*(.2+r()*.42),-.58-r()*.33,u[2]+n[1]*(.2+r()*.42)],f=[v[0]+n[0]*.56,-.62-r()*.25,v[2]+n[1]*.56],g=[u[0]+n[0]*1.25,-2.5,u[2]+n[1]*1.25],h=[v[0]+n[0]*1.25,-2.5,v[2]+n[1]*1.25];
     if(!deck){B.poly('rock',[u,[u[0],-2.65,u[2]],[v[0],-2.65,v[2]],v],'#414641');B.poly('rock',[u,e,f,v],choice(r,BASALT));B.poly('rock',[e,g,h,f],choice(r,BASALT));for(let k=0;k<3;k++){let f0=r();const cx=mix(u[0],v[0],f0)+n[0]*(.45+r()*.75),cz=mix(u[2],v[2],f0)+n[1]*(.45+r()*.75);shard(B,cx,-1.97+r()*.22,cz,.45+r()*.58,.65+r()*.66,.48+r()*.65,r,choice(r,BASALT));}}
     else {B.poly('metal',[u,v,[v[0],-.33,v[2]],[u[0],-.33,u[2]]],'#513e31');const pos=[u[0]-n[0]*.18,-.05,u[2]-n[1]*.18];B.rod('metal',[pos[0],-2.55,pos[2]],pos,.16,'#4f4035',7);B.rod('metal',[u[0],-1.5,u[2]],[v[0],-.25,v[2]],.08,'#694d3a',4);}}
    if(r()<.19){const U=[mid[0]-n[0]*.30,0,mid[2]-n[1]*.30];B.rod('metal',U,[U[0],.43,U[2]],.105,'#5a5144',7);B.rod('metal',[U[0],.39,U[2]],[U[0],.47,U[2]],.16,'#786550',7);}
   }}
 for(let i=0;i<top.length;i++){let a=top[i],b=top[(i+1)%top.length];B.tri(deck?'metal':'soil',[x,.003,z],b,a,topTone);}
 if(c.t<0&&!c.pile){
  // Fine occlusion never changes pathfinding. Textures and low debris do not make an invisible wall.
  const n=Math.floor(4+r()*8);for(let j=0;j<n;j++){const u=x+(r()-.5)*3.70,v=z+(r()-.5)*3.70;let scale=.033+r()*.10;shard(B,u,.004,v,scale*1.4,scale*.38,scale,r,choice(r,BASALT));}
  if(c.road||c.traffic>.12){const roads=[0,1,2,3].filter(i=>ns[i]?.road);const hub=[x+(r()-.5)*.39,.011,z+(r()-.5)*.39];if(!roads.length)roads.push(Math.floor(r()*4));for(const i of roads){const a=points[i],b=points[(i+1)%4],end=[(a[0]+b[0])/2,.011,(a[2]+b[2])/2],d=unit(sub(end,hub)),side=[-d[2],0,d[0]];for(const q of [-.24,.24]){const left=add(hub,mul(side,q)),right=add(end,mul(side,q)),width=.11+r()*.1;B.poly('soil',[add(left,mul(side,-width)),add(left,mul(side,width)),add(right,mul(side,width)),add(right,mul(side,-width))],'#454238');}}}
  if(r()<.36||c.wetness>.45){const u=x+(r()-.5)*1.7,v=z+(r()-.5)*1.8,pts=[],angle=r()*TAU,len=.34+r()*.87,wid=.14+.26*r();
    const phases=[r()*TAU,r()*TAU,r()*TAU];
    for(let j=0;j<24;j++){const t=TAU*j/24,f=.75+.19*Math.sin(t*3+phases[0])+.10*Math.sin(t*5+phases[1])+.09*Math.cos(t*7+phases[2]),a=Math.cos(t)*len*f,b=Math.sin(t)*wid*f+.13*Math.sin(t*2+phases[0])*wid;pts.push([u+Math.cos(angle)*a-Math.sin(angle)*b,.022,v+Math.sin(angle)*a+Math.cos(angle)*b]);}
    const rim=pts.map(p=>[u+(p[0]-u)*1.17,.017,v+(p[2]-v)*1.15]);for(let j=0;j<24;j++){B.tri('soil',[u,.017,v],rim[(j+1)%24],rim[j],'#3e4038');B.tri('wet',[u,.022,v],pts[(j+1)%24],pts[j],'#443f35');}}
  // On the service side of buildings, debris tells a story: discarded panels at the
  // threshold, dented drums against the wall, and a grated sump draining the yard.
  const touching=ns.map((q,i)=>q&&q.t>=0&&!q.site?i:-1).filter(i=>i>=0);
  if(touching.length){const n=[[0,-1],[1,0],[0,1],[-1,0]][touching[0]],l=[-n[1],n[0]];
   const P=(u,v,h)=>[x+n[0]*(1.45+v)+l[0]*u,h,z+n[1]*(1.45+v)+l[1]*u];
   B.poly('metal',[P(-1.30,-.25,.032),P(1.3,-.25,.032),P(1.30,.20,.032),P(-1.3,.20,.032)],'#2b3332');
   for(let j=0;j<24;j++){let f=j*.109-1.27;B.rod('metal',P(f,-.25,.046),P(f,.20,.046),.021,'#767568',4);}
   for(let j of [-.26,.20])B.rod('metal',P(-1.33,j,.043),P(1.33,j,.043),.035,'#635b4e',4);
   for(let j=0;j<4;j++){const p=P((j%2?1:-1)*(.95+r()*.44),.34+r()*.14,.026);trash(B,p[0],p[1],p[2],r,.36+r()*.65);}
   if(r()<.57){const q=P(r()<.5?1.43:-1.43,.28,.015),hi=add(q,[.017,.54,-.007]);B.rod('metal',q,hi,.185,'#815b43',9);for(let t of [.07,.32,.86]){const v=add(q,[0,t*.54,0]);B.rod('detail',v,add(v,[0,.034,0]),.192,'#514f44',9);}}
  }else if(c.road&&r()<.53){const aa=r()*TAU,vx=Math.cos(aa),vz=Math.sin(aa),P=(u,v,h)=>[x+vx*u-vz*v,h,z+vz*u+vx*v];
   B.poly('metal',[P(-.64,-.32,.026),P(.67,-.30,.027),P(.63,.32,.025),P(-.62,.34,.027)],'#616356');for(let j=0;j<10;j++){const u=j*.113-.56;B.rod('detail',P(u,-.25,.035),P(u+.09,-.14,.035),.012,'#8b8977',3);B.rod('detail',P(u+.04,.20,.035),P(u+.13,.09,.035),.012,'#8b8977',3);}
  }
  if(r()<.55&&!c.road)trash(B,x+(r()-.5)*3.1,.02,z+(r()-.5)*3.1,r,.42+.55*r());
  for(let j=0;j<2+Math.floor((c.weeds||0)*12);j++){const u=x+(r()<.5?-1:1)*(.95+r()*.9),v=z+(r()-.5)*3.6;weeds(B,u,.012,v,r,c.weeds||r()*.6);}
 }
 if(c.pile||c.wrecked||c.site){let count=c.wrecked?18:c.site?6:14;for(let i=0;i<count;i++){let u=(r()-.5)*2.7,v=(r()-.5)*2.3;trash(B,x+u,.035+Math.max(0,.49-Math.hypot(u,v)*.45)*r(),z+v,r,.55+r()*1.20);}}
 if(c.powerLine>.02||c.pipeLine>.02)for(const [dx,dz] of [[1,0],[0,1]]){const n=lookup(dx,dz);if(!n)continue; if(c.pipeLine>.02&&n.pipeLine>.02){const a=[x+.45,.13,z+.45],b=[x+.45+dx*T,.13,z+.45+dz*T];B.rod('metal',a,b,.115,'#636a61',8);for(let f of [.12,.48,.84]){const p=add(a,mul(sub(b,a),f));B.rod('metal',p,add(p,[dx*.08,0,dz*.08]),.14,'#5d503f',7);}}if(c.powerLine>.02&&n.powerLine>.02){B.cord('detail',[x-.71,.13,z-.67],[x+dx*T-.71,.13,z+dz*T-.67],.08,.034,'#2c3530');}}
}
function architecture(B,c,sim,seed,fixtures,stacks,rotors){
 if(c.t<0||c.wrecked||c.site||!c.look)return;
 const a=sim.artwork(c),faces=a?.mesh3d;if(!faces?.length)return;
 const x=c.x*T,z=c.y*T,sc=.246,r=random(c.x+321,c.y+147,seed);
 const convert=p=>[x+p[0]*sc,p[2]*sc+.031,z+p[1]*sc],eq=(a,b)=>Math.abs(a-b)<1e-5,match=(a,b)=>a.length===b.length&&a.every((n,i)=>eq(n,b[i]));
 let topH=0,front=0,back=0,shaft=null;
 for(let idx=0;idx<faces.length;idx++){
   const f=faces[idx],pt=f.points;if(!pt||pt.length<2)continue;
   const pts=pt.map(convert);for(const p of pts){if(!f.wire&&p[1]>topH)topH=p[1];front=Math.max(front,p[2]-z);back=Math.min(back,p[2]-z);}
   if(f.wire){const radius=clamp((f.width||.35)*sc*.38,.013,.12);for(let i=1;i<pts.length;i++)B.rod('detail',pts[i-1],pts[i],radius,f.fill,3);continue;}
   B.poly('metal',pts,f.fill);
   // Source prisms deliberately drew only their two visible isometric walls and their lid.
   // Recognise the actual consecutive faces, and close every such volume, including rooftop machinery.
   const side=faces[idx+1],cap=faces[idx+2],p0=pt[0],p1=pt[1],p2=pt[2];
   if(pt.length===4&&side?.points?.length===4&&cap?.points?.length===4&&!side.wire&&!cap.wire&&
       eq(p0[1],p1[1])&&eq(p1[1],p2[1])&&eq(p0[2],p1[2])&&p2[2]>p0[2]&&
       match(side.points[1],p1)&&match(side.points[2],p2)&&match(cap.points[2],p2)&&match(cap.points[3],pt[3])){
    const u=p0[0],v=side.points[0][1],l=p0[2],U=p1[0],V=p0[1],h=p2[2];if(!(U>u&&V>v))continue;
    B.poly('metal',[[u,v,l],[U,v,l],[U,v,h],[u,v,h]].map(convert),f.fill);
    B.poly('metal',[[u,v,l],[u,v,h],[u,V,h],[u,V,l]].map(convert),side.fill);
    if(h-l>4&&U-u>3){for(let j=u+.55;j<U-.2;j+=1.34){B.rod('detail',convert([j,v-.045,l+.28]),convert([j,v-.045,h-.3]),.016,'#555b51',3);}
     for(let j=u+1;j<U-.3;j+=4)B.rod('metal',convert([j,v-.13,l+.11]),convert([j,v-.13,h-.14]),.035,'#625c4b',4);
     if(U-u>5&&h-l>8){let y=h-4;
      B.poly('metal',[[u+.6,v-.11,y],[u+3.5,v-.11,y],[u+3.5,v-.11,y+2.2],[u+.6,v-.11,y+2.2]].map(convert),'#283230');
      for(let j=0;j<5;j++)B.rod('detail',convert([u+.7,v-.18,y+.27+j*.35]),convert([u+3.35,v-.18,y+.27+j*.35]),.025,'#687064',3);
     }}
    if(h-l>6&&V-v>3){const wall=(q,k)=>convert([u-.13,v+q,k]);for(let m=.7;m<V-v-.2;m+=1.52)B.rod('detail',wall(m,l+.19),wall(m,h-.21),.018,'#58605b',3);
      const s=wall(.32,l+.8),e=wall(.32,h-.6);B.rod('metal',s,e,.048,'#71634e',6);
      B.rod('metal',wall(.32,l+.82),wall(Math.min(2.5,V-v-.2),l+.82),.049,'#71634e',6);
    }
   }
   // Find the real top of the main exhaust rather than emitting smoke from a fixed tile coordinate.
   if((c.t===1||c.t===4||c.t===11)&&pt.length>=7&&pt.every(p=>eq(p[2],pt[0][2]))){
      const center=pts.reduce((a,p)=>add(a,p),[0,0,0]).map(k=>k/pts.length);if(!shaft||center[1]>shaft[1])shaft=center;
   }
 }
 if(shaft&&shaft[1]>3)stacks.push(shaft);
 if(a.turbineHub&&c.t===14){const xx=a.turbineHub[0]-32,hh=topH/sc-1.2,yy=a.turbineHub[1]-65+hh;rotors.push([x+(xx*.5+yy)*sc,hh*sc,z+(-xx*.5+yy)*sc]);}
 // Real service-board brackets / ceramic-caged maintenance bulbs. Strong accents are rare and backed by geometry.
 const az=z+Math.min(1.84,front+.016),cx=x-.40,cy=Math.min(2.05,Math.max(1.42,topH*.33)),pw=1.23,ph=.25;
 B.box('metal',cx-pw*.5,cy-ph*.52,az-.145,pw,.025,.17,'#5a594a');B.box('metal',cx+pw*.33,0,az-.12,.048,cy+.14,.055,'#685641');
 const A=[cx-pw/2,cy-ph/2,az+.015],D=[cx-pw/2,cy+ph/2,az+.015],C=[cx+pw/2,cy+ph/2,az+.015],E=[cx+pw/2,cy-ph/2,az+.015],i=c.t%18,u0=((i%2)*256+.9)/512,u1=((i%2)*256+255)/512,v0=1-((i>>1)*52+49)/512,v1=1-((i>>1)*52+.5)/512;
 B.tri('sign',A,E,C,'#ffffff',[[u0,v0],[u1,v0],[u1,v1]]);B.tri('sign',A,C,D,'#ffffff',[[u0,v0],[u1,v1],[u0,v1]]);
 if(c.t===0||sim.buildingFixtureOn?.(c)){const px=cx+.57,pz=az+.09,py=cy+.35;B.box('metal',px-.14,py-.035,pz-.16,.28,.11,.23,'#615a45');B.box('bulb',px-.095,py-.072,pz-.10,.19,.04,.13,'#f5bd74');for(let j=-1;j<=1;j++)B.rod('detail',[px+j*.06,py-.076,pz-.096],[px+j*.06,py-.076,pz+.032],.007,'#373a33',3);
   fixtures.push({c,pos:[px,py-.13,pz+.075],color:0xffb57b});}
 // First-person routes also see the service side. Add anchored hose, meter and junction box on the far apron.
 const zz=z+Math.max(-1.84,back)-.015,px=x+.72;
 B.box('metal',px-.19,.34,zz-.09,.36,.43,.15,'#666958');for(let k=0;k<4;k++)B.box('detail',px-.135,.43+k*.059,zz-.103,.24,.018,.019,'#313d37');
 B.cord('detail',[px-.1,.40,zz-.11],[px-.75,.39,zz-.12],.18,.025,'#3d3a32');
 // Concrete apron houses bolted conduit trunk, cleanout cap and hinge points.
 // Everything is placed inside the occupied tile to avoid obstructing routes.
 const serviceZ=z+1.7,cableX=x+.87;
 if(c.t!==2&&c.t!==3&&topH>2.5){
  B.rod('metal',[cableX,.18,serviceZ],[cableX,.89,serviceZ],.057,'#5e5949',8);
  B.rod('metal',[cableX,.89,serviceZ],[cableX-.25,.89,serviceZ-.21],.057,'#64614f',8);
  B.rod('metal',[cableX-.25,.89,serviceZ-.21],[cableX-.25,.89,serviceZ-.55],.057,'#575d51',8);
  for(const y of [.22,.55,.85]){B.rod('detail',[cableX,y,serviceZ],[cableX,y+.04,serviceZ],.071,'#797364',8);}
  B.box('metal',x-.08,.22,serviceZ-.19,.42,.18,.24,'#534b3e');B.box('detail',x-.04,.32,serviceZ+.055,.34,.018,.014,'#272e2b');
  for(let i=0;i<7;i++)B.rod('detail',[x-.045+i*.053,.39,serviceZ-.15],[x-.045+i*.053,.39,serviceZ+.008],.012,'#8c8c77',3);
 }
 if(c.t===1||c.t===4||c.t===11){const xx=x-1.28;B.rod('metal',[xx,.08,serviceZ],[xx,.68,serviceZ],.15,'#615946',9);B.rod('metal',[xx,.68,serviceZ],[xx,.74,serviceZ],.17,'#858170',9);B.rod('detail',[xx,.746,serviceZ],[xx,.763,serviceZ],.043,'#43463d',7);}

 return {x,z,h:topH,c};
}
function smallMachines(THREE,mats,cache,kind,seed=0){
 const B=makeBatches(THREE,mats,cache),r=random(seed,73,91);
 if(kind==='bot'){
  // Worn autonomous recovery crawler: the bumper bridges a protected dual-track
  // suspension, a compact power pack supports an offset sensor gimbal, and the
  // front manipulator reels the salvage in. Industrial yellow paint on actual
  // panel faces; exposed metal where it gets hit. Forward is -Z.
  function bevel(k,x0,x1,y0,y1,z0,z1,inset,colors){
    const ring=(y,r)=>[[x0+r,y,z0],[x1-r,y,z0],[x1,y,z0+r],[x1,y,z1-r],[x1-r,y,z1],[x0+r,y,z1],[x0,y,z1-r],[x0,y,z0+r]];
    const a=ring(y0,inset),v=ring(y1-inset*.52,inset),b=ring(y1,inset*1.52);
    for(let i=0;i<8;i++){const j=(i+1)%8;B.poly(k,[a[i],a[j],v[j],v[i]],colors[i%2]);B.poly(k,[v[i],v[j],b[j],b[i]],colors[2]);}
    B.poly(k,b.slice().reverse(),colors[2]);
  }
  const paint='#b08a53',edge='#65553e',pale='#c5ac6e',dark='#313e3a',iron='#505a53',steel='#788079',rust='#78563d';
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
  B.rod('optic',[-.060,.748,-.296],[-.060,.748,-.301],.029,'#62bfb1',12);
  B.rod('detail',[.128,.748,-.296],[.128,.748,-.301],.038,'#162c2e',12);
  B.rod('optic',[.128,.748,-.301],[.128,.748,-.304],.016,'#61a7a4',9);
  for(const x of [-.130,.191])B.rod('optic',[x,.694,-.275],[x,.694,-.279],.013,'#c9d1b3',7);
  B.box('metal',-.119,.866,-.238,.294,.018,.23,'#756348');B.rod('detail',[-.142,.807,.138],[.197,.807,.138],.008,dark,4);
  B.box('metal',-.143,.698,.137,.317,.094,.016,'#444d43');
  for(let k=0;k<4;k++)B.box('detail',-.130,.711+k*.018,.155,.091,.009,.004,'#232e2a');
  B.box('optic',.078,.738,.156,.024,.009,.005,'#70b3a0');B.box('optic',.12,.738,.156,.011,.009,.005,'#bb784e');
  // Fine radio mast and flexible antenna strain relief.
  B.rod('metal',[-.18,.574,.153],[-.18,.628,.153],.026,iron,8);
  B.rod('metal',[-.18,.628,.153],[-.215,1.064,.218],.010,steel,5,.005);
  B.rod('detail',[-.215,1.036,.214],[-.216,1.068,.219],.011,paint,5);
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
  const glyphs={'0':[1,1,1,0,1,1,1],'1':[0,0,1,0,0,1,0]},segments=[[0,2,1,2],[0,1,0,2],[1,1,1,2],[0,1,1,1],[0,0,0,1],[1,0,1,1],[0,0,1,0]];
  for(const [j,c] of [...'01'].entries())for(let i=0;i<7;i++)if(glyphs[c][i]){const [a,b,d,e]=segments[i],P=(u,v)=>[-.044+j*.06+u*.025,.468+v*.023,.240];B.rod('detail',P(a,b),P(d,e),.0048,'#c4b99a',3);}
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
 for(const [kind,src] of [['metal','metal'],['rock','stone'],['soil','soil']]){const m=materialDetail(THREE,src);details[kind]=m;mats[kind]=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,...m,roughness:1,metalness:kind==='metal'?.31:.04,normalScale:new THREE.Vector2(.75,.75)});}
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
 let fixed=null,staticKey=null,worldState=null,recheck=-1,clock=0,fixtures=[],stacks=[],rotors=[],rotorMeshes=[];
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
 const signature=S=>[(S.art?.seed??0),...S.land.map(c=>[c.x,c.y,c.t,c.look?.seed??0,!!c.site,!!c.wrecked,!!c.pile,!!c.road,!!(c.integrity<=0),!!(c.powerLine>.02),!!(c.pipeLine>.02),Math.floor((c.weeds||0)*3)].join(','))].join(';');
 function rebuild(S){
  const B=makeBatches(THREE,mats,cache),cells=new Map(S.land.map(c=>[c.x+','+c.y,c])),seed=S.art?.seed??0,masts=[];
  fixtures=[];stacks=[];rotors=[];
  for(const c of S.land){tile(B,c,cells,seed);const b=architecture(B,c,sim,seed,fixtures,stacks,rotors);if(b)masts.push(b);}
  // Each span terminates at a real building bracket. Limit span and degree to preserve routes and readable sky.
  const ends=new Map();for(const b of masts.slice(1)){const near=masts.filter(e=>e!==b&&Math.hypot(e.x-b.x,e.z-b.z)<11&&Math.hypot(e.x-b.x,e.z-b.z)>3&&(ends.get(e)||0)<2&&masts.indexOf(e)<masts.indexOf(b)).sort((e,f)=>Math.hypot(e.x-b.x,e.z-b.z)-Math.hypot(f.x-b.x,f.z-b.z))[0];if(!near)continue;
   const a=[b.x+.47,Math.min(4.2,b.h*.56),b.z+.72],e=[near.x+.49,Math.min(4.3,near.h*.58),near.z+.69];if(Math.min(a[1],e[1])<2)continue;
   for(const p of [a,e]){B.rod('metal',[p[0],p[1]-.66,p[2]],p,.034,'#605b4b',5);B.rod('detail',p,[p[0],p[1]+.07,p[2]],.078,'#909487',6);}
   B.cord('detail',a,e,.61,.021,'#303936');B.cord('detail',add(a,[.07,.09,0]),add(e,[.07,.09,0]),.43,.014,'#4f4a3c');ends.set(near,(ends.get(near)||0)+1);}
  const newFixed=B.finish('Yard / steel, soil and basalt');root.add(newFixed);if(fixed){root.remove(fixed);disposeGeo(fixed);}fixed=newFixed;
  for(const g of rotorMeshes)moving.remove(g);rotorMeshes=rotors.map(loc=>{const g=prefab('rotor');g.position.set(...loc);moving.add(g);return g;});
 }
 function update(dt,time){
  clock=Number.isFinite(time)?time:clock+(dt||0);const S=sim.state;if(!S?.land?.length)return;
  if(recheck<=clock||S!==worldState){const sk=signature(S);if(sk!==staticKey){rebuild(S);staticKey=sk;}worldState=S;recheck=clock+.75;}
  const b0=sim.player,px=(b0?.x||0)*T,pz=(b0?.y||0)*T,fs=fixtures.filter(f=>(f.c.health??1)>.12&&(!sim.networkStatus||(()=>{const n=sim.networkStatus(f.c);return !((n?.needsPower&&!n.powered)||(n?.needsPipe&&!n.piped));})())).sort((a,b)=>(a.pos[0]-px)**2+(a.pos[2]-pz)**2-((b.pos[0]-px)**2+(b.pos[2]-pz)**2));
  const daylight=clamp(((.5+.5*Math.sin((S.age||0)/240*TAU))-.13)/.74),day=daylight*daylight*(3-2*daylight),storm=clamp(S.weather?.severity||0);
  ambient.color.copy(skyNight).lerp(skyDay,day);ambient.intensity=(.88+day*.95)*(1-.16*storm);sun.color.copy(nightTint).lerp(dayTint,day);
  sun.intensity=(.62+2.3*day)*(1-.55*storm);sun.position.set(px+20,10+day*13,pz+15);sun.target.position.set(px,0,pz);
  wetClock.value=clock;if(scene.fog)wetSky.value.copy(scene.fog.color);const yaw=sim.manual?.yaw??b0?.v1Yaw??0;
  torch.visible=!!b0&&(b0.health??1)>0;torch.intensity=12+28*(1-day);torch.position.set(px-.17*Math.cos(yaw),.78,pz+.17*Math.sin(yaw));torch.target.position.set(px-7*Math.sin(yaw),.30,pz-7*Math.cos(yaw));
  beacons.forEach((l,i)=>{const f=fs[i];l.visible=!!f;if(f){l.position.set(...f.pos);l.color.setHex(f.color);l.intensity=8.5;}});
  for(const o of rotorMeshes)o.rotation.x=clock*.72;
  const bots=S.bots||[],units=new Set();for(const b of bots){const id=b.unitId??b;units.add(id);let g=actors.get(id);if(!g){g=prefab('bot');g.userData.bx=b.x;g.userData.bz=b.y;actors.set(id,g);moving.add(g);}const dx=b.x-g.userData.bx,dz=b.y-g.userData.bz;
   if(b===b0&&Number.isFinite(b.v1Yaw)&&!b.job&&!S.v1Auto)g.rotation.y=b.v1Yaw;else if(Math.hypot(dx,dz)>.0001)g.rotation.y=Math.atan2(-dx,-dz);
   const health=b.health??1;g.position.set(b.x*T,.003+(health>0&&Math.hypot(dx,dz)>.0001?.011*Math.sin(clock*14):0),b.y*T);g.rotation.z=health>0?.09*(1-health):.66;g.userData.bx=b.x;g.userData.bz=b.y;g.visible=b!==b0||!sim.firstPerson;}
  for(const [k,g] of actors)if(!units.has(k)){moving.remove(g);actors.delete(k);}
  let count=0,ropeCount=0;const put=(p,r,col,s)=>{if(count>=maxHaze)return;particles.set(p,count*3);tint.set(col,count*3);psize[count]=r;aOpacity[count]=s;count++;};
  for(const [j,p] of stacks.entries())for(let i=0;i<10;i++){let u=(clock*.14+i*.10+j*.17)%1;put([p[0]+u*u*2.5,p[1]+u*2.85,p[2]+u*.58+Math.sin(i*1.11+clock*.43)*u*.18],.45+u*1.35,[.12,.14,.132],.14*Math.sin(PI*u));}
  let fireCell=null;for(const c of S.land)if(c.fire>.04){const f=c.fire,x=c.x*T+.60,z=c.y*T+.29,y=c.t>=0?.43:.13;for(let j=0;j<7;j++){const u=(clock*(.36+.23*f)+j/7)%1;put([x+Math.sin(j*3.3)*.18+u*.23,y+u*(.86+f),z+Math.cos(j*4.7)*.22],(.27+.50*f)*(1-u*.59),[1,.18+u*.18,.018],.83*(1-u));}if(!fireCell||f>fireCell.f)fireCell={x,z,y,f};}
  fl.visible=!!fireCell;if(fireCell){fl.position.set(fireCell.x,fireCell.y+.38,fireCell.z);fl.intensity=(5+14*fireCell.f)*(.92+.08*Math.sin(clock*16));}
  for(const b of bots)if(b.phase==='work'&&['build','repair','pave','powerline','pipeline','fabricate'].includes(b.job?.kind)&&(Math.sin(clock*4.1+b.unitId)>0)){const ex=b.x*T,ez=b.y*T;for(let j=0;j<4;j++){const u=(clock*1.8+j*.23)%1;put([ex+.28+u*.70*Math.cos(j*2.27),.50+u*.5-u*u*.86,ez+.32+u*.49*Math.sin(j*2.27)],.04*(1-u*.6),[1,.57,.11],.85*(1-u));}}
  for(const i of Object.values(wildlife))i.count=0;
  for(const a of S.wildlife||[]){const i=wildlife[a.kind];if(!i||i.count>=48||a.consumedAt!==undefined)continue;
    const dead=a.state==='dead',ang=Math.atan2(-(a.dx||0),-(a.dy||0));pose.position.set(a.x*T,Math.max(.012,(a.z||0)*.235),a.y*T);pose.rotation.set(0,ang,dead?.76:0);pose.scale.set(1,1,1);pose.updateMatrix();
    i.setMatrixAt(i.count++,pose.matrix);if(a.kind==='bird'){const wings=wildlife.wing;for(const sg of [-1,1]){wingPose.position.set(0,.027,0);const flight=!dead&&a.state!=='perch',flap=flight?(.12+.43*Math.sin(clock*7.8+(a.phase||0))):-.28;
      wingPose.rotation.set(0,0,sg*flap);wingPose.scale.set(sg*(flight?1:.35),1,flight?1:.64);wingPose.updateMatrix();const m=wingPose.matrix.premultiply(pose.matrix);wings.setMatrixAt(wings.count++,m);}}
  }for(const i of Object.values(wildlife))i.instanceMatrix.needsUpdate=true;
  const goods=new Set();for(const d of S.debris||[]){const id=d.uid??d;goods.add(id);let g=cargo.get(id);if(!g){g=prefab('cargo',(d.shape??d.uid??0)%9);cargo.set(id,g);moving.add(g);}
   let x=0,z=0;const drift=d.drift;if(drift){x=drift.u*T;z=drift.v*T;}else if(Number.isFinite(d.x)&&Number.isFinite(d.y)){x=(d.x/32+d.y/16)*T;z=(d.y/16-d.x/32)*T;}else if(Number.isFinite(d.shoreX)){const vec=DIR[d.shoreSide||0];x=(d.shoreX+.65*vec[0])*T;z=(d.shoreY+.65*vec[1])*T;}else{g.visible=false;continue;}
   const phase=clock+.23*(d.uid||0),w=-1.46+Math.sin(x*.22+z*.13-clock*1.17+.55*Math.sin((-x*.12+z*.33)*.39+clock*.14))*.24+.10*Math.sin(-x*.12+z*.33-clock*1.48);
   const b=d.hooked?bots.find(b=>b.job?.kind==='haul'&&b.job.uid===d.uid&&b.phase==='work'):null;let y=w;
   if(b&&ropeCount+13*2<=lineCoords.length/3){const k=clamp(((b.time||0)-.18)/.82),pull=k*k*(3-2*k),cast=clamp((b.time||0)/.18),dx=x-b.x*T,dz=z-b.y*T,l=Math.hypot(dx,dz)||1,gr=[b.x*T+dx/l*.39,.40,b.y*T+dz/l*.39];x=mix(x,gr[0],pull);z=mix(z,gr[2],pull);y=mix(y,gr[1],pull);const end=[mix(gr[0],x,cast),mix(gr[1],y,cast),mix(gr[2],z,cast)];let p=gr;for(let j=1;j<=12;j++){let f=j/12,q=gr.map((a,i)=>mix(a,end[i],f));q[1]-=.16*(1-pull)*Math.sin(PI*f);lineCoords.set(p,ropeCount++*3);lineCoords.set(q,ropeCount++*3);p=q;}}
   g.visible=true;g.position.set(x,y,z);g.rotation.set(.09*Math.sin(phase*.74),.49*(d.shape??1),.095*Math.sin(phase*.64));}
  for(const [k,g] of cargo)if(!goods.has(k)){moving.remove(g);cargo.delete(k);}
  pgeo.setDrawRange(0,count);for(const k of Object.keys(pgeo.attributes))pgeo.attributes[k].needsUpdate=true;smokeMat.uniforms.tick.value=clock;
  lineGeo.setDrawRange(0,ropeCount);lineGeo.attributes.position.needsUpdate=true;
 }
 update(0,0);
 return {update,root,get fixtures(){return fixtures;},dispose(){scene.remove(root);disposeGeo(fixed);for(const o of Object.values(wildlife)){o.geometry.dispose();o.dispose();}for(const g of cacheMesh.values())disposeGeo(g);pgeo.dispose();lineGeo.dispose();smokeMat.dispose();lineMat.dispose();chart.dispose();for(const k of Object.values(details))for(const t of Object.values(k))t.dispose();for(const m of Object.values(mats))m.dispose();for(const l of [...beacons,fl,torch,sun,ambient])l.dispose();}};
}
