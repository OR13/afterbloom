// Distance field must be continuous across the old five-metre per-segment
// box. Test exact Euclidean distances on convex, rotated and concave coasts.
import assert from 'node:assert/strict';
import {contourDistanceRaster} from '../v1/src/weather.js';
const spec={minX:-17,minZ:-17,spanX:34,spanZ:34,w:145,h:145};
const polygons=[[[0,0],[4,0],[4,4],[0,4]],[[-3,-2],[3,-3],[5,2],[-2,5]],[[-5,-4],[4,-4],[4,4],[1,4],[1,0],[-1,0],[-1,4],[-5,4]]];
for(const reach of [8,16])for(const polygon of polygons){
 const segs=polygon.map((a,i)=>({a,b:polygon[(i+1)%polygon.length]})),r=contourDistanceRaster(segs,{...spec,reach});
 let maxError=0,maxStep=0;
 for(let j=0;j<spec.h;j++)for(let i=0;i<spec.w;i++){
  const x=spec.minX+(i+.5)*spec.spanX/spec.w,z=spec.minZ+(j+.5)*spec.spanZ/spec.h;
  let d=reach,cross=0;
  for(const {a,b} of segs){const vx=b[0]-a[0],vz=b[1]-a[1],dx=x-a[0],dz=z-a[1],f=Math.max(0,Math.min(1,(dx*vx+dz*vz)/(vx*vx+vz*vz)));
    d=Math.min(d,Math.hypot(dx-f*vx,dz-f*vz));if((a[1]>z)!==(b[1]>z)&&x<a[0]+vx*(z-a[1])/vz)cross++;}
  if(cross%2)d=0;
  const k=j*spec.w+i,got=r[k]*reach/255;maxError=Math.max(maxError,Math.abs(got-d));
  if(i)maxStep=Math.max(maxStep,Math.abs(r[k]-r[k-1])*reach/255);
  if(j)maxStep=Math.max(maxStep,Math.abs(r[k]-r[k-spec.w])*reach/255);
 }
 assert.ok(maxError<=reach/255+.00001,'distance exact to quantization '+maxError);
 assert.ok(maxStep<spec.spanX/spec.w+reach/255+.00001,'no sharp box discontinuity '+maxStep);
 console.log('PASS continuous coast distance field',polygon.length,{reach,maxError,maxStep});
}
