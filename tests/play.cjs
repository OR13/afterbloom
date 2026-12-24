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
    assert.equal(await p.locator("#zoom-in, #zoom-out, #controls").count(), 0);
    assert.equal(await p.locator("button").count(), 1);
    assert.ok(!(await p.locator("#reset").isVisible()));
    assert.ok(
      await p
        .locator("#status")
        .evaluate((el) => el.getBoundingClientRect().width <= 1),
    );
    await p.evaluate(() => {
      start(19);
      // Inspect material after actual tide arrival so pointer coordinates
      // cannot change between identify() and the physical hover event.
      for (
        let i = 0;
        i < 4800 && !S.debris.some((d) => Number.isInteger(d.shoreX));
        i++
      ) {
        S.age += 0.025;
        advanceDrift(0.025);
      }
      S.bots[0].time = 20;
      // Freeze the first isolated fixture for deterministic physical pointer
      // events; restore actual updates before the simulation regression.
      window.fixtureUpdate = update;
      update = () => {};
      fit();
      manualScale = Math.min(innerWidth / w, 3.0);
      fit();
      t = S.age;
      draw();
    });
    const tooltip = p.locator("#info");
    const pos = async (id) =>
      p.evaluate((id) => {
        // Pick an exposed, actually visible pixel of the requested object.
        // The old fixture tapped the arbitrary first heap even when its
        // sprite was correctly occluded by a nearer machine.
        const candidates =
          id === "heap"
            ? S.land.filter((c) => c.pile).map((c) => grid(c.x, c.y))
            : id === "debris" || id === "drift"
              ? S.debris
                  .filter((d) =>
                    id === "drift" ? d.drift : Number.isInteger(d.shoreX),
                  )
                  .map((d) => floatPos(d, false))
              : id === "unit"
                ? [grid(S.bots[0].x, S.bots[0].y)]
                : [[0, 0]];
        const wanted =
          id === "heap"
            ? (l) =>
                l?.includes("Path blocked") &&
                l.some((s) => s.startsWith("Needs /"))
            : id === "debris" || id === "drift"
              ? (l) =>
                  l?.includes("Contents unknown") &&
                  (id === "drift"
                    ? l[0] === "Drifting junk"
                    : l[0] === "Shore salvage")
              : id === "unit"
                ? (l) => l?.[0]?.startsWith("Unit 01")
                : (l) => l?.[0]?.startsWith("Relay /");
        for (const [x, y] of candidates) {
          for (const [dx, dy] of [
            [0, -6],
            [0, -3],
            [0, 0],
            [4, -3],
            [-4, -3],
            [6, 0],
            [-6, 0],
            [0, -9],
            [0, -12],
            [3, -10],
            [-3, -10],
            [0, -16],
          ]) {
            const e = {
              x: Math.round(((X + x + dx) * innerWidth) / w),
              y: Math.round(((Y + y + dy) * innerHeight) / h),
              target: screenMap,
            };
            if (e.x < 0 || e.y < 0 || e.x >= innerWidth || e.y >= innerHeight)
              continue;
            if (
              wanted(identify(e)) &&
              wanted(identify({ ...e, x: e.x + 0.35, y: e.y + 0.35 }))
            )
              return [e.x, e.y];
          }
        }
        throw Error("No visible inspectable " + id + " at fixture camera");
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
    await hover("drift", /Drifting junk.*Contents unknown/);
    await hover("debris", /Shore salvage.*Contents unknown/);
    await shot("trash");
    await hover("unit", /Unit 01/);
    await hover("relay", /Relay/);
    assert.doesNotMatch(
      await p.locator("#status").getAttribute("aria-label"),
      /Metal\s+\d+|Plastic\s+\d+|Acid\s+\d+/i,
    );
    await p.keyboard.press("r");
    assert.ok(await p.locator("#reset").isVisible());
    await p.evaluate(() => {
      restartUntil = 0;
      refreshRestart();
    });
    assert.ok(!(await p.locator("#reset").isVisible()));
    await p.mouse.move(3, 3);
    await p.evaluate(() => {
      update = window.fixtureUpdate;
      delete window.fixtureUpdate;
      start(7);
      S.debris = [];
      S.timer = 100;
      for (let i = 0; i < 400; i++) update(0.025);
      if (S.ended || S.stock.some(Boolean))
        throw Error("Empty tide must not end play or grant stock");
      // Seal the depot with recoverable heaps but leave one adjacent machine on the inside.
      deck(0, 0).t = 8;
      // Keep the worker on the mill's real service deck, not inside a solid.
      const entrance = deck(1, 0);
      const trapped = adjacent(entrance);
      for (const [x, y] of trapped) {
        const c = deck(x, y);
        if (c?.t === -1) c.pile = { need: 8, shape: 1 };
      }
      invalidateRoutes();
      const unit = S.bots[0];
      idle(unit);
      unit.x = entrance.x;
      unit.y = entrance.y;
      unit.time = 0;
      for (let i = 0; i < 500; i++) update(0.025);
      if (S.ended || !S.cleared)
        throw Error("A reachable shredder must avert stranding");
    });
    const result = await p.evaluate(() => {
      start(1);
      let max = 0,
        unknown = false;
      for (let i = 0; i < 72000 && !S.ended; i++) {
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
      // A worker stands on a real service deck, enclosed by the relay
      // foundation, ocean, and rejected heaps on every remaining approach.
      const cell = deck(1, 0);
      S.bots[0].x = cell.x;
      S.bots[0].y = cell.y;
      S.debris = [];
      S.timer = 100;
      for (const [x, y] of adjacent(cell)) {
        const c = deck(x, y);
        if (c?.t === -1) c.pile = { need: 8, shape: 1 };
      }
      invalidateRoutes();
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
    const saved = await p.evaluate(() => {
      if (!S.ended || S.endReason !== "stranded")
        throw Error("colony must remain stranded");
      save();
      const raw = localStorage.getItem(key);
      if (!raw || JSON.stringify(JSON.parse(raw)) !== JSON.stringify(S))
        throw Error("terminal colony must persist exactly");
      return { seed: S.seed, age: S.age, endReason: S.endReason };
    });
    await p.reload();
    await ready();
    assert.deepEqual(
      await p.evaluate(() => ({
        seed: S.seed,
        age: S.age,
        endReason: S.endReason,
      })),
      saved,
    );
    assert.ok(await p.evaluate(() => S.ended));
    await p.waitForSelector("#end");
    await p.setViewportSize({ width: 390, height: 844 });
    await shot("sector");
    await p.touchscreen.tap(...(await pos("heap")));
    await p.waitForTimeout(130);
    assert.match(await tooltip.getAttribute("aria-label"), /Needs/);
    assert.ok(await tooltip.isVisible());
    const emptyPoint = await p.evaluate(() => {
      for (let y = 20; y < innerHeight - 20; y += 20)
        for (let x = 20; x < innerWidth - 20; x += 20)
          if (
            document.elementFromPoint(x, y) === screenMap &&
            !identify({ x, y, target: screenMap })
          )
            return [x, y];
      throw Error("No inspectable empty water pixel");
    });
    await p.touchscreen.tap(...emptyPoint);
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
