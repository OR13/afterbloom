// Real renderer specimen check: not reference art or hand-built test icons.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const fs = require("node:fs");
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
      const initial = JSON.stringify(S);
      const original = p,
        density = renderDensity;
      const cellW = 84,
        cellH = 92,
        columns = 6,
        rows = 4;
      const mode = typeof paintSalvage === "function" ? "float" : "legacy";
      const sheet = document.createElement("canvas");
      sheet.width = cellW * columns;
      sheet.height = cellH * rows;
      const q = sheet.getContext("2d");
      q.fillStyle = "#111c20";
      q.fillRect(0, 0, sheet.width, sheet.height);
      const shapes = new Set();
      let clipped = [],
        count = 0;
      function render(seed, kind = mode, bundles = 1) {
        const sample = document.createElement("canvas");
        sample.width = cellW;
        sample.height = cellH;
        p = sample.getContext("2d", { willReadFrequently: true });
        p.setTransform(2, 0, 0, 2, cellW / 2, cellH * 0.65);
        p.imageSmoothingEnabled = false;
        if (kind === "legacy") junk(0, 0, seed);
        else paintSalvage(0, 0, seed, kind, bundles);
        return sample;
      }
      try {
        renderDensity = 2;
        let repeat = true;
        for (let i = 0; i < columns * rows; i++) {
          const seed = i * 137 + 83;
          const sample = render(seed);
          const pixels = p.getImageData(0, 0, cellW, cellH).data;
          let mask = "",
            mass = 0;
          for (let y = 0; y < cellH; y++) {
            for (let x = 0; x < cellW; x++) {
              const opaque = pixels[(y * cellW + x) * 4 + 3] >= 128;
              mask += opaque ? "1" : "0";
              if (opaque) {
                mass++;
                if (x === 0 || x === cellW - 1 || y === 0 || y === cellH - 1)
                  clipped.push({ seed, x, y });
              }
            }
          }
          if (mass > 5) count++;
          shapes.add(mask);
          const second = render(seed);
          repeat &&= second.toDataURL() === sample.toDataURL();
          q.drawImage(
            sample,
            (i % columns) * cellW,
            Math.floor(i / columns) * cellH,
          );
        }
        // Actual on-island pile art should respond to distinct finite loads,
        // rather than keep an unchanging 3-icon drawing regardless of contents.
        let pileChanges = 0;
        if (mode !== "legacy") {
          for (let i = 0; i < 24; i++) {
            const seed = i * 137 + 83;
            const small = render(seed, "pile", 1).toDataURL();
            const large = render(seed, "pile", 5).toDataURL();
            if (small !== large) pileChanges++;
            // Same seed must differ between afloat and beached presentation.
            if (
              render(seed, "float").toDataURL() ===
              render(seed, "beached").toDataURL()
            )
              throw Error("float and beach are visually identical");
          }
        }
        const enlarged = document.createElement("canvas");
        enlarged.width = sheet.width * 2;
        enlarged.height = sheet.height * 2;
        const out = enlarged.getContext("2d");
        out.imageSmoothingEnabled = false;
        out.drawImage(sheet, 0, 0, enlarged.width, enlarged.height);
        return {
          image: enlarged.toDataURL(),
          mode,
          pileChanges,
          count,
          distinct: shapes.size,
          clipped,
          repeat,
          sameState: initial === JSON.stringify(S),
        };
      } finally {
        p = original;
        renderDensity = density;
      }
    });
    const { image, ...metrics } = result;
    console.log(metrics);
    if (process.env.SALVAGE_SHOT)
      fs.writeFileSync(
        process.env.SALVAGE_SHOT,
        Buffer.from(image.split(",")[1], "base64"),
      );
    assert.equal(metrics.count, 24);
    assert.ok(metrics.distinct >= 20, "generic repeating silhouette");
    assert.equal(metrics.clipped.length, 0);
    assert.ok(metrics.repeat && metrics.sameState);
    if (!process.env.LEGACY_BASELINE) assert.equal(metrics.mode, "float");
    if (metrics.mode !== "legacy") assert.ok(metrics.pileChanges >= 20);
    const creatures = await page.evaluate(() => {
      if (typeof paintBirds !== "function") return null;
      const original = p,
        density = renderDensity,
        oldT = t;
      const samples = { birds: new Set(), rats: new Set(), moths: new Set() };
      let unchanged = true;
      const surface = document.createElement("canvas");
      surface.width = surface.height = 512;
      const q = surface.getContext("2d", { willReadFrequently: true });
      try {
        for (const seed of [1, 11, 19]) {
          p = original;
          renderDensity = density;
          start(seed);
          S.weather.severity = 0.1;
          fit();
          draw();
          const before = JSON.stringify(S);
          p = q;
          renderDensity = 1;
          const land = S.land.slice().sort((a, b) => a.x + a.y - b.x - b.y);
          for (let j = 0; j < 16; j++) {
            t = j * 1.73;
            for (const [kind, paint] of [
              ["birds", () => paintBirds()],
              ["rats", () => paintRats(land)],
              ["moths", () => paintMoths(land)],
            ]) {
              q.setTransform(1, 0, 0, 1, 0, 0);
              q.clearRect(0, 0, 512, 512);
              q.setTransform(1, 0, 0, 1, 256, 256);
              paint();
              const d = q.getImageData(0, 0, 512, 512).data;
              let hash = 0,
                n = 0;
              for (let i = 3; i < d.length; i += 4) {
                if (d[i] > 0) {
                  n++;
                  hash = (Math.imul(31, hash) + i + d[i]) | 0;
                }
              }
              if (n) samples[kind].add(hash);
            }
          }
          unchanged &&= before === JSON.stringify(S);
        }
        return {
          unchanged,
          frames: Object.fromEntries(
            Object.entries(samples).map(([kind, set]) => [kind, set.size]),
          ),
        };
      } finally {
        p = original;
        renderDensity = density;
        t = oldT;
      }
    });
    if (!process.env.LEGACY_BASELINE)
      assert.ok(creatures, "wildlife painter missing");
    if (creatures) {
      console.log("Wildlife frames", creatures);
      assert.ok(creatures.unchanged);
      for (const n of Object.values(creatures.frames))
        assert.ok(n > 1, "wildlife is absent or static");
    }
    if (!process.env.LEGACY_BASELINE) {
      const picks = await page.evaluate(() => {
        start(1);
        S.debris = [];
        S.timer = 1000;
        const dead = S.bots[0],
          damaged = deck(-2, 0);
        dead.health = 0.000001;
        damaged.health = 0.000001;
        addBot(0, 0);
        update(0.025);
        const loose = S.scrap.find((q) => q.source === "robot");
        const loadIndex = S.scrap.findIndex((q) => q.source === "building");
        if (!loose || loadIndex < 0)
          throw Error("real collapse did not leave salvage");
        // Arrange a real finite bundle in an actual accessible heap so its
        // alpha hit and inspection text can be checked without waiting on
        // autonomous transport (the salvage regression tests that path).
        const tile = S.land.find(
          (c) =>
            c.t === -1 &&
            !c.road &&
            !c.pile &&
            Math.abs(c.x - loose.x) + Math.abs(c.y - loose.y) > 2 &&
            !S.bots.some(
              (b) => Math.round(b.x) === c.x && Math.round(b.y) === c.y,
            ),
        );
        if (!tile) throw Error("No suitable heap fixture");
        putPile(tile, S.scrap.splice(loadIndex, 1)[0]);
        cameraX = cameraY = 0;
        manualScale = null;
        zoom = 1;
        fit();
        draw();
        const find = (target, predicate) => {
          const [u, v] = grid(target.x, target.y);
          for (let dy = -16; dy <= 6; dy += 0.5)
            for (let dx = -15; dx <= 15; dx += 0.5) {
              const x = ((X + u + dx) * innerWidth) / w,
                y = ((Y + v + dy) * innerHeight) / h;
              if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) continue;
              const lines = identify({ x, y, target: screenMap });
              if (predicate(lines)) {
                pointer = { x, y, target: screenMap };
                inspect();
                return document
                  .querySelector("#info")
                  .getAttribute("aria-label");
              }
            }
          return null;
        };
        const wreckLabel = find(
          loose,
          (l) => l?.[0] === "Recoverable wreckage",
        );
        const heapLabel = find(
          tile,
          (l) =>
            l?.some((x) => x.startsWith("Needs /")) &&
            l.includes("Path blocked"),
        );
        pointer = null;
        inspect();
        return { wreckLabel, heapLabel };
      });
      console.log("Actual wreck and pile picks", picks);
      assert.match(
        picks.wreckLabel ?? "",
        /Recoverable wreckage.*Contents unknown/i,
      );
      assert.match(picks.heapLabel ?? "", /Path blocked.*Needs/i);
      assert.doesNotMatch(picks.wreckLabel ?? "", /Metal \d+/i);
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS · actual seeded junk artwork varies, stays within frame and never mutates simulation",
    );
    await page.close();
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
