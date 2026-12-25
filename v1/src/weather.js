import {coastlineSegments} from "./terrain.js?v=performance3";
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
// Shared asymptotic extinction colour for the finite sea and infinite sky.
const marineHorizon = `
vec3 horizonColor(vec3 haze) { return haze*.31+vec3(.005,.007,.009); }
`;
const wavelengths = `
float swell(vec2 p, float t) {
  float a=dot(p,vec2(.22,.13)), b=dot(p,vec2(-.12,.33));
  return sin(a-t*1.17+.55*sin(b*.39+t*.14))*.30 +
         sin(b-t*1.48+.43*sin(a*.42))*.18 + sin(dot(p,vec2(.49,-.37))-t*1.93)*.095;
}
`;

// True saturated Euclidean distance at each texel center. The previous
// raster capped the per-segment bounding rectangle at 5m but encoded 8m;
// a 3m discontinuity appeared as large rectangular offshore light patches.
export function contourDistanceRaster(contour,{minX,minZ,spanX,spanZ,w,h,reach=8}){
  const bytes=new Uint8Array(w*h);bytes.fill(255);
  const px=spanX/w,pz=spanZ/h,reach2=reach*reach;
  for(const {a,b} of contour){
    const [ax,az]=a,[bx,bz]=b,vx=bx-ax,vz=bz-az,len=vx*vx+vz*vz;
    if(len<1e-9)continue;
    const x0=Math.max(0,Math.floor((Math.min(ax,bx)-reach-minX)/px)),x1=Math.min(w-1,Math.ceil((Math.max(ax,bx)+reach-minX)/px));
    const z0=Math.max(0,Math.floor((Math.min(az,bz)-reach-minZ)/pz)),z1=Math.min(h-1,Math.ceil((Math.max(az,bz)+reach-minZ)/pz));
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const x=minX+(i+.5)*px-ax,z=minZ+(j+.5)*pz-az;
      const f=Math.max(0,Math.min(1,(x*vx+z*vz)/len)),dx=x-f*vx,dz=z-f*vz;
      const k=j*w+i,d2=dx*dx+dz*dz,prev=bytes[k]*reach/255;
      if(d2<reach2&&d2<prev*prev)bytes[k]=Math.min(255,Math.round(Math.sqrt(d2)*255/reach));
    }
  }
  for(let j=0;j<h;j++){
    const z=minZ+(j+.5)*pz,cross=[];
    for(const {a,b} of contour)if((a[1]>z)!==(b[1]>z))cross.push(a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]));
    cross.sort((a,b)=>a-b);
    for(let k=0;k+1<cross.length;k+=2){
      const start=Math.max(0,Math.ceil((cross[k]-minX)/px-.5)),end=Math.min(w-1,Math.floor((cross[k+1]-minX)/px-.5));
      for(let i=start;i<=end;i++)bytes[j*w+i]=0;
    }
  }
  return bytes;
}
// Distance and weather volumes follow the real mean-waterline hex
// geometry, never the old square simulation footprint. Extend the domain
// by the full sixteen-metre distance reach plus a margin for drift and rain.
function contourBox(contour){
  const places=contour.flatMap(({a,b})=>[a,b]);
  const minX=Math.min(0,...places.map(p=>p[0]))-18,minZ=Math.min(0,...places.map(p=>p[1]))-18;
  const spanX=Math.max(0,...places.map(p=>p[0]))+18-minX,spanZ=Math.max(0,...places.map(p=>p[1]))+18-minZ;
  return {minX,minZ,spanX,spanZ};
}
function distanceField(THREE, land, world, seed) {
  const contour=coastlineSegments(land,seed);
  const {minX,minZ,spanX,spanZ}=contourBox(contour);
  const w=Math.min(256,Math.max(2,Math.ceil(spanX*2.6))),h=Math.min(256,Math.max(2,Math.ceil(spanZ*2.6)));
  const bytes=contourDistanceRaster(contour,{minX,minZ,spanX,spanZ,w,h,reach:16});

  // Resolve the actual intersection of rock/cliff/pile triangles at
  // the mean water level (rather than outlining square grid cells).
  // The rock mesh includes rocks just outside the occupied footing;
  // deck pilings appear in the metal mesh. Distances to finite segments
  // create local foam around their real shapes without painted rings.
  const washBytes=new Uint8Array(w*h); washBytes.fill(255);
  const fixed=world?.root?.children.find(o=>o.name.startsWith('Yard /'));
  const pixelX=spanX/w,pixelZ=spanZ/h;
  let shoreSegments=0;
  const paintSegment=(ax,az,bx,bz)=>{
    const reach=4.5, vx=bx-ax,vz=bz-az,len=vx*vx+vz*vz;
    if(len<.0000001)return;
    shoreSegments++;
    const l=Math.max(0,Math.floor((Math.min(ax,bx)-reach-minX)/pixelX)),
      r=Math.min(w-1,Math.ceil((Math.max(ax,bx)+reach-minX)/pixelX));
    const b=Math.max(0,Math.floor((Math.min(az,bz)-reach-minZ)/pixelZ)),
      e=Math.min(h-1,Math.ceil((Math.max(az,bz)+reach-minZ)/pixelZ));
    for(let j=b;j<=e;j++)for(let i=l;i<=r;i++){
      const k=j*w+i, x=minX+(i+.5)*pixelX-ax,z=minZ+(j+.5)*pixelZ-az;
      // Cheap exact point/segment projection; quantization stays below
      // two centimetres for the 4.5 metre encoded distance.
      const f=Math.max(0,Math.min(1,(x*vx+z*vz)/len)),ex=x-f*vx,ez=z-f*vz;
      const d2=ex*ex+ez*ez,previous=washBytes[k]*reach/255;
      if(d2<previous*previous){const q=Math.round(Math.sqrt(d2)*255/reach);if(q<washBytes[k])washBytes[k]=q;}
    }
  };
  if(fixed)for(const mesh of fixed.children){
    if(!/ (rock|metal)$/.test(mesh.name))continue;
    const a=mesh.geometry?.attributes.position?.array;if(!a)continue;
    for(let k=0;k+8<a.length;k+=9){
      const y0=a[k+1]+1.5,y1=a[k+4]+1.5,y2=a[k+7]+1.5;
      if(Math.min(y0,y1,y2)>0||Math.max(y0,y1,y2)<=0)continue;
      const p=[];
      for(const [i,j] of [[0,3],[3,6],[6,0]]){
        const y=a[k+i+1]+1.5,yy=a[k+j+1]+1.5;
        if((y>0)===(yy>0))continue;
        const f=y/(y-yy);p.push([a[k+i]+f*(a[k+j]-a[k+i]),a[k+i+2]+f*(a[k+j+2]-a[k+i+2])]);
      }
      if(p.length===2)paintSegment(p[0][0],p[0][1],p[1][0],p[1][1]);
    }
  }
  if(!shoreSegments)for(let i=0;i<bytes.length;i++)washBytes[i]=Math.min(255,Math.round(bytes[i]*16/4.5));
  const texture=arr=>{
    const tex=new THREE.DataTexture(arr,w,h,THREE.RedFormat);
    tex.magFilter=tex.minFilter=THREE.LinearFilter;tex.unpackAlignment=1;tex.needsUpdate=true;return tex;
  };
  const box=new THREE.Vector4(minX,minZ,spanX,spanZ);
  return {tex:texture(washBytes),islandTex:texture(bytes),heightTex:heightField(THREE,land,world,box),shoreSegments,contourSegments:contour.length,box};
}
// Matching terrain-height field for the optical volume: sea level outside,
// actual support height inside each land footprint. Bilinear low-pass is
// intentional here, so the moving bank flows over slopes without sharp walls.
// This smooth volume guide retains one-metre sampling and is refreshed
// independently of the immutable, detailed coastline on visual-only rebuilds.
function heightField(THREE,land,world,box){
  const {x:minX,y:minZ,z:spanX,w:spanZ}=box;
  const hw=Math.min(192,Math.max(2,Math.ceil(spanX))),hh=Math.min(192,Math.max(2,Math.ceil(spanZ)));
  const heights=new Uint8Array(hw*hh);
  for(let j=0;j<hh;j++)for(let i=0;i<hw;i++){
    const X=minX+(i+.5)*spanX/hw,Z=minZ+(j+.5)*spanZ/hh;
    const y=Math.max(-4,world?.coastalSupport?.(X,Z)??-4);
    heights[j*hw+i]=Math.max(0,Math.min(255,Math.round((y+4)*255/14)));
  }
  const heightTex=new THREE.DataTexture(heights,hw,hh,THREE.RedFormat);
  heightTex.magFilter=heightTex.minFilter=THREE.LinearFilter;heightTex.unpackAlignment=1;heightTex.needsUpdate=true;
  return heightTex;
}
const shorelineKey=land=>(land??[]).map(c=>c.x+':'+c.y+':'+c.t+':'+(+!!c.site)+':'+(+Number.isFinite(c.born))).join(';');

