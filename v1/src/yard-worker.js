// Static art is pure computation, isolated from WebGL and simulation writes.
import * as THREE from '../vendor/three/three.module.min.js';
import {compileYard} from './world.js?v=performance1';
import {setTerrainCoarse,packTerrainSupport} from './terrain.js?v=performance1';

self.onmessage=({data})=>{
 const {epoch,state,coarse,operational,fixtures}=data;
 try{
  const start=performance.now(),key=c=>c.x+','+c.y,lookup=new Map(state.land.map(c=>[key(c),c])),powered=new Set(operational),lamps=new Set(fixtures);
  setTerrainCoarse(coarse);
  const a=compileYard(state,{deck:(x,y)=>lookup.get(x+','+y),operational:c=>powered.has(key(c)),buildingFixtureOn:c=>lamps.has(key(c))});
  const support=packTerrainSupport(a.cells,a.seed),transfers=[];
  for(const entry of a.batches){
   // Compute the identical Three.js bounds on this thread before handing
   // the vertex data to the renderer. No GL context is created here.
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(entry.p,3));
   g.computeBoundingBox();g.computeBoundingSphere();
   entry.box=[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()];
   entry.sphere=[g.boundingSphere.center.toArray(),g.boundingSphere.radius];
   transfers.push(entry.p.buffer,entry.n.buffer,entry.c.buffer,entry.uv.buffer);
  }
  for(const bins of [support.hex,support.apron])transfers.push(bins.offsets.buffer,bins.data.buffer);
  delete a.cells;
  self.postMessage({epoch,artifact:{...a,support},compileMs:performance.now()-start},transfers);
 }catch(error){self.postMessage({epoch,error:String(error?.stack??error)})}
};
