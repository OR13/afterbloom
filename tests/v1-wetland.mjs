import assert from 'node:assert/strict';
import {wetlandField,terrainTile,sampleTerrainHeight,sampleCrawlerHeight} from '../v1/src/terrain.js';

const shades=new Set(['#647b4f','#5c704c','#46633f','#858251','#71804f','#807959','#526942','#8b7950','#596848','#536742','#657552','#40543a','#69674a','#60714d','#556547','#747355']);
const slate=new Set(['#414849','#313c3d','#505454','#424d4b','#53564d','#655c4d','#2e3838']);
const known=[{seed:19,foliage:19424,rich:1649,landfill:5198},{seed:25,foliage:27296,rich:3966,landfill:5120},{seed:777,foliage:24792,rich:13415,landfill:5359}];
for(const {seed,foliage,rich,landfill:oldCover} of known){
 const cs=[{x:0,y:0,t:-1,trail:[.66,0,0,0],weeds:.2},{x:1,y:0,t:-1,trail:[0,0,.66,0],weeds:.1},{x:0,y:1,t:0},{x:1,y:1,t:-1,born:0,road:true},{x:-1,y:0,t:-1,weeds:.05},{x:-1,y:-1,t:-1,weeds:.02},{x:0,y:-1,t:-1,weeds:.25},{x:1,y:-1,t:-1,weeds:.0}];
 const cells=new Map(cs.map(c=>[c.x+','+c.y,c]));
 let count=0,plants=0,high=0,landfill=0,pebbles=0;
 const B={tri(k,a,b,c,col){count++;const u=(a[0]+b[0]+c[0])/3,v=(a[2]+b[2]+c[2])/3,biome=wetlandField(u,v,seed);
 if(shades.has(col)){plants++;if(biome.growth>.50)high++;}
 if(k==='detail'&&slate.has(col))pebbles++;
 if(k==='landfill')landfill++;
 },poly(k,pts,col){for(let i=1;i<pts.length-1;i++)B.tri(k,pts[0],pts[i],pts[i+1],col);},box(){},rod(){},cord(){}};
 const before=JSON.stringify(cs);for(const c of cs)terrainTile(B,c,cells,seed,{});
 assert.equal(JSON.stringify(cs),before,'no simulation mutation');
 assert.ok(plants>foliage*1.05,'increased foliage on actual triangulated fixture');
 assert.ok(high>rich*1.12,'stronger growth concentrations');
 assert.equal(landfill,oldCover,'existing landfill faces not removed');
 assert.ok(pebbles>0);
 // No extra support was added in art-only wetland planting.
 for(let i=0;i<80;i++){const x=-1.9+i*.045,z=.11;
  const base=sampleTerrainHeight(x,z,cells,seed),support=sampleCrawlerHeight(x,z,cells,seed);
  assert.ok(support>=base-1e-9&&support-base<.45);
 }
 let jump=0,greenMin=1,greenMax=0,mudMin=1,mudMax=0;
 for(let i=-12;i<=12;i+=.4)for(let j=-12;j<=12;j+=.4){
  const p=wetlandField(i,j,seed,1.9),q=wetlandField(i+.002,j,seed,1.9);
  for(const k of Object.keys(p)){assert.ok(p[k]>=0&&p[k]<=1);jump=Math.max(jump,Math.abs(p[k]-q[k]));}
  greenMin=Math.min(greenMin,p.growth);greenMax=Math.max(greenMax,p.growth);mudMin=Math.min(mudMin,p.mud);mudMax=Math.max(mudMax,p.mud);
  const shore=wetlandField(i,j,seed,1.14),dry=wetlandField(i,j,seed);
  assert.ok(shore.wet>=dry.wet&&shore.growth>=dry.growth&&shore.mud>=dry.mud);
 }
 assert.ok(jump<.012&&greenMax-greenMin>.7&&mudMax-mudMin>.5,'continuous, strongly varying wetland pockets');
 console.log(seed,{count,plants,high,landfill,pebbles,jump,greenMin,greenMax,mudMin,mudMax});
}
console.log('PASS localized world-space wet growth, muddy rims, rock detail, and unchanged landfill/physics');
