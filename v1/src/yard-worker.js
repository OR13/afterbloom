// Static art is pure computation, isolated from WebGL and simulation writes.
import * as THREE from '../vendor/three/three.module.min.js';
import {compileYard,materialChunks,hashChunkBuffers} from './world.js?v=performance8';
import {setTerrainCoarse,packTerrainSupport,unpackTerrainSupport} from './terrain.js?v=performance8';

import {prepareWeatherGuide} from './weather.js?v=performance8';

self.onmessage=async ({data})=>{
 const {epoch,state,coarse,operational,fixtures,reduced=false,fullCoast=false,previous=[],canonical=false}=data;
 try{
  const start=performance.now(),key=c=>c.x+','+c.y,lookup=new Map(state.land.map(c=>[key(c),c])),powered=new Set(operational),lamps=new Set(fixtures);
  setTerrainCoarse(coarse);
  const a=compileYard(state,{deck:(x,y)=>lookup.get(x+','+y),operational:c=>powered.has(key(c)),buildingFixtureOn:c=>lamps.has(key(c))},new Map(),coarse);
  const support=packTerrainSupport(a.cells,a.seed),transfers=[];
  for(const entry of a.batches){
   // Compute the identical Three.js bounds on this thread before handing
   // the vertex data to the renderer. No GL context is created here.
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(entry.p,3));
   g.computeBoundingBox();g.computeBoundingSphere();
   entry.box=[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()];
   entry.sphere=[g.boundingSphere.center.toArray(),g.boundingSphere.radius];

  }
  for(const bins of [support.hex,support.apron,support.rocks])transfers.push(bins.offsets.buffer,bins.data.buffer);
  const sampler=unpackTerrainSupport(support,a.cells);
  const pseudoWorld={
   surfaceHeight:sampler.crawler,
   coastalSupport:(x,z)=>Math.max(a.cells.has(Math.round(x/4)+','+Math.round(z/4))?sampler.crawler(x,z):-Infinity,sampler.apron(x,z)??-Infinity),
   root:{children:[{name:'Yard / compiler',children:a.batches.map(b=>({name:'Yard / compiler '+b.k,geometry:{attributes:{position:{array:b.p}}}}))}]}
  };
  const guide=prepareWeatherGuide(THREE,state.land,state.art?.seed??state.seed??0,reduced,coarse,pseudoWorld,fullCoast);
  transfers.push(guide.height.data.buffer,guide.impacts.positions.buffer,guide.impacts.sampleIds.buffer);
  if(guide.coast)transfers.push(guide.coast.shore.data.buffer,guide.coast.island.data.buffer);
  if(coarse&&!canonical){
   const old=new Map(previous),chunks=materialChunks(a.batches);
   // Hash the exact typed vertex bytes. Local bin keys are stable even if
   // another lot's geometry changes the global original vertex order.
   for(const chunk of chunks){
    const hash=await hashChunkBuffers(chunk);chunk.hash=hash;
    if(hash&&old.get(chunk.id)===hash){
     chunk.reuse=true;delete chunk.p;delete chunk.n;delete chunk.c;delete chunk.uv;
    }else transfers.push(chunk.p.buffer,chunk.n.buffer,chunk.c.buffer,chunk.uv.buffer);
    if(chunk.source)transfers.push(chunk.source.buffer);
   }
   a.chunks=chunks;delete a.batches;
  }else{
   for(const entry of a.batches)transfers.push(entry.p.buffer,entry.n.buffer,entry.c.buffer,entry.uv.buffer,...entry.ranges.map(r=>r.indices.buffer));
  }
  transfers.push(a.overview.buffer);
  delete a.cells;
  self.postMessage({epoch,artifact:{...a,support,guide},compileMs:performance.now()-start},transfers);
 }catch(error){self.postMessage({epoch,error:String(error?.stack??error)})}
};
