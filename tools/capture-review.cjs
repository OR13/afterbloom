// Reproducible review images from the actual browser entry point. Each run uses
// disposable browser contexts; no live player save is read or modified.
// Keep each viewport in its own browser page. A Chrome compositor sometimes
// repeated the bottom row of tiles after a phone-to-desktop viewport resize.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const [baseline, candidate, out, mode = "matched"] = process.argv.slice(2);
if (!baseline || !candidate || !out || !["matched", "natural"].includes(mode)) {
  console.error(
    "Usage: node tools/capture-review.cjs BASELINE_DIR CANDIDATE_DIR OUTPUT_DIR [matched|natural]",
  );
  process.exit(2);
}
fs.mkdirSync(out, { recursive: true });
const seed = Number(process.env.AFTERBLOOM_SEED || 19);
const seconds = Number(process.env.AFTERBLOOM_SECONDS || 900);
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    let baselineState = null;
    const rows = [];
    async function open(dir, viewport, snapshot) {
      const page = await b.newPage({ viewport });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(
        ({ snapshot }) => {
          if (snapshot)
            localStorage.setItem(
              "afterbloom-waste-1",
              JSON.stringify(snapshot),
            );
          window.requestAnimationFrame = () => 0;
        },
        { snapshot },
      );
      await page.goto(
        pathToFileURL(path.join(path.resolve(dir), "index.html")).href,
      );
      await page.waitForFunction(() => typeof S !== "undefined" && S?.art && w);
      return { page, errors };
    }
    for (const [label, dir] of [
      ["baseline", baseline],
      ["candidate", candidate],
    ]) {
      let snapshot = baselineState;
      if (label === "baseline" || mode === "natural") {
        const { page, errors } = await open(
          dir,
          { width: 1200, height: 850 },
          null,
        );
        snapshot = await page.evaluate(
          ({ seed, seconds }) => {
            start(seed);
            for (let i = 0; i < seconds * 40 && !S.ended; i++) update(0.025);
            return JSON.parse(JSON.stringify(S));
          },
          { seed, seconds },
        );
        assert.deepEqual(errors, []);
        await page.close();
        if (label === "baseline") baselineState = snapshot;
      }
      const views = [
        { name: "1200", viewport: { width: 1200, height: 850 }, detail: false },
        { name: "390", viewport: { width: 390, height: 844 }, detail: false },
        {
          name: "detail",
          viewport: { width: 1200, height: 850 },
          detail: true,
        },
      ];
      for (const { name, viewport, detail } of views) {
        const { page, errors } = await open(dir, viewport, snapshot);
        const row = await page.evaluate(
          ({ detail }) => {
            cameraX = cameraY = 0;
            manualScale = null;
            zoom = 1;
            fit();
            if (detail) {
              cameraY += 14;
              manualScale = 6.2;
              fit();
            } else if (innerWidth > 500) {
              manualScale = 4;
              fit();
            }
            t = S.age;
            draw();
            readout();
            inspect();
            return {
              age: Math.round(S.age),
              tiles: S.land.length,
              units: liveBots().length,
              commissions: S.placed,
              picked: S.picked,
              weather: S.weather?.phase || null,
              viewport: innerWidth,
              ended: S.ended ? S.endReason : null,
            };
          },
          { detail },
        );
        if (!detail) rows.push({ label, mode, ...row });
        await page.screenshot({
          path: path.resolve(out, `${label}-${name}.png`),
        });
        assert.deepEqual(errors, []);
        await page.close();
      }
    }
    fs.writeFileSync(
      path.join(out, "captures.json"),
      JSON.stringify({ seed, seconds, rows }, null, 2) + "\n",
    );
    console.log(JSON.stringify(rows, null, 2));
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
