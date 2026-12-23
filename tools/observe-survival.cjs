// Read-only, deterministic playtest harness. It uses disposable Chrome pages
// and never controls the user's live game. The goal is evidence, not a win rate.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const path=require("node:path");
const fs=require("node:fs");
const seeds=(process.env.SEEDS||"1,3,11,19,25,42").split(",").map(Number);
const seconds=Number(process.env.AGE||1800), out=process.argv[2];
if(!out||seconds<=0||seconds>7200||seeds.length>12||seeds.some(x=>!Number.isInteger(x))){
  console.error("usage: AGE=1800 SEEDS=1,3,11,19,25,42 node tools/observe-survival.cjs OUTPUT_JSON [SCREENSHOT_DIRECTORY]");
  process.exit(2);
}
const shots=process.argv[3];
(async()=>{
 const br=await chromium.launch({channel:"chrome"});
 try{
  const p=await br.newPage({viewport:{width:1200,height:850}});const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(pathToFileURL(path.resolve("index.html")).href);await p.waitForFunction(()=>S?.art&&w);
  const rows=[];
  if(shots)fs.mkdirSync(shots,{recursive:true});
  for(const seed of seeds){
   const row=await p.evaluate(({seed,seconds})=>{
     start(seed);const first={},initial=S.land.length,states=[],jobs=new Set();
     let maxFire=0,maxWeeds=0,maxCont=0,firstBot=null,lowest=1,valid=true,deaths=0;
     let allLive=new Set(liveBots().map(b=>b.unitId));
     for(let i=0;i<Math.ceil(seconds/.025)&&!S.ended;i++){
       update(.025);
       if(i%40===0){
        for(let n=3;n<=17;n++)if(first[n]===undefined&&online(n))first[n]=Math.round(S.age);
        const aliveNow=liveBots();
        const current=new Set(aliveNow.map(b=>b.unitId));
        for(const old of allLive)if(!current.has(old))deaths++;
        allLive=current;
        if(firstBot===null&&aliveNow.length>1)firstBot=Math.round(S.age);
        for(const b of S.bots){if(b.job)jobs.add(b.job.kind);if(alive(b))lowest=Math.min(lowest,b.health);}
        maxFire=Math.max(maxFire,S.land.filter(c=>c.fire>.08).length+S.debris.filter(d=>d.fire>.08).length);
        maxWeeds=Math.max(maxWeeds,...S.land.map(c=>c.weeds??0));
        maxCont=Math.max(maxCont,...S.land.map(c=>c.contamination??0));
        valid&&=S.stock.every(v=>Number.isSafeInteger(v)&&v>=0)&&
          new Set(S.land.map(c=>id(c.x,c.y))).size===S.land.length&&
          new Set(S.debris.map(d=>d.uid)).size===S.debris.length&&
          S.land.every(c=>["fire","weeds","contamination","powerLine","pipeLine"].every(f=>c[f]===undefined||Number.isFinite(c[f])&&c[f]>=0&&c[f]<=1));
       }
       if((i+1)%36000===0)states.push([Math.round(S.age),S.placed,liveBots().length,S.picked,S.fireStarts,S.suppressed,S.growthCleared,S.decontaminated]);
     }
     fit();t=S.age;draw();readout();inspect();
     return {seed,age:Math.round(S.age),ended:S.endReason??null,initial,tiles:S.land.length,bots:liveBots().length,firstBot,first,built:S.placed,picked:S.picked,driftSpawned:S.driftSpawned??0,driftLanded:S.driftLanded??0,drifting:S.debris.filter(d=>d.drift).length,escaped:S.escaped??0,stock:S.stock,heaps:S.blocked-S.cleared,storms:S.storms,stormDamage:Math.round(S.stormDamage*100)/100,fire:S.fireStarts,suppressed:S.suppressed,burned:S.burned,maxFire,weeds:S.growthCleared,cont:S.decontaminated,maxWeeds:Math.round(maxWeeds*100)/100,maxCont:Math.round(maxCont*100)/100,lowest:Math.round(lowest*100)/100,deaths,utilityRepairs:S.utilityRepairs,jobs:[...jobs].sort(),states,valid};
   },{seed,seconds});
   rows.push(row); console.log(JSON.stringify(row));
   if(shots)await p.screenshot({path:path.join(shots,`survival-${seed}.png`)});
  }
  fs.writeFileSync(out,JSON.stringify({seconds,rows,errors},null,2)+"\n");
  if(errors.length||rows.some(r=>!r.valid))process.exitCode=1;
 }finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