// The same raster and impact algorithm is used by both the renderer and
// the geometry worker. Worker data is associated with one installed yard.
export function impactArrays(land,seed,reduced,coarse,surfaceHeight){
    const a=[],k=[];seed=seed>>>0;
    const count=Math.max(1,Math.min(reduced?4:coarse?10:16,Math.floor((coarse?850:1400)/Math.max(1,land.length))));
    for(const c of land){
      if(c.t>=0&&!c.site)continue;
      let n=(Math.imul(c.x+371,1597334677)^Math.imul(c.y+192,3812015801)^seed)>>>0;
      const r=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
      for(let i=0;i<count&&a.length<(coarse?850:1400)*3;i++){
        const x=(c.x+(r()-.5)*.94)*4,z=(c.y+(r()-.5)*.94)*4;
        const y=surfaceHeight?.(x,z)??0;
        a.push(x,y+.021,z);k.push(r(),r(),r());
      }
    }
    return {positions:new Float32Array(a),sampleIds:new Float32Array(k)};
}
function textureData(tex){return {data:tex.image.data,width:tex.image.width,height:tex.image.height};}
function textureFromData(T,entry){const tex=new T.DataTexture(entry.data,entry.width,entry.height,T.RedFormat);tex.magFilter=tex.minFilter=T.LinearFilter;tex.unpackAlignment=1;tex.needsUpdate=true;return tex;}
export function prepareWeatherGuide(T,land,seed,reduced,coarse,world,fullCoast){
  let coast=null,height;
  if(fullCoast){
    const f=distanceField(T,land,world,seed);
    coast={shore:textureData(f.tex),island:textureData(f.islandTex),box:f.box.toArray(),shoreSegments:f.shoreSegments,contourSegments:f.contourSegments};
    height=textureData(f.heightTex);
  }else{
    const {minX,minZ,spanX,spanZ}=contourBox(coastlineSegments(land,seed));
    height=textureData(heightField(T,land,world,new T.Vector4(minX,minZ,spanX,spanZ)));
  }
  return {key:shorelineKey(land),seed,coast,height,impacts:impactArrays(land,seed,reduced,coarse,world?.surfaceHeight)};
}
function impactGeometry(T,data){const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(data.positions,3));g.setAttribute('sampleId',new T.BufferAttribute(data.sampleIds,3));return g;}

