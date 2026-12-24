// Actual entry-point season and fog rendering: same world, age controls
// the day rather than real time, viewport position, or cosmetic timer.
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
      await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
      await page.goto(process.argv[2]||pathToFileURL(process.cwd()+"/index.html").href);
      await page.waitForFunction(()=>S?.art&&w);
      const result=await page.evaluate(()=>{
        start(1);
        for(let i=0;i<1800*40&&!S.ended;i++)update(.025);
        manualScale=2.0;cameraX=cameraY=0;fit();
        const base=JSON.stringify(S);
        const read=()=>p.getImageData(0,0,screenMap.width,screenMap.height);
        const lum=(image,u,v)=>{
          const i=4*(Math.floor((v+Y)*renderDensity)*image.width+
            Math.floor((u+X)*renderDensity));
          return 0.2126*image.data[i]+0.7152*image.data[i+1]+0.0722*image.data[i+2];
        };
        const edge=S.land.map(c=>grid(c.x,c.y)).sort((a,b)=>b[1]-a[1])[0],
          u=edge[0],v=edge[1]+waterLevel+8;
        function matte(at, phase, severity){
          S.age=at; S.weather.phase=phase; S.weather.severity=severity;t=S.age;
          const frozen=JSON.stringify(S);draw();
          const img=read();
          let sum=0,samples=0,transparent=0,landR=0,landB=0;
          for(const c of S.land) {
            const [x,y]=grid(c.x,c.y);
            if(x+X<0||x+X>=w||y+Y<0||y+Y>=h)continue;
            sum+=lum(img,x,y);samples++;
            const i=4*(Math.floor((y+Y)*renderDensity)*img.width+
              Math.floor((x+X)*renderDensity));
            landR+=img.data[i]; landB+=img.data[i+2];
          }
          for(let i=3;i<img.data.length;i+=4) if(img.data[i]!==255)transparent++;
          return {day:daylight(),fog:fogIntensity(),land:sum/samples,
            near:lum(img,u,v),far:lum(img,0,140),transparent,
            landR:landR/samples,landB:landB/samples,
            state:JSON.stringify(S)===frozen};
        }
        const night=matte(2580,"calm",.11),day=matte(2460,"calm",.11);
        const storm=matte(2580,"storm",.9),dawn=matte(2400,"rain",.5);
        S.age=2580;t=S.age;refreshFixtures();
        const all=S.land.filter(c=>c.t>=0&&!c.site&&!c.pile);
        const selected=all.filter(buildingFixtureOn), beforeFixtures=selected.map(c=>[c.x,c.y]);
        for(const c of selected)c.health=0;
        const sourceKinds=activeNightLights(S.land).map(l=>l.kind);
        const killed=all.filter(buildingFixtureOn).map(c=>[c.x,c.y]);
        // The same actual fog layer is transparent at every atlas boundary
        // and changes over a few visual seconds, independently of state.
        const coldSheets=fogBankSheets(), warmSheets=daylightFogSheets(1);
        const originalNightPalette=daylightFogSheets(0)===coldSheets;
        let alphaDiff=0, warmInterior=0;
        for(let j=0;j<coldSheets.length;j++){
          const cold=coldSheets[j], warm=warmSheets[j];
          const a=cold.getContext("2d").getImageData(0,0,cold.width,cold.height).data;
          const b=warm.getContext("2d").getImageData(0,0,warm.width,warm.height).data;
          for(let i=0;i<a.length;i+=4){
            if(a[i+3]!==b[i+3])alphaDiff++;
            if(b[i+3]>20&&b[i]>b[i+2]+20)warmInterior++;
          }
        }
        const sheets=warmSheets;
        let edgeOpaque=0, interior=0;
        for(const sheet of sheets){
          const d=sheet.getContext("2d").getImageData(0,0,sheet.width,sheet.height).data;
          for(let y=0;y<sheet.height;y++)for(let x=0;x<sheet.width;x++){
            const a=d[4*(y*sheet.width+x)+3];
            if(x===0||y===0||x===sheet.width-1||y===sheet.height-1)
              edgeOpaque+=a>0;
            else interior+=a>0;
          }
        }
        function bankAt(at){
          t=at;
          p.setTransform(renderDensity,0,0,renderDensity,X*renderDensity,Y*renderDensity);
          p.fillStyle="#10191a";
          p.fillRect(-X,-Y,w,h);
          paintFogBanks(S.land,false);paintFogBanks(S.land,true);
          return read();
        }
        S.age=2460; S.weather.phase="calm"; S.weather.severity=.11;
        const a=bankAt(2460),b=bankAt(2478);
        let moving=0;
        for(let i=0;i<a.data.length;i+=16)if(a.data[i]!==b.data[i])moving++;
        S=JSON.parse(base);
        S.age=2460; const a1=daylight(); t=999; const stable=daylight()===a1;
        cameraX+=9;cameraY-=5;fit(); const alsoStable=daylight()===a1;
        return {day,night,dawn,storm,selected:selected.length,total:all.length,
          sameSelection:JSON.stringify(beforeFixtures)===JSON.stringify(killed),
          noBuildingLights:!sourceKinds.some(k=>["lamp","ground","window","search"].includes(k)),
          edgeOpaque,interior,moving,originalNightPalette,alphaDiff,warmInterior,stable,alsoStable,cycle:daylight(60+dayLength)===daylight(60)};
      });
      console.log(width,result);
      assert.ok(result.day.day>.99 && result.night.day<.01 && result.dawn.day>.48 && result.dawn.day<.52);
      assert.ok(result.day.land>result.night.land+12,JSON.stringify(result));
      assert.ok(result.day.landR > result.day.landB+9,JSON.stringify(result));
      assert.ok(result.originalNightPalette&&result.alphaDiff===0&&result.warmInterior>500);
      assert.ok(result.day.near>result.night.near+8,JSON.stringify(result));
      assert.ok(result.day.near>result.day.far+6,JSON.stringify(result));
      assert.ok(result.storm.fog>result.night.fog+.15);
      assert.ok(result.selected===Math.max(1,Math.floor(result.total/5)) && result.sameSelection && result.noBuildingLights);
      assert.ok(result.edgeOpaque===0&&result.interior>500&&result.moving>50);
      assert.ok(result.stable&&result.alsoStable&&result.cycle);
      for(const p of ["day","night","storm","dawn"])assert.ok(result[p].transparent===0&&result[p].state);
      assert.deepEqual(errors,[]);
      console.log("PASS day-night persistence, locally scarce lights, moving fog, shoreline legibility, weather and compositing");
      await page.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
