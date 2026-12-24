import assert from 'node:assert/strict';
import {scrapObject} from '../v1/src/terrain.js';
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const sub=(a,b)=>a.map((n,i)=>n-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function model(seed,type,burn=0){const rows=[],rod=[],r=rng(seed);
 const B={tri(k,a,b,c,col,uv,surface){assert.equal(k,'scrapmetal');rows.push({pts:[a,b,c],uv,tones:surface?.tones,col});},
  poly(k,v,col){for(let i=1;i<v.length-1;i++)B.tri(k,v[0],v[i],v[i+1],col);},
  rod(k,...args){rod.push([k,...args]);}};
 scrapObject(B,0,0,0,r,1,type,burn,0);return {rows,rod,next:r()};
}
let tris=0,fixtures=0,tones=0,maxSheetHeight=0,minRim=1,maxRim=0;
for(const type of [4,9])for(const seed of [19,25,777,101,444,2344]){
 const v=model(seed,type),repeat=model(seed,type),burned=model(seed,type,.8);assert.deepEqual(v,repeat);
 const control=rng(seed);control();control();if(type===9)control();assert.equal(v.next,control(),'unchanged caller RNG stream');
 const edges=new Map(),verts=new Map(),colors=new Set(),heights=new Set(),ys=[];
 for(const f of v.rows){
  const N=cross(sub(f.pts[1],f.pts[0]),sub(f.pts[2],f.pts[0]));
  assert.ok(Math.hypot(...N)>1e-9);
  for(let j=0;j<3;j++){
    const p=f.pts[j],q=f.pts[(j+1)%3],a=JSON.stringify(p),b=JSON.stringify(q),[k,dir]=a<b?[a+'|'+b,1]:[b+'|'+a,-1];
    const val=edges.get(k)||[0,0];edges.set(k,[val[0]+1,val[1]+dir]);
    assert.ok(p.every(Number.isFinite));assert.ok(Math.hypot(p[0],p[2])<.52);ys.push(p[1]);heights.add(p[1].toFixed(4));
    if(type===4){assert.ok(p[1]>=.005&&p[1]<=.11601);const style=JSON.stringify([f.uv[j],f.tones[j]]);assert.ok(!verts.has(a)||verts.get(a)===style);verts.set(a,style);colors.add(f.tones[j]);}
  }
 }
 assert.ok([...edges.values()].every(([count,sign])=>count===2&&sign===0),'closed consistently oriented metal shell');
 assert.notDeepEqual(v.rows,model(seed+1,type).rows);
 assert.equal(burned.rows.length,v.rows.length);
 if(type===4){assert.ok(v.rod.length===0&&colors.size>15&&heights.size>20);maxSheetHeight=Math.max(maxSheetHeight,...ys);tones+=colors.size;}
 else{assert.ok(v.rod.length===5&&heights.size>12&&Math.max(...ys)<.34);const inner=v.rows.filter(f=>f.col==='#373a32');assert.equal(inner.length,8);assert.ok(inner.every(f=>f.pts.every(p=>Math.abs(p[1]-.04)<1e-8)));minRim=Math.min(minRim,Math.max(...ys));maxRim=Math.max(maxRim,...ys);}
 fixtures++;tris+=v.rows.length;
}
console.log('PASS seeded torn ribbed steel and hollow deformed appliance shells',{fixtures,tris,tones,maxSheetHeight,minRim,maxRim});
