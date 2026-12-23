// Check the actual painted water and weather at two viewports, not a mock
// screenshot or JPEG whose pixels would depend on a specific Chrome version.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    for (const width of [1200, 390]) {
      const page = await b.newPage({ viewport: { width, height: 844 } });
      await page.addInitScript(() => {
        window.requestAnimationFrame = () => 0;
      });
      await page.goto(process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href);
      await page.waitForFunction(() => typeof S !== "undefined" && S?.art && w);
      const result = await page.evaluate(() => {
        start(11);
        cameraX = cameraY = 0;
        manualScale = 2;
        fit();
        const edge = S.land
            .map((c) => grid(c.x, c.y))
            .filter(([x]) => Math.abs(x) < 26)
            .sort((a, b) => b[1] - a[1])[0],
          near = [edge[0], edge[1] + waterLevel],
          far = [0, waterLevel + 145];
        const density = renderDensity;
        function readSea(at) {
          p.setTransform(density, 0, 0, density, X * density, Y * density);
          t = at;
          sea();
          return p.getImageData(0, 0, screenMap.width, screenMap.height);
        }
        function patch(im, [u, v]) {
          const samples = [];
          for (let j = -4; j < 5; j++)
            for (let i = -4; i < 5; i++) {
              const a = Math.floor((X + u + i) * density),
                c = Math.floor((Y + v + j) * density);
              if (a < 0 || a >= im.width || c < 0 || c >= im.height)
                throw Error("patch outside test camera");
              const k = (c * im.width + a) * 4;
              samples.push(
                0.2126 * im.data[k] +
                  0.7152 * im.data[k + 1] +
                  0.0722 * im.data[k + 2],
              );
            }
          return samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)];
        }
        const before = JSON.stringify(S),
          a = readSea(20),
          close = patch(a, near),
          remote = patch(a, far),
          later = readSea(23);
        let moving = 0;
        for (let i = 0; i < a.data.length; i += 52)
          if (a.data[i] !== later.data[i]) moving++;
        // Pan by an exact world-grid multiple: the fog distance stays with
        // the island even though a different portion of the sea is on screen.
        cameraX += 9;
        fit();
        const shifted = patch(readSea(20), near),
          shiftedFar = patch(readSea(20), far);
        const sameState = before === JSON.stringify(S);
        function atlasHash() {
          const at = fogAtlas(),
            d = at
              .getContext("2d")
              .getImageData(0, 0, at.width, at.height).data;
          let n = 0;
          for (let i = 3; i < d.length; i += 124)
            n = (Math.imul(31, n) + d[i]) | 0;
          return n;
        }
        const first = atlasHash();
        start(12);
        fit();
        const second = atlasHash();
        start(11);
        fit();
        const repeat = atlasHash();
        return {
          close,
          remote,
          shifted,
          shiftedFar,
          moving,
          sameState,
          seeded: first !== second,
          repeat: first === repeat,
        };
      });
      assert.ok(result.close > result.remote + 3, JSON.stringify(result));
      assert.ok(
        Math.abs(result.close - result.shifted) < 2 &&
          Math.abs(result.remote - result.shiftedFar) < 2,
        JSON.stringify(result),
      );
      assert.ok(
        result.moving > 50 &&
          result.sameState &&
          result.seeded &&
          result.repeat,
        JSON.stringify(result),
      );
      console.log(
        "PASS",
        width,
        "seeded animated sea, offshore fade, world-space camera and unchanged simulation",
        result,
      );
      await page.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
