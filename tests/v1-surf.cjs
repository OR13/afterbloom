// Inspect the game's actual surf shader on a top-down offscreen target.
// RGBA channels are diagnostic outputs of the SAME fragment calculations
// and the real terrain textures; no synthetic coastline or simulation edits.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 const page=await b.newPage({viewport:{width:1200,height:844}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader'))errors.push(m.text())});
 await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await page.goto(process.argv[2]||'http://127.0.0.1:8148/v1/');
 await page.waitForFunction(()=>afterbloomV1?.ready);
 for(const seed of [19,25,777,101]){
  const result=await page.evaluate(async seed=>{
   const a=afterbloomV1,T=await import(new URL('vendor/three/three.module.min.js',location.href));
   a.reset(seed);a.step(.025);
   const before=JSON.stringify(a.sim.state),real=a.scene.getObjectByName('Wind sea / intertidal wash');
   const uniforms=T.UniformsUtils.clone(real.material.uniforms);
   // Three clones texture uniforms too; explicitly share these read-only fields.
   for(const k of ['shore','island','bedHeight'])uniforms[k].value=real.material.uniforms[k].value;
   uniforms.wakes.value.forEach(v=>v.w=0);
   const shader=real.material.fragmentShader.replace('gl_FragColor=vec4(outColor,1.);','gl_FragColor=vec4(exposure,clamp(wash,0.,1.),shoreDist/4.5,1.);');
   if(shader===real.material.fragmentShader)throw Error('no diagnostic seam in actual shader');
   const mat=new T.ShaderMaterial({uniforms,vertexShader:real.material.vertexShader,fragmentShader:shader});
   const world=new T.Scene(),mesh=new T.Mesh(real.geometry,mat);mesh.position.copy(real.position);world.add(mesh);
   const box=uniforms.tileBox.value,cx=box.x+box.z/2,cz=box.y+box.w/2,cam=new T.OrthographicCamera(-box.z/2,box.z/2,box.w/2,-box.w/2,.1,250);
   cam.position.set(cx,100,cz);cam.up.set(0,0,-1);cam.lookAt(cx,0,cz);cam.updateMatrixWorld();
   const size=320,rt=new T.WebGLRenderTarget(size,size),renderer=a.renderer,old=renderer.getRenderTarget();
   const capture=(t,storm)=>{uniforms.t.value=t;uniforms.storm.value=storm;renderer.setRenderTarget(rt);renderer.render(world,cam);const pixels=new Uint8Array(size*size*4);renderer.readRenderTargetPixels(rt,0,0,size,size,pixels);return pixels};
   const calm=capture(3,.05),storm=capture(3,.95),later=capture(4.1,.95);
   renderer.setRenderTarget(old);rt.dispose();mat.dispose();
   const island=uniforms.island.value.image, {data,width,height}=island;
   const islandAt=(x,z)=>{const u=Math.max(0,Math.min(width-1,Math.floor((x-box.x)/box.z*width))),v=Math.max(0,Math.min(height-1,Math.floor((z-box.y)/box.w*height)));return data[v*width+u]*16/255};
   let open=0,sheltered=0,openExposure=0,shelteredExposure=0,openWash=0,shelteredWash=0,near=0,nearStorm=0,nearCalm=0,changing=0,far=0,farWash=0;
   const wx=.82/Math.hypot(.82,.57),wz=.57/Math.hypot(.82,.57);
   for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const k=(j*size+i)*4,x=box.x+(i+.5)/size*box.z,z=box.y+(1-(j+.5)/size)*box.w;
    const shore=storm[k+2]*4.5/255,d=islandAt(x,z);if(d<.4)continue;
    if(shore>4.4&&d>5){far++;farWash=Math.max(farWash,storm[k+1]);continue}
    if(shore<.35||shore>2.7)continue;
    near++;nearStorm+=storm[k+1];nearCalm+=calm[k+1];if(Math.abs(later[k+1]-storm[k+1])>5)changing++;
    const upstream=islandAt(x-wx*4.8,z-wz*4.8),upNear=islandAt(x-wx*1.8,z-wz*1.8);
    if(upstream>3&&upNear>d+.8){open++;openExposure+=storm[k];openWash+=storm[k+1];}
    if(upstream<.07&&upNear<d-.4){sheltered++;shelteredExposure+=storm[k];shelteredWash+=storm[k+1];}
   }
   return {seed,open,sheltered,openExposure:openExposure/open,shelteredExposure:shelteredExposure/sheltered,
    openWash:openWash/open,shelteredWash:shelteredWash/sheltered,near,storm:nearStorm/near,calm:nearCalm/near,changing:changing/near,far,farWash,gl:renderer.getContext().getError(),unchanged:before===JSON.stringify(a.sim.state)};
  },seed);
  console.log(result);
  assert.ok(result.open>40&&result.sheltered>40&&result.near>100&&result.far>100,JSON.stringify(result));
  assert.ok(result.openExposure>result.shelteredExposure+65&&result.openWash>result.shelteredWash*1.7,JSON.stringify(result));
  assert.ok(result.storm>result.calm*1.4&&result.changing>.08,JSON.stringify(result));
  assert.equal(result.farWash,0);assert.equal(result.gl,0);assert.ok(result.unchanged);
 }
 assert.deepEqual(errors,[]);console.log('PASS actual surf shader exposure, waves, time, and far-water bounds');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