export function createAtmosphere({THREE:T,scene,renderer,camera,sim,world}) {
  const reduced=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse=typeof matchMedia==='function' && matchMedia('(pointer: coarse)').matches;
  const group=new T.Group(); group.name='Salt air / low cloud / rain'; scene.add(group);
  const oldFog=scene.fog, oldBackground=scene.background;
  const fog=new T.FogExp2(0x70533f,.014); scene.fog=fog; scene.background=fog.color;
  const night=new T.Color(0x23323a), day=new T.Color(0x967d65);
  const u={t:{value:0},day:{value:.5},overview:{value:0},storm:{value:.1},wet:{value:0},flash:{value:0},haze:{value:fog.color},density:{value:.014},seed:{value:0},gust:{value:0},windTravel:{value:new T.Vector3()},windOffset:{value:new T.Vector2()}};
  const skyMat=new T.ShaderMaterial({uniforms:u,depthWrite:false,depthTest:false,side:T.BackSide,
    vertexShader:`varying vec3 ray; void main(){ray=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww;}`,
    fragmentShader:`varying vec3 ray; uniform float t,day,storm,flash,seed;uniform vec3 haze;
      ${noise} ${marineHorizon}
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
        // The far horizon is charcoal so the darkened water joins it
        // without a hard black wall. The amber cloud deck is preserved.
        // The entire lower hemisphere shares the sea's asymptote. The
        // growing cloud deck above the horizon retains its weather.
        col=mix(horizonColor(haze),col,smoothstep(.005,.155,h));
        gl_FragColor=vec4(col,1.);}`
  });
  const sky=new T.Mesh(new T.SphereGeometry(1,24,12),skyMat); sky.frustumCulled=false;sky.renderOrder=-100; group.add(sky);
  let coast=distanceField(T,sim.state?.land??[],world,sim.state?.art?.seed??sim.state?.seed??0), oldLand=sim.state?.land, oldN=oldLand?.length??0;
  const waterU={...u,shore:{value:coast.tex},island:{value:coast.islandTex},bedHeight:{value:coast.heightTex},tileBox:{value:coast.box},wakes:{value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))},lampDirs:{value:Array.from({length:6},()=>new T.Vector2(0,0))},lamps:{value:Array.from({length:4},()=>new T.Vector4())},lampTint:{value:Array.from({length:4},()=>new T.Color(0,0,0))}};
  const seaMat=new T.ShaderMaterial({uniforms:waterU,
    vertexShader:`varying vec3 wp; uniform float t,storm; ${wavelengths}
      void main(){wp=(modelMatrix*vec4(position,1.)).xyz;
      wp.y+=swell(wp.xz,t)*(.66+storm*1.32);
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec3 wp; uniform float t,day,storm,density,flash,seed,wet,gust,overview; uniform vec3 haze;
      uniform sampler2D shore,island,bedHeight; uniform vec4 tileBox,lamps[4],wakes[6]; uniform vec2 lampDirs[6]; uniform vec3 lampTint[4];
      ${noise} ${wavelengths} ${marineHorizon}
      void main(){
        vec2 p=wp.xz; vec3 e=cameraPosition-wp;float dist=length(e);vec3 v=normalize(e);
        float a=.66+storm*1.32; float s=swell(p,t);
        vec2 grad=vec2(swell(p+vec2(.12,0),t)-s,swell(p+vec2(0,.12),t)-s)*a/.12;
        // Analytic slopes of travelling waves with short, wind-stretched
        // wavelengths. Waves cross imperfectly, not white noise pixels.
        vec2 wind=normalize(vec2(.82,.57)),side=vec2(-wind.y,wind.x);
        float along=dot(p,wind),across=dot(p,side);
        float fine=mix(1.-smoothstep(11.,76.,dist),.79,overview);
        // Crest groups are long across the wind and shorter in the
        // propagation direction. Their slowly bending phase couples the
        // reflected light, steep front and whitecap to the same wave.
        float packet=vnoise(vec2(along*.21,across*.16)-vec2(t*.145,0.));
        float ridgeJitter=(packet-.5)*2.1;
        float chop=along*1.74-t*2.93+.69*sin(across*.63+.18*t)+ridgeJitter;
        float c2=along*3.9+across*.94-t*5.6+.34*sin(along*.49+across*.34);
        float c3=along*6.3-across*1.25-t*7.8+.38*sin(across*.81+.13*t);
        float c4=along*10.8+across*2.1-t*10.3+ridgeJitter;
        float power=(.38+.62*storm)*(.43+.57*packet);
        // Bound harmonics steepen the leeward face; long fronts are still
        // separated by dark, broad troughs rather than isolated bright cells.
        float front=cos(chop)+(.14+.24*storm)*cos(2.*chop-.6);
        grad+=fine*power*((.095+.165*storm)*wind*front
          +.060*(wind+side*.24)*cos(c2)+.027*(wind-side*.20)*cos(c3)
          +.012*(wind+side*.19)*cos(c4));
        // Raindrop rings travel away from fixed surface impacts before dissolving.
        // Their normals, not painted dots, catch the cold sky and nearby lamps.
        vec2 rc=p*2.17, ri=floor(rc), rf=fract(rc)-.5;
        rf-=vec2(hash(ri+9.2)-.5,hash(ri-13.6)-.5)*.53;
        float rp=fract(t*(.74+.4*hash(ri+3.3))+hash(ri));
        float rr=length(rf), wave=(rr-rp*.35)*30.;
        float rainRipple=sin(wave)*exp(-wave*wave*.09)*(1.-rp)*smoothstep(.04,.13,rp);
        grad+=rf/(rr+.03)*rainRipple*.12*wet*(1.-smoothstep(5.,17.,dist));
        vec3 n=normalize(vec3(-grad.x,1.,-grad.y)), r=reflect(-v,n);
        float fresnel=.025+.975*pow(1.-clamp(dot(v,n),0.,1.),4.5);
        // Dark cold water under a diffuse, broken sky reflection.
        // Keep the storm a graphite-green/blue, with only the grazing
        // sky highlights reading as the polluted amber atmosphere.
        vec3 dark=mix(vec3(.003,.010,.014),vec3(.012,.039,.042),day);
        float cloudsInReflection=clouds(r.xz/(max(.0,r.y)+.22)*1.22+vec2(.008*t,seed*.34));
        vec3 skyShade=mix(vec3(.016,.027,.033),vec3(.048,.095,.105),day);
        vec3 skyLight=mix(vec3(.035,.052,.057),vec3(.18,.245,.255),day);
        vec3 reflected=mix(skyShade,skyLight,smoothstep(.20,.84,cloudsInReflection));
        reflected=mix(reflected,haze*.62,(1.-smoothstep(.02,.42,r.y))*(.12+.15*day));
        reflected*=1.-.42*storm;
        vec3 col=mix(dark,reflected,.12+.88*fresnel);
        // A long broken specular shoulder from a broad low-angle sky;
        // the small wave normals produce the reflected wind streaks.
        float sheen=max(dot(r,normalize(vec3(-.65,.19,-.74))),0.);
        col+=day*(1.-.48*storm)*vec3(.14,.19,.19)*(.19*pow(sheen,24.)+.38*pow(sheen,130.));
        col+=vec3(.025,.039,.043)*pow(clamp(r.y,0.,1.),3.)*storm*fresnel;
        float reflectedDeck=max(dot(n,normalize(v+normalize(vec3(-.65,.26,-.74)))),0.);
        col+=mix(vec3(.009,.018,.024),vec3(.12,.105,.086),day)
          *(.24+.76*packet)*(.18*pow(reflectedDeck,16.)+.40*pow(reflectedDeck,58.));
        // Shadowed troughs and wind-facing crests retain coherent
        // surface texture even from the downward overview.
        col*=.62+.38*clamp(.5+.5*front,0.,1.)+.16*packet;
        // From above, rain-roughened moving crests and their shadowed
        // troughs read as broken water rather than a diffuse blue halo.
        float wavePlate=pow(max(0.,sin(chop+.42*sin(c2))),8.);
        col+=vec3(.034,.043,.044)*wavePlate*smoothstep(.32,.73,packet)*(.16+.62*storm)*overview;
        for(int i=0;i<4;i++){
          vec3 L=lamps[i].xyz-wp; float ll=max(1.,length(L));
          float sr=max(dot(n,normalize(v+L/ll)),0.);
          col+=lampTint[i]*lamps[i].w*pow(sr,55.)/(1.+ll*ll*.13);
        }
        vec2 su=(p-tileBox.xy)/tileBox.zw;
        bool inBox=all(greaterThanEqual(su,vec2(0.)))&&all(lessThanEqual(su,vec2(1.)));
        float shoreDist=inBox?texture2D(shore,su).r*4.5:4.5;
        // Actual mean waterline distance and bottom elevation drive shoaling.
        // Dark offshore swells turn to translucent slate/green shallows,
        // then moving broken foam sheets climb each irregular rock and cove.
        float bed=inBox?texture2D(bedHeight,su).r*14.-4.:-4.;
        float depth=max(.0,wp.y-bed),shoal=1.-smoothstep(.18,2.45,depth);
        // Wave packets approach from the windward sea, curve toward
        // the shallows and leave thin, advected streaks of residual foam.
        // Sample the actual land silhouette upstream so the same storm
        // makes rough headlands and quieter lee coves. No painted halo.
        float islandDist=inBox?texture2D(island,su).r*16.:16.;
        float exposure=1.;
        if(inBox && shoreDist<4.49){
          vec2 du=wind/tileBox.zw;
          float upNear=texture2D(island,clamp(su-du*1.8,0.,1.)).r*16.;
          float upFar=texture2D(island,clamp(su-du*4.8,0.,1.)).r*16.;
          float facing=smoothstep(-.8,1.4,upNear-islandDist);
          float openWater=smoothstep(.06,2.1,upFar);
          exposure=.24+.76*(.26*facing+.74*openWater);
        }
        vec2 adv=p-wind*t*(.25+.38*storm);
        float spume=vnoise(vec2(dot(adv,wind)*.68,dot(adv,side)*1.12));
        // Fine stretched filaments: avoid contour-like closed noise cells.
        float fa=dot(adv,wind),fb=dot(adv,side);
        float warp=vnoise(adv*1.7+vec2(27.,19.));
        float splinter=vnoise(vec2(fa*2.8+.7*warp,fb*8.4+2.1*warp+1.5*sin(fa*1.4+fb*.8)));
        float fragments=vnoise(vec2(fa*6.1,fb*3.2)+14.);
        // Ridged, domain-warped foam threads connect intermittent
        // breaking surf into thin irregular lace instead of square flecks.
        float folded=vnoise(vec2(fa*2.4+warp*.91,fb*3.7+1.55*warp+spume));
        float lace=1.-smoothstep(.025,.090,abs(folded-.49));
        float filament=(.66*smoothstep(.51,.79,splinter)+.40*lace)*smoothstep(.30,.72,fragments);
        float shoalPhase=shoreDist*1.20+min(depth,3.)*.52-along*.72+t*(1.86+.42*storm);
        float inletNoise=vnoise(p*.56+vec2(14.,-5.));
        float shoalCrest=pow(max(0.,cos(shoalPhase+inletNoise*3.6+.45*warp)),18.);
        float incoming=pow(max(0.,sin(chop+.18*cos(c2))),13.);
        // Steepening wave fronts are weighted toward surf depths; depth,
        // incident swell and the textured actual rock line vary the runup.
        float breakZone=(1.-smoothstep(1.1,3.5,shoreDist))*(.30+.70*shoal);
        float group=.16+.84*smoothstep(.31,.72,packet*.55+.45*spume);
        float broken=.08+.92*smoothstep(.29,.76,spume+.34*filament);
        float surge=(.42+.58*smoothstep(-.23,.47,s));
        float energy=(.33+.65*storm)*exposure;
        float wash=energy*breakZone*group*(.82*shoalCrest+.33*incoming)*broken;
        // Streaks trail the breaking crest and appear carried
        // with the current; a slender intermittent contact fringe remains
        // even in sheltered water. Nothing traces every rock at once.
        float recede=smoothstep(-.55,.35,cos(shoalPhase-1.18+inletNoise*3.6));
        wash+=energy*.68*filament*recede*breakZone*surge;
        wash+=energy*.27*(1.-smoothstep(.07,.46,shoreDist))*broken*surge;
        float shallows=(1.-smoothstep(.28,4.1,shoreDist))*(.4+.6*shoal);
        vec3 shallowColor=mix(vec3(.009,.023,.022),vec3(.058,.14,.123),day);
        // Bottom detail stays anchored in the seabed, not the moving foam.
        float bottom=clouds(p*.68);
        col=mix(col,shallowColor*(.58+.62*bottom)+col*.28,shallows*.86);
        // Narrow, connected whitecaps only on breaking wave fronts,
        // with the short pieces blown off into windward streaks.
        float crestGate=smoothstep(.53,.77,packet)*smoothstep(.08,.40,s+packet*.15);
        float foamLine=incoming*crestGate;
        float windTear=vnoise(vec2(along*.56-t*.22,across*1.12)+vec2(19.,5.));
        float trailing=pow(max(0.,sin(chop-.30)),21.)*crestGate*filament;
        float crest=(foamLine*(.11+.22*smoothstep(.30,.72,windTear))+trailing*.12)*(.10+.90*storm);
        // Actual floating objects contribute small broken standing wakes;
        // no extra objects or coast-independent white rectangles.
        for(int j=0;j<6;j++){
          vec4 ob=wakes[j];if(ob.w<=0.)continue;
          vec2 dd=p-ob.xy;float d=length(dd);
          float ring=(1.-smoothstep(.02,.15,abs(d-ob.z)));
          float trail=-dot(dd,lampDirs[j]),crossWake=abs(dot(dd,vec2(-lampDirs[j].y,lampDirs[j].x)));
          float wake=(1.-smoothstep(.03,.17,abs(crossWake-(.13+trail*.23))))*smoothstep(.06,.28,trail)*(1.-smoothstep(.50,1.65,trail));
          wash+=ob.w*(ring*.30+wake*.18)*smoothstep(.39,.75,spume+.19*filament);
        }
        vec3 foam=mix(vec3(.10,.135,.139),vec3(.53,.65,.64),day);
        foam*=.78+.22*splinter;
        col=mix(col,foam,clamp(wash+crest,0.,.82));
        col+=flash*vec3(.03,.042,.055)*fresnel;
        // The distant horizon dissolves in the sky but local bank fog is
        // integrated in world space below. Far water stays coherent.
        float fromIsland=islandDist;
        float marineDistance=smoothstep(2.8,8.,fromIsland);
        float fogFactor=1.-exp(-density*density*dist*dist);
        // Low maritime mist darkens and softens distant wave stripes.
        // The first few metres of rock-adjacent water retain their detail;
        // distant water fades into the same sooty horizon as the cloud deck.
        vec3 marineHaze=mix(haze*.24+vec3(.009,.018,.023),vec3(.045,.079,.086),day*.54);
        float offshore=marineDistance*(1.-overview);
        col=mix(col,col*.46+dark*.27,offshore*.76);
        float maritime=offshore*(1.-exp(-max(0.,dist-3.)*.061));
        vec3 outColor=mix(col,mix(haze,marineHaze,.43+.57*offshore),max(fogFactor,maritime*.91));
        // The distant finite mesh must meet the sky even at its corners
        // or when the robot is near the shore. Preserve the nearby water.
        float horizonFade=max(smoothstep(45.,122.,dist),
          smoothstep(88.,143.5,max(abs(p.x),abs(p.y))));
        outColor=mix(outColor,horizonColor(haze),horizonFade*(1.-overview));
        // From the high autonomous overview, fog belongs to the
        // island and local coast. Darken water beyond its true edge
        // rather than blanketing the island with camera-distance haze.
        float fleck=vnoise(p*.35+vec2(seed,seed*.43))-.5;
        float daylightSea=day*(1.-.72*storm);
        float localSea=1.-smoothstep(mix(1.0,4.4,daylightSea),mix(4.5,13.2,daylightSea),fromIsland+fleck*.95);
        // At a high view the water itself stays almost black, with a thin,
        // broken intertidal band reflecting only the dirty low cloud deck.
        // An overhead view needs the small wind-driven waves visible
        // between swells. Grazing specular highlights look like broad neon
        // stripes at this distance, so integrate the short-wave relief
        // separately from the large-swell reflection.
        // Fresnel and wave-face relief resolve coherent travelling
        // wave trains from high above. Fine capillary texture has much
        // lower contrast than the rounded front: no mottled blue carpet.
        float capillary=dot(p,vec2(-5.4,3.2))-t*4.6+2.2*spume;
        float rippleField=.54+.10*sin(c2+2.1*packet)+.055*sin(c3)+.028*sin(c4)+.026*sin(capillary);
        float crossPhase=along*2.22+across*1.29-t*3.74+.75*sin(across*.86-along*.47)+spume*1.6;
        float crossFace=.5+.5*cos(crossPhase);
        float face=smoothstep(-.62,.94,front);
        float trough=smoothstep(-.83,.05,cos(chop+.87));
        float ridge=pow(max(0.,sin(chop+.28*cos(c2))),5.);
        float crossRidge=pow(max(0.,sin(crossPhase+.43*sin(c3))),4.);
        float detail=smoothstep(.25,.72,spume*.55+packet*.45);
        float glints=(ridge*(.10+.70*detail)+crossRidge*(.22+.35*packet))*(.20+.80*smoothstep(.32,.67,rippleField));
        vec3 deepOverview=mix(vec3(.008,.018,.021),vec3(.018,.038,.044),day);
        vec3 shoreOverview=mix(vec3(.014,.029,.027),vec3(.035,.072,.067),day);
        vec3 overhead=mix(deepOverview,shoreOverview,shallows*.86);
        overhead*=(.64+.18*face+.08*trough+.20*crossFace)*(.79+.34*rippleField);
        overhead+=vec3(.027,.044,.043)*glints*(.18+.46*day+.38*storm);
        overhead+=vec3(.017,.026,.027)*smoothstep(.49,.76,rippleField)*(.19+.81*splinter)*(.24+.53*day+.25*storm);
        overhead=mix(overhead,col*.37,.06+.09*storm);
        // Keep local whitecaps/wash legible even as the deep water goes
        // nearly black. No diffuse emissive rim painted around the island.
        overhead=mix(overhead,foam*mix(.55,.85,daylightSea),clamp((wash+crest)*1.06,0.,.72));
        float aerial=mix(overview,smoothstep(.03,.78,overview),day*.8);
        outColor=mix(outColor,overhead*(.018+.982*localSea),aerial);
        gl_FragColor=vec4(outColor,1.);}`
  });
  const plane=new T.PlaneGeometry(288,288,144,144); plane.rotateX(-Math.PI/2);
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
  function makeImpacts(land){return impactGeometry(T,impactArrays(land,sim.state?.art?.seed??sim.state?.seed??0,reduced,coarse,world?.surfaceHeight));}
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
        float shards=(.35+.65*pow(abs(sin(atan(p.y,p.x)*4.+pulse)),6.));gl_FragColor=vec4(mix(vec3(.23,.36,.40),vec3(.55,.62,.59),day),a*ring*shards*.27);}`});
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
  const sensorU={...u,groundTex:{value:coast.heightTex},islandTex:{value:coast.islandTex},groundBox:{value:coast.box},frame:{value:rt.texture},sceneDepth:{value:rt.depthTexture},inverseProjection:{value:new T.Matrix4()},viewToWorld:{value:new T.Matrix4()},torchFrom:{value:new T.Vector3()},torchAim:{value:new T.Vector3()},torchPower:{value:0},lampPos:waterU.lamps,lampTint:waterU.lampTint,px:{value:new T.Vector2(1,1)},motion:{value:reduced?0:1},aspect:{value:1}};
  const postMat=new T.ShaderMaterial({uniforms:sensorU,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 U;void main(){U=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 U;uniform sampler2D frame,sceneDepth,groundTex,islandTex;uniform vec2 px,windOffset;uniform vec4 groundBox;
      uniform mat4 inverseProjection,viewToWorld;
      uniform vec3 haze,torchFrom,torchAim;uniform vec4 lampPos[4];uniform vec3 lampTint[4];
      uniform float t,wet,motion,aspect,storm,day,gust,torchPower,overview; ${noise}
      // Sample a height-weighted, world-space aerosol field along the actual
      // camera ray from near plane to opaque geometry. Coherent strata move
      // with the gust across the island, not with the view or screen.
      vec4 volume(vec2 uv){
        float depth=texture2D(sceneDepth,uv).r;
        vec4 q=inverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
        vec3 P=q.xyz/q.w;float dist=length(P);
        vec3 origin=viewToWorld[3].xyz,dir=normalize(mat3(viewToWorld)*P);
        // High overhead views sample the last 28 metres before the
        // surface, not thin air close to a camera 70+ m above the sea.
        float begin=mix(0.,max(0.,dist-28.),overview);
        float range=min(52.,dist-begin);float tau=0.;vec3 radiance=vec3(0.);
        const int steps=${coarse?5:7};
        float stepLen=range/float(steps);
        for(int i=0;i<steps;i++){
          float along=begin+(float(i)+.5)*stepLen;vec3 w=origin+dir*along;
          // Tilt and ragged silhouettes emerge from two independently
          // advected banks; the lower one flows through alleys and over water.
          vec2 xz=w.xz-windOffset;
          float large=vnoise(xz*vec2(.078,.116)+vec2(.04*w.y,-.12*w.y));
          float scud=vnoise(xz*vec2(.194,.23)+vec2(-.14*w.y,.11*w.y));
          vec2 gu=(w.xz-groundBox.xy)/groundBox.zw;
          bool islandBox=all(greaterThanEqual(gu,vec2(0.)))&&all(lessThanEqual(gu,vec2(1.)));
          float terrain=islandBox?max(-1.5,texture2D(groundTex,gu).r*14.-4.):-1.5;
          float islandDist=islandBox?texture2D(islandTex,gu).r*16.:16.;
          // A dense, low cloud confined to the real island footprint and
          // immediate ocean perimeter. Upper decks remain visible from
          // an overhead view; no screen-relative slab or infinite sea mist.
          float islandLocal=1.-smoothstep(.18,2.85,islandDist+(large-.5)*.9);
          // The sea is barely illuminated beyond the actual shore, not
          // a continuous broad reflection of a screen-space fog colour.
          float seawall=smoothstep(.05,2.35,islandDist);
          islandLocal*=1.-seawall*.34;
          float layerY=terrain+.28+large*1.09+storm*.25;
          float bank=exp(-pow((w.y-layerY)/(.58+.55*storm),2.));
          float upper=exp(-pow((w.y-terrain-2.4-large*.7)/1.12,2.));
          float ragged=smoothstep(.27,.70,large*.70+scud*.30+storm*.08);
          float fade=smoothstep(.95,3.7,along);
          float amount=(.038+.17*storm)*islandLocal*ragged*(bank+upper*.25)*fade*stepLen*(1.-overview*.45);
          float alpha=1.-exp(-amount);
          vec3 cool=mix(vec3(.008,.014,.021),vec3(.065,.071,.068),day);
          // Sooty droplets scatter a subdued storm light, not a
          // feature-erasing grey wall in front of the nearby water.
          vec3 shade=mix(haze*(.58+.10*scud),cool,.31+.38*storm);
          shade*=1.-seawall*(.52+.19*overview);
          shade*=1.-overview*seawall*.68;
          // Inspection light scatters from droplets as a small, volumetric cone.
          vec3 delta=w-torchFrom;float len=length(delta);
          float cone=smoothstep(.66,.88,dot(delta/(len+.01),torchAim));
          shade+=vec3(.19,.30,.33)*cone*torchPower*exp(-len*.30)*smoothstep(.8,2.0,len)*(1.-seawall*.85);
          // Two nearest practical lamps warm the suspended water without
          // glowing through the opaque surfaces (the ray ends on the depth buffer).
          for(int l=0;l<2;l++){
            vec3 lv=lampPos[l].xyz-w;float ld=dot(lv,lv);
            shade+=lampTint[l]*lampPos[l].w*.09/(1.+ld*.58)*(1.-seawall*.85);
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
        // The overhead sea perimeter applies to *every* visible
        // opaque surface, including drifting junk beyond the island.
        // Sample the scene depth, not a screen-centered vignette.
        if(overview>.001){
          float depth=texture2D(sceneDepth,uv).r;
          vec4 q=inverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
          vec3 w=(viewToWorld*vec4(q.xyz/q.w,1.)).xyz;
          vec2 coord=(w.xz-groundBox.xy)/groundBox.zw;
          bool inside=all(greaterThanEqual(coord,vec2(0.)))&&all(lessThanEqual(coord,vec2(1.)));
          float d=inside?texture2D(islandTex,coord).r*16.:16.;
          float driftNoise=vnoise(w.xz*.27+vec2(11.,-7.))-.5;
          // Sea level in hazy daylight gets a wide coastal reveal; the
          // above-water opaque world, rain and other objects retain close
          // falloff. Night and storms still disappear into empty darkness.
          float seaSurface=1.-smoothstep(-.80,-.40,w.y);
          float daylightSea=day*(1.-.72*storm)*seaSurface;
          float hide=smoothstep(mix(.72,3.8,daylightSea),mix(4.15,13.0,daylightSea),d+driftNoise*.85)*overview;
          c=mix(c,vec3(.00035,.00050,.00058),hide);
        }
        // Use display-space grain: black stays black without crushing the bot's midtones.
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float g=hash(floor(gl_FragCoord.xy)+mod(floor(t*12.)*motion,191.))-.5;
        gl_FragColor.rgb=clamp(gl_FragColor.rgb+(g*.014-.002*(1.+cos(gl_FragCoord.y*3.14159)))*(.42+gl_FragColor.g),0.,1.);}`
  });
  const pane=new T.Mesh(new T.PlaneGeometry(2,2),postMat);post.add(pane);
  let clock=0,lastLight=-5,lamps=[],torch=null,nextShore=0,oldTopology=shorelineKey(oldLand),rainAmt=0,stormAmt=.12,oldState=null,worldStamp=world?.root?.children.find(o=>o.name.startsWith('Yard /'));
  let shoreBuilds=1,heightBuilds=1;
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
    // Long-range extinction merely joins the horizon. The dense
    // short-range bank above uses the island's actual occupied contour.
    const elevated=clamp((camera.position.y-9)/23),autoPull=S.v1Auto?clamp(((S.v1AutoZoom??0)-.045)/.42):0;
    const overview=Math.max(elevated,autoPull);
    u.overview.value=overview*overview*(3-2*overview);
    fog.density=(.0080+severity*.0100)*(1+.12*(1-light))*(1-.80*u.overview.value);
    u.density.value=fog.density;
    const land=S.land??[],terrainMesh=world?.root?.children.find(o=>o.name.startsWith('Yard /'));
    if(!world?.performance?.criticalPending&&(clock>=nextShore || oldLand!==land || oldN!==land.length || worldStamp!==terrainMesh)){
      nextShore=clock+2;
      const signature=shorelineKey(land);
      const topologyChanged=signature!==oldTopology||oldLand!==land;
      const geometryChanged=worldStamp!==terrainMesh;
      const prepared=geometryChanged&&world.weatherGuide?.key===signature&&world.weatherGuide.seed===visualSeed?world.weatherGuide:null;
      if(topologyChanged){
        oldTopology=signature;
        coast.tex.dispose();coast.islandTex.dispose();coast.heightTex.dispose();
        if(prepared?.coast){const g=prepared.coast;coast={tex:textureFromData(T,g.shore),islandTex:textureFromData(T,g.island),heightTex:textureFromData(T,prepared.height),box:new T.Vector4(...g.box),shoreSegments:g.shoreSegments,contourSegments:g.contourSegments};}
        else coast=distanceField(T,land,world,visualSeed);shoreBuilds++;heightBuilds++;
        waterU.shore.value=coast.tex;waterU.island.value=coast.islandTex;waterU.bedHeight.value=coast.heightTex;waterU.tileBox.value=coast.box;
        sensorU.groundTex.value=coast.heightTex;sensorU.islandTex.value=coast.islandTex;sensorU.groundBox.value=coast.box;
        spray.geometry.dispose();spray.geometry=makeSpray(land);
      }else if(geometryChanged){
        // Soil colour, wear and plants often replace the world mesh
        // without moving any coastal tile/pile. Keep the expensive
        // waterline field; only refresh the height/impact guide.
        coast.heightTex.dispose();coast.heightTex=prepared?textureFromData(T,prepared.height):heightField(T,land,world,coast.box);heightBuilds++;
        sensorU.groundTex.value=coast.heightTex;waterU.bedHeight.value=coast.heightTex;
      }
      if(topologyChanged||geometryChanged){impacts.geometry.dispose();impacts.geometry=prepared?impactGeometry(T,prepared.impacts):makeImpacts(land);}
      oldN=land.length;oldLand=land;worldStamp=terrainMesh;
    }
    // Actual debris records (not a generic visual scatter) anchor their
    // small wake along the current direction; nearest six are sufficient.
    const floaters=(S.debris??[]).filter(d=>!d.hooked&&(d.drift||Number.isFinite(d.x)&&Number.isFinite(d.y))).map(d=>{
      const x=d.drift?d.drift.u*4:(d.x/32+d.y/16)*4;
      const z=d.drift?d.drift.v*4:(d.y/16-d.x/32)*4;
      return {d,x,z,range:(x-camera.position.x)**2+(z-camera.position.z)**2};
    }).sort((a,b)=>a.range-b.range);
    for(let i=0;i<6;i++){
      const f=floaters[i],vec=waterU.wakes.value[i],dir=waterU.lampDirs.value[i];
      if(!f||f.range>65*65){vec.w=0;continue;}
      const d=f.d.drift;vec.set(f.x,f.z,.25+((f.d.shape??0)%5)*.045,d?.speed>0?.76:.35);
      if(d)dir.set(d.du??0,d.dv??0).normalize();else dir.set(.82,.57).normalize();
    }
    if(clock<lastLight||clock-lastLight>.7){lastLight=clock;lamps=[];torch=null;scene.traverse(o=>{if((o.isPointLight||o.isSpotLight&&o.userData.practicalLamp===true)&&o.name!=='Unit inspection lamp'&&o.visible&&o.intensity>.02)lamps.push(o);if(o.isSpotLight&&o.name==='Unit inspection lamp'&&o.visible)torch=o;});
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
  return {update,resize,get guide(){return {height:textureData(coast.heightTex),shore:textureData(coast.tex),island:textureData(coast.islandTex),positions:impacts.geometry.attributes.position.array,sampleIds:impacts.geometry.attributes.sampleId.array,box:coast.box.toArray()};},get diagnostics(){return {storm:stormAmt,rain:rainAmt,fogDensity:fog.density,depth:!!rt.depthTexture?.isDepthTexture,impacts:impacts.geometry.attributes.position.count,seed:u.seed.value,hasHeightField:!!coast.heightTex,shoreSegments:coast.shoreSegments,contourSegments:coast.contourSegments,shoreBuilds,heightBuilds,localFog:!!coast.islandTex,overview:u.overview.value,wakes:waterU.wakes.value.filter(v=>v.w>0).length};},render(){
    renderer.setRenderTarget(rt);renderer.render(scene,camera);sensorU.inverseProjection.value.copy(camera.projectionMatrixInverse);sensorU.viewToWorld.value.copy(camera.matrixWorld);renderer.setRenderTarget(null);renderer.render(post,ortho);
  },dispose(){scene.remove(group);if(scene.fog===fog)scene.fog=oldFog;if(scene.background===fog.color)scene.background=oldBackground;
    for(const obj of [sky,water,rain,spray,impacts,pane]){obj.geometry.dispose();obj.material.dispose();}coast.tex.dispose();coast.islandTex.dispose();coast.heightTex.dispose();rt.dispose();}};
}
