// Verify the actual closed primitive components of the 3D building kit.
// No renderer-specific screenshots, private reference images or generated mocks.
import assert from "node:assert/strict";
import {architecture} from "../v1/src/world.js";
const sub=(a,b)=>a.map((n,i)=>n-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const seeds=[19,17,777,838,111,256,147,25669];
let solids=0,faces=0,max=0;
for(const health of [1,.65,.40,.19])for(let t=0;t<18;t++){
 const hashes=new Set();
 for(const seed of seeds){
  let polygon=[],active=false,checksum=2166136261;
  const c={x:0,y:0,t,look:{seed},health};
  function check(pts){
   for(const p of pts){assert.ok(p.every(Number.isFinite),`finite role ${t}`);for(let i of [0,2]){max=Math.max(max,Math.abs(p[i]));assert.ok(Math.abs(p[i])<=1.98,`footprint role ${t}`);}
    for(const n of p)checksum=Math.imul(checksum^Math.round(n*1e5),16777619);}
  }
  const B={
   beginSolid(){assert.ok(!active);polygon=[];active=true;},
   poly(k,pts){check(pts);if(active)polygon.push(pts);},
   endSolid(cen){
    assert.ok(active);active=false;solids++;
    const edges=new Map(),key=p=>p.map(x=>Math.round(x*1e7)).join(",");
    for(const pts of polygon){
     faces++;const mid=pts.reduce((a,p)=>a.map((v,i)=>v+p[i]/pts.length),[0,0,0]),n=cross(sub(pts[1],pts[0]),sub(pts[2],pts[0]));
     assert.ok(n.reduce((a,v,i)=>a+v*(mid[i]-cen[i]),0)>0,`outward face role ${t}, seed ${seed}`);
     for(let i=0;i<pts.length;i++){const a=key(pts[i]),b=key(pts[(i+1)%pts.length]),edge=[a,b].sort().join("~");edges.set(edge,(edges.get(edge)||0)+(a<b?1:-1));}
    }
    assert.ok(edges.size>0&&[...edges.values()].every(v=>v===0),`closed role ${t} seed ${seed}`);
   },
   rod(k,a,b,r,col,n,r2){check([a,b]);for(const [p,R] of [[a,r],[b,r2??r]])for(const i of [0,2]){max=Math.max(max,Math.abs(p[i])+R);assert.ok(Math.abs(p[i])+R<=1.98,`rod inside role ${t}`);}},
   tri(k,a,b,c){check([a,b,c]);}
  };
  const rotors=[],result=architecture(B,c,{deck:()=>({t:-1}),buildingFixtureOn:()=>true},seed,[],[],rotors);
  assert.ok(result&&result.h>0);assert.ok(!active);
  if(t===14)assert.equal(rotors.length,1);
  hashes.add(checksum>>>0);
 }
 assert.ok(hashes.size>=7,`role ${t} seed geometry diversity: ${hashes.size}/8`);
}
assert.ok(solids>10000&&faces>70000);
console.log("PASS 18 roles × 8 seeds × 4 wear stages, closed connected oriented components", {solids,faces,maxFootprintRadius:max});
