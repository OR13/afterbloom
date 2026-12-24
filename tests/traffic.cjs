const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    await p.waitForFunction(() => S?.art && w);
    const result = await p.evaluate(() => {
      const check = (v, m) => {
        if (!v) throw Error(m);
      };
      start(1);
      S.debris = [];
      S.timer = 1000;
      const b = S.bots[0],
        a = deck(b.x, b.y);
      const z = adjacent(a)
        .map(([x, y]) => deck(x, y))
        .find((c) => traversable(c) && !c.road);
      check(z, "open edge fixture");
      const i = dirs.findIndex(([x, y]) => a.x + x === z.x && a.y + y === z.y);
      const j = (i + 2) % 4;
      a.weeds = z.weeds = 0.4;
      invalidateRoutes();
      const stock = S.stock.join(),
        roads = S.land.filter((c) => c.road).length;
      b.time = 20;
      stepBot(b, 0.025);
      check(!a.trail && !z.trail, "idle contact is not a route");
      const path = route(b, z);
      check(
        path.length === 1 && !a.trail && !z.trail,
        "planning cannot form a trail",
      );
      const travel = (target) => {
        invalidateRoutes();
        job(b, { kind: "retreat" }, target);
        b.phase = "return";
      };
      travel(z);
      stepBot(b, 0.025);
      check(
        !a.trail && !z.trail && b.path.length === 1,
        "incomplete edge grants no traffic",
      );
      const saved = JSON.stringify(S),
        before = S;
      S = JSON.parse(saved);
      migrateWear();
      const restored = S.bots[0],
        restoredA = deck(a.x, a.y),
        restoredZ = deck(z.x, z.y);
      check(
        !restoredA.trail && !restoredZ.trail && restored.from,
        "pending edge saved without credit",
      );
      for (let k = 0; k < 600 && restored.path.length; k++)
        stepBot(restored, 0.025);
      check(
        restoredA.trail[i] === 0.14 && restoredZ.trail[j] === 0.14,
        "restore completes edge exactly once",
      );
      stepBot(restored, 0.025);
      check(
        restoredA.trail[i] === 0.14,
        "idle after arrival cannot duplicate edge",
      );
      check(
        restoredA.weeds === 0.4 &&
          restoredZ.weeds === 0.4 &&
          trailVegetation(restoredA, i) > 0.3 &&
          trailVegetation(restoredA, i) < 0.4 &&
          trailVegetation(restoredZ, j) > 0.3 &&
          trailVegetation(restoredZ, j) < 0.4,
        "traffic gradually tramples local strip without clearing surrounding weeds",
      );
      const complete = JSON.stringify(S);
      S = JSON.parse(complete);
      migrateWear();
      check(
        deck(a.x, a.y).trail[i] === 0.14 && deck(z.x, z.y).trail[j] === 0.14,
        "wear persists across saves",
      );
      // Real repeated trips saturate, remain symmetric, and never pave or grant resources.
      S = before;
      invalidateRoutes();
      for (let k = 0; k < 600 && b.path.length; k++) stepBot(b, 0.025);
      stepBot(b, 0.025);
      for (let n = 0; n < 12; n++) {
        travel(n % 2 === 0 ? a : z);
        for (let k = 0; k < 600 && b.job; k++) stepBot(b, 0.025);
      }
      check(
        a.trail[i] === 1 && z.trail[j] === 1,
        "repeated crossings saturate at one",
      );
      check(
        S.stock.join() === stock &&
          S.land.filter((c) => c.road).length === roads,
        "footpaths neither pave nor mint stock",
      );
      const calm = JSON.parse(JSON.stringify(a)),
        rain = JSON.parse(JSON.stringify(a)),
        storm = JSON.parse(JSON.stringify(a));
      for (let k = 0; k < 100; k++) {
        decayTrail(calm, { phase: "calm" });
        decayTrail(rain, { phase: "rain" });
        decayTrail(storm, { phase: "storm" });
      }
      check(
        calm.trail[i] > rain.trail[i] &&
          rain.trail[i] > storm.trail[i] &&
          storm.trail[i] > 0,
        "weather erodes trail at bounded rates",
      );
      for (let k = 0; k < 2000; k++) decayTrail(storm, { phase: "storm" });
      check(
        !storm.trail,
        "fully faded paths leave no stale edge or negative values",
      );
      // A route interrupted by newly blocked target must not record a traversal.
      const other = adjacent(z)
        .map(([x, y]) => deck(x, y))
        .find((c) => c && traversable(c) && c !== a);
      check(other, "second open edge fixture");
      travel(other);
      stepBot(b, 0.025);
      const count = JSON.stringify(z.trail);
      other.pile = { need: 8, shape: 1 };
      invalidateRoutes();
      stepBot(b, 0.025);
      check(
        JSON.stringify(z.trail) === count,
        "blocked incomplete route earns no trail",
      );
      // Legacy saves without any trail data retain terrain, inventories and paths.
      for (const c of S.land) delete c.trail;
      const geometry = S.land.map((c) => [c.x, c.y, c.t, c.road]).join(";");
      migrateWear();
      check(
        S.land.every((c) => !c.trail) &&
          S.stock.join() === stock &&
          S.land.map((c) => [c.x, c.y, c.t, c.road]).join(";") === geometry,
        "older save gets no invented tracks",
      );
      return {
        calm: calm.trail[i],
        rain: rain.trail[i],
        max: 1,
        stocks: stock,
      };
    });
    console.log(result);
    assert.deepEqual(errors, []);
    console.log(
      "PASS · actual completed edges, gradual weeds, bounded decay, no free roads, migration and exact save/resume",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
