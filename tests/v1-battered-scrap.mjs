import assert from 'node:assert/strict';
import {scrapObject,createLandfillSeating,settleHeapScrap,sampleTerrainHeight} from '../v1/src/terrain.js';
const random=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
for(const seed of [19,25,777,101])for(const type of [1,2]){
 const tris=[],B={tri(k,a,b,c){if(k===(type===1?'scrapmetal':'detail'))tris.push([a,b,c]);},poly(k,pts){for(let i=1;i<pts.length-1;i++)B.tri(k,pts[0],pts[i],pts[i+1]);},rod(){}};
 scrapObject(B,0,0,0,random(seed),1,type,0,0,seed*.013,null,false,true);
 const edges=new Map(),pkey=p=>p.join(','),cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]],dot=(p,q)=>p.reduce((s,v,i)=>s+v*q[i],0);
 let volume=0;
 for(const [a,b,c] of tris){
  const ab=b.map((v,i)=>v-a[i]),ac=c.map((v,i)=>v-a[i]);assert.ok(Math.hypot(...cross(ab,ac))>1e-8);
  volume+=dot(a,cross(b,c))/6;
  for(const [p,q] of [[a,b],[b,c],[c,a]]){const A=pkey(p),Q=pkey(q),k=[A,Q].sort().join('|'),e=edges.get(k)||[0,0];e[0]++;e[1]+=A<Q?1:-1;edges.set(k,e);}
 }
 assert.ok(volume>0,'positive closed outward volume '+volume);assert.ok([...edges.values()].every(e=>e[0]===2&&e[1]===0),'closed consistently oriented shell');
 console.log({seed,type,faces:tris.length,volume});
}
// A footprint crosses physical groups and spatial index bins. The two
// emitted overlay triangles are added in reverse order after queuing.
const cells=new Map([['0,0',{x:0,y:0,t:-1}],['1,0',{x:1,y:0,t:-1}]]),seed=19;
const seat=createLandfillSeating(cells,seed),B={tri(){},poly(){},rod(){}},x=2,z=.1,
 overlay=(u,v)=>sampleTerrainHeight(x,z,cells,seed)+1.5+.2*(u-x)+.1*(v-z),p=(u,v)=>[u,overlay(u,v),v];
seat.defer((B,surface)=>{
 for(const [u,v] of [[1.48,0],[1.56,.4],[1.99,-.1],[2.001,.3],[2.42,-.22]])assert.ok(Math.abs(surface(u,v)-overlay(u,v))<1e-9,'cross-group exact triangle support');
 return settleHeapScrap(B,x,surface(x,z)-.084,z,random(19),1.5,1,0,.04,surface,0,true);
});
const a=p(1.2,-.7),b=p(2.7,-.7),c=p(2.7,.8),d=p(1.2,.8);seat.add([b,c,d]);seat.add([a,b,d]);const contacts=seat.flush(B);
assert.equal(contacts.length,1);assert.ok(contacts[0].minGap<=0&&contacts[0].maxGap>.02);assert.deepEqual(seat.flush(B),[]);
console.log('PASS battered closed shells and exact deferred cross-group support');
