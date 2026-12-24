// Render the actual robot and its target in a disposable browser fixture.
// Extinguishing effects must follow the work target, not become pickable.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({channel:"chrome"});
  try {
    const page = await browser.newPage({viewport:{width:1200,height:850}});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
    await page.goto(process.argv[2] || pathToFileURL(process.cwd()+"/index.html").href);
    await page.waitForFunction(()=>S?.art&&w);
    const result=await page.evaluate(()=>{
      start(19);
      const c=S.land.find(c=>c.t>=0 && !c.site && adjacent(c).some(([x,y])=>walkable(deck(x,y))));
      const [bx,by]=adjacent(c).find(([x,y])=>walkable(deck(x,y)));
      const b=S.bots[0];
      Object.assign(b,{x:bx,y:by,phase:"work",path:[],job:{kind:"extinguish",x:c.x,y:c.y,supplied:true}});
      c.fire=0.7;
      const [x,y]=grid(b.x,b.y), [tx,ty]=grid(c.x,c.y);
      const original=p,density=renderDensity,canvas=document.createElement("canvas");
      canvas.width=canvas.height=256;
      const q=canvas.getContext("2d",{willReadFrequently:true});
      function readSpray(clock) {
        t=clock;
        q.resetTransform();q.clearRect(0,0,256,256);
        q.setTransform(3,0,0,3,128-x*3,128-y*3);
        p=q;renderDensity=3;
        paintSuppression(b,x,y,tx<x?-1:1);
        p=original;renderDensity=density;
        const data=q.getImageData(0,0,256,256).data;
        let pixels=0, hash=0, near=0;
        for(let i=0;i<data.length;i+=4)if(data[i+3]>5) {
          pixels++;
          const px=(i/4)%256, py=Math.floor(i/4/256);
          if(Math.hypot(px-(128+(tx-x)*3),py-(128+(ty-y)*3))<36)near++;
          hash=(Math.imul(hash,31)+i+data[i])|0;
        }
        return {pixels,hash,near};
      }
      const frozen=JSON.stringify(S);
      const a=readSpray(10), z=readSpray(10.77);
      const item=sceneSprites().find(q=>q.b===b);
      const distantPick=spriteHit(item,tx,ty-2);
      const unchanged=JSON.stringify(S)===frozen;
      c.fire=0;
      const extinguished=readSpray(11);
      // Fire-destroyed structures retain a visibly charred foundation;
      // no animation or just hiding an intact building.
      c.health=0;c.wrecked=true;
      function ruin() {
        q.resetTransform();q.clearRect(0,0,256,256);
        q.setTransform(3,0,0,3,128-tx*3,128-ty*3);
        p=q;renderDensity=3;
        const snapshot=JSON.stringify(S);
        structure(c);
        p=original;renderDensity=density;
        let hash=0,pixels=0;
        const data=q.getImageData(0,0,256,256).data;
        for(let i=0;i<data.length;i+=4)if(data[i+3]>5){
          pixels++;hash=(Math.imul(hash,31)+i+data[i]+data[i+1])|0;
        }
        return {hash,pixels,unchanged:snapshot===JSON.stringify(S)};
      }
      const ordinary=ruin();
      c.fireCollapsedAt=S.age;const charred=ruin();
      return {a,z,distantPick,unchanged,extinguished,ordinary,charred};
    });
    console.log(result);
    assert.ok(result.a.pixels>25&&result.a.near>0&&result.z.pixels>25);
    assert.notEqual(result.a.hash,result.z.hash);
    assert.ok(!result.distantPick&&result.unchanged);
    assert.equal(result.extinguished.pixels,0);
    assert.ok(result.ordinary.pixels>0 && result.charred.pixels>0 &&
      result.ordinary.unchanged && result.charred.unchanged);
    assert.notEqual(result.ordinary.hash,result.charred.hash);
    assert.deepEqual(errors,[]);
    console.log("PASS physical fire suppression spray follows target, moves, stops, and never changes state or picks");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
