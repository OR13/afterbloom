import assert from 'node:assert/strict';
import {coastlineSegments, terrainTile, sampleTerrainHeight, sampleCrawlerHeight, sampleApronHeight,terrainSurfaceTriangles,terrainPhysicalHexes} from '../v1/src/terrain.js';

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
 for(const row of rows.slice(0,terrainSurfaceTriangles(land[0],cells,19).length)){const a=row[1],b=row[2],d=row[3],p=a.map((v,i)=>(v+b[i]+d[i])/3);error=Math.max(error,Math.abs(p[1]-sampleTerrainHeight(p[0],p[2],cells,19)));}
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
 if(Math.max(Math.abs(x),Math.abs(z))>2.1){const h=sampleApronHeight(x,z,loneMap,19);assert.ok(Number.isFinite(h),'no indexed shore solid at emitted shore');assert.ok(Math.abs(sampleTerrainHeight(x,z,loneMap,19)+1.50)<1e-7,'waterline is not exactly on rendered hex slope');samples++;}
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
  const rows=[],count=terrainSurfaceTriangles(c,cells,seed).length,B={...noOp,tri(k,...v){if(rows.length<count)rows.push(v.slice(0,3));}};
  terrainTile(B,c,cells,seed,{});assert.equal(rows.length,count);upperTris+=rows.length;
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
  const near=[...surfaces].filter(([q])=>Math.abs(q.x-c.x)<=1&&Math.abs(q.y-c.y)<=1).flatMap(([,rows])=>rows);
  for(let x=-1.98;x<2;x+=.33)for(let z=-1.98;z<2;z+=.33){
   const X=[c.x*4+x,c.y*4+z],covered=near.some(t=>{
    const [a,b,d]=t.map(p=>[p[0],p[2]]);return cross(a,b,X)<1e-7&&cross(b,d,X)<1e-7&&cross(d,a,X)<1e-7;
   });
   assert.ok(covered,'nominal land no longer physically supported '+JSON.stringify({c,X,seed}));nominalQueries++;
  }
 }
}
// Verify true whole six-sided axial cells and physical lower slope triangles,
// rather than only a rectangular mesh with a hex-shaped perimeter texture.
let actualHexes=0,hexSides=0,deepFaces=0,sharedSides=0,minRelief=Infinity,maxRelief=0;
const edge=(a,b)=>[key(a),key(b)].sort().join('|');
for(const seed of [19,25,777]){
 const cs=[];for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)if(Math.abs(x)+Math.abs(y)<4)cs.push({x,y,t:-1,...(x===2&&y===0?{born:1}:{})});
 const cm=new Map(cs.map(c=>[c.x+','+c.y,c])),hexes=cs.flatMap(c=>terrainPhysicalHexes(c,cm,seed)),ids=new Set(),edgeShares=new Map(),land=[];
 for(const h of hexes){
  const id=h.q+','+h.r;assert.ok(!ids.has(id),'duplicate physical hex');ids.add(id);actualHexes++;
  assert.equal(h.sides.length,6);assert.equal(h.triangles.length,54);
  const actual=new Map();
  for(const tri of h.triangles){
   const v=tri.map(p=>[p[0],p[2]]);assert.ok(cross(v[0],v[1],v[2])<-1e-7,'folded slope triangle');if(h.ring>0)deepFaces++;
   else for(const p of tri)land.push(p[1]);
   for(let i=0;i<3;i++){const k=edge(v[i],v[(i+1)%3]);actual.set(k,(actual.get(k)??0)+1);}
  }
  const expected=new Set();
  for(let i=0;i<6;i++){
   const side=h.sides[i];assert.equal(side.length,4);assert.equal(key(side[3]),key(h.sides[(i+1)%6][0]));hexSides++;
   for(let j=0;j<3;j++)expected.add(edge(side[j],side[j+1]));
   const sk=side.map(key).sort().join(':');edgeShares.set(sk,(edgeShares.get(sk)??0)+1);
  }
  assert.equal(expected.size,18);assert.deepEqual(new Set([...actual].filter(([,n])=>n===1).map(([k])=>k)),expected,'mesh is not a connected six-sided physical tile');
  assert.ok([...actual.values()].every(n=>n===1||n===2));
 }
 assert.ok([...edgeShares.values()].every(n=>n===1||n===2),'nonmanifold hex boundary');sharedSides+=[...edgeShares.values()].filter(n=>n===2).length;
 const r=Math.max(...land)-Math.min(...land);minRelief=Math.min(minRelief,r);maxRelief=Math.max(maxRelief,r);assert.ok(r>1.8,'native terrain relief too flat');
}
console.log('Actual axial hex tessellation and native relief',{actualHexes,hexSides,sharedSides,deepFaces,minRelief,maxRelief});
console.log('Upper surface: nominal coverage, consistent winding, exact high-ground/cargo support', {upperTris,nominalQueries,offGridQueries,maxErr});
console.log('240 coast topologies (upper and waterline) closed/no crossings, organic extents, deterministic contours, ground-support and refuge persistence verified',live,ruin);
// Center-to-center travel grades are physically credible despite high
// ridges outside the lanes. Cover irregular mixed native and grown deck
// layouts, with blocked structures and heaps excluded from traversable paths.
const angles=[],sustained=[];
for(const seed of [19,25,73,777]){
 const lots=[];for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)if(Math.abs(x)+Math.abs(y)<5){
  const t=(x===0&&y===-1||x===-2&&y===0)?1:-1;
  lots.push({x,y,t,...(Math.abs(x)+Math.abs(y)>=3&&(x+y)%2===0?{born:120}:{}),...(x===1&&y===2?{pile:{kind:'test'}}:{})});
 }
 const cells=new Map(lots.map(c=>[c.x+','+c.y,c])),free=c=>c&&c.t<0&&!c.site&&!c.pile;
 for(const c of lots)if(free(c))for(const [dx,dz] of [[1,0],[0,1]]){
  if(!free(cells.get((c.x+dx)+','+(c.y+dz))))continue;
  const ys=Array.from({length:21},(_,k)=>sampleTerrainHeight(c.x*4+k*.2*dx,c.y*4+k*.2*dz,cells,seed));
  for(let i=1;i<ys.length;i++)angles.push(Math.atan(Math.abs(ys[i]-ys[i-1])/.2)*180/Math.PI);
  for(let i=5;i<ys.length;i++)sustained.push(Math.atan(Math.abs(ys[i]-ys[i-5]))*180/Math.PI);
 }
}
angles.sort((a,b)=>a-b);sustained.sort((a,b)=>a-b);
assert.ok(angles[Math.floor(angles.length*.95)]<30,'typical route grade too steep');
assert.ok(sustained.at(-1)<40,'sustained one-metre route grade too steep');
console.log('Mixed physical route grade',{samples:angles.length,p95:angles[Math.floor(angles.length*.95)],instantaneousMax:angles.at(-1),sustainedMax:sustained.at(-1)});
// Natural maritime coast regression. Measure the actual rendered base
// terrain faces outside nominal land (not camera angles): the shore should
// possess broad shallow beach area and very little near-vertical mantle.
// Tall standalone outcrops remain intentional; these metrics cover the
// continuous hex-derived geological surface beneath those outcrops.
const naturalGrades=[];
for(const seed of [19,25,777]){
 const lots=[];
 for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)if(Math.abs(x)+Math.abs(y)<5)lots.push({x,y,t:-1,...(Math.abs(x)+Math.abs(y)>=3&&(x+y)%2===0?{born:120}:{})});
 const cells=new Map(lots.map(c=>[c.x+','+c.y,c])),slopes=[];let steep=0,beachArea=0,nearSeaArea=0;
 for(const c of lots)for(const hex of terrainPhysicalHexes(c,cells,seed))if(hex.ring<3)for(const tri of hex.triangles){
  const P=tri[0].map((v,i)=>(v+tri[1][i]+tri[2][i])/3);
  if(cells.has(Math.round(P[0]/4)+','+Math.round(P[2]/4)))continue;
  const u=tri[1].map((v,i)=>v-tri[0][i]),v=tri[2].map((v,i)=>v-tri[0][i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const len=Math.hypot(...n),angle=Math.acos(Math.min(1,Math.abs(n[1])/(len||1)))*180/Math.PI;
  slopes.push(angle);if(angle>60)steep++;
  if(P[1]<-.25&&P[1]>-1.49){nearSeaArea+=len*.5;if(angle<22)beachArea+=len*.5;}
 }
 slopes.sort((a,b)=>a-b);const p95=slopes[Math.floor(slopes.length*.95)],steepFraction=steep/slopes.length;
 assert.ok(p95<55&&steepFraction<.02,'continuous coastal mantle is too steep');
 assert.ok(beachArea>60&&beachArea/nearSeaArea>.22,'not enough physical shallow beach area');
 naturalGrades.push({seed,p95,steepFraction,beachArea,nearSeaArea});
}
console.log('Natural maritime slope and real shallow shingle area',naturalGrades);
