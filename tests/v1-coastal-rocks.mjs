import assert from 'node:assert/strict';
import {terrainTile,sampleApronHeight} from '../v1/src/terrain.js';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
for(const seed of [19,25,777,101]){
 const cells=new Map([[0,0],[1,0],[0,1],[1,1],[1,2],[2,1]].map(([x,y])=>[x+','+y,{x,y,t:-1,weeds:.36,integrity:1}]));
 const tris=[],B={tri(k,p,q,r,col,uv,surface){if(k==='rock'&&surface)tris.push({v:[p,q,r],surface,uv})},poly(){},box(){},rod(){},cord(){}};
 for(const c of cells.values())terrainTile(B,c,cells,seed,{});
 let verts=0,smoothed=0,minDot=1,exact=0,covered=0,low=0,high=0,wet=0,dry=0;const colors=new Set(),shared=new Map();
 for(const {v,surface,uv} of tris){
  const f=cross(sub(v[1],v[0]),sub(v[2],v[0])),len=Math.hypot(...f);assert.ok(len>1e-9);
  f.forEach((x,i)=>f[i]=x/len);
  for(let i=0;i<3;i++){
   const n=surface.normals[i],cos=dot(n,f);verts++;minDot=Math.min(minDot,cos);
   assert.ok(Math.abs(Math.hypot(...n)-1)<1e-10&&cos>0);
   if(cos<.995)smoothed++;
   const key=JSON.stringify(v[i]),style=JSON.stringify([surface.tones[i],uv[i]]);assert.ok(!shared.has(key)||shared.get(key)===style,'shared vertex tone / UV mismatch');
   shared.set(key,style);colors.add(surface.tones[i]);const c=surface.tones[i],l=[1,3,5].reduce((s,j)=>s+parseInt(c.slice(j,j+2),16),0)/3;
   if(v[i][1]<-1.2){low++;wet+=l;}if(v[i][1]>.3){high++;dry+=l;}
  }
  const [x,y,z]=v[0].map((n,i)=>(n+v[1][i]+v[2][i])/3),h=sampleApronHeight(x,z,cells,seed);
  assert.ok(h!==null&&h>=y-1e-7,'visible crag facet missing in real apron support');
  if(Math.abs(h-y)<1e-7)exact++;else covered++;
 }
 assert.ok(tris.length>200&&colors.size>45&&smoothed/verts>.2&&exact>100&&low>40&&high>40);
 assert.ok(dry/high>wet/low+6,'wet intertidal faces must be darker than exposed rock');
 console.log('PASS crag bevel surface and apron support',seed,{triangles:tris.length,smoothed:smoothed/verts,minDot,colors:colors.size,exact,covered,wet:wet/low,dry:dry/high});
}
