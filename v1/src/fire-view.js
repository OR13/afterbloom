// Visual observer of the finite fire / suppression lifecycle; never mutates S.
// All emitters are existing simulation records and all positions use 4 m tiles.
const TILE=4, TAU=Math.PI*2;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const fract=x=>x-Math.floor(x), num=x=>Number.isFinite(x)?x:0;
const mix=(x,y,t)=>x+(y-x)*t;
const rand=(a,b)=>fract(Math.sin((a+19.13)*127.3+(b+4.47)*311.9)*43758.5453);
const hashString=s=>[...String(s)].reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))|0,0)>>>0;
const glNoise=`
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float billow(vec2 p){return n(p)*.57+n(p*2.1+3.)*.28+n(p*4.3+8.)*.15;}`;
export function createFireView({THREE:T,parent,sim,surfaceHeight,terrainHeight=surfaceHeight,getCargoPosition}){
 const coarse=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
 const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 const root=new T.Group();root.name='Observed fires / suppression and fire damage';parent.add(root);
 const fogUniforms=()=>T.UniformsUtils.clone(T.UniformsLib.fog);
 const uniforms={tick:{value:0},wind:{value:new T.Vector2()},storm:{value:0},day:{value:.5}};
 const limits={sources:coarse?8:12,flame:coarse?86:144,smoke:coarse?104:196,ember:coarse?130:240,spray:coarse?160:320,steam:coarse?36:78};
 // The flames and plume particles share one bounded instanced geometry each.
 // A vertical billboard for flame keeps its base fixed to the fire frontage.
 function quads(kind,max){
  const base=new T.PlaneGeometry(1,1),g=new T.InstancedBufferGeometry();
  g.setAttribute('position',base.attributes.position);g.setAttribute('uv',base.attributes.uv);g.setIndex(base.index);
  const pos=new Float32Array(max*3),size=new Float32Array(max*2),meta=new Float32Array(max*3);
  for(const [key,a,n] of [['center',pos,3],['dims',size,2],['info',meta,3]])g.setAttribute(key,new T.InstancedBufferAttribute(a,n).setUsage(T.DynamicDrawUsage));
  g.instanceCount=0;
  const mat=new T.ShaderMaterial({uniforms:{...fogUniforms(),...uniforms,mode:{value:kind}},transparent:true,depthWrite:false,side:T.DoubleSide,fog:true,
   vertexShader:`attribute vec3 center,info;attribute vec2 dims;varying vec2 U;varying vec3 vInfo;uniform float mode,storm;uniform vec2 wind;
    #include <fog_pars_vertex>
    void main(){U=uv;vInfo=info;vec4 mvPosition;
      if(mode<.5){
        vec3 right=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));
        vec3 p=center+right*position.x*dims.x+vec3(wind.x*uv.y*uv.y*.32*dims.y,uv.y*dims.y,wind.y*uv.y*uv.y*.32*dims.y);
        mvPosition=viewMatrix*vec4(p,1.);
      }else{
        mvPosition=viewMatrix*vec4(center,1.);mvPosition.xy+=position.xy*dims;
      }
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
   fragmentShader:`varying vec2 U;varying vec3 vInfo;uniform float mode,tick,storm,day;
    ${glNoise}
    #include <fog_pars_fragment>
    void main(){
      float alpha;vec3 color;
      float phase=vInfo.x, strength=vInfo.y, age=vInfo.z;
      if(mode<.5){
        float y=U.y, x=U.x*2.-1.;
        vec2 f=vec2(x*2.7+phase*17.,y*4.1-tick*2.8+phase*7.);
        float curl=billow(f),fine=n(f*2.9+8.);
        float shift=(curl-.5)*(.36+.54*y)+sin(y*8.+phase*TAU+tick*2.5)*.10*y;
        float thickness=max(.05,(.70-.54*y)*(1.06+.20*sin(y*12.-tick*4.+phase*11.)));
        float tongue=1.-smoothstep(.52,1.22,abs(x-shift)/thickness);
        float flameBody=tongue*smoothstep(-.03,.08,y)*(1.-smoothstep(.74+.18*curl,1.,y));
        float tearing=smoothstep(.18,.69,curl+.14*(1.-y)+.13*fine);
        alpha=flameBody*tearing*(.64+.31*fine)*strength;
        float core=clamp((1.-abs(x-shift)/max(thickness,.15))*(1.-y)*(.60+.42*fine),0.,1.);
        color=mix(vec3(.65,.024,.002),vec3(2.8,.34,.012),smoothstep(.05,.56,core));
        color=mix(color,vec3(5.2,2.3,.35),smoothstep(.48,.92,core));
        color*=.80+.27*fine;
      }else{
        vec2 p=U-.5; p.x*=.84;
        vec2 q=p*vec2(5.5,6.2)+phase*21.+vec2(age*1.6,-age*1.4);
        float cloud=billow(q),edge=length(p)+(.55-cloud)*.24;
        float body=1.-smoothstep(.12,.48,edge);
        alpha=body*strength*(.37+.63*cloud);
        if(mode<1.5) {
          color=mix(vec3(.030,.030,.026),vec3(.11,.106,.090),clamp(age*.65+cloud*.35+day*.12,0.,1.));
          color+=vec3(.11,.022,.006)*pow(1.-age,6.)*(1.-cloud);
        }else{
          color=mix(vec3(.28,.36,.37),vec3(.55,.61,.60),day*.55+cloud*.32);
        }
      }
      if(alpha<.005)discard;
      gl_FragColor=vec4(color,alpha);
      #include <fog_fragment>
    }`.replace('TAU','6.2831853')});
  const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=kind===1?2:kind===0?4:5;mesh.name=kind===0?'Fuel fire tongues':kind===1?'Wind-driven combustion smoke':'Suppression steam';root.add(mesh);
  return {mesh,g,mat,pos,size,meta,max,n:0,add(p,w,h,phase,amp,age){
    if(this.n>=max)return;const j=this.n++;pos.set(p,j*3);size.set([w,h],j*2);meta.set([phase,amp,age],j*3);
   },begin(){this.n=0;},end(){g.instanceCount=this.n;for(const a of Object.values(g.attributes))if(a.isInstancedBufferAttribute)a.needsUpdate=true;},dispose(){g.dispose();mat.dispose();base.dispose();}};
 }
 const flame=quads(0,limits.flame),smoke=quads(1,limits.smoke),steam=quads(2,limits.steam);
 // Spark and water streak batches are actual short segments travelling in world
 // coordinates. Their transparent tails fade toward the end of each trajectory.
 function streaks(name,max,water){
  const coords=new Float32Array(max*6),stamp=new Float32Array(max*2),g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage));g.setAttribute('bright',new T.BufferAttribute(stamp,1).setUsage(T.DynamicDrawUsage));g.setDrawRange(0,0);
  const mat=new T.ShaderMaterial({uniforms:{...fogUniforms(),...uniforms,isWater:{value:water?1:0}},transparent:true,depthWrite:false,fog:true,
   vertexShader:`attribute float bright;varying float a;#include <fog_pars_vertex>
   void main(){a=bright;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
   #include <fog_vertex>
   }`.replace('float a;#','float a;\n#'),
   fragmentShader:`varying float a;uniform float isWater,day;
    #include <fog_pars_fragment>
    void main(){vec3 color=isWater>.5?mix(vec3(.57,.86,.92),vec3(.70,.84,.80),day):vec3(2.4,.43,.027);gl_FragColor=vec4(color,a);
    #include <fog_fragment>
    }`});
  const mesh=new T.LineSegments(g,mat);mesh.name=name;mesh.frustumCulled=false;mesh.renderOrder=water?6:5;root.add(mesh);
  return {mesh,g,mat,n:0,begin(){this.n=0;},add(p,q,a,b){if(this.n>=max)return;const j=this.n++;coords.set(p,j*6);coords.set(q,j*6+3);stamp.set([a,b],j*2);},end(){g.setDrawRange(0,this.n*2);g.attributes.position.needsUpdate=true;g.attributes.bright.needsUpdate=true;},dispose(){g.dispose();mat.dispose();}};
 }
 const sparks=streaks('Physical hot embers',limits.ember,false),jets=streaks('Water jets / active extinguishing jobs',limits.spray,true);
 const lights=Array.from({length:coarse?2:3},()=>{let l=new T.PointLight(0xff6326,0,8,2);l.name='Combustion light';root.add(l);l.visible=false;return l;});

 // Persistent soot fields only under actual fire-collapsed ruins; depth-tested
 // against terrain, buildings, and actual scrap geometry.
 const charMat=new T.ShaderMaterial({uniforms:fogUniforms(),transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,fog:true,
   vertexShader:`varying vec2 U;varying vec2 worldXZ;
   #include <fog_pars_vertex>
   void main(){U=uv;worldXZ=position.xz;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
   #include <fog_vertex>
   }`,
   fragmentShader:`varying vec2 U,worldXZ;${glNoise}
   #include <fog_pars_fragment>
   void main(){vec2 p=abs(U-.5)*2.;float ash=billow(worldXZ*4.),grit=n(worldXZ*31.);
    float border=1.-smoothstep(.64,.99,max(p.x,p.y)+(.5-ash)*.22);
    float a=border*(.70+.24*ash);
    vec3 c=mix(vec3(.018,.020,.018),vec3(.061,.047,.029),smoothstep(.28,.81,ash)*(.6+.4*grit));
    gl_FragColor=vec4(c,a);
    #include <fog_fragment>
   }`});
 const charMesh=new T.Mesh(new T.BufferGeometry(),charMat);charMesh.frustumCulled=false;charMesh.renderOrder=1;charMesh.name='Fire-collapse charred footprints';root.add(charMesh);
 let charKey='',lastChar=-1;
 function charred(cells,clock){
   const key=cells.map(c=>c.x+':'+c.y+':'+c.fireCollapsedAt+':'+Math.round(num(terrainHeight(c.x*TILE,c.y*TILE))*100)).join(';');
   if(key===charKey)return;charKey=key;
   const pos=[],uv=[],index=[],N=18;
   for(const c of cells){
     const at=pos.length/3;for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
      const u=i/N,v=j/N,x=c.x*TILE+(u-.5)*3.83,z=c.y*TILE+(v-.5)*3.83;
      pos.push(x,num(terrainHeight(x,z))+.013,z);uv.push(u,v);
     }
     for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=at+j*(N+1)+i,b=a+1,d=a+N+1,e=d+1;index.push(a,d,b,d,e,b);}
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);charMesh.geometry.dispose();charMesh.geometry=g;
   charMesh.visible=cells.length>0;lastChar=clock;
 }
 const residual=new Map();let oldState=null,diagnostics={sources:0,visibleSources:0,landFires:0,cargoFires:0,flames:0,smoke:0,embers:0,activeJets:0,waterStreaks:0,steam:0,charred:0,fireLights:0};
 function cargoPos(d,t){
   const p=getCargoPosition?.(d);if(p&&Number.isFinite(p.x+p.y+p.z))return [p.x,p.y+.16,p.z];
   if(d.drift){const x=d.drift.u*TILE,z=d.drift.v*TILE;return [x,-1.25+Math.sin(x*.22+z*.13-t*1.17)*.18,z];}
   if(Number.isFinite(d.shoreX+d.shoreY)){const D=[[1,0],[0,1],[-1,0],[0,-1]][d.shoreSide||0];return [(d.shoreX+.65*D[0])*TILE,-1.25,(d.shoreY+.65*D[1])*TILE];}
   return null;
 }
 function frontage(c,ox,oz,t){
   const cx=c.x*TILE,cz=c.y*TILE,dx=ox-cx,dz=oz-cz,k=Math.abs(dx)>Math.abs(dz)?[Math.sign(dx)||1,0]:[0,Math.sign(dz)||1];
   const active=c.t>=0&&!c.wrecked&&!c.site;
   const x=cx+(active?k[0]*1.55:.45),z=cz+(active?k[1]*1.55:.22);
   return [x,num(terrainHeight(cx,cz))+(active?.26:.13),z];
 }
 function update(clock){
   const S=sim.state??{},land=S.land??[],bots=S.bots??[],player=sim.player;
   if(S!==oldState){residual.clear();oldState=S;}
   const time=Number.isFinite(clock)?clock:num(S.age),w=clamp(num(S.weather?.severity)),day=clamp((.5+.5*Math.sin(num(S.age)/240*TAU)-.13)/.74);
   const gust=w*(.56+.29*Math.sin(time*.52+1.4*Math.sin(time*.16))+.15*Math.sin(time*1.17));
   const windX=.28+w*.99+gust*.42,windZ=.11+w*.37+gust*.18;
   uniforms.tick.value=time;uniforms.wind.value.set(windX,windZ);uniforms.storm.value=w;uniforms.day.value=day*day*(3-2*day);
   for(const p of [flame,smoke,steam,sparks,jets])p.begin();
   const sources=[],cellMap=new Map(land.map(c=>[c.x+','+c.y,c]));
   const px=num(player?.x)*TILE,pz=num(player?.y)*TILE;
   for(const c of land){
    const f=clamp(num(c.fire));if(f<=.035)continue;const x=c.x*TILE,z=c.y*TILE;
    const key='l:'+c.x+':'+c.y,face=Math.floor(rand(hashString(key),9)*4),angle=face*Math.PI/2;
    sources.push({key,f,c,p:frontage(c,x+Math.cos(angle)*3,z+Math.sin(angle)*3,time),distance:Math.hypot(x-px,z-pz),building:c.t>=0&&!c.wrecked&&!c.site});
   }
   for(const d of S.debris??[]){
    const f=clamp(num(d.fire));if(f<=.035)continue;const p=cargoPos(d,time);if(!p)continue;
    sources.push({key:'d:'+(d.uid??d.shape),d,f,p,distance:Math.hypot(p[0]-px,p[2]-pz),building:false});
   }
   const ranked=sources.slice().sort((a,b)=>(a.distance/(.3+a.f))-(b.distance/(.3+b.f)));
   const visible=ranked.slice(0,limits.sources);const smokeSort=[];
   for(const src of visible){
    const {f,p,building,c,key}=src,code=hashString(key),size=.38+(building?1.20:.65)*Math.pow(f,.67),heat=clamp(f*1.8);
    const bases=[];
    if(building){
     // Stable cardinal vent/frontage anchors. A real structure occludes fire from
     // its other sides; all placements correspond to the same burning cell.
     const cx=c.x*TILE,cz=c.y*TILE,cy=num(terrainHeight(cx,cz));
     for(let j=0;j<4;j++){const a=(j+.0)*Math.PI/2;const r=1.47+.11*rand(code,j);
       const X=cx+Math.cos(a)*r,Z=cz+Math.sin(a)*r;const h=Math.max(cy,num(terrainHeight(X,Z)))+.075+.11*rand(code,j+8);
       bases.push([X,h,Z]);
     }
    }else{bases.push(p);if(f>.62&&!src.d)bases.push([p[0]-.44,p[1]-.04,p[2]+.39]);}
    const per=building?Math.min(4,Math.max(2,Math.round(1+f*4))):Math.min(14,Math.max(3,Math.round(4+f*8)));
    for(let k=0;k<bases.length;k++)for(let j=0;j<per;j++){
     const r=rand(code+j,k+20),q=rand(code+k,j+41),a=r*TAU,base=bases[k];
     const flick=.86+.20*Math.sin(time*(5.+q*5)+r*TAU);
     const face=building?.64+.52*rand(code,k+23):1;
     const width=(.30+q*.44)*size*(.80+.20*face),height=(.52+r*1.06)*size*flick*face;
     const spread=(building?.21:.35)*(q+.12);
     const center=[base[0]+Math.cos(a)*spread,base[1]-.035+q*.06,base[2]+Math.sin(a)*spread];
     flame.add(center,width,height,r,heat*(.72+.23*q),0);
    }
    const ns=Math.max(4,Math.round((building?20:13)*f)+(building?7:2));
    if(!reduced)for(let j=0;j<ns;j++){
     const phase=fract(time*(.16+rand(code,j)*.04)+j/ns+rand(code,5)*.22),r=rand(code,j+5);
     const origin=bases[j%bases.length];const up=(building?1.2:.48)+phase*(3.0+3.8*f);
     const spread=.17+phase*1.2,wind=phase*phase*(1.3+w*3.2);
     const cp=[origin[0]+Math.sin(j*1.31+phase*2)*spread+windX*wind,origin[1]+up,origin[2]+Math.cos(j*1.13+phase*1.5)*spread+windZ*wind];
     const amp=(.12+.22*f)*Math.sin(phase*Math.PI)*(.68+.32*r);
     smokeSort.push({cp,size:(.46+.42*f+phase*1.78)*(.84+r*.30),r,amp,phase,dist:(cp[0]-px)**2+(cp[2]-pz)**2});
    }
    const ne=reduced?2:Math.round((building?18:10)*f);
    for(let j=0;j<ne;j++){
     const r=rand(code,j+77),q=rand(code+8,j),life=fract(time*(.48+r*.40)+q);const a=q*TAU,origin=bases[j%bases.length];
     const arc=t=>[origin[0]+Math.cos(a)*t*.66+windX*t*t*1.8,origin[1]+.28+t*(2.2+f*1.7)-t*t*1.65,origin[2]+Math.sin(a)*t*.60+windZ*t*t*1.8];
     sparks.add(arc(life),arc(Math.max(0,life-.035)),heat*(1-life)*(.64+r*.35),0);
    }
   }
   smokeSort.sort((a,b)=>b.dist-a.dist);for(const q of smokeSort)smoke.add(q.cp,q.size*1.18,q.size,q.r,q.amp,q.phase);
   lights.forEach((l,i)=>{
    const src=visible[i];l.visible=!!src;if(!src){l.intensity=0;return;}
    const {p,f,key,building}=src,code=hashString(key),flick=.91+.10*Math.sin(time*12.9+code*.002)+.07*Math.sin(time*17.7+code*.02);
    l.position.set(p[0],p[1]+.45+f*.78,p[2]);l.intensity=(3+f*(building?28:17))*flick*f;l.distance=3.9+f*(building?7.2:5.2);
   });
   let activeJets=0;
   for(const b of bots){
    if(num(b.health??1)<=0||b.phase!=='work'||b.job?.kind!=='extinguish')continue;
    const c=cellMap.get(b.job.x+','+b.job.y);if(!c)continue;
    const bx=b.x*TILE,bz=b.y*TILE,gy=num(surfaceHeight(bx,bz));const targetDebris=(S.debris??[]).filter(d=>d.shoreX===c.x&&d.shoreY===c.y&&num(d.fire)>.035).sort((a,b)=>b.fire-a.fire)[0];
    let target=targetDebris&&num(c.fire)<num(targetDebris.fire)?cargoPos(targetDebris,time):frontage(c,bx,bz,time);if(!target)continue;
    const dx=target[0]-bx,dz=target[2]-bz,len=Math.hypot(dx,dz)||1,dirx=dx/len,dirz=dz/len;
    const origin=[bx+dirx*.43,gy+.42,bz+dirz*.43],strength=b.job.supplied?1:.69;
    const fire=Math.max(num(c.fire),num(targetDebris?.fire));target=[target[0],target[1]+.1+fire*.20,target[2]];
    activeJets++;const code=hashString(b.unitId??b.job.x);
    // Water pulses from the actual robot toward its current job. The jet apex,
    // gravity, wind shear and conical spread are all in physical world units.
    const n=reduced?12:b.job.supplied?48:33;
    for(let j=0;j<n;j++){
     const r=rand(code,j+21),q=rand(code+8,j),life=fract(time*(1.5+r*.34)+j/n),a=q*TAU;
     const trajectory=t=>[mix(origin[0],target[0],t)+Math.cos(a)*t*t*.20*strength+windX*t*(1-t)*.18,
        mix(origin[1],target[1],t)+t*(1-t)*.58+Math.sin(a)*t*t*.14,
        mix(origin[2],target[2],t)+Math.sin(a)*t*t*.18*strength+windZ*t*(1-t)*.18];
     jets.add(trajectory(life),trajectory(Math.max(0,life-.060)),strength*(.40+.31*r)*(1-life*.38),.09);
    }
    if(fire>.025)residual.set('l:'+c.x+':'+c.y,{p:target,at:time,amount:clamp(fire*strength),code});
   }
   for(const [key,r] of residual){
    const age=time-r.at;if(age<0||age>3.2){residual.delete(key);continue;}
    const n=reduced?4:12;
    for(let j=0;j<n;j++){
     const q=rand(r.code,j+61),f=fract(time*.48+j/n+q*.11);
     const p=[r.p[0]+windX*f*f*.72+Math.sin(j*2.14)*f*.24,r.p[1]+.06+f*.97,r.p[2]+windZ*f*f*.72+Math.cos(j*1.7)*f*.24];
     steam.add(p,.29+f*.76,.33+f*.84,q,(1-age/3.2)*r.amount*(.33+.21*q)*Math.sin(f*Math.PI),f);
    }
   }
   const burned=land.filter(c=>c.wrecked&&Number.isFinite(c.fireCollapsedAt));if(time-lastChar>.5||charKey===''||burned.length!==diagnostics.charred)charred(burned,time);
   for(const p of [flame,smoke,steam,sparks,jets])p.end();
   diagnostics={sources:sources.length,visibleSources:visible.length,landFires:sources.filter(s=>s.c).length,cargoFires:sources.filter(s=>s.d).length,flames:flame.n,smoke:smoke.n,embers:sparks.n,activeJets,waterStreaks:jets.n,steam:steam.n,charred:burned.length,fireLights:lights.filter(l=>l.visible).length,limits:{...limits}};
 }
 return {update,get diagnostics(){return {...diagnostics};},dispose(){parent.remove(root);for(const p of [flame,smoke,steam,sparks,jets])p.dispose();charMesh.geometry.dispose();charMat.dispose();for(const l of lights)l.dispose();residual.clear();}};
}
