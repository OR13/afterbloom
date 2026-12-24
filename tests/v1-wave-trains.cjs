// Observe coherent propagating wave trains and local whitecaps using
// actual game sea shader channels, geometry and the real terrain textures.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 const p=await b.newPage({viewport:{width:1200,height:844}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader'))errors.push(m.text())});
 await p.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await p.goto(process.argv[2]||'http://127.0.0.1:8164/v1/');await p.waitForFunction(()=>afterbloomV1?.ready);
 for(const seed of [19,25,777,101]){
  const result=await p.evaluate(async seed=>{
   const a=afterbloomV1,T=await import(new URL('vendor/three/three.module.min.js',location.href));
   a.reset(seed);a.step(.025);
   const before=JSON.stringify(a.sim.state),real=a.scene.getObjectByName('Wind sea / intertidal wash');
   const uniforms=T.UniformsUtils.clone(real.material.uniforms);
   for(const k of ['shore','island','bedHeight'])uniforms[k].value=real.material.uniforms[k].value;
   uniforms.wakes.value.forEach(v=>v.w=0);
   const shader=real.material.fragmentShader.replace('gl_FragColor=vec4(outColor,1.);','gl_FragColor=vec4(.5+.34*front,crest,shoreDist/4.5,1.);');
   if(shader===real.material.fragmentShader)throw Error('no diagnostic seam');
   const mat=new T.ShaderMaterial({uniforms,vertexShader:real.material.vertexShader,fragmentShader:shader});
   const scene=new T.Scene(),mesh=new T.Mesh(real.geometry,mat);mesh.position.copy(real.position);scene.add(mesh);
   const box=uniforms.tileBox.value,cx=box.x+box.z/2,cz=box.y+box.w/2,cam=new T.OrthographicCamera(-box.z/2,box.z/2,box.w/2,-box.w/2,.1,250);
   cam.position.set(cx,100,cz);cam.up.set(0,0,-1);cam.lookAt(cx,0,cz);cam.updateMatrixWorld();
   const size=400,rt=new T.WebGLRenderTarget(size,size),renderer=a.renderer,old=renderer.getRenderTarget();
   const capture=(t,storm)=>{uniforms.t.value=t;uniforms.storm.value=storm;renderer.setRenderTarget(rt);renderer.render(scene,cam);const pixels=new Uint8Array(size*size*4);renderer.readRenderTargetPixels(rt,0,0,size,size,pixels);return pixels};
   const calm=capture(3,.05),storm=capture(3,.95),later=capture(3.42,.95);
   renderer.setRenderTarget(old);rt.dispose();mat.dispose();
   const wx=.82/Math.hypot(.82,.57),wz=.57/Math.hypot(.82,.57),idx=(x,z)=>((Math.round(z)*size+Math.round(x))*4);
   const stepX=size*.88/box.z,stepZ=size*.88/box.w;
   let n=0,along=0,across=0,change=0,calmFoam=0,stormFoam=0,foamCount=0,peak=0;
   for(let j=5;j<size-5;j++)for(let i=5;i<size-5;i++){
    const k=idx(i,j);if(storm[k+2]<253)continue;
    const ka=idx(i+wx*stepX,j-wz*stepZ),ks=idx(i-wz*stepX,j-wx*stepZ);
    n++;along+=Math.abs(storm[k]-storm[ka]);across+=Math.abs(storm[k]-storm[ks]);change+=Math.abs(storm[k]-later[k]);
    calmFoam+=calm[k+1];stormFoam+=storm[k+1];foamCount+=+(storm[k+1]>8);peak=Math.max(peak,storm[k+1]);
   }
   return {seed,n,along:along/n,across:across/n,change:change/n,calmFoam:calmFoam/n,stormFoam:stormFoam/n,foamFraction:foamCount/n,peak,unchanged:before===JSON.stringify(a.sim.state),gl:renderer.getContext().getError()};
  },seed);
  console.log(result);
  assert.ok(result.n>10000&&result.along>result.across*2&&result.change>20,JSON.stringify(result));
  assert.ok(result.stormFoam>result.calmFoam*1.5&&result.foamFraction>.0001&&result.foamFraction<.20&&result.peak>8,JSON.stringify(result));
  assert.equal(result.gl,0);assert.ok(result.unchanged);
 }
 assert.deepEqual(errors,[]);console.log('PASS real ocean wave trains have longitudinal travel, coherent fronts and sparse storm whitecaps');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
