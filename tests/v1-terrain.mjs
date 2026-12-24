import assert from 'node:assert/strict';
import {terrainTile,sampleTerrainHeight,sampleCrawlerHeight,foundationHeight,terrainSurfaceTriangles} from '../v1/src/terrain.js';
function capture(c,cells,seed){
 const a=[];const B={tri(k,...v){a.push([k,...v]);},poly(k,pts,col){for(let i=1;i<pts.length-1;i++)B.tri(k,pts[0],pts[i],pts[i+1],col);},box(){},rod(){},cord(){}};
 terrainTile(B,c,cells,seed,{});return a;
}
const cs=[{x:0,y:0,t:-1,trail:[.66,0,0,0]},{x:1,y:0,t:-1,trail:[0,0,.66,0]},{x:0,y:1,t:0},{x:1,y:1,t:-1,born:0,road:true}];const cells=new Map(cs.map(c=>[c.x+','+c.y,c]));
const a=capture(cs[0],cells,19),b=capture(cs[1],cells,19);
const nBase=c=>terrainSurfaceTriangles(c,cells,19).length;
function verts(a,c){return new Set(a.slice(0,nBase(c)).flatMap(row=>row.slice(1,4).map(p=>JSON.stringify(p))))}
const aV=verts(a,cs[0]),bV=verts(b,cs[1]),shared=[...aV].filter(p=>bV.has(p));
assert.ok(shared.length>=5,'adjacent logical lots share physical hex vertices');
assert.notDeepEqual(a,capture(cs[0],cells,20));
assert.deepEqual(a,capture(cs[0],cells,19));
const built=capture(cs[2],cells,19),extension=capture(cs[3],cells,19),terrainTiles=[a,b,built,extension],all=terrainTiles.flat();
for(const tri of all)for(const v of tri.slice(1,4))assert.ok(v.every(Number.isFinite));
assert.ok(all.some(row=>row[0]==='rock'&&row.slice(1,4).some(p=>p[1]<-2.3)));
let maxError=0;for(const row of terrainTiles.flatMap((t,i)=>t.slice(0,nBase(cs[i])))){
 const P=[0,0,0];for(const v of row.slice(1,4))for(let k=0;k<3;k++)P[k]+=v[k]/3;
 maxError=Math.max(maxError,Math.abs(sampleTerrainHeight(P[0],P[2],cells,19)-P[1]));
}
assert.ok(maxError<1e-8,String(maxError));console.log('exact interpolated triangle support height max error',maxError);
console.log('PASS:' ,all.length,'finite triangles across four tiles;',shared.length,'identical shared-edge vertices; seed repeatability and variation checked.');

// A crawler rides over visible low slate rather than passing through it.
let raised=0,maxRise=0;
for(let x=-1.9;x<5.9;x+=.06)for(let z=-1.9;z<1.9;z+=.06){
 const bare=sampleTerrainHeight(x,z,cells,19),support=sampleCrawlerHeight(x,z,cells,19);
 assert.ok(support>=bare-1e-9);if(support>bare+.03)raised++;maxRise=Math.max(maxRise,support-bare);
}
assert.ok(raised>0&&maxRise<.45,"real low slate supports travel");
console.log("PASS real slate-facet support",{raised,maxRise});

// Full foundation footprints must meet the raised basement level; retained
// puddle polygons lie on or above actual triangulated depressed ground.
let foundationError=0,poolArea=0,belowGround=0;
const level=foundationHeight(cs[2],cells,19);
for(let x=-1.70;x<=1.70;x+=.10)for(let z=2.30;z<=5.70;z+=.10)foundationError=Math.max(foundationError,Math.abs(sampleTerrainHeight(x,z,cells,19)-level));
for(const row of all.filter(a=>a[0]==='wet')){
 const [a,b,c]=row.slice(1,4);poolArea+=Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))*.5;
 for(const [x,y,z] of [a,b,c])if(y<sampleTerrainHeight(x,z,cells,19)-.005)belowGround++;
}
assert.ok(foundationError<.035,"level building pad");assert.equal(belowGround,0);assert.ok(poolArea>0);
console.log("PASS raised foundation and clipped puddle water",{foundationError,poolArea,belowGround});

let trackCount=0,maxTrackGap=0;
for(const row of [a,b].flatMap((t,i)=>t.slice(nBase(cs[i]))).filter(t=>t[0]==='soil')){
 const P=[0,0,0];for(const v of row.slice(1,4))for(let k=0;k<3;k++)P[k]+=v[k]/3;
 const gap=P[1]-sampleTerrainHeight(P[0],P[2],cells,19);maxTrackGap=Math.max(maxTrackGap,Math.abs(gap));assert.ok(gap>0&&gap<.02,"actual tread follows support triangle");trackCount++;
}
assert.ok(trackCount>0);console.log("PASS visible track patches draped on support",{trackCount,maxTrackGap});
