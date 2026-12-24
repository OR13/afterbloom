const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
for(const [tag,url] of [['candidate',process.argv[2]||'http://127.0.0.1:8154/v1/']])for(const [seed,w] of [[19,1200],[25,390],[777,1200],[101,320]]){
 const p=await b.newPage({viewport:{width:w,height:800},isMobile:w<500,hasTouch:w<500}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>window.requestAnimationFrame=()=>0);await p.goto(url);await p.waitForFunction(()=>afterbloomV1?.ready);
 const result=await p.evaluate(({tag,seed})=>{
 const a=afterbloomV1;a.reset(seed);a.sim.state.age=60;a.step(.025);const s=a.sim.state,before=JSON.stringify(s);
 const heap=s.land.filter(c=>c.pile).sort((q,r)=>Math.hypot(q.x,q.y)-Math.hypot(r.x,r.y))[0];
 const x=heap.x*4,z=heap.y*4,y=a.world.surfaceHeight(x,z);
 const yard=a.world.root.children.find(o=>o.name.startsWith('Yard /')),m=yard.children.find(o=>o.name.endsWith(' scrapmetal'));
 let invalid=0,degenerate=0,tones=new Set(),triangles=0,mat=null;
 if(m){const {position,normal,color,uv}=m.geometry.attributes;triangles=position.count/3;for(let i=0;i<position.count;i+=3){
 const A=[position.getX(i+1)-position.getX(i),position.getY(i+1)-position.getY(i),position.getZ(i+1)-position.getZ(i)],B=[position.getX(i+2)-position.getX(i),position.getY(i+2)-position.getY(i),position.getZ(i+2)-position.getZ(i)],N=[A[1]*B[2]-A[2]*B[1],A[2]*B[0]-A[0]*B[2],A[0]*B[1]-A[1]*B[0]];
 if(Math.hypot(...N)<1e-10){degenerate++;continue;}for(let j=i;j<i+3;j++){const d=N[0]*normal.getX(j)+N[1]*normal.getY(j)+N[2]*normal.getZ(j);if(!Number.isFinite(d)||d<=0||!Number.isFinite(uv.getX(j)+uv.getY(j)))invalid++;tones.add([color.getX(j),color.getY(j),color.getZ(j)].map(v=>Math.round(v*1000)).join(':'));}
 }mat={metalness:m.material.metalness,roughness:m.material.roughness,shadow:m.castShadow,texture:m.material.map.image.width};}
 a.camera.position.set(x+2.8,y+2.55,z+3.0);a.camera.lookAt(x,y+.5,z);a.camera.updateMatrixWorld();a.atmosphere.render();
 return {seed,heap:[x,z],triangles,total:yard.children.reduce((n,g)=>n+g.geometry.attributes.position.count/3,0),invalid,degenerate,tones:tones.size,mat,stock:s.stock,same:before===JSON.stringify(s),gl:a.renderer.getContext().getError()};
 },{seed,tag});
 console.log(tag,w,result,errors);assert.ok(result.same&&!result.gl&&!errors.length);
 if(tag==='candidate'){assert.ok(result.triangles>1000&&result.invalid===0&&result.degenerate/result.triangles<.001&&result.tones>100&&result.mat.shadow&&result.mat.texture===128&&result.mat.roughness===.92);}
 await p.close();
}
console.log('PASS actual corroded scrap material, oriented triangles, seed variety, unchanged state');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
