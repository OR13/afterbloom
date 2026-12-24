const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser=await chromium.launch({channel:"chrome"});
  try {
    for (const width of [1200,390]) {
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.addInitScript(()=> {window.requestAnimationFrame=()=>0;});
      await page.goto(process.argv[2] || pathToFileURL(process.cwd()+"/index.html").href);
      await page.waitForFunction(()=>S?.art && w);
      const result=await page.evaluate(()=>{
        start(1);
        for(let j=0;j<2350*40&&!S.ended;j++) update(.025);
        manualScale=1.7; cameraX=cameraY=0; fit(); t=S.age;
        // isolate one actually operational service fixture; all other
        // facilities and lights are suppressed only in the fixture.
        const cells=S.land.filter(c=> c.t>=0&&!c.site&&!c.pile);
        const valid=activeNightLights(S.land).filter(l=>l.kind==="ground");
        const chosen=cells.find(c=> {
          const art=artwork(c),[x,y]=grid(c.x,c.y);
          return art.lampFoot && valid.some(v=>Math.abs(v.x-(x-32+art.lampFoot[0]))<0.01 &&
            Math.abs(v.y-(y-67+art.lampFoot[1]))<0.01) && !networkStatus(c).needsPower && !networkStatus(c).needsPipe;
        });
        if(!chosen) throw Error("fixture missing");
        const saved=JSON.stringify(S), [cx,cy]=grid(chosen.x,chosen.y);
        const art=artwork(chosen), near=[cx-32+art.lampFoot[0],cy-67+art.lampFoot[1]];
        const far=[Math.max(-X+5, near[0]-90),Math.max(-Y+5,near[1]-90)];
        const oldHealth=chosen.health;
        for(const c of cells) if(c!==chosen)c.health=0;
        for(const c of S.land)c.fire=0;
        for(const b of S.bots)b.health=0;
        for(const d of S.debris)d.fire=0;
        function pixel(cx,cy){
          const d=renderDensity, im=p.getImageData(Math.floor((cx+X)*d),Math.floor((cy+Y)*d),1,1).data;
          return {r:im[0],g:im[1],b:im[2],a:im[3],lum:0.2126*im[0]+0.7152*im[1]+0.0722*im[2]};
        }
        function measure(){
          p.setTransform(renderDensity,0,0,renderDensity,X*renderDensity,Y*renderDensity);
          p.fillStyle="#5b6668";
          p.fillRect(-X,-Y,w,h);
          const before=JSON.stringify(S);
          paintNightLighting(S.land);
          return {near:pixel(...near),far:pixel(...far),unchanged:before===JSON.stringify(S), comp:p.globalCompositeOperation};
        }
        const on=measure();
        chosen.health=0;
        const off=measure();
        const fireCell=S.land.find(c=> c.t<0&&!c.site&&!c.pile&&condition(c.integrity)>0);
        const [fx,fy]=grid(fireCell.x,fireCell.y);
        const fireAt=[fx+2,fy-2];
        const darkAt=pixel(...fireAt);
        fireCell.fire=0.85;
        const fire=measure(), litAt=pixel(...fireAt);
        const exactFireAt=activeNightLights(S.land).find(l=>l.kind==="fire");
        // Restore actual simulation, check full painted frame opaque
        // and multiple directions/camera scales and real unchanged state.
        S=JSON.parse(saved);
        const same=JSON.stringify(S);
        const scanned=[];
        for(const scale of [1.7,2.3]){
          manualScale=scale; cameraX+=9; cameraY-=5; fit(); draw();
          const im=p.getImageData(0,0,screenMap.width,screenMap.height);
          let transparent=0;
          for(let i=3;i<im.data.length;i+=4) if(im.data[i]!==255)transparent++;
          scanned.push({scale,transparent});
        }
        return {on,off,fire,darkAt,litAt,exactFireAt,scanned,stateUnchanged:same===JSON.stringify(S)};
      });
      console.log(width,result);
      assert.ok(result.on.near.lum>result.off.near.lum+24,"lamp failed to illuminate surface");
      assert.ok(Math.abs(result.on.far.lum-result.off.far.lum)<0.9,"distant ambient changed");
      assert.ok(result.litAt.r>result.darkAt.r+55 && result.litAt.r>result.litAt.b+25,
        "fire failed to cast warm local light");
      assert.ok(result.exactFireAt?.kind==="fire");
      assert.ok(result.scanned.every(v=>v.transparent===0),"nonopaque pixels in full rendered frame");
      assert.ok(result.on.unchanged && result.off.unchanged && result.fire.unchanged && result.stateUnchanged);
      assert.equal(result.on.comp,"source-over");assert.equal(result.off.comp,"source-over");
      assert.deepEqual(errors,[]);
      console.log("PASS practical night light, finite local fire bounce, alpha/composite integrity, camera transforms and unchanged simulation");
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
