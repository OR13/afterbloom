import assert from 'node:assert/strict';
import {coastlineSegments, terrainTile, sampleTerrainHeight, sampleCrawlerHeight, sampleApronHeight} from '../v1/src/terrain.js';

const key=p=>p.map(x=>x.toFixed(8)).join(',');
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function check(land,seed,upper=false){
  const boundary=coastlineSegments(land,seed,upper),ends=new Map();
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
  assert.deepEqual(boundary,coastlineSegments(land,seed,upper),'unstable shore');
  return boundary;
}
const layouts=[[[0,0]],[[0,0],[1,0],[0,1]],[[0,0],[1,0],[2,0],[0,1],[2,1],[0,2],[2,2]],[[0,0],[1,1]],[[0,0],[1,0,1],[0,1]]];
for(const seed of [19,777,11,42])for(const l of layouts)
 for(const upper of [false,true])check(l.map(([x,y,born])=>({x,y,t:-1,...(born?{born:1}:{})})),seed,upper);
const lonely=check([{x:0,y:0,t:-1}],19);
const upperLand=check([{x:0,y:0,t:-1}],19,true);
const upperDeck=check([{x:0,y:0,t:-1,born:1}],25,true);
assert.ok(upperLand.some(({a})=>Math.max(Math.abs(a[0]),Math.abs(a[1]))>3.0),'upper surface is still nominal square');
assert.ok(upperDeck.some(({a})=>Math.max(Math.abs(a[0]),Math.abs(a[1]))>2.45),'deck upper rim is still nominal square');
assert.ok(lonely.some(({a})=>Math.max(Math.abs(a[0]),Math.abs(a[1]))>2.75),'no outer naturally generated shelf');
for(let seed=1;seed<=100;seed++){
 let h=seed;const r=()=>((h=(Math.imul(h,1664525)+1013904223)>>>0)/4294967296);
 const land=[{x:0,y:0,t:-1}],seen=new Set(['0,0']);
 for(let i=0;i<28;i++){
  const p=land[Math.floor(r()*land.length)],[dx,dz]=[[1,0],[-1,0],[0,1],[0,-1]][Math.floor(r()*4)],x=p.x+dx,y=p.y+dz;
  if(seen.has(x+','+y))continue;seen.add(x+','+y);land.push({x,y,t:-1,...(r()<.30?{born:1}:{})});
 }
 check(land,seed);check(land,seed,true);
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
// Verify actual emitted high-ground mesh topology, not just the contour.
// Mixed native/deck concave, convex and diagonal corners still contain the
// nominal tile rectangle. Every emitted triangle winds consistently and its
// centroid uses exact collision support, even several metres beyond grid.
let upperTris=0,nominalQueries=0,offGridQueries=0,maxErr=0;
for(const seed of [19,25,73,777])for(const layout of layouts){
 const cs=layout.map(([x,y,born])=>({x,y,t:-1,...((born||((x+y+seed)%3===0))?{born:1}:{})})),cells=new Map(cs.map(c=>[c.x+','+c.y,c]));
 const surfaces=new Map();
 for(const c of cs){
  const rows=[],B={...noOp,tri(k,...v){if(rows.length<392)rows.push(v.slice(0,3));}};
  terrainTile(B,c,cells,seed,{});assert.equal(rows.length,392);upperTris+=rows.length;
  surfaces.set(c,rows);
  for(const tri of rows){
   const [a,b,d]=tri.map(p=>[p[0],p[2]]);assert.ok(cross(a,b,d)<-1e-7,'folded upper triangle '+seed);
  }
 }
 for(const c of cs){const rows=surfaces.get(c);
  for(const tri of rows){
   const P=tri[0].map((v,i)=>(v+tri[1][i]+tri[2][i])/3),err=Math.abs(sampleTerrainHeight(P[0],P[2],cells,seed)-P[1]);maxErr=Math.max(err,maxErr);
   assert.ok(err<1e-6,'upper collision/support mismatch '+JSON.stringify({P,err,c,seed}));
   if(!cells.has(Math.round(P[0]/4)+','+Math.round(P[2]/4))){
    const a=sampleApronHeight(P[0],P[2],cells,seed);assert.ok(a!==null&&a>=P[1]-1e-7,'cargo support misses expanded walking rim');offGridQueries++;
   }
  }
  for(let x=-1.98;x<2;x+=.33)for(let z=-1.98;z<2;z+=.33){
   const X=[c.x*4+x,c.y*4+z],near=[...surfaces].filter(([q])=>Math.abs(q.x-c.x)<=1&&Math.abs(q.y-c.y)<=1).flatMap(([,rows])=>rows),covered=near.some(t=>{
    const [a,b,d]=t.map(p=>[p[0],p[2]]);return cross(a,b,X)<1e-7&&cross(b,d,X)<1e-7&&cross(d,a,X)<1e-7;
   });
   assert.ok(covered,'nominal land no longer physically supported '+JSON.stringify({c,X,seed}));nominalQueries++;
  }
 }
}
console.log('Upper surface: nominal coverage, consistent winding, exact high-ground/cargo support', {upperTris,nominalQueries,offGridQueries,maxErr});
console.log('240 coast topologies (upper and waterline) closed/no crossings, organic extents, deterministic contours, ground-support and refuge persistence verified',live,ruin);
