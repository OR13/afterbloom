const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    let p = await b.newPage({ viewport: { width: 1360, height: 850 } }),
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => {
      if (!localStorage.getItem("afterbloom-1"))
        localStorage.setItem("afterbloom-1", "legacy");
    });
    await p.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    const ready = () =>
      p.waitForFunction(() => typeof S !== "undefined" && S?.land && w);
    const state = () => p.evaluate(() => S);
    const advance = async (seconds) =>
      p.evaluate((seconds) => {
        for (let i = 0; i < seconds * 20; i++) update(0.05);
      }, seconds);
    const click = async (type, index) => {
      let [x, y] = await p.evaluate(
        ([type, index]) => {
          let [x, y] =
            type === "debris"
              ? floatPos(S.debris[index])
              : type === "slot"
                ? grid(shore()[index].x, shore()[index].y)
                : [0, 0];
          return [((X + x) * innerWidth) / w, ((Y + y) * innerHeight) / h];
        },
        [type, index],
      );
      await p.mouse.click(x, y);
    };
    await ready();
    await advance(60);
    assert.deepEqual((await state()).stock, [0, 0, 0]);
    await click("debris", 0);
    await p.waitForTimeout(450);
    assert.equal((await state()).bots[0].job.kind, "haul");
    await p.reload();
    await ready();
    await advance(10);
    assert.deepEqual((await state()).stock, [1, 0, 0]);
    await click("debris", 0);
    await advance(12);
    assert.deepEqual((await state()).stock, [1, 1, 0]);
    await click("land");
    await p.click('[data-type="3"]');
    await click("slot", 0);
    assert.equal((await state()).land.at(-1).site, true);
    await advance(12);
    assert.deepEqual((await state()).stock, [0, 0, 0]);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(200);
    // Run actual crew jobs on accelerated time. No stock grants.
    for (let type of [4, 5, 6, 7]) {
      for (let cycle = 0; cycle < 40; cycle++) {
        if (await p.evaluate((t) => afford(t), type)) break;
        await p.evaluate(() => S.debris.forEach(salvage));
        await advance(42);
      }
      await click("land");
      await p.click('[data-type="' + type + '"]', { timeout: 2500 });
      await click("slot", 2);
      await advance(20);
      assert.ok(await p.evaluate((t) => online(t), type));
      if (type === 5) {
        assert.equal((await state()).bots.length, 2);
        let w = await state();
        assert.equal(w.auto, true);
        await advance(40);
        assert.ok((await state()).picked > w.picked);
        await p.evaluate(() => (S.auto = false));
      }
    }
    await p.evaluate(() => S.debris.forEach(salvage));
    await advance(60);
    let before = (await state()).stock;
    await p.evaluate(() => refine(4));
    await advance(14);
    if (before[1] >= 2) assert.equal((await state()).stock[0], before[0] + 1);
    assert.equal(
      await p.evaluate(() => localStorage.getItem("afterbloom-1")),
      "legacy",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: zero idle income, retrieval, mid-job reload, paid placement, mobile, second unit, spire, preserved old save",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
