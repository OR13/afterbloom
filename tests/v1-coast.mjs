import assert from 'node:assert/strict';
import {coastlineSegments, terrainTile, sampleTerrainHeight, sampleCrawlerHeight, sampleApronHeight} from '../v1/src/terrain.js';

const key=p=>p.map(x=>x.toFixed(8)).join(',');
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function check(land,seed){
  const boundary=coastlineSegments(land,seed),ends=new Map();
  assert.ok(boundary.length>0);
  for(const {a,b} of boundary){
    assert.ok(a.concat(b).every(Number.isFinite));
    ends.set(key(a),(ends.get(key(a))??0)+1);
    ends.set(key(b),(ends.get(key(b))??0)-1);
  }
  assert.ok([...ends.values()].every(v=>v===0),'open coast '+seed);
  for(let i=0;i<boundary.length;i++)for(let j=i+1;j<boundary.length;j++){
    const {a,b}=boundary[i],{a:c,b:d}=boundary[j];
    assert.ok(!(cross(a,b,c)*cross(a,b,d)<-1e-7&&cross(c,d,a)*cross(c,d,b)<-1e-7),'crossing coast '+seed+' '+i+','+j);
  }
  assert.deepEqual(boundary,coastlineSegments(land,seed),'unstable shore');
  return boundary;
}
const layouts=[[[0,0]],[[0,0],[1,0],[0,1]],[[0,0],[1,0],[2,0],[0,1],[2,1],[0,2],[2,2]],[[0,0],[1,1]],[[0,0],[1,0,1],[0,1]]];
for(const seed of [19,777,11,42])for(const l of layouts)
 check(l.map(([x,y,born])=>({x,y,t:-1,...(born?{born:1}:{})})),seed);
const lonely=check([{x:0,y:0,t:-1}],19);
assert.ok(lonely.some(({a})=>Math.max(Math.abs(a[0]),Math.abs(a[1]))>2.75),'no outer naturally generated shelf');
for(let seed=1;seed<=100;seed++){
 let h=seed;const r=()=>((h=(Math.imul(h,1664525)+1013904223)>>>0)/4294967296);
 const land=[{x:0,y:0,t:-1}],seen=new Set(['0,0']);
 for(let i=0;i<28;i++){
  const p=land[Math.floor(r()*land.length)],[dx,dz]=[[1,0],[-1,0],[0,1],[0,-1]][Math.floor(r()*4)],x=p.x+dx,y=p.y+dz;
  if(seen.has(x+','+y))continue;seen.add(x+','+y);land.push({x,y,t:-1});
 }
 check(land,seed);
}
const land=[{x:0,y:0,t:0,health:1},{x:1,y:0,t:-1},{x:0,y:1,t:-1}],state={wildlifeShelters:[{id:'actual-refuge',buildingX:0,buildingY:0,openX:1,openY:0,side:1,node:{x:.5,y:.5},entrance:{x:.54,y:.33},inside:{x:.54,y:.18}}]};
function render(land){
 const cells=new Map(land.map(c=>[c.x+','+c.y,c])),rows=[];
 const B={tri(k,...v){rows.push([k,...v]);},poly(k,p,c){for(let i=1;i<p.length-1;i++)B.tri(k,p[0],p[i],p[i+1],c);},box(){},rod(){},cord(){}};
 const initial=JSON.stringify({land,state});terrainTile(B,land[0],cells,19,{state});assert.equal(JSON.stringify({land,state}),initial);
 for(const row of rows)for(const p of row.slice(1,4))assert.ok(p.every(Number.isFinite));
 const s=state.wildlifeShelters[0],x=(s.entrance.x+s.inside.x)*2,z=(s.entrance.y+s.inside.y)*2;
 const actual=sampleTerrainHeight(x,z,cells,19),roof=sampleCrawlerHeight(x,z,cells,19);
 assert.ok(roof-actual>.28&&roof-actual<.45,'hollow refuge roof support not at persisted anchor');
 let error=0;
 for(const row of rows.slice(0,392)){const a=row[1],b=row[2],d=row[3],p=a.map((v,i)=>(v+b[i]+d[i])/3);error=Math.max(error,Math.abs(p[1]-sampleTerrainHeight(p[0],p[2],cells,19)));}
 assert.ok(error<1e-7,'support differs from emitted terrain');
 return {ground:actual,roof,error};
}
const live=render(land),ruin=render([{...land[0],health:0,wrecked:true},...land.slice(1)]);
assert.ok(Math.abs(live.roof-ruin.roof)<.0001,'occupied refuge disappeared during collapse');
const lone=[{x:0,y:0,t:-1,health:1}],loneMap=new Map([['0,0',lone[0]]]);
const noOp={tri(){},poly(){},rod(){},box(){},cord(){}};
terrainTile(noOp,lone[0],loneMap,19,{});
const outline=coastlineSegments(lone,19);
let samples=0;
for(const {a,b} of outline){
 const x=(a[0]+b[0])*.5,z=(a[1]+b[1])*.5;
 if(Math.max(Math.abs(x),Math.abs(z))>2.1){const h=sampleApronHeight(x,z,loneMap,19);assert.ok(Number.isFinite(h),'no indexed shore solid at emitted shore');samples++;}
}
assert.ok(samples>10);
assert.equal(sampleApronHeight(99,99,loneMap,19),null);
console.log('indexed physical apron samples',samples);
console.log('120 coast topologies closed/no crossings, organic extents, deterministic contours, ground-support and refuge persistence verified',live,ruin);
