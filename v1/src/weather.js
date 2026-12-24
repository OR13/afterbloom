// The salvage bot's weather station. All space-dependent effects use metres (4 m / tile).
// Film grain, optics and water on the lens are applied AFTER the lit 3-D world is drawn.
const noise = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.0973,.1099)); q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float vnoise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float clouds(vec2 p) {
  mat2 m=mat2(1.51,1.21,-1.21,1.51);
  return .55*vnoise(p)+.28*vnoise(m*p+7.)+.13*vnoise(m*m*p+19.)+.04*vnoise(m*m*m*p+11.);
}
`;
const wavelengths = `
float swell(vec2 p, float t) {
  float a=dot(p,vec2(.22,.13)), b=dot(p,vec2(-.12,.33));
  return sin(a-t*1.17+.55*sin(b*.39+t*.14))*.30 +
         sin(b-t*1.48+.43*sin(a*.42))*.18 + sin(dot(p,vec2(.49,-.37))-t*1.93)*.095;
}
`;

// A filtered distance field to the union of generated land TILE FOOTPRINTS, not the
// island centre. This keeps wash attached to inlets and to land the robots add later.
function distanceField(THREE, land, world) {
  const places = land.map(c=>[c.x*4,c.y*4]);
  const minX=Math.min(0,...places.map(p=>p[0]))-12, minZ=Math.min(0,...places.map(p=>p[1]))-12;
  const spanX=Math.max(0,...places.map(p=>p[0]))+12-minX, spanZ=Math.max(0,...places.map(p=>p[1]))+12-minZ;
  const w=Math.min(192,Math.max(2,Math.ceil(spanX))), h=Math.min(192,Math.max(2,Math.ceil(spanZ)));
  const bytes=new Uint8Array(w*h);
  bytes.fill(255);
  // Only rasterise the 8 metres around each occupied tile.
  for(const [cx,cz] of places) {
    const a=Math.max(0,Math.floor((cx-10-minX)*w/spanX)), b=Math.min(w-1,Math.ceil((cx+10-minX)*w/spanX));
    const c=Math.max(0,Math.floor((cz-10-minZ)*h/spanZ)), d=Math.min(h-1,Math.ceil((cz+10-minZ)*h/spanZ));
    for(let j=c;j<=d;j++) for(let i=a;i<=b;i++){
      const dx=Math.max(0,Math.abs(minX+(i+.5)*spanX/w-cx)-2);
      const dz=Math.max(0,Math.abs(minZ+(j+.5)*spanZ/h-cz)-2);
      const k=j*w+i, q=Math.min(255,Math.round(Math.sqrt(dx*dx+dz*dz)*255/8)); if(q<bytes[k])bytes[k]=q;
    }
  }
  // Matching terrain-height field for the optical volume: sea level outside,
  // exact support height inside each land footprint. Bilinear low-pass is
  // intentional here, so the moving bank flows over slopes without sharp walls.
  const occupied=new Set(land.map(c=>c.x+':'+c.y)),heights=new Uint8Array(w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const X=minX+(i+.5)*spanX/w,Z=minZ+(j+.5)*spanZ/h,inLand=occupied.has(Math.round(X/4)+':'+Math.round(Z/4));
    const y=inLand?(world?.surfaceHeight?.(X,Z)??0):-1.5;
    heights[j*w+i]=Math.max(0,Math.min(255,Math.round((y+2)*255/6)));
  }
  const heightTex=new THREE.DataTexture(heights,w,h,THREE.RedFormat);
  heightTex.magFilter=heightTex.minFilter=THREE.LinearFilter;heightTex.unpackAlignment=1;heightTex.needsUpdate=true;
  const tex=new THREE.DataTexture(bytes,w,h,THREE.RedFormat);
  tex.magFilter=tex.minFilter=THREE.LinearFilter; tex.unpackAlignment=1; tex.needsUpdate=true;
  return {tex,heightTex, box:new THREE.Vector4(minX,minZ,spanX,spanZ)};
}

export function createAtmosphere({THREE:T,scene,renderer,camera,sim,world}) {
  const reduced=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse=typeof matchMedia==='function' && matchMedia('(pointer: coarse)').matches;
  const group=new T.Group(); group.name='Salt air / low cloud / rain'; scene.add(group);
  const oldFog=scene.fog, oldBackground=scene.background;
  const fog=new T.FogExp2(0x70533f,.014); scene.fog=fog; scene.background=fog.color;
  const night=new T.Color(0x23323a), day=new T.Color(0x967d65);
  const u={t:{value:0},day:{value:.5},storm:{value:.1},wet:{value:0},flash:{value:0},haze:{value:fog.color},density:{value:.014},seed:{value:0},gust:{value:0},windTravel:{value:new T.Vector3()},windOffset:{value:new T.Vector2()}};
  const skyMat=new T.ShaderMaterial({uniforms:u,depthWrite:false,depthTest:false,side:T.BackSide,
    vertexShader:`varying vec3 ray; void main(){ray=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww;}`,
    fragmentShader:`varying vec3 ray; uniform float t,day,storm,flash,seed;uniform vec3 haze;
      ${noise}
      void main(){vec3 d=normalize(ray); float h=max(.0,d.y);
        // Two differently moving decks of scud; horizon opacity hides the projection seam.
        vec2 q=d.xz/(h+.13)*1.45+vec2(seed,seed*.34);
        q+=vec2(clouds(q*.81+5.6),clouds(q*.67-9.7))*.9;
        float deck=clouds(q+vec2(.008*t,-.003*t));
        float scud=clouds(q*1.41+vec2(-.012*t,4.1+.005*t));
        float c=smoothstep(.34,.69,deck*.78+scud*.22+storm*.065);
        vec3 high=mix(vec3(.007,.014,.022),vec3(.05,.072,.083),day);
        vec3 col=mix(haze,high,smoothstep(-.02,.67,h));
        float sun=clamp(dot(d,normalize(vec3(-.65,.19,-.74))),0.,1.);
        col+=day*(1.-storm*.85)*vec3(.62,.27,.079)*(pow(sun,17.)*.37+pow(sun,175.)*.28)*(1.-c*.85);
        // Ash banks: red low-angle light underneath; cold blue-black on the high shelf.
        vec3 wall=mix(vec3(.005,.010,.018),vec3(.023,.036,.044),day);
        float wallOpacity=smoothstep(.005,.20,h)*(.55+.39*storm);
        col=mix(col,wall+col*.19,c*wallOpacity);
        // The arriving cold front outlines ragged edges of the low cloud bank.
        float rim=max(0.,deck-clouds(q+vec2(-.21,.18)))+.3*scud;
        col+=rim*day*.052*vec3(1.,.72,.44)*(1.-storm*.50)*smoothstep(.008,.12,h);
        col+=flash*vec3(.20,.24,.31)*pow(max(dot(d,normalize(vec3(.6,.15,-.8))),0.),6.)*(.5+c);
        gl_FragColor=vec4(col,1.);}`
  });
  const sky=new T.Mesh(new T.SphereGeometry(1,24,12),skyMat); sky.frustumCulled=false;sky.renderOrder=-100; group.add(sky);
  let coast=distanceField(T,sim.state?.land??[],world), oldLand=sim.state?.land, oldN=oldLand?.length??0;
  const waterU={...u,shore:{value:coast.tex},tileBox:{value:coast.box},lamps:{value:Array.from({length:4},()=>new T.Vector4())},lampTint:{value:Array.from({length:4},()=>new T.Color(0,0,0))}};
  const seaMat=new T.ShaderMaterial({uniforms:waterU,
    vertexShader:`varying vec3 wp; uniform float t,storm; ${wavelengths}
      void main(){wp=(modelMatrix*vec4(position,1.)).xyz;
      wp.y+=swell(wp.xz,t)*(.66+storm*1.32);
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec3 wp; uniform float t,day,storm,density,flash,seed,wet,gust; uniform vec3 haze;
      uniform sampler2D shore; uniform vec4 tileBox,lamps[4]; uniform vec3 lampTint[4];
      ${noise} ${wavelengths}
      void main(){
        vec2 p=wp.xz; vec3 e=cameraPosition-wp;float dist=length(e);vec3 v=normalize(e);
        float a=.66+storm*1.32; float s=swell(p,t);
        vec2 grad=vec2(swell(p+vec2(.12,0),t)-s,swell(p+vec2(0,.12),t)-s)*a/.12;
        float fine=1.-smoothstep(10.,64.,dist);
        vec2 q=p*vec2(1.05,.58)+vec2(-.65*t,.20*t);
        float ripple=vnoise(q);
        vec2 wind=normalize(vec2(.82,.57));
        float across=dot(p,vec2(-wind.y,wind.x));
        float along=dot(p,wind);
        float fracture=vnoise(vec2(across*.7,along*.19)-vec2(.18*t,0.));
        float chop=along*2.36-t*3.65+fracture*3.8;
        grad+=fine*(.055+.12*storm)*wind*cos(chop)*(fracture*.75+.25);
        grad+=fine*vec2(vnoise(q+vec2(.19,0))-ripple,vnoise(q+vec2(0,.19))-ripple)*.94;
        vec2 micro=p*vec2(3.7,5.8)+vec2(-t*.58,t*.37)+vec2(ripple);
        float m=vnoise(micro);
        grad+=fine*vec2(vnoise(micro+vec2(.28,0))-m,vnoise(micro+vec2(0,.28))-m)*.32;
        grad+=fine*.024*vec2(sin(dot(p,vec2(4.9,1.3))-t*3.1),cos(dot(p,vec2(-1.3,4.3))-t*2.7));
        // Raindrop rings travel away from fixed surface impacts before dissolving.
        // Their normals, not painted dots, catch the cold sky and nearby lamps.
        vec2 rc=p*2.17, ri=floor(rc), rf=fract(rc)-.5;
        rf-=vec2(hash(ri+9.2)-.5,hash(ri-13.6)-.5)*.53;
        float rp=fract(t*(.74+.4*hash(ri+3.3))+hash(ri));
        float rr=length(rf), wave=(rr-rp*.35)*30.;
        float rainRipple=sin(wave)*exp(-wave*wave*.09)*(1.-rp)*smoothstep(.04,.13,rp);
        grad+=rf/(rr+.03)*rainRipple*.12*wet*(1.-smoothstep(5.,17.,dist));
        vec3 n=normalize(vec3(-grad.x,1.,-grad.y)), r=reflect(-v,n);
        float grazing=pow(1.-clamp(dot(v,n),0.,1.),2.8);
        vec3 dark=mix(vec3(.004,.014,.018),vec3(.012,.035,.039),day);
        // Even in the amber haze the water and storm clouds have a cold graphite undertone.
        float reflection=clouds(r.xz/(max(.0,r.y)+.17)*1.55+vec2(.008*t,seed*.34));
        vec3 cold=mix(dark,vec3(.047,.065,.070),day);
        vec3 reflected=mix(haze*.48,cold,smoothstep(.31,.72,reflection)*(.55+.43*storm));
        vec3 col=mix(dark,reflected,.20+.8*grazing);
        float sheen=max(dot(r,normalize(vec3(-.65,.19,-.74))),0.);
        col+=day*(1.-.74*storm)*vec3(.53,.24,.084)*(.13*pow(sheen,18.)+.48*pow(sheen,115.));
        for(int i=0;i<4;i++){
          vec3 L=lamps[i].xyz-wp; float ll=max(1.,length(L));
          float sr=max(dot(n,normalize(v+L/ll)),0.);
          col+=lampTint[i]*lamps[i].w*pow(sr,40.)/(1.+ll*ll*.13);
        }
        float shoreDist=texture2D(shore,(p-tileBox.xy)/tileBox.zw).r*8.;
        float spume=vnoise(p*.55+vec2(-.18*t,.09*t));
        float reach=.59+.42*sin(t*1.15-p.x*.21+p.y*.19)+.51*spume;
        float splinter=vnoise(p*3.2+vec2(t*.24,-.12*t));
        float lace=1.-smoothstep(.035,.17,abs(vnoise(p*4.4+vec2(spume*1.7,t*.24))-.51));
        float fringe=1.-smoothstep(.035,.37,abs(shoreDist-reach+splinter*.24));
        float wash=(fringe*.70+.27*(1.-smoothstep(.0,1.6,shoreDist)))*smoothstep(.24,.70,spume);
        wash*=.34+.66*lace;
        float ridge=s+splinter*.065;
        float crestShape=smoothstep(.78,.95,sin(chop))*(1.-smoothstep(.4,.73,fracture));
        float breaker=smoothstep(.13,.51,ridge+.2*fracture)*crestShape;
        float crest=(smoothstep(.38,.47,ridge)*(1.-smoothstep(.46,.58,ridge))*smoothstep(.42,.70,spume)+breaker*.94)*(.12+.70*storm)*(.4+.60*lace);
        wash=max(wash,(1.-smoothstep(.15,1.5,shoreDist))*smoothstep(.22,.65,spume+.14*splinter)*lace*(.2+.45*storm));
        vec3 foam=mix(vec3(.13,.20,.21),vec3(.48,.56,.53),day);
        col=mix(col,foam,clamp(wash+crest,.0,.94));col+=flash*vec3(.03,.042,.055)*grazing;
        float fogFactor=1.-exp(-density*density*dist*dist);
        gl_FragColor=vec4(mix(col,haze,fogFactor),1.);}`
  });
  const plane=new T.PlaneGeometry(288,288,112,112); plane.rotateX(-Math.PI/2);
  const water=new T.Mesh(plane,seaMat);water.name='Wind sea / intertidal wash';water.position.y=-1.5;group.add(water);

  // True 3-D precip: streaks follow independent falling trajectories in a wrapped box;
  // depth testing naturally hides the rain behind roofs, walls and the bot.
  const nDrops=reduced?110:coarse?1150:1650, rainGeo=new T.BufferGeometry();
  const coords=new Float32Array(nDrops*6), tails=new Float32Array(nDrops*2);
  let rng=0x13abcd;const rand=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<nDrops;i++){let X=rand(),Y=rand(),Z=rand(); coords.set([X,Y,Z,X,Y,Z],6*i);tails[2*i+1]=1;}
  rainGeo.setAttribute('position',new T.BufferAttribute(coords,3));rainGeo.setAttribute('tail',new T.BufferAttribute(tails,1));
  const rainMat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`attribute float tail;varying float alpha;uniform float storm,gust;uniform vec3 windTravel;
      void main(){vec3 travel=windTravel;
      vec3 box=vec3(34.,17.,34.);vec3 p=mod(position*box+travel-cameraPosition,box)-box*.5+cameraPosition;
      p+=tail*vec3(-.067-.28*storm-.10*gust,.30+.22*storm,-.023-.10*storm-.035*gust);
      float r=length(p.xz-cameraPosition.xz);
      alpha=smoothstep(.45,2.,r)*(1.-smoothstep(10.,17.,r))*smoothstep(-1.55,-.3,p.y)*(.28+.72*tail);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform float wet,day,storm;varying float alpha;
      void main(){gl_FragColor=vec4(mix(vec3(.25,.33,.34),vec3(.49,.45,.36),day),wet*alpha*(.19+.16*storm));}`});
  const rain=new T.LineSegments(rainGeo,rainMat);rain.frustumCulled=false;rain.renderOrder=5;group.add(rain);

  // Small drifting spindrift above actual exposed edges; opaque coast geometry can
  // occlude it. No billboard wall of white fog over the navigable terrain.
  function makeSpray(land){
    const map=new Set(land.map(c=>c.x+':'+c.y)), a=[], v=[];
    const edges=[[1,0],[-1,0],[0,1],[0,-1]];
    const edgeList=land.flatMap(c=>edges.filter(([x,y])=>!map.has((c.x+x)+':'+(c.y+y))).map(([x,z])=>[c.x*4+x*2.65,c.y*4+z*2.65,x,z]));
    const n=Math.max(1,Math.min(reduced?3:23,Math.floor(1700/Math.max(1,edgeList.length))));
    for(const [x,z,nx,nz] of edgeList) for(let i=0;i<n;i++){
      const cross=(rand()-.5)*4;
      a.push(x+nz*cross+nx*rand()*.65,-1.2,z-nx*cross+nz*rand()*.65);
      v.push(rand(),rand(),rand());
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setAttribute('rnd',new T.Float32BufferAttribute(v,3));return g;
  }
  const sprayU={...u,screenH:{value:500}};
  const sprayMat=new T.ShaderMaterial({uniforms:sprayU,transparent:true,depthWrite:false,
    vertexShader:`attribute vec3 rnd;uniform float t,storm,screenH;varying float a;
      void main(){float time=fract(t*(.44+.31*rnd.z)+rnd.x);
      float charge=sin(dot(position.xz,vec2(.24,.13))-t*1.17);
      vec3 p=position+vec3(time*1.1*(1.+storm),sin(time*3.141592)*(rnd.y+.4)*storm,time*.62);
      vec4 pos=viewMatrix*vec4(p,1.);
      a=smoothstep(.0,.2,time)*(1.-smoothstep(.39,1.,time))*smoothstep(.38,.87,storm)*smoothstep(-.2,.74,charge)*
        (1.-smoothstep(14.,36.,-pos.z));
      gl_PointSize=clamp(screenH*((.013+rnd.z*.045)*(1.+time))/(max(1.,-pos.z)),1.,16.);
      gl_Position=projectionMatrix*pos;}`,
    fragmentShader:`varying float a;uniform float day;
      void main(){vec2 p=gl_PointCoord-.5;p.x*=.64;float k=exp(-dot(p,p)*22.)*(1.-smoothstep(.3,.51,length(gl_PointCoord-.5)));
      gl_FragColor=vec4(mix(vec3(.14,.19,.21),vec3(.6,.67,.64),day),k*a*.59);}`});
  const spray=new T.Points(makeSpray(sim.state?.land??[]),sprayMat);spray.frustumCulled=false;spray.renderOrder=4;group.add(spray);

  // Rain striking open terrain, anchored to the colony's actual sampled surface.
  // Each world location has a deterministic phase and fades in/out. Sparse GPU
  // micro-splashes are depth tested, so buildings occlude their surroundings.
  function makeImpacts(land){
    const a=[],k=[];const seed=(sim.state?.art?.seed??sim.state?.seed??0)>>>0;
    const count=Math.max(1,Math.min(reduced?4:coarse?10:16,Math.floor((coarse?850:1400)/Math.max(1,land.length))));
    for(const c of land){
      if(c.t>=0&&!c.site)continue;
      let n=(Math.imul(c.x+371,1597334677)^Math.imul(c.y+192,3812015801)^seed)>>>0;
      const r=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
      for(let i=0;i<count&&a.length<(coarse?850:1400)*3;i++){
        const x=(c.x+(r()-.5)*.94)*4,z=(c.y+(r()-.5)*.94)*4;
        const y=world?.surfaceHeight?.(x,z)??0;
        a.push(x,y+.021,z);k.push(r(),r(),r());
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setAttribute('sampleId',new T.Float32BufferAttribute(k,3));return g;
  }
  const impactU={...u,screenH:{value:500}};
  const impactMat=new T.ShaderMaterial({uniforms:impactU,transparent:true,depthWrite:false,
    vertexShader:`attribute vec3 sampleId;uniform float t,wet,storm,screenH;varying float a;varying float pulse;
      void main(){float f=fract(t*(.63+1.17*sampleId.z)+sampleId.x);
      pulse=clamp(f/.30,0.,1.);vec3 p=position;
      // The splash reaches its apex and collapses in a fraction of a second.
      p.y+=sin(pulse*3.141593)*(.065+.095*storm)*sampleId.y;
      vec4 pos=viewMatrix*vec4(p,1.);
      a=smoothstep(.0,.08,pulse)*(1.-smoothstep(.28,.99,pulse))*wet*(1.-smoothstep(6.,14.,-pos.z));
      gl_PointSize=clamp(screenH*(.010+.037*pulse)/(max(.7,-pos.z)),1.,12.);
      gl_Position=projectionMatrix*pos;}`,
    fragmentShader:`varying float a,pulse;uniform float day;
      void main(){vec2 p=gl_PointCoord-.5;float r=length(p*vec2(1.,1.73));float ring=exp(-pow((r-.30)*13.,2.));
        float shards=(.35+.65*pow(abs(sin(atan(p.y,p.x)*4.+pulse)),6.));gl_FragColor=vec4(mix(vec3(.23,.36,.40),vec3(.55,.62,.59),day),a*ring*shards*.53);}`});
  const impacts=new T.Points(makeImpacts(sim.state?.land??[]),impactMat);impacts.name='Ground rain / terrain contact';impacts.frustumCulled=false;impacts.renderOrder=6;group.add(impacts);

  const rt=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,stencilBuffer:false});
  // Three.js DepthTexture stores the visible surface distance in a depth attachment:
  // https://threejs.org/docs/pages/DepthTexture.html and
  // https://threejs.org/examples/webgl_depth_texture.html (Three.js, MIT;
  // the local Three.js distribution includes its license). The atmospheric
  // ray integration below is original code, not a borrowed example shader.
  rt.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
  rt.depthTexture.format=T.DepthFormat;rt.depthTexture.minFilter=T.NearestFilter;rt.depthTexture.magFilter=T.NearestFilter;
  // Half float preserves welding arcs / hot practical bulbs for a local sensor bloom.
  if(renderer.extensions.has('EXT_color_buffer_float'))rt.texture.type=T.HalfFloatType;
  const post=new T.Scene(), ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const sensorU={...u,groundTex:{value:coast.heightTex},groundBox:{value:coast.box},frame:{value:rt.texture},sceneDepth:{value:rt.depthTexture},inverseProjection:{value:new T.Matrix4()},viewToWorld:{value:new T.Matrix4()},torchFrom:{value:new T.Vector3()},torchAim:{value:new T.Vector3()},torchPower:{value:0},lampPos:waterU.lamps,lampTint:waterU.lampTint,px:{value:new T.Vector2(1,1)},motion:{value:reduced?0:1},aspect:{value:1}};
  const postMat=new T.ShaderMaterial({uniforms:sensorU,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 U;void main(){U=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 U;uniform sampler2D frame,sceneDepth,groundTex;uniform vec2 px,windOffset;uniform vec4 groundBox;
      uniform mat4 inverseProjection,viewToWorld;
      uniform vec3 haze,torchFrom,torchAim;uniform vec4 lampPos[4];uniform vec3 lampTint[4];
      uniform float t,wet,motion,aspect,storm,day,gust,torchPower; ${noise}
      // Sample a height-weighted, world-space aerosol field along the actual
      // camera ray from near plane to opaque geometry. Coherent strata move
      // with the gust across the island, not with the view or screen.
      vec4 volume(vec2 uv){
        float depth=texture2D(sceneDepth,uv).r;
        vec4 q=inverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
        vec3 P=q.xyz/q.w;float dist=length(P);
        vec3 origin=viewToWorld[3].xyz,dir=normalize(mat3(viewToWorld)*P);
        float range=min(52.,dist);float tau=0.;vec3 radiance=vec3(0.);
        const int steps=${coarse?5:7};
        float stepLen=range/float(steps);
        for(int i=0;i<steps;i++){
          float along=(float(i)+.5)*stepLen;vec3 w=origin+dir*along;
          // Tilt and ragged silhouettes emerge from two independently
          // advected banks; the lower one flows through alleys and over water.
          vec2 xz=w.xz-windOffset;
          float large=vnoise(xz*vec2(.078,.116)+vec2(.04*w.y,-.12*w.y));
          float scud=vnoise(xz*vec2(.194,.23)+vec2(-.14*w.y,.11*w.y));
          vec2 gu=(w.xz-groundBox.xy)/groundBox.zw;
          float terrain=any(lessThan(gu,vec2(0.)))||any(greaterThan(gu,vec2(1.)))?-1.5:texture2D(groundTex,gu).r*6.-2.;
          float layerY=terrain+.28+large*1.18+storm*.34;
          float bank=exp(-pow((w.y-layerY)/(.62+.62*storm),2.));
          float upper=exp(-pow((w.y-terrain-2.9-large*.9)/1.25,2.));
          float ragged=smoothstep(.36,.72,large*.70+scud*.30+storm*.08);
          float fade=smoothstep(.9,5.6,along);
          float amount=(.032+.10*storm)*ragged*(bank+upper*.30)*fade*stepLen;
          float alpha=1.-exp(-amount);
          vec3 cool=mix(vec3(.008,.014,.021),vec3(.065,.071,.068),day);
          vec3 shade=mix(haze*(.81+.12*scud),cool,.23+.42*storm);
          // Inspection light scatters from droplets as a small, volumetric cone.
          vec3 delta=w-torchFrom;float len=length(delta);
          float cone=smoothstep(.66,.88,dot(delta/(len+.01),torchAim));
          shade+=vec3(.19,.30,.33)*cone*torchPower*exp(-len*.25)*smoothstep(.8,2.0,len);
          // Two nearest practical lamps warm the suspended water without
          // glowing through the opaque surfaces (the ray ends on the depth buffer).
          for(int l=0;l<2;l++){
            vec3 lv=lampPos[l].xyz-w;float ld=dot(lv,lv);
            shade+=lampTint[l]*lampPos[l].w*.11/(1.+ld*.46);
          }
          radiance+=exp(-tau)*alpha*shade;tau+=amount;
        }
        return vec4(radiance,1.-exp(-tau));
      }
      void main(){vec2 edge=U-.5;float r=dot(edge,edge);
        vec2 uv=.5+edge*(.996+.008*r);
        // A handful of droplets cling to the cover glass, collect, then creep down.
        vec2 pane=vec2(U.x*aspect,U.y), cell=floor(pane*7.);
        float rnd=hash(cell+7.1);vec2 f=fract(pane*7.)-.5;
        f.x+=(hash(cell+3.4)-.5)*.69;
        float beat=fract(t*.052+rnd);
        f.y+=(hash(cell+9.2)-.5)*.65+.32*smoothstep(.68,1.,beat);
        vec2 form=f*vec2(1.3,.87);float d=length(form)*(.68+1.4*hash(cell+21.));
        float select=smoothstep(.74,.98,rnd)*wet*motion;
        float bead=(1.-smoothstep(.024,.078,d))*select;
        float rivulet=(1.-smoothstep(.016,.035,abs(f.x+.03*sin(f.y*24.))))*smoothstep(-.035,.09,f.y)*(1.-smoothstep(.12,.31,f.y))*select*storm*smoothstep(.44,.80,beat);
        uv+=form*.079*bead+vec2(.006*sin(f.y*22.),-.014)*rivulet;
        vec2 ca=edge*r*.0017; vec3 c=texture2D(frame,uv).rgb;
        c.r=texture2D(frame,uv+ca).r;c.b=texture2D(frame,uv-ca).b;
        vec2 stepPx=px*2.;
        vec3 b=(texture2D(frame,uv+vec2(stepPx.x,0)).rgb+texture2D(frame,uv-vec2(stepPx.x,0)).rgb+
          texture2D(frame,uv+vec2(0,stepPx.y)).rgb+texture2D(frame,uv-vec2(0,stepPx.y)).rgb)*.25;
        c+=max(vec3(0.),b-.46)*.12;
        vec4 mist=volume(uv);c=c*(1.-mist.a)+mist.rgb;
        float lensRim=(1.-smoothstep(.009,.030,abs(d-.05)))*select;
        c*=1.-.21*bead-.17*rivulet;
        c+=lensRim*.042*smoothstep(-.01,.048,f.y)+bead*.052*smoothstep(-.01,.048,f.y);
        c*=1.-.67*r*r;
        // Use display-space grain: black stays black without crushing the bot's midtones.
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float g=hash(floor(gl_FragCoord.xy)+mod(floor(t*12.)*motion,191.))-.5;
        gl_FragColor.rgb=clamp(gl_FragColor.rgb+(g*.014-.002*(1.+cos(gl_FragCoord.y*3.14159)))*(.42+gl_FragColor.g),0.,1.);}`
  });
  const pane=new T.Mesh(new T.PlaneGeometry(2,2),postMat);post.add(pane);
  let clock=0,lastLight=-5,lamps=[],torch=null,nextShore=0,oldTopology='',rainAmt=0,stormAmt=.12,oldState=null,worldStamp=null;
  const loc=new T.Vector3(), aim=new T.Vector3(), clamp=x=>Math.max(0,Math.min(1,x));
  function update(dt,time) {
    const S=sim.state??{}, w=S.weather??{};
    clock += Math.min(.12,Math.max(0,Number(dt)||0))*(reduced?.37:1);
    u.t.value=clock;
    const age=Number.isFinite(S.age)?S.age:(time||0), sun=.5+.5*Math.sin(age/240*Math.PI*2), q=clamp((sun-.13)/.74);
    const light=q*q*(3-2*q), requested=clamp(w.severity??.1), target=w.phase==='storm'?.92:w.phase==='rain'?.58:0;
    const dtime=Math.max(0,Math.min(.12,dt||0));
    if(S!==oldState){oldState=S;stormAmt=requested;rainAmt=target;}
    stormAmt+=(requested-stormAmt)*(1-Math.exp(-2.4*dtime));
    const severity=stormAmt;
    rainAmt+=(target-rainAmt)*(1-Math.exp(-3*dtime));
    const gust=(.52+.29*Math.sin(clock*.52+1.4*Math.sin(clock*.16))+.17*Math.sin(clock*1.17))*severity;
    u.gust.value=gust;
    const drift=u.windTravel.value,travelTime=dtime*(reduced?.37:1);
    drift.x=(drift.x+(1.6+severity*6.5+gust*3.8)*travelTime)%34;
    drift.y=(drift.y-(11+severity*3)*travelTime)%17;
    drift.z=(drift.z+(1.2+severity*2+gust)*travelTime)%34;
    u.windOffset.value.x+=(.24+severity*.52+gust*.78)*travelTime;u.windOffset.value.y+=(.09+.11*severity+gust*.13)*travelTime;
    u.day.value=light;u.storm.value=severity;u.wet.value=rainAmt;const visualSeed=S.art?.seed??S.seed??0;u.seed.value=(visualSeed%997)*.048;
    // A remote storm briefly reveals anvil clouds; no full-screen strobe.
    const strike=(clock+visualSeed%13)%48;
    u.flash.value=!reduced && w.phase==='storm'?Math.exp(-Math.pow((strike-17)/.19,2))*.55:0;
    spray.visible=severity>.42;rain.visible=rainAmt>.015;impacts.visible=rainAmt>.08;rainGeo.setDrawRange(0,2*Math.floor(nDrops*Math.min(1,.28+.72*severity)));
    fog.color.copy(night).lerp(day,light).multiplyScalar(1-severity*.36);
    fog.density=(.019+severity*.021)*(1+.12*(1-light));u.density.value=fog.density;
    const land=S.land??[],terrainMesh=world?.root?.children.find(o=>o.name.startsWith('Yard /'));
    if(clock>=nextShore || oldLand!==land || oldN!==land.length || worldStamp!==terrainMesh){
      nextShore=clock+2;const signature=land.map(c=>c.x+':'+c.y+':'+c.t+':'+(+!!c.site)).join(';');
      if(signature!==oldTopology||oldLand!==land||worldStamp!==terrainMesh){oldTopology=signature;coast.tex.dispose();coast.heightTex.dispose();coast=distanceField(T,land,world);waterU.shore.value=coast.tex;waterU.tileBox.value=coast.box;sensorU.groundTex.value=coast.heightTex;sensorU.groundBox.value=coast.box;spray.geometry.dispose();spray.geometry=makeSpray(land);impacts.geometry.dispose();impacts.geometry=makeImpacts(land);}
      oldN=land.length;oldLand=land;worldStamp=terrainMesh;
    }
    if(clock<lastLight||clock-lastLight>.7){lastLight=clock;lamps=[];scene.traverse(o=>{if(o.isPointLight&&o.visible&&o.intensity>.02)lamps.push(o);if(o.isSpotLight&&o.visible)torch=o;});
      lamps.sort((a,b)=>a.getWorldPosition(new T.Vector3()).distanceToSquared(camera.position)-b.getWorldPosition(new T.Vector3()).distanceToSquared(camera.position));}
    for(let i=0;i<4;i++){const L=lamps[i], vec=waterU.lamps.value[i];if(!L){vec.w=0;continue;}
      L.getWorldPosition(loc);vec.set(loc.x,loc.y,loc.z,L.visible?Math.min(14,L.intensity)*.17:0);waterU.lampTint.value[i].copy(L.color);}
    if(torch?.visible){torch.getWorldPosition(loc);torch.target.getWorldPosition(aim);sensorU.torchFrom.value.copy(loc);sensorU.torchAim.value.copy(aim.sub(loc).normalize());sensorU.torchPower.value=Math.min(1,torch.intensity/30);}
    else sensorU.torchPower.value=0;
  }
  function resize(width,height) {
    const dpr=renderer.getPixelRatio(), scale=Math.min(dpr,1.35,1200/Math.max(1,width),900/Math.max(1,height));
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    rt.setSize(w,h);sprayU.screenH.value=h;impactU.screenH.value=h;sensorU.px.value.set(1/w,1/h);sensorU.aspect.value=width/Math.max(1,height);
  }
  return {update,resize,get diagnostics(){return {storm:stormAmt,rain:rainAmt,fogDensity:fog.density,depth:!!rt.depthTexture?.isDepthTexture,impacts:impacts.geometry.attributes.position.count,seed:u.seed.value,hasHeightField:!!coast.heightTex};},render(){
    renderer.setRenderTarget(rt);renderer.render(scene,camera);sensorU.inverseProjection.value.copy(camera.projectionMatrixInverse);sensorU.viewToWorld.value.copy(camera.matrixWorld);renderer.setRenderTarget(null);renderer.render(post,ortho);
  },dispose(){scene.remove(group);if(scene.fog===fog)scene.fog=oldFog;if(scene.background===fog.color)scene.background=oldBackground;
    for(const obj of [sky,water,rain,spray,impacts,pane]){obj.geometry.dispose();obj.material.dispose();}coast.tex.dispose();coast.heightTex.dispose();rt.dispose();}};
}
