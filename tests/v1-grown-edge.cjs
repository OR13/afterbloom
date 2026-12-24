// Reproduce the player's close, elevated screenshot on genuinely grown
// islands. The exported upper contour must be the actual emitted top mesh,
// not just a waterline decorative skirt; new decks must lose square edges.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 for(const [seed,width] of [[19,390],[25,820],[777,1200]]){
  const p=await b.newPage({viewport:{width,height:844},hasTouch:width<900,isMobile:width<900}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await p.goto(process.argv[2]||'http://127.0.0.1:8127/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
  const result=await p.evaluate(async seed=>{
   const a=afterbloomV1,s=a.sim;a.reset(seed);const S=s.state;S.v1Auto=true;
   const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
   let target=null;
   for(let i=0;i<72000&&!S.ended;i++){
    s.update(.025);if(i%40||S.age<35||S.age%240<38||S.age%240>100)continue;
    target=S.land.find(c=>c.born!==undefined&&c.t<0&&dirs.filter(([x,y])=>!s.deck(c.x+x,c.y+y)).length>=2&&dirs.some(([x,y])=>{const d=s.deck(c.x+x,c.y+y);return d&&d.born===undefined;}));
    if(target)break;
   }
   if(!target)throw Error('no actual built coastal platform');
   a.world.update(0,S.age);a.atmosphere.update(.025,S.age);
   const terrain=await import(new URL('src/terrain.js?v=natural1',location.href)),contour=terrain.upperCoastlineSegments(S.land,S.art.seed);
   const yard=a.world.root.children.find(g=>g.name.startsWith('Yard /'));
   const q=n=>Math.round(n*1000),key=(x,y,z)=>q(x)+','+q(y)+','+q(z);
   const cells=new Map(S.land.map(c=>[c.x+','+c.y,c]));
   // Steep upper ground now legitimately uses rock, not only soil.
   // Assert its *exact physical elevation* in the rendered mesh as well.
   const vertices=new Set();for(const g of yard.children)if(/ (soil|rock|metal)$/.test(g.name)){
     const p=g.geometry.attributes.position;for(let i=0;i<p.count;i++)vertices.add(key(p.getX(i),p.getY(i),p.getZ(i)));}
   const logical=[];for(const c of S.land)for(const [dx,dz] of dirs)if(!s.deck(c.x+dx,c.y+dz)){
     const x=c.x*4+dx*2,z=c.y*4+dz*2;
     logical.push({a:[x-dz*2,z+dx*2],b:[x+dz*2,z-dx*2],deck:c.born!==undefined});
   }
   const distance=(p,s)=>{const vx=s.b[0]-s.a[0],vz=s.b[1]-s.a[1],x=p[0]-s.a[0],z=p[1]-s.a[1],t=Math.max(0,Math.min(1,(x*vx+z*vz)/(vx*vx+vz*vz)));return Math.hypot(x-vx*t,z-vz*t);};
   const shapes={land:[],deck:[]};let missing=0;
   for(const edge of contour){
     for(const [x,z] of [edge.a,edge.b]){const y=terrain.sampleTerrainHeight(x,z,cells,S.art.seed);let found=false;for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(let dy=-1;dy<=1;dy++)if(vertices.has((q(x)+dx)+','+(q(y)+dy)+','+(q(z)+dz)))found=true;if(!found)missing++;}
     const m=[(edge.a[0]+edge.b[0])*.5,(edge.a[1]+edge.b[1])*.5];
     let best=Infinity,kind='land';for(const o of logical){const d=distance(m,o);if(d<best){best=d;kind=o.deck?'deck':'land'}}
     shapes[kind].push(best);
   }
   const summarize=v=>({n:v.length,mean:v.reduce((n,x)=>n+x,0)/v.length,max:Math.max(...v),broad:v.filter(x=>x>.25).length/v.length});
   const water=dirs.filter(([dx,dz])=>!s.deck(target.x+dx,target.y+dz));let nx=water.reduce((n,d)=>n+d[0],0),nz=water.reduce((n,d)=>n+d[1],0);
   if(nx===0&&nz===0){nx=water[0]?.[0]||0;nz=water[0]?.[1]||1}const len=Math.hypot(nx,nz);nx/=len;nz/=len;const x=target.x*4,z=target.y*4,h=a.world.surfaceHeight(x,z);
   a.camera.position.set(x-nx*3.8+nz*.8,h+9,z-nz*3.8-nx*.8);a.camera.lookAt(x+nx*.6,h-.3,z+nz*.6);
   a.atmosphere.update(.025,S.age);a.atmosphere.render();
   return {seed,age:S.age,target:[target.x,target.y],born:target.born,edgeSegments:contour.length,missing,land:summarize(shapes.land),deck:summarize(shapes.deck),stock:S.stock,gl:a.renderer.getContext().getError()};
  },seed);
  console.log('Grown island upper rim',result);assert.ok(result.born>0&&result.age>result.born);assert.equal(result.missing,0,'upper ring is actual top mesh, not an independent skirt');assert.ok(result.land.mean>.3&&result.land.max>.75&&result.land.broad>.45,'natural upper perimeter materially diverges from grid');
  assert.ok(result.deck.n>14&&result.deck.mean>.23&&result.deck.max>.40&&result.deck.broad>.40,'marine deck upper edge materially diverges from grid');
  assert.ok(result.stock.every(x=>x>=0));assert.equal(result.gl,0);assert.deepEqual(errors,[]);
  if(process.env.EDGE_CAPTURE_DIR)await p.screenshot({path:process.env.EDGE_CAPTURE_DIR+'/Afterbloom-grown-edge-'+seed+'.png'});
  await p.close();
 }
 console.log('PASS natural growth and true upper coast/deck geometry');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
