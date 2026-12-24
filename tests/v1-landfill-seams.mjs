import assert from 'node:assert/strict';
import {landfillField} from '../v1/src/terrain.js';
// Mixed neighboring occupied, reclaimed, piled, worn and naturally empty
// lots; every boundary belongs to ONE continuous mask, not a painted tile.
const lots=[{x:0,y:0,t:-1,trail:[.95,0,0,0]},{x:1,y:0,t:-1,trail:[0,0,.95,0]},{x:-1,y:0,t:2},{x:0,y:-1,t:-1,born:4,road:true},{x:1,y:-1,t:-1,site:true},{x:0,y:1,t:-1,pile:{uid:1}},{x:1,y:1,t:-1}];
const cells=new Map(lots.map(c=>[c.x+','+c.y,c]));
let count=0,maxJump=0,raisedJump=0;
for(const seed of [1,19,25,101,777,42949]){
 for(const c of lots)for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
  // Probe both sides even if the next lot is open sea.
  for(let k=0;k<=40;k++){
   const u=k/10-2,x=c.x*4+dx*2+dz*u,z=c.y*4+dz*2+dx*u;
   for(const surface of [true,false]){
    const a=landfillField(x-dx*.001,z-dz*.001,cells,seed,[],0,surface),
      b=landfillField(x+dx*.001,z+dz*.001,cells,seed,[],0,surface);
    assert.ok(a>=0&&a<=1&&b>=0&&b<=1);
    const gap=Math.abs(a-b); if(surface)maxJump=Math.max(maxJump,gap);else raisedJump=Math.max(raisedJump,gap);
    count++;
   }
  }
 }
}
// A sampling discontinuity greater than a few thousandths at a two-mm
// separation means a logical boundary, not coherent physical weathering.
assert.ok(maxJump<.025&&raisedJump<.025,JSON.stringify({maxJump,raisedJump}));
assert.equal(landfillField(0,0,cells,19,[],0,false),0,'crawler center unobstructed');
assert.equal(landfillField(-4,0,cells,19),0,'building core kept clear');
assert.equal(landfillField(0,4,cells,19),0,'real heap core kept clear');
console.log('PASS continuous surface and relief fields on mixed lot boundaries',{count,maxJump,raisedJump});
