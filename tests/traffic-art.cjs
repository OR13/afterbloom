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
    for (const seed of [1, 19, 42]) {
      const result = await page.evaluate((seed) => {
        start(seed);
        for (let i = 0; i < 48000 && !S.ended; i++) update(0.025);
        fit();
        t = S.age;
        const snap = JSON.stringify(S);
        const cells = S.land.filter((c) => trailVisual(c).some((v) => v > 0));
        let connected = 0,
          blocked = 0;
        for (const c of cells)
          for (const [i, v] of trailVisual(c).entries()) {
            if (!v) continue;
            const [a, b] = dirs[i],
              neighbor = deck(c.x + a, c.y + b);
            if (neighbor && trailVisual(neighbor)[(i + 2) % 4] === v)
              connected++;
            else blocked++;
          }
        const profiles = S.land.reduce((n, c) => n + wetProfiles(c).length, 0);
        // Real rain reflections and ripple pixels on actual puddles alone.
        const original = p,
          density = renderDensity,
          scratch = document.createElement("canvas");
        scratch.width = scratch.height = 512;
        const q = scratch.getContext("2d", { willReadFrequently: true });
        const wetFrames = new Set();
        // Different salvage/hazard schedules may produce calm weather at
        // the sampled age. Independently exercise real rain ripples on
        // exactly the grown sector, then restore its original weather.
        const weather = S.weather;
        try {
          S.weather = { ...weather, phase: "rain", severity: 0.52 };
          p = q;
          renderDensity = 1;
          for (let i = 0; i < 8; i++) {
            t = S.age + i * 0.37;
            q.setTransform(1, 0, 0, 1, 0, 0);
            q.clearRect(0, 0, 512, 512);
            q.setTransform(1, 0, 0, 1, 256, 256);
            S.land.forEach(paintWetGround);
            wetFrames.add(scratch.toDataURL());
          }
        } finally {
          S.weather = weather;
          p = original;
          renderDensity = density;
        }
        // A conservative fast-negative alpha mask is allowed only if the old
        // raster picker independently rejects all tested positions.
        const items = [
          ...waterSprites(false),
          ...waterSprites(true),
          ...sceneSprites(),
        ].filter((it) => [1, 3].includes(it.kind) || it.c?.pile);
        const restore = quickRejectSalvage;
        let checked = 0,
          falseNegative = 0;
        for (const item of items.slice(0, 6))
          for (let j = 0; j < 18; j++) {
            const x = item.x + (rand(seed + j * 17) - 0.5) * 20,
              y = item.y + (rand(seed + j * 37) - 0.5) * 17;
            if (quickRejectSalvage(item, x, y)) {
              try {
                quickRejectSalvage = () => false;
                if (spriteHit(item, x, y)) falseNegative++;
              } finally {
                quickRejectSalvage = restore;
              }
              checked++;
            }
          }
        return {
          seed,
          cells: cells.length,
          connected,
          blocked,
          profiles,
          wetFrames: wetFrames.size,
          unchanged: snap === JSON.stringify(S),
          checked,
          falseNegative,
        };
      }, seed);
      console.log(result);
      assert.ok(
        result.cells > 0 && result.connected > 0 && result.blocked === 0,
      );
      assert.ok(result.profiles > 0 && result.wetFrames > 1);
      assert.ok(
        result.unchanged && result.checked > 0 && result.falseNegative === 0,
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS · real travelled strips join, puddle ripples animate, fast alpha rejection matches raster, renderer preserves world",
    );
    await page.close();
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
