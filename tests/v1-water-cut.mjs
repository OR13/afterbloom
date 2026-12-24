import assert from 'node:assert/strict';
import {terrainTile,sampleTerrainHeight} from '../v1/src/terrain.js';
// Test actual emitted, physically clipped sediment-depth water meshes in
// varied mixed lots. Every wet vertex's UV.x is depth in metres, not a
// cosmetic texture coordinate; ensure it corresponds to exact support.
let total=0,triangles=0,maxDepth=0,maxError=0,shallow=0,deep=0,off=0;
for(const seed of [19,25,101,777,81,49]){
 const cells=new Map();
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
   if(Math.abs(x)+Math.abs(y)>3)continue;
   const c={x,y,t:x===0&&y===0?0:-1,trail:x===1&&y===0?[.9,0,0,0]:x===2&&y===0?[0,0,.9,0]:undefined};
   if(x===-1&&y===-1)c.born=1;
   if(x===1&&y===-1)c.pile={uid:1};
   cells.set(x+','+y,c);
 }
 const t=[];
 const B={tri(k,...v){if(k==='wet')t.push(v)},poly(k,pts,col){for(let i=1;i<pts.length-1;i++)B.tri(k,pts[0],pts[i],pts[i+1],col)},box(){},rod(){},cord(){}};
 for(const c of cells.values())terrainTile(B,c,cells,seed,{});
 assert.ok(t.length>0,'real seed water exists');
 // Adjacent depressions may share a wet bank but not stack separate water
 // levels. Check actual horizontal triangle interiors for intersections.
 const bins=new Map(),key=(x,z)=>Math.floor(x/.5)+','+Math.floor(z/.5);
 for(const row of t){const [a,b,c]=row;
  for(let j=Math.floor(Math.min(a[2],b[2],c[2])/.5);j<=Math.floor(Math.max(a[2],b[2],c[2])/.5);j++)
   for(let i=Math.floor(Math.min(a[0],b[0],c[0])/.5);i<=Math.floor(Math.max(a[0],b[0],c[0])/.5);i++){
    const k=i+','+j;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(row);
   }
 }
 for(const row of t){const [a,b,c]=row,x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3;
  for(const q of bins.get(key(x,z))||[]){if(q===row||Math.abs(q[0][1]-a[1])<1e-6)continue;
   const [p,r,s]=q,ux=r[0]-p[0],uz=r[2]-p[2],vx=s[0]-p[0],vz=s[2]-p[2],den=ux*vz-uz*vx;if(Math.abs(den)<1e-10)continue;
   const u=((x-p[0])*vz-(z-p[2])*vx)/den,v=(ux*(z-p[2])-uz*(x-p[0]))/den;
   assert.ok(!(u>1e-5&&v>1e-5&&u+v<1-1e-5),'separate pools do not overlay different liquid levels');
  }
 }
 for(const [a,b,c,col,uv] of t){
   assert.ok(uv&&uv.length===3,'explicit physical depth and bank distance');
   const area=Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))*.5;
   if(area<1e-10)continue;
   assert.ok(Math.abs(a[1]-b[1])<1e-7&&Math.abs(a[1]-c[1])<1e-7,'level actual water');
   total+=area;triangles++;
   let avg=0;for(const [i,p] of [a,b,c].entries()){
     const bed=sampleTerrainHeight(p[0],p[2],cells,seed);
     const actual=p[1]-.0018-bed,depth=uv[i][0];
     assert.ok(depth>=0&&depth<.23&&Number.isFinite(uv[i][1]),'shallow physical depression');
     assert.ok(actual>=-.0001,'no water below triangulated ground');
     const err=Math.abs(actual-depth);maxError=Math.max(maxError,err);assert.ok(err<1e-6,'depth matches exact physical support');
     avg+=depth/3;maxDepth=Math.max(maxDepth,depth);
     if(!cells.has(Math.round(p[0]/4)+','+Math.round(p[2]/4)))off++;
   }
   if(avg<.020)shallow+=area;if(avg>.04)deep+=area;
 }
}
assert.ok(total>20&&shallow>1&&deep>5&&maxDepth>.08);assert.equal(off,0);
console.log('PASS irregular physical pools and true shallow/deep sediment',{triangles,total,shallow,deep,maxDepth,maxError,off});
