// The real quay face must not paint the old screen-aligned black boxes.
// Sample the new sloped grille at two raster scales and after an exact pan.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
    await page.goto(process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href);
    await page.waitForFunction(() => S?.art && w);
    const result = await page.evaluate(() => {
      start(19);
      const c = S.land.find(c => !deck(c.x + 1, c.y) && !deck(c.x, c.y + 1))
        || S.land.find(c => !deck(c.x + 1, c.y) || !deck(c.x, c.y + 1));
      if (!c) throw Error("no exposed deck fixture");
      c.born = 1;
      const [gx, gy] = grid(c.x, c.y);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext("2d", {willReadFrequently:true});
      const original = p, snapshot = JSON.stringify(S);
      const result = [];
      for (const scale of [2,4]) {
        for (const shift of [0,12]) {
          ctx.resetTransform();
          ctx.clearRect(0,0,256,256);
          ctx.setTransform(scale,0,0,scale,128-gx*scale+shift,100-gy*scale);
          p = ctx;
          foundation(c);
          p = original;
          const data=ctx.getImageData(0,0,256,256).data;
          let black=0, grille=0, visible=0;
          for(let i=0;i<data.length;i+=4) {
            if(data[i+3] !== 255)continue;
            visible++;
            if(data[i]===8 && data[i+1]===15 && data[i+2]===25)black++;
            if(Math.abs(data[i]-38)<6 && Math.abs(data[i+1]-51)<6 && Math.abs(data[i+2]-51)<6)grille++;
          }
          result.push({scale,shift,black,grille,visible});
        }
      }
      return {result, unchanged:snapshot===JSON.stringify(S)};
    });
    console.log(result);
    for (const r of result.result) {
      assert.equal(r.black,0,"flat black rectangle returned");
      assert.ok(r.grille>0 && r.visible>100, "missing perspective grille");
    }
    assert.equal(result.result[0].grille,result.result[1].grille);
    assert.equal(result.result[2].grille,result.result[3].grille);
    assert.ok(result.unchanged);
    assert.deepEqual(errors,[]);
    console.log("PASS · sloped quay grilles replace black boxes at pan and zoom");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
