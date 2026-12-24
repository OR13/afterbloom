// Real renderer visibility and winch geometry, not a synthetic screen
// vignette or a simulated collection shortcut. Two desktop/mobile views.
const { chromium }=require("playwright");
const {pathToFileURL}=require("node:url");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  for(const width of [1200,390]){
   const page=await browser.newPage({viewport:{width,height:844}});
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
   await page.goto(process.argv[2]||pathToFileURL(process.cwd()+"/index.html").href);
   await page.waitForFunction(()=>S?.art&&w);
   const result=await page.evaluate(()=>{
    const check=(test,message)=>{if(!test)throw Error(message)};
    start(19);cameraX=cameraY=0;manualScale=0.85;fit();
    S.age=60;S.weather={phase:"storm",severity:.93,remaining:150};t=60;
    const snap=JSON.stringify(S);
    const verify=()=>{
      draw();
      const image=p.getImageData(0,0,screenMap.width,screenMap.height);
      let outside=0,black=0,inside=0,visible=0,fade=0;
      for(let py=2;py<image.height;py+=7)for(let px=2;px<image.width;px+=7){
        const x=(px+.5)/renderDensity-X,y=(py+.5)/renderDensity-Y;
        const fog=worldFogAlpha(x,y),i=4*(py*image.width+px);
        if(fog===255){
          outside++;
          if(!image.data[i]&&!image.data[i+1]&&!image.data[i+2]&&image.data[i+3]===255)black++;
        }else if(fog===0){
          inside++;
          if(image.data[i]+image.data[i+1]+image.data[i+2]>8)visible++;
        }else fade++;
      }
      return{outside,black,inside,visible,fade};
    };
    const first=verify();t=63.5;const later=verify();
    const worldPoints=[];
    for(let y=-130;y<=140;y+=17)for(let x=-150;x<=150;x+=17)
      if(x+X>8&&x+X<w-8&&y+Y>8&&y+Y<h-8)
        worldPoints.push([x,y,worldFogAlpha(x,y)]);
    cameraX+=17;cameraY-=9;manualScale=.93;fit();
    const panned=verify();
    const stable=worldPoints.filter(([x,y])=>x+X>8&&x+X<w-8&&y+Y>8&&y+Y<h-8)
        .every(([x,y,a])=>worldFogAlpha(x,y)===a);
    check(snap===JSON.stringify(S),"render/mask must not mutate saved state");
    // Place a real salvage item beyond the explored coast in this isolated
    // fixture. Its raw sprite is opaque but the fog hides both art and pick.
    const drift=S.debris.find(d=>d.drift);
    let distant;
    for(let y=-Y+20;y<h-Y-20&&!distant;y+=9)
      for(let x=-X+20;x<w-X-20;x+=9)
        if(worldFogAlpha(x,y)===255&&!coastOccludes(x,y)){distant=[x,y];break;}
    check(distant,"expected visible viewport area beyond world fog");
    drift.x=distant[0];drift.y=distant[1]-waterLevel;
    const item=waterSprites(false).find(o=>o.d===drift);
    let hiddenHull=false,noTooltip=false;
    for(let dy=-8;dy<=4&&!hiddenHull;dy++)for(let dx=-8;dx<=8&&!hiddenHull;dx++){
      const x=item.x+dx,y=item.y+dy;
      if(worldFogAlpha(x,y)!==255||!spriteHit(item,x,y))continue;
      hiddenHull=true;
      noTooltip=!identify({x:(x+X)*innerWidth/w,y:(y+Y)*innerHeight/h,target:screenMap});
    }
    check(hiddenHull&&noTooltip,"an actual hidden junk silhouette must not be inspectable");
    // An actual attached extension changes the world distance field.
    const shore=S.land.slice().sort((a,b)=>b.x-a.x)[0],
      base=grid(shore.x+5,shore.y),
      before=worldFogAlpha(...base);
    for(let i=1;i<=5;i++)S.land.push({...shore,x:shore.x+i,y:shore.y,t:-1,site:false,born:S.age});
    fit();const after=worldFogAlpha(...base);
    check(after===0&&before>after,"visibility must grow with actual deck extent");
    // Observe naturally dispatched salvage, rather than assigning a fake line.
    start(19);manualScale=1.6;cameraX=cameraY=0;fit();
    let active=null;
    for(let i=0;i<24000;i++){
      update(.025);
      const b=S.bots.find(b=>b.job?.kind==="haul"&&b.phase==="work"&&
         S.debris.some(d=>d.hooked&&d.uid===b.job.uid));
      if(b){active=b;break}
    }
    check(active,"actual autonomous haul never started");
    const d=S.debris.find(d=>d.uid===active.job.uid);
    const poses=[],clock=[];
    for(let i=0;i<500&&active.phase==="work"&&S.debris.includes(d);i++){
      const pose=haulPose(d);
      poses.push({casting:pose.casting,pull:pose.pull,size:pose.size,
         position:pose.position,grip:pose.grip,anchor:pose.anchor,time:active.time});
      if(pose.casting===1&&pose.pull<.35&&clock.length===0){
        const p0=p,ctx=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
        ctx.canvas.width=ctx.canvas.height=128;
        ctx.setTransform(3,0,0,3,64-pose.grip[0]*3,64-pose.grip[1]*3);
        const before=JSON.stringify(S);
        p=ctx;paintHaulTackle(d,pose,...pose.position.map(Math.round));p=p0;
        const im=ctx.getImageData(0,0,128,128).data;
        let pixels=0;for(let k=3;k<im.length;k+=4)if(im[k])pixels++;
        const art=salvageArt(d.shape,"beached"),
           [ox,oy]=salvageHookOffset(art,pose.grip[0]-pose.anchor[0],pose.grip[1]-pose.anchor[1]),
           ax=Math.floor((ox+art.ax)*art.density),ay=Math.floor((oy+art.ay)*art.density),
           opacity=art.pixels[(ay*art.canvas.width+ax)*4+3];
        const item=sceneSprites().find(item=>item.d===d);
        // The rope origin is intentionally outside the scrap sprite and
        // is not an independent ghost pickup region.
        const ghost=spriteHit(item,pose.grip[0],pose.grip[1]);
        clock.push({pixels,opacity,ghost,unchanged:before===JSON.stringify(S)});
      }
      update(.025);
    }
    check(poses.length>20&&clock.length===1,"expected real winch phases and cable painting");
    const monotone=poses.every((q,i)=>i===0||q.pull>=poses[i-1].pull&&q.casting>=poses[i-1].casting);
    const castingStationary=poses.filter(q=>q.casting<1)
        .every(q=>Math.hypot(q.position[0]-q.anchor[0],q.position[1]-q.anchor[1])<1e-7);
    const initial=poses[0],late=poses.at(-1);
    const collected=!S.debris.includes(d)&&!!active.load;
    check(monotone&&castingStationary&&late.pull>.9&&late.size<.55&&collected,
      "real haul should cast then reel and collect once");
    return {first,later,panned,stable,hiddenHull,noTooltip,expansion:[before,after],
      haul:{frames:poses.length,castingStationary,monotone,initialPull:initial.pull,
        latePull:late.pull,lateSize:late.size,collected,paint:clock[0]}};
   });
   for(const frame of [result.first,result.later,result.panned]){
    assert.ok(frame.outside>25&&frame.black===frame.outside,JSON.stringify(frame));
    assert.ok(frame.inside>20&&frame.visible>20&&frame.fade>20,JSON.stringify(frame));
   }
   assert.ok(result.stable&&result.hiddenHull&&result.noTooltip);
   assert.ok(result.haul.paint.pixels>15&&result.haul.paint.opacity>=190
     &&!result.haul.paint.ghost&&result.haul.paint.unchanged,JSON.stringify(result.haul));
   assert.deepEqual(errors,[]);
   console.log("PASS",width,"world-space final fog, hidden picks, expansion, real haul cast/reel",result);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
