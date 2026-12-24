import assert from 'node:assert/strict';
import {terrainTile,sampleTerrainHeight,sampleCrawlerHeight} from '../v1/src/terrain.js';
function capture(c,cells,seed){
 const a=[];const B={tri(k,...v){a.push([k,...v]);},poly(k,pts,col){for(let i=1;i<pts.length-1;i++)B.tri(k,pts[0],pts[i],pts[i+1],col);},box(){},rod(){},cord(){}};
 terrainTile(B,c,cells,seed,{});return a;
}
const cs=[{x:0,y:0,t:-1,trail:[.66,0,0,0]},{x:1,y:0,t:-1,trail:[0,0,.66,0]},{x:0,y:1,t:0},{x:1,y:1,t:-1,born:0,road:true}];const cells=new Map(cs.map(c=>[c.x+','+c.y,c]));
const a=capture(cs[0],cells,19),b=capture(cs[1],cells,19);
function verts(a){return new Set(a.filter(row=>row[0]==='soil').flatMap(row=>row.slice(1,4).filter(p=>Math.abs(p[0]-2)<.1).map(p=>JSON.stringify(p))))}
const aV=verts(a),bV=verts(b);
assert.ok(aV.size>=15);for(const p of aV)assert.ok(bV.has(p),p);
assert.notDeepEqual(a,capture(cs[0],cells,20));
assert.deepEqual(a,capture(cs[0],cells,19));
const all=[...a,...b,...capture(cs[2],cells,19),...capture(cs[3],cells,19)];
for(const tri of all)for(const v of tri.slice(1,4))assert.ok(v.every(Number.isFinite));
assert.ok(all.some(row=>row[0]==='rock'&&row.slice(1,4).some(p=>p[1]<-2.3)));
let maxError=0;for(const row of all.filter(t=>t[0]==='soil')){
 const P=[0,0,0];for(const v of row.slice(1,4))for(let k=0;k<3;k++)P[k]+=v[k]/3;
 maxError=Math.max(maxError,Math.abs(sampleTerrainHeight(P[0],P[2],cells,19)-P[1]));
}
assert.ok(maxError<1e-8,String(maxError));console.log('exact interpolated triangle support height max error',maxError);
console.log('PASS:' ,all.length,'finite triangles across four tiles;',aV.size,'identical shared-edge vertices; seed repeatability and variation checked.');

// A crawler rides over visible low slate rather than passing through it.
let raised=0,maxRise=0;
for(let x=-1.9;x<5.9;x+=.06)for(let z=-1.9;z<1.9;z+=.06){
 const bare=sampleTerrainHeight(x,z,cells,19),support=sampleCrawlerHeight(x,z,cells,19);
 assert.ok(support>=bare-1e-9);if(support>bare+.03)raised++;maxRise=Math.max(maxRise,support-bare);
}
assert.ok(raised>0&&maxRise<.45,"real low slate supports travel");
console.log("PASS real slate-facet support",{raised,maxRise});
