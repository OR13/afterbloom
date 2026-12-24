import assert from 'node:assert/strict';
import {scrapObject} from '../v1/src/terrain.js';
const rand=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
let shapeCount=0,triangleCount=0,minDot=1,totalNormals=0,smoothNormals=0;
const bed=(x,z)=>2+.23*x-.16*z+.05*Math.sin(x*3+z*4);
function sample(seed,type,tilt,burn=0){
 const rows=[],B={tri(k,p,q,r,col,uv,surface){if(k==='fabric')rows.push({pts:[p,q,r],col,uv,surface})},poly(){},box(){},rod(){},cord(){}};
 scrapObject(B,0,2,0,rand(seed),1,type,burn,tilt,.71,type===10?bed:null);
 return rows;
}
for(const type of [8,10,14])for(const seed of [19,25,777,101]){
 const rows=sample(seed,type,.14),vertices=new Map(),edges=new Map(),colors=new Set(),heights=[];
 assert.deepEqual(rows,sample(seed,type,.14));assert.notDeepEqual(rows,sample(seed+1,type,.14));assert.ok(rows.length>30);
 for(const {pts,uv,surface} of rows){
  const f=cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])),len=Math.hypot(...f);assert.ok(len>1e-10);const n=f.map(q=>q/len);
  for(let i=0;i<3;i++){
   const p=pts[i],key=JSON.stringify(p),next=JSON.stringify(pts[(i+1)%3]),edge=[key,next].sort().join('|');
   edges.set(edge,(edges.get(edge)||0)+1);
   const style=JSON.stringify([uv[i],surface.tones[i]]);assert.ok(!vertices.has(key)||vertices.get(key)===style);vertices.set(key,style);colors.add(surface.tones[i]);
   assert.ok(p.every(Number.isFinite)&&uv[i].every(Number.isFinite));
   const N=surface.normals[i],d=dot(n,N);minDot=Math.min(minDot,d);assert.ok(d>0&&Math.abs(Math.hypot(...N)-1)<1e-10);
   totalNormals++;if(d<.995)smoothNormals++;
   if(type===10){const h=p[1]-bed(p[0],p[2]);assert.ok(h>=.0059&&h<.12);heights.push(h);}
   else {assert.ok(Math.hypot(p[0],p[2])<.49&&p[1]>1.95&&p[1]<2.40);}
  }
 }
 if(type!==10)assert.ok([...edges.values()].every(n=>n===2),'bag surface must be closed');
 else assert.ok([...edges.values()].some(n=>n===1),'torn sheet is not a sealed solid');
 assert.ok(colors.size>10);
 if(type===10)assert.ok(Math.max(...heights)-Math.min(...heights)>.025);
 const burned=sample(seed,type,.14,.8);assert.ok(burned.length>30);
 shapeCount++;triangleCount+=rows.length;
}
assert.ok(smoothNormals/totalNormals>.2);
console.log('PASS deterministic crumpled closed sacks, folded open tarps, actual drape support, continuous pigment/UV and finite normals',{shapeCount,triangleCount,minDot,smoothed:smoothNormals/totalNormals});
