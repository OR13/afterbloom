import assert from 'node:assert/strict';
import {scrapObject,settleHeapScrap} from '../v1/src/terrain.js';
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const minus=(a,b)=>a.map((x,i)=>x-b[i]);
function record(){
 const verts=[],faces=[],rods=[];
 const B={poly(k,v,col){verts.push(...v);for(let i=1;i<v.length-1;i++)faces.push({k,v:[v[0],v[i],v[i+1]],col});},
 tri(k,a,b,c,col){verts.push(a,b,c);faces.push({k,v:[a,b,c],col});},
 rod(k,a,b,w,col){rods.push({k,a,b,w,col});const d=minus(b,a),l=Math.hypot(...d);
 for(const p of [a,b])for(let axis=0;axis<3;axis++){
  const reach=w*Math.sqrt(Math.max(0,1-(d[axis]/l)**2));
  for(const sign of [-1,1])verts.push(p.map((x,i)=>x+(i===axis?sign*reach:0)));
 }}};
 return {B,verts,faces,rods};
}
function model(type,seed,burn,tilt=0,yaw=0){
 const a=record(),r=rng(seed);scrapObject(a.B,0,0,0,r,1,type,burn,tilt,yaw);
 return {...a,bounds:[0,1,2].map(i=>[Math.min(...a.verts.map(p=>p[i])),Math.max(...a.verts.map(p=>p[i]))]),next:r()};
}
function closed(faces){
 const edges=new Map(),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 let volume=0;
 for(const {v:[a,b,c]} of faces){volume+=dot(a,cross(b,c))/6;
  for(const [p,q] of [[a,b],[b,c],[c,a]]){const a=p.join(','),b=q.join(','),key=[a,b].sort().join('|'),prev=edges.get(key)||[0,0];prev[0]++;prev[1]+=a<b?1:-1;edges.set(key,prev);}}
 assert.ok(volume>0,'positive outward volume '+volume);
 assert.ok([...edges.values()].every(([n,s])=>n===2&&s===0),'closed consistently oriented shell');
}
let count=0,maxHeight=0,maxRad=0;
for(const [old,kind] of [[0,16],[6,17]])for(const seed of [19,25,777,101,444,2344])for(const burn of [.32,.81])for(const tilt of [-.10,0,.10]){
 const a=model(old,seed,burn,tilt),b=model(kind,seed,burn,tilt);
 assert.equal(a.next,b.next,'unchanged caller RNG');
 assert.deepEqual(b.faces,model(kind,seed,burn,tilt).faces);
 assert.ok(b.verts.every(v=>v.every(Number.isFinite)));
 if(kind===16){closed(b.faces.slice(0,168));closed(b.faces.slice(172,292));}
 for(const f of b.faces){const [a,c,d]=f.v;assert.ok(Math.hypot(...cross(minus(c,a),minus(d,a)))>1e-9);}
 for(const r of b.rods)assert.ok(Math.hypot(...minus(r.a,r.b))>1e-6&&r.w>0);
 // New model must stay inside the old unrotated coordinate envelope,
 // allowing only the lower seating offset (both are drift-free decor).
 for(let i=0;i<3;i++)assert.ok(b.bounds[i][0]>=a.bounds[i][0]-.015&&b.bounds[i][1]<=a.bounds[i][1]+.015,JSON.stringify({old,kind,i,b:b.bounds,a:a.bounds,tilt}));
 maxHeight=Math.max(maxHeight,b.bounds[1][1]);maxRad=Math.max(maxRad,...b.verts.map(p=>Math.hypot(p[0],p[2])));
 for(const angle of [0,1.7,3.1]){
  const rec=record(),R=rng(seed),surface=(x,z)=>.44+.12*x+.08*z;
  const contact=settleHeapScrap(rec.B,0,.36,0,R,1.4,kind,burn,tilt,surface,angle,true);
  assert.ok(contact.minGap<=1e-8&&contact.maxGap>.035,JSON.stringify(contact));count++;
 }
}
console.log('PASS finite bounded decorative pump and motor, unchanged RNG and positive exact seating',{cases:count,maxHeight,maxRad});
