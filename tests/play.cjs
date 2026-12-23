const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({
      hasTouch: true,
      viewport: { width: 1440, height: 900 },
    });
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
    assert.equal(await p.locator("button").count(), 3);
    assert.ok(await p.locator("#zoom-in").isVisible());
    assert.ok(await p.locator("#zoom-out").isVisible());
    await p.evaluate(() => {
      S.bots[0].time = 20;
    });
    const tooltip = p.locator("#info");
    const pos = async (id) =>
      p.evaluate((id) => {
        let c = S.land.find((c) => c.pile),
          b = S.bots[0];
        let [x, y] =
          id === "debris"
            ? floatPos(S.debris[0], false)
            : id === "unit"
              ? grid(b.x, b.y)
              : id === "heap"
                ? grid(c.x, c.y)
                : [0, 0];
        return [
          ((X + x) * innerWidth) / w,
          ((Y + y - (id === "debris" ? 3 : 6)) * innerHeight) / h,
        ];
      }, id);
    const hover = async (id, text) => {
      await p.mouse.move(...(await pos(id)));
      await p.waitForFunction(
        ({ source, flags }) => {
          const info = document.querySelector("#info");
          return (
            !info.hidden &&
            new RegExp(source, flags).test(info.getAttribute("aria-label"))
          );
        },
        { source: text.source, flags: text.flags },
      );
      assert.match(await tooltip.getAttribute("aria-label"), text);
      assert.ok(await tooltip.isVisible());
    };
    await hover("debris", /Contents unknown/);
    await shot("trash");
    await hover("unit", /Unit 01/);
    await hover("relay", /Relay/);
    await p.locator("#status").hover();
    await p.waitForTimeout(100);
    assert.match(
      await tooltip.getAttribute("aria-label"),
      /Colony|Units|Sector/i,
    );
    assert.doesNotMatch(
      await tooltip.getAttribute("aria-label"),
      /Metal\s+\d+|Plastic\s+\d+|Acid\s+\d+/i,
    );
    await p.mouse.move(3, 3);
    await p.evaluate(() => {
      start(7);
      S.debris = [];
      S.timer = 100;
      for (let i = 0; i < 400; i++) update(0.025);
      if (S.ended || S.stock.some(Boolean))
        throw Error("Empty tide must not end play or grant stock");
      // Seal the depot with recoverable heaps but leave one adjacent machine on the inside.
      const trapped = adjacent(depot);
      for (const [x, y] of trapped) deck(x, y).pile = { need: 8, shape: 1 };
      deck(0, 0).t = 8;
      S.bots = [bot(0, 0)];
      for (let i = 0; i < 220; i++) update(0.025);
      if (S.ended || !S.cleared)
        throw Error("A reachable shredder must avert stranding");
    });
    const result = await p.evaluate(() => {
      start(1);
      let max = 0,
        unknown = false;
      for (let i = 0; i < 36000 && !S.ended; i++) {
        update(0.025);
        if (S.bots[0].phase === "sort" && !S.picked)
          unknown = S.stock.every((v) => !v);
        max = Math.max(max, S.blocked - S.cleared);
      }
      fit();
      save();
      return [
        unknown,
        max,
        S.cleared,
        S.ended,
        S.placed,
        online(8),
        online(9),
        S.bots.length,
      ];
    });
    console.log("Recovery", result);
    assert.ok(
      result[0] &&
        result[1] > 0 &&
        result[2] > 0 &&
        !result[3] &&
        result[4] > 6 &&
        result[5] &&
        result[6] &&
        result[7] > 1,
    );
    await shot("rebuilt");
    await p.evaluate(() => {
      // Explicitly strand a working unit; seed-specific outcomes change with wear.
      start(3);
      S.bots[0].x = 0;
      S.bots[0].y = 0;
      S.debris = [];
      S.timer = 100;
      for (const [x, y] of adjacent(depot))
        deck(x, y).pile = { need: 8, shape: 1 };
      update(0.025);
      fit();
      save();
    });
    assert.ok(
      await p.evaluate(
        () => S.ended && !accessibleShore() && S.land.some((c) => c.pile),
      ),
    );
    await hover("heap", /Path blocked/);
    await shot("stranded");
    await p.reload();
    await ready();
    assert.ok(await p.evaluate(() => S.ended));
    await p.waitForSelector("#end");
    await p.setViewportSize({ width: 390, height: 844 });
    await shot("sector");
    await p.touchscreen.tap(...(await pos("heap")));
    await p.waitForTimeout(130);
    assert.match(await tooltip.getAttribute("aria-label"), /Needs/);
    assert.ok(await tooltip.isVisible());
    await p.touchscreen.tap(24, 64);
    await p.waitForTimeout(130);
    assert.equal(await tooltip.isVisible(), false);
    await p.click("#reset");
    assert.ok(await p.evaluate(() => S.ended));
    await p.click("#reset");
    assert.ok(await p.evaluate(() => !S.ended && S.placed === 0));
    assert.equal(
      await p.evaluate(() => localStorage.getItem("afterbloom-iron-1")),
      "old",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS · hidden contents, hover, recovery, stranding, reload, mobile restart, legacy save",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
