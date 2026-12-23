const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() =>
      localStorage.setItem("afterbloom-iron-1", "old"),
    );
    await p.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    const ready = () =>
      p.waitForFunction(() => typeof S !== "undefined" && S && w);
    await ready();
    const shot = async (name) => {
      await p.waitForTimeout(170);
      if (process.env.SHOTS)
        await p.screenshot({ path: "/tmp/" + name + ".png" });
    };
    const run = async (seconds) =>
      p.evaluate((n) => {
        for (let i = 0; i < n * 40; i++) update(0.025);
        fit();
        save();
      }, seconds);
    assert.equal(await p.locator("button").count(), 1);
    assert.deepEqual(await p.evaluate(() => S.stock), [0, 0, 0]);
    let first = await p.evaluate(() => S.debris[0].x);
    await shot("tide");
    assert.ok((await p.evaluate(() => S.debris[0].x)) > first);
    await run(15);
    await shot("dock");
    assert.ok(await p.evaluate(() => online(3)));
    await p.reload();
    await ready();
    assert.ok(await p.evaluate(() => online(3)));
    await run(150);
    await shot("city");
    await run(650);
    const result = await p.evaluate(() => ({
      built: S.placed,
      units: S.bots.length,
      escaped: S.escaped,
      failed: S.lost,
      stock: S.stock,
      spire: online(7),
      received: S.picked,
    }));
    console.log(result);
    assert.ok(
      result.escaped &&
        result.failed &&
        result.built > 5 &&
        result.units >= 2 &&
        result.spire,
    );
    assert.ok(result.stock.every((v) => v >= 0));
    await p.setViewportSize({ width: 390, height: 844 });
    await shot("sector");
    await p.click("#reset");
    assert.ok(await p.evaluate(() => S.placed > 0));
    await p.click("#reset");
    assert.equal(await p.evaluate(() => S.placed), 0);
    assert.equal(
      await p.evaluate(() => localStorage.getItem("afterbloom-iron-1")),
      "old",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS · autonomous progression, drift, lost cargo, reload, mobile restart, legacy save",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
