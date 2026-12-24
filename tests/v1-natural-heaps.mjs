import assert from 'node:assert/strict';
import {drawHeap,sampleTerrainHeight,settleHeapScrap,scrapObject} from '../v1/src/terrain.js';
const loads=(n,fuel=1)=>Array.from({length:n},(_,i)=>({uid:100+i,kind:['drum','plate','glass','polymer','motor','filter'][i%6],fuel}));
function sample(seed,n,fuel=1,fire=0){
 const q=loads(n,fuel),c={x:0,y:0,t:-1,pile:{...q[0],more:q.slice(1)},fire,weeds:.42};
 const cs=[c,{x:1,y:0,t:-1,road:true},{x:0,y:1,t:-1},{x:-1,y:0,t:-1},{x:0,y:-1,t:0}],cells=new Map(cs.map(c=>[c.x+','+c.y,c])),rows=[];
 const B={tri(k,a,b,d,col,uv,surface){rows.push({k,pts:[a,b,d],surface});},poly(k,pts,col){for(let i=1;i<pts.length-1;i++)B.tri(k,pts[0],pts[i],pts[i+1],col);},rod(k,p,q,w,col,n,r2=w){rows.push({k,pts:[p,q],radius:w,r2});}};
 const before=JSON.stringify(c),heap=drawHeap(B,c,cells,seed);assert.equal(JSON.stringify(c),before);
 const {core,heapY,contacts}=heap,edges=new Map(),vertexStyles=new Map();
 let area=0,volume=0,max=0,maxSlope=0,minSlope=90,err=0,outside=0,extent=0;
 for(const {k,pts,surface} of rows){
  for(const p of pts){assert.ok(p.every(Number.isFinite));extent=Math.max(extent,Math.abs(p[0]),Math.abs(p[2]));if(Math.max(Math.abs(p[0]),Math.abs(p[2]))>2.05)outside++;}
  if(k==='landfill')for(let i=0;i<pts.length;i++){const key=JSON.stringify(pts[i]),style=surface.tones[i];assert.ok(!vertexStyles.has(key)||vertexStyles.get(key)===style);vertexStyles.set(key,style);}
 }
 for(const t of core){
  const [a,b,d]=t,dx=b[0]-a[0],dz=b[2]-a[2],ex=d[0]-a[0],ez=d[2]-a[2],projected=(dz*ex-dx*ez)*.5;
  assert.ok(projected>1e-6,'non-overlapping upward surface');
  const mid=a.map((v,i)=>(v+b[i]+d[i])/3),base=sampleTerrainHeight(mid[0],mid[2],cells,seed),gap=Math.max(0,mid[1]-base);
  err=Math.max(err,Math.abs(heapY(mid[0],mid[2])-Math.max(base,mid[1])));
  area+=projected;volume+=gap*projected;max=Math.max(max,gap);
  const normal=[(b[1]-a[1])*ez-dz*(d[1]-a[1]),2*projected,dx*(d[1]-a[1])-(b[1]-a[1])*ex],slope=Math.atan2(Math.hypot(normal[0],normal[2]),normal[1])*180/Math.PI;
  maxSlope=Math.max(maxSlope,slope);minSlope=Math.min(minSlope,slope);
  for(let i=0;i<3;i++){
   const p=JSON.stringify(t[i]),q=JSON.stringify(t[(i+1)%3]),key=[p,q].sort().join('|');edges.set(key,(edges.get(key)||0)+1);
   assert.ok(Math.max(Math.abs(t[i][0]),Math.abs(t[i][2]))<1.85,'heap within blocked lot');
  }
 }
 assert.equal([...edges.values()].filter(n=>n===1).length,18);assert.ok([...edges.values()].every(n=>n===1||n===2));
 assert.ok(err<1e-7, 'exact actual triangles used to support contact');
 assert.ok(contacts.length>2);assert.equal(outside,0,'heap props remain inside lot envelope');
 assert.ok(contacts.every(v=>v.samples>1&&Number.isFinite(v.shift)&&v.minGap<=.00001),'every sampled rigid prop seated in actual support');
 return {seed,n,fuel,fire,faces:core.length,area,volume,max,maxSlope,minSlope,err,contacts:contacts.length,
  above:Math.max(...contacts.map(v=>v.minGap)),extent,outside,tones:new Set(vertexStyles.values()).size,core};
}
let count=0,outside=0,maxSlope=0,maxError=0,maximumExtent=0;
for(const seed of [19,25,777,101,8,257]){
 const large=sample(seed,5),small=sample(seed,1),burned=sample(seed,5,.28,.8),repeat=sample(seed,5);
 assert.deepEqual(large,repeat);assert.ok(large.area>small.area&&large.volume>small.volume*1.8&&large.max>small.max);
 assert.ok(burned.area<large.area&&burned.volume<large.volume&&burned.max<large.max);
 assert.notDeepEqual(large.core,sample(seed+1,5).core);
 for(const r of [large,small,burned]){count++;outside+=r.outside;maximumExtent=Math.max(maximumExtent,r.extent);maxSlope=Math.max(maxSlope,r.maxSlope);maxError=Math.max(maxError,r.err);}
 console.log({seed,large:[large.area,large.volume,large.max,large.contacts,large.outside,large.extent],small:[small.area,small.volume,small.max,small.contacts,small.outside,small.extent],burned:[burned.area,burned.volume,burned.max,burned.contacts,burned.outside,burned.extent]});
}
console.log('PASS one continuous natural heap, conservation of represented load size, burned shrinkage, rigid prop contact and exact terrain triangles',{count,outside,maximumExtent,maxSlope,maxError});

// A rigid object must rotate, not shear, when aligned against a sloping bed.
// The same skin still renders with the exact original vertex distances;
// translation into the pile only changes its absolute placement.
function emitted(type,seat,seed){
 const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),points=[],bed=(x,z)=>2+.56*x-.31*z;
 const B={tri(k,p,q,r){points.push(p,q,r);},poly(k,pts){points.push(...pts);},rod(k,p,q){points.push(p,q);}};
 let contact;
 if(seat)contact=settleHeapScrap(B,0,2,0,r,1,type,0,0,bed);else scrapObject(B,0,2,0,r,1,type,0,0,null,bed);
 return {points,contact};
}
for(const type of [0,1,2,3,4,5,6,7,8,9,11,12,13,14])for(const seed of [19,25,777]){
 const a=emitted(type,false,seed),b=emitted(type,true,seed);
 assert.equal(a.points.length,b.points.length);
 const d=(p,q)=>Math.hypot(...p.map((v,i)=>v-q[i]));
 for(let i=1;i<a.points.length;i++)assert.ok(Math.abs(d(a.points[i],a.points[0])-d(b.points[i],b.points[0]))<1e-8,'rigid rotation/translation');
 assert.ok(b.contact.minGap<=0&&b.contact.maxGap>-.03,'seated while retaining visible material');
}
console.log('PASS 42 rigid scrap alignment fixtures without deformation');
