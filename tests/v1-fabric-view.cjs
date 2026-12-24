// Real WebGL material/mesh and saved-state checks, not a prefab preview.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 for(const [seed,width] of [[19,1200],[25,390],[777,1200],[101,320]]){
  const p=await b.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader'))errors.push(m.text())});
  await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await p.goto(process.argv[2]||'http://127.0.0.1:8152/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
  const row=await p.evaluate(seed=>{
   const a=afterbloomV1;a.reset(seed);a.step(.025);const s=a.sim.state,before=JSON.stringify(s);
   a.world.update(0,s.age);a.atmosphere.update(0,s.age);a.atmosphere.render();
   const yard=a.world.root.children.find(g=>g.name.startsWith('Yard /')),mesh=yard.children.find(m=>m.name.endsWith(' fabric'));
   if(!mesh)throw Error('no actual fabric mesh');
   const m=mesh.material,{position,normal,color,uv}=mesh.geometry.attributes,tones=new Set();let invalid=0,degenerate=0;
   for(let i=0;i<position.count;i+=3){
    const X=position.getX(i+1)-position.getX(i),Y=position.getY(i+1)-position.getY(i),Z=position.getZ(i+1)-position.getZ(i),U=position.getX(i+2)-position.getX(i),V=position.getY(i+2)-position.getY(i),W=position.getZ(i+2)-position.getZ(i),nx=Y*W-Z*V,ny=Z*U-X*W,nz=X*V-Y*U;
    if(Math.hypot(nx,ny,nz)<1e-10){degenerate++;continue}
    for(let j=0;j<3;j++){const k=i+j,d=nx*normal.getX(k)+ny*normal.getY(k)+nz*normal.getZ(k);
      if(!Number.isFinite(d)||d<=0||!Number.isFinite(uv.getX(k)+uv.getY(k)))invalid++;
      tones.add([color.getX(k),color.getY(k),color.getZ(k)].map(n=>Math.round(n*1000)).join(':'));
    }
   }
   return {seed,triangles:position.count/3,total:yard.children.reduce((n,g)=>n+g.geometry.attributes.position.count/3,0),invalid,degenerate,tones:tones.size,castShadow:mesh.castShadow,material:m.isMeshStandardMaterial,texture:[m.map?.image.width,m.normalMap?.image.width,m.roughnessMap?.image.width],metalness:m.metalness,stock:s.stock,heaps:s.land.filter(c=>c.pile).length,unchanged:JSON.stringify(s)===before,gl:a.renderer.getContext().getError()};
  },seed);
  console.log(row);assert.ok(row.triangles>1000&&row.tones>50&&row.invalid===0&&row.degenerate/row.triangles<.001);
  assert.ok(row.castShadow&&row.material&&row.metalness===0&&row.texture.every(n=>n===128)&&row.gl===0&&row.heaps>=5&&row.unchanged);
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log('PASS actual textured refuse in desktop and mobile views, unchanged inventory');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
