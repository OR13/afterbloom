// Persistent simulation entities are rendered as actual articulated meshes.
// Three.js MIT addon mergeGeometries (r183) and InstancedMesh:
// https://threejs.org/manual/pages/optimize-lots-of-objects.html
// https://threejs.org/docs/pages/InstancedMesh.html
import {mergeGeometries} from '../vendor/three/BufferGeometryUtils.js';
const T=4, TAU=Math.PI*2, clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
function identityHash(id){let s=2166136261;for(const c of String(id)){s=Math.imul(s^c.charCodeAt(0),16777619);}return (s>>>0)/4294967296;}
export function createEcologyView({THREE,parent,sim,surfaceHeight,groundHeight=surfaceHeight}){
 const group=new THREE.Group();group.name='Persistent ecology';parent.add(group);
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.79,metalness:0,flatShading:true,side:THREE.DoubleSide});
 const Y=new THREE.Vector3(0,1,0),rootPose=new THREE.Object3D(),partPose=new THREE.Object3D(),matrix=new THREE.Matrix4();
 function tint(g,col){const p=g.index?g.toNonIndexed():g;if(p!==g)g.dispose();p.deleteAttribute('uv');const c=new THREE.Color(col),v=new Float32Array(p.attributes.position.count*3);for(let i=0;i<v.length;i+=3){v[i]=c.r;v[i+1]=c.g;v[i+2]=c.b;}p.setAttribute('color',new THREE.BufferAttribute(v,3));return p;}
 function ball(x,y,z,sx,sy,sz,col,segments=9){return tint(new THREE.SphereGeometry(1,segments,6).scale(sx,sy,sz).translate(x,y,z),col);}
 function tube(a,b,r1,r2,col,segments=6){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),delta=B.clone().sub(A),g=new THREE.CylinderGeometry(r2,r1,delta.length(),segments,1,false);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y,delta.normalize()));g.translate(...A.add(B).multiplyScalar(.5).toArray());return tint(g,col);}
 function combine(name,list,max,shadow=false){const g=mergeGeometries(list,false);if(!g)throw new Error('Ecology geometry merge failed: '+name);for(const p of list)p.dispose();g.computeBoundingSphere();const m=new THREE.InstancedMesh(g,material,max);m.name=name;m.count=0;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;m.receiveShadow=true;m.castShadow=shadow;group.add(m);return m;}
 const rat=[
  ball(0,.135,.035,.098,.096,.186,'#51493e'),ball(0,.1,-.035,.083,.064,.136,'#827363'),
  ball(0,.153,-.162,.075,.069,.089,'#5e5548'),tube([0,.148,-.185],[0,.101,-.274],.046,.012,'#807364',8),
  ball(0,.105,-.276,.018,.013,.015,'#2b2926')
 ];
 for(const s of [-1,1]){
  rat.push(ball(s*.058,.205,-.137,.038,.038,.021,'#7c655e'),ball(s*.064,.209,-.148,.026,.026,.014,'#a18175'),ball(s*.056,.163,-.209,.015,.014,.011,'#1a211e'));
  for(let j=0;j<3;j++)rat.push(tube([s*.026,.11,-.25],[s*(.105+j*.012),.118+(j-1)*.014,-.26+(j-1)*.02],.002,.001,'#a89a88',4));
 }
 const rats=combine('Rat bodies',rat,48,true);
 const legs=combine('Rat legs',[tube([0,0,0],[0,-.036,.024],.021,.016,'#776b5a'),tube([0,-.036,.024],[0,-.075,-.008],.016,.012,'#6d5c50'),ball(0,-.079,-.021,.021,.011,.035,'#907665')],192,true);
 const tail=combine('Rat tails',[tube([0,0,0],[0,0,.13],.009,.0055,'#92766c',7)],144);
 const bird=[
  ball(0,.16,.02,.095,.103,.227,'#696e67',11),ball(0,.135,-.02,.08,.077,.16,'#b4b7ac',9),
  ball(0,.245,-.17,.058,.063,.066,'#9ba49e'),
  tube([0,.233,-.205],[0,.226,-.307],.035,.003,'#9a814d',8),
  tube([-.04,.115,.15],[-.015,.10,.27],.045,.02,'#414b46'),tube([.04,.115,.15],[.015,.10,.27],.045,.02,'#414b46')
 ];
 for(const s of [-1,1]){
  bird.push(ball(s*.048,.25,-.187,.018,.017,.011,'#1a2526'),ball(s*.054,.255,-.194,.005,.005,.004,'#d0d4c0'));
  bird.push(tube([s*.037,.09,.015],[s*.04,.015,.025],.009,.007,'#a48a65',5));
  for(let j=-1;j<=1;j++)bird.push(tube([s*.04,.015,.025],[s*.04+j*.018,.005,-.02],.004,.002,'#a48a65',4));
 }
 const birds=combine('Bird bodies',bird,48,true);
 function birdWing(side){
  const ls=[ball(side*.16,0,.012,.19,.028,.13,'#7c8480',10),ball(side*.34,-.009,.064,.17,.018,.115,'#545f5a',8)];
  for(let j=0;j<6;j++){const x=.19+j*.046,z=.078+j*.024;ls.push(tube([side*x,-.006,z],[side*(x+.14+j*.009),-.017,z+.12+j*.009],.035,.012,j>2?'#3c4543':'#707b74',6));}
  return combine(side===1?'Bird right wings':'Bird left wings',ls,48,true);
 }
 const wingL=birdWing(-1),wingR=birdWing(1);
 const insect=[
  ball(0,.025,.022,.023,.023,.041,'#4d5040',8),ball(0,.025,-.021,.026,.023,.025,'#685322',8),ball(0,.029,-.048,.018,.016,.018,'#3c3b28',8)
 ];
 for(const side of [-1,1]){
  insect.push(ball(side*.011,.034,-.051,.009,.009,.008,'#96734a'));
  insect.push(tube([side*.007,.038,-.058],[side*.041,.057,-.082],.002,.001,'#957c5e',4));
  for(let j=0;j<3;j++){const z=.027-j*.022;insect.push(tube([side*.014,.025,z],[side*.032,.012,z-.014],.003,.002,'#756246',4));}
 }
 const insects=combine('Insect bodies',insect,64);
 const flyWing=side=>combine(side===1?'Insect right wings':'Insect left wings',[ball(side*.036,.006,.012,.044,.003,.018,'#a2a88c',8),tube([0,.006,0],[side*.076,.008,.026],.002,.001,'#756f58',4)],64);
 const flyL=flyWing(-1),flyR=flyWing(1);
 const nestsList=[];for(let j=0;j<13;j++){const a=TAU*j/13,b=a+.42; nestsList.push(tube([Math.cos(a)*.16,.016,Math.sin(a)*.16],[Math.cos(b)*.22,.03,Math.sin(b)*.22],.011,.008,j%3===0?'#625e4d':'#3f473d',5));}
 const nests=combine('Wildlife nests',nestsList,32);
 const meshes=[rats,legs,tail,birds,wingL,wingR,insects,flyL,flyR,nests];
 function pose({x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1}={}){partPose.position.set(x,y,z);partPose.rotation.set(rx,ry,rz,'YXZ');partPose.scale.set(sx,sy,sz);partPose.updateMatrix();return partPose.matrix;}
 function put(m,local=null){if(m.count>=m.instanceMatrix.count)return;if(local){matrix.multiplyMatrices(rootPose.matrix,local);m.setMatrixAt(m.count++,matrix);}else m.setMatrixAt(m.count++,rootPose.matrix);}
 function setRoot(x,y,z,yaw,scale,pitch=0,roll=0){rootPose.position.set(x,y,z);rootPose.rotation.set(pitch,yaw,roll,'YXZ');rootPose.scale.setScalar(scale);rootPose.updateMatrix();}
 const state={rat:0,bird:0,insect:0,nest:0,rendered:[]};
 function supported(x,z){return surfaceHeight(x,z);}
 function update(age){
  for(const m of meshes)m.count=0;state.rat=state.bird=state.insect=state.nest=0;state.rendered=[];
  const S=sim.state;if(!S)return;
  for(const a of S.wildlife||[]){
   if(a.consumedAt!==undefined)continue;
   const x=a.x*T,z=a.y*T,yaw=Math.atan2(-(a.dx||0),-(a.dy||0)),hash=identityHash(a.id),dead=a.state==="dead",phase=a.phase||0;
   const den=a.shelterId&&S.wildlifeShelters?.find(d=>d.id===a.shelterId),entering=a.denPhase==='entry'||a.denPhase==='inside',exiting=a.denPhase==='exit'||a.denPhase==='depart',inside=a.denPhase==='hidden';
   const tunnel=den&&(a.denPhase!=='approach'||Math.hypot(a.x-den.node.x,a.y-den.node.y)<.23);
   // Crawler support includes the rigid sheet roof; an inhabitant uses the
   // underlying triangulated soil, so its body actually passes beneath it.
   const ground=tunnel?groundHeight(x,z):supported(x,z);
   // Actual bodies remain instantiated while they use solid shelters. Duck
   // only on approach to the low entrance; the sheet roof provides occlusion.
   const duck=den&&a.denPhase!=='approach'?(inside||a.denPhase==='inside'||a.denPhase==='exit'?1:clamp(1-Math.hypot(a.x-den.entrance.x,a.y-den.entrance.y)/.20)):0;

   if(a.kind==='rat'){
    const scale=.92+hash*.32,walking=!dead&&((a.state==='travel'||a.state==='flee')&&a.path?.length||entering||exiting),gait=phase*TAU*13;
    setRoot(x,ground+(walking?.009*Math.abs(Math.sin(gait)):0),z,yaw,scale,0,dead?.99:0);
    if(duck){rootPose.scale.y*=1-.21*duck;rootPose.updateMatrix();}
    put(rats);state.rat++;state.rendered.push({id:a.id,kind:a.kind,x,y:rootPose.position.y,z,state:a.state,shelterId:a.shelterId,denPhase:a.denPhase});
    for(const side of [-1,1])for(const fore of [-1,1]){
     const f=walking?Math.sin(gait+(side===fore?0:Math.PI)):0;
     put(legs,pose({x:side*.061,y:.083+(walking?.013*Math.max(0,f):0),z:fore*.102,rx:f*.57}));
    }
    let xx=0,yy=.077,zz=.19,angle=0;
    for(let k=0;k<3;k++){angle=(dead?.16:Math.sin(phase*18+hash*TAU-k*.60)*.22);put(tail,pose({x:xx,y:yy,z:zz,ry:angle,rx:.14+k*.07,sx:1-k*.16,sy:1-k*.16,sz:1}));xx+=Math.sin(angle)*.13;zz+=Math.cos(angle)*.13;yy-=.015;}
   }else if(a.kind==='bird'){
    const perched=a.state==='perch',fly=!perched&&!dead,h=Math.max(ground+.20,.1+(a.z||0)*.34),mix=clamp(((a.z||0)-2.5)/6);
    let altitude=perched?ground+.006:ground+.006+(h-ground)*mix;
    if(dead){const landing=sim.deck(Math.round(a.x),Math.round(a.y))?ground:-1.47;altitude=landing+Math.max(0,h-landing)*Math.max(0,1-(age-(a.deathAt??age))/.85);}
    const sn=Math.sin(yaw),cs=Math.cos(yaw),span=.095;
    const perchPitch=perched?clamp(Math.atan2(supported(x-span*sn,z-span*cs)-supported(x+span*sn,z+span*cs),span*2),-.34,.34):0;
    const perchRoll=perched?clamp(Math.atan2(supported(x+span*cs,z-span*sn)-supported(x-span*cs,z+span*sn),span*2),-.34,.34):0;
    setRoot(x,altitude,z,yaw,1.03+hash*.25,fly&&a.state==='hunt'?.22:perchPitch,dead?1.1:perchRoll);
    put(birds);state.bird++;state.rendered.push({id:a.id,kind:a.kind,x,y:altitude,z,state:a.state});
    const flap=fly?Math.sin(age*TAU*(2.25+hash*.65)+hash*TAU):0;
    for(const side of [-1,1]){
     const m=side===1?wingR:wingL;
     put(m,pose({x:side*.044,y:.20,z:-.005,rz:side*(fly?flap*.73:-.35),ry:side*(fly?.06:-.88),sx:fly?1:.56,sz:fly?1:.73}));
    }
   }else if(a.kind==='insect'){
    const resting=a.state==='shelter'||inside,flight=!dead&&!resting&&!entering&&!exiting,denGround=entering||inside||exiting;
    const altitude=dead?ground+.01+Math.max(0,1-(age-(a.deathAt??age))/.35)*(a.z||0)*.21:ground+(denGround?.013+(a.z||0)*.23:resting?.12:Math.max(.16,(a.z||0)*.23));
    setRoot(x,altitude,z,yaw,1.1+hash*.42,0,dead?.8:0);put(insects);state.insect++;state.rendered.push({id:a.id,kind:a.kind,x,y:altitude,z,state:a.state,shelterId:a.shelterId,denPhase:a.denPhase});
    const flap=flight?Math.sin(age*TAU*12+hash*TAU):0;
    for(const side of [-1,1])put(side===1?flyR:flyL,pose({x:side*.009,y:.026,z:.004,rz:side*(flight?flap*.95:.1),ry:side*((resting||denGround)?.9:.05),sx:(resting||denGround)?.55:1}));
   }
  }
  for(const n of S.wildlifeNests||[]){
   const x=n.x*T,z=n.y*T;if(!Number.isFinite(x)||!Number.isFinite(z))continue;
   setRoot(x,supported(x,z)+.005,z,identityHash(n.id)*TAU,n.kind==='bird'?1.0:n.kind==='rat'?.70:.38);put(nests);state.nest++;
  }
  for(const m of meshes)m.instanceMatrix.needsUpdate=true;
 }
 return {update,group,counts:()=>({...state,rendered:state.rendered.map(a=>({...a}))}),dispose(){parent.remove(group);for(const m of meshes){m.geometry.dispose();m.dispose();}material.dispose();}};
}
