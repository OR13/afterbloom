const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 850 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 0;
    });
    await page.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    await page.waitForFunction(() => S?.art && w);
    const result = await page.evaluate(() => {
      start(19);
      const initial = new Set(S.wildlife.map(a=>a.id)), ids = new Set(initial);
      const previous = new Map(),
        seen = new Map(),
        specimen = document.createElement("canvas");
      specimen.width = specimen.height = 46;
      const ctx = specimen.getContext("2d", { willReadFrequently: true });
      let maxJump = 0,
        minimum = Infinity,
        unchanged = true,
        stable = true,
        samples = 0;
      for (let frame = 0; frame < 2400; frame++) {
        update(0.025);
        t = S.age;
        for (const a of S.wildlife) if (!ids.has(a.id)) {
          stable &&= S.wildlifeEvents.some(e => e.type==="birth" && e.id===a.id &&
            Math.hypot(a.x-e.x,a.y-e.y)<0.001 && Math.abs(a.z-e.z)<0.001);
          ids.add(a.id);
        }
        for (const a of S.wildlife) {
          const q = animalPose(a),
            prior = previous.get(a.id);
          if (prior)
            maxJump = Math.max(
              maxJump,
              Math.hypot(q.x - prior.x, q.y - prior.y, q.z - prior.z),
            );
          previous.set(a.id, q);
          if (!seen.has(a.id)) seen.set(a.id, new Set());
          seen
            .get(a.id)
            .add(
              [q.x.toFixed(2), q.y.toFixed(2), q.z.toFixed(2), a.state].join(
                ",",
              ),
            );
        }
        if (frame % 100 === 0) {
          const snapshot = JSON.stringify(S);
          const original = p;
          for (const a of S.wildlife) {
            const q = animalPose(a);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, 46, 46);
            ctx.setTransform(2, 0, 0, 2, 23 - q.x * 2, 30 - (q.y - q.z) * 2);
            p = ctx;
            paintAnimal(a);
            p = original;
            const pix = ctx.getImageData(0, 0, 46, 46).data;
            let count = 0;
            for (let j = 3; j < pix.length; j += 4) if (pix[j] > 20) count++;
            minimum = Math.min(minimum, count);
            samples++;
          }
          draw();
          unchanged &&= snapshot === JSON.stringify(S);
        }
      }
      // Real nest locations form world-depth items; explicit deaths
      // render a stable carcass, with no living gait at a later visual time.
      const original = p;
      function raster(x, y, paint) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, 46, 46);
        ctx.setTransform(3, 0, 0, 3, 23-x*3, 30-y*3);
        p = ctx;
        paint();
        p = original;
        const pixels = ctx.getImageData(0,0,46,46).data;
        return { count: [...pixels].filter((v,i)=>i%4===3&&v>20).length,
          hash: [...pixels].reduce((acc,v)=>(Math.imul(31,acc)+v)|0,0)};
      }
      const nests = S.wildlifeNests.filter(n=>nestValid(n));
      const nestPixels = nests.map(n=>{
        const [x,y] = grid(n.x,n.y);
        return raster(x,y-n.z,()=>paintNest(n)).count;
      });
      const dead = S.wildlife.find(a=>a.kind==="rat");
      wildlifeDeath(dead,"age");
      const q=animalPose(dead), snapshot=JSON.stringify(S);
      const first=raster(q.x,q.y-q.z,()=>paintAnimal(dead));
      t+=20;
      const second=raster(q.x,q.y-q.z,()=>paintAnimal(dead));
      return {
        nestCount:nests.length, nestPixels,
        corpseVisible:first.count>0, corpseStill:first.hash===second.hash,
        corpseReadOnly:snapshot===JSON.stringify(S),
        population: S.wildlife.length,
        stable,
        maxJump,
        minimum,
        samples,
        unchanged,
        poses: [...initial].map(id => seen.get(id)?.size??0),
        births:S.wildlifeStats.births, deaths:S.wildlifeStats.deaths,
      };
    });
    console.log(result);
    assert.ok(result.population >= 1 && result.population <= 48);
    assert.ok(result.stable && result.unchanged);
    assert.ok(
      result.maxJump < 1 && result.minimum > 0 && result.samples >= 96,
    );
    assert.ok(result.poses.every((n) => n > 1));
    assert.ok(result.nestCount>0 && result.nestPixels.every(n=>n>0));
    assert.ok(result.corpseVisible && result.corpseStill && result.corpseReadOnly);
    assert.deepEqual(errors, []);
    console.log(
      "PASS continuous persistent wildlife visible across actual simulation ticks and non-mutating depth-render",
    );
    await page.close();
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
