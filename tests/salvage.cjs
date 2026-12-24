const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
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
      const ownership = () => {
        const bundles = [
          ...S.scrap,
          ...S.bots.map((b) => b.load).filter(Boolean),
          ...S.land.flatMap(pileLoads),
        ].filter((q) => q.origin);
        const ids = bundles.map((q) => q.uid);
        check(
          new Set(ids).size === ids.length,
          "exclusive wreck UID ownership",
        );
        check(
          ids.length + S.scrapRecovered + S.scrapDestroyed === S.scrapCreated,
          "every wreck component is ground/carried/heap/recovered/destroyed exactly once",
        );
      };
      const labor = (b, limit = 2400) => {
        for (let i = 0; i < limit && b.job; i++) {
          stepBot(b, 0.025);
          ownership();
        }
        check(!b.job, "work actually completes");
      };
      start(1);
      S.debris = [];
      S.timer = 1000;
      const dead = S.bots[0],
        damaged = deck(-2, 0);
      dead.health = 0.000001;
      damaged.health = 0.000001;
      addBot(0, 0);
      const b = S.bots[1];
      b.time = 1;
      update(0.025);
      check(
        !alive(dead) &&
          damaged.health === 0 &&
          S.scrapCreated === 2 &&
          S.scrap.length === 2,
        "real robot and building collapse produce separate salvage bundles",
      );
      const ids = S.scrap.map((q) => q.uid).sort(),
        stock = S.stock.join();
      for (let i = 0; i < 20; i++) update(0.025);
      check(
        S.scrapCreated === 2 && S.stock.join() === stock,
        "no repeated death rewards or instant stock",
      );
      const snapshot = JSON.stringify(S);
      S = JSON.parse(snapshot);
      migrateWear();
      const worker = liveBots()[0];
      check(
        S.scrap
          .map((q) => q.uid)
          .sort()
          .join() === ids.join(),
        "save keeps exact wreck UIDs",
      );
      worker.time = 0;
      check(
        salvage(worker),
        "surviving unit dispatches actual wreck collection",
      );
      const claiming = JSON.stringify(S),
        claimState = S;
      S = JSON.parse(claiming);
      migrateWear();
      check(
        S.scrap.some((q) => q.claimed && q.uid === liveBots()[0].job.uid),
        "claimed UID and owner survive save",
      );
      ownership();
      S = claimState;
      invalidateRoutes();
      for (let i = 0; i < 2400 && worker.job?.kind === "salvage"; i++) {
        stepBot(worker, 0.025);
        ownership();
      }
      check(
        worker.job?.kind === "stash" &&
          worker.load?.origin &&
          S.scrap.length === 1,
        "wreck is carried by robot, no longer at origin",
      );
      const cargo = worker.load.uid;
      abandon(worker);
      check(
        S.scrap.some((q) => q.uid === cargo) &&
          S.scrap.length === 2 &&
          S.stock.join() === stock,
        "interrupted transport drops same finite bundle back on ground",
      );
      check(salvage(worker), "dropped bundle can be collected again");
      labor(worker);
      check(
        S.scrapStashed === 1 &&
          S.scrap.length === 1 &&
          S.stock.join() === stock,
        "physical stash deposits material without processing credit",
      );
      check(salvage(worker), "next component takes actual labor");
      labor(worker);
      const heaps = S.land.filter((c) => c.pile);
      check(
        heaps.length === 1 &&
          pileLoads(heaps[0]).length === 2 &&
          S.scrap.length === 0,
        "components accumulate in one pickable scrap heap",
      );
      check(
        pileLoads(heaps[0])
          .map((q) => q.uid)
          .sort()
          .join() === ids.join(),
        "heap contains original finite bundles",
      );
      check(S.stock.join() === stock, "heap creation cannot mint stock");
      const heapSnapshot = JSON.stringify(S);
      // Verify queue and identities persist during a reload before processing.
      const oldState = S;
      S = JSON.parse(heapSnapshot);
      migrateWear();
      const restored = S.land.find((c) => c.pile);
      check(
        pileLoads(restored)
          .map((q) => q.uid)
          .sort()
          .join() === ids.join(),
        "stacked unprocessed heap persists",
      );
      S = oldState;
      invalidateRoutes();
      check(recovery(worker), "relay can recover known loose wreck component");
      labor(worker);
      check(
        S.stock[0] === 1 &&
          heaps[0].pile &&
          pileLoads(heaps[0]).length === 1 &&
          S.scrapRecovered === 1,
        "one picked load yields exactly one metal, next remains",
      );
      check(recovery(worker), "remaining bundle remains pickable");
      labor(worker);
      check(
        S.stock[0] === 2 && !heaps[0].pile && S.scrapRecovered === 2,
        "finite heap yields only twice and then disappears",
      );
      check(!recovery(worker) && !salvage(worker), "no repeat harvesting");
      const c = deck(-2, 0);
      c.health = 1;
      c.health = 0;
      wreckBundle("building", c);
      check(
        S.scrapCreated === 2 && S.scrap.length === 0,
        "repair cannot recreate previously salvaged component",
      );
      const finalSave = JSON.stringify(S);
      S = JSON.parse(finalSave);
      migrateWear();
      check(
        S.stock[0] === 2 && S.scrap.length === 0 && S.scrapCreated === 2,
        "reloading processed wrecks cannot recreate them",
      );
      const recovered = {
        created: S.scrapCreated,
        stashed: S.scrapStashed,
        recovered: S.scrapRecovered,
        metal: S.stock[0],
      };
      // A burning mixed heap destroys all remaining finite components,
      // rather than silently losing the additional queued bundles.
      start(2);
      S.debris = [];
      wreckBundle("building", deck(-2, 0));
      wreckBundle("building", deck(0, -2));
      const burnTile = S.land.find((c) => c.t === -1 && !c.road);
      for (const q of S.scrap.splice(0)) putPile(burnTile, q);
      burnTile.pile.fuel = 0.001;
      burnTile.fire = 0.95;
      hazardStep(S.age + 1);
      ownership();
      check(
        !burnTile.pile &&
          S.scrapDestroyed === 2 &&
          S.burned === 2 &&
          !S.stock.some(Boolean),
        "fire consumes both queued components without awarding materials",
      );
      // Replacement removes the old visible chassis slot, not its separate
      // salvage component or the remaining worker's exclusive ownership.
      start(4);
      S.debris = [];
      S.timer = 1000;
      const retiring = S.bots[0];
      retiring.health = 0.000001;
      addBot(0, 0);
      liveBots()[1].time = 1;
      update(0.025);
      const retiredBundle = S.scrap.find((q) => q.sourceId === retiring.unitId);
      check(retiredBundle, "retired chassis has finite salvage");
      addBot(0, 0);
      check(
        !S.bots.includes(retiring) && S.scrap.includes(retiredBundle),
        "replacement cannot delete recoverable material",
      );
      ownership();
      return recovered;
    });
    console.log(result);
    assert.deepEqual(errors, []);
    console.log(
      "PASS · collapsed builds and robots, unique salvage, physical jobs, finite pile recovery, migration",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
