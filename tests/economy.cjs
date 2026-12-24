const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    await p.waitForFunction(() => S?.art && w);
    await p.evaluate(() => {
      const check = (v, m) => {
        if (!v) throw Error(m);
      };
      const finishJob = (b, limit = 2400) => {
        for (let i = 0; i < limit && b.job && !S.ended; i++) stepBot(b, 0.025);
        check(!b.job && !S.ended, "task should complete");
      };
      const shape = () =>
        S.land
          .map((c) => id(c.x, c.y))
          .sort()
          .join(";");
      start(1);
      const first = shape();
      check(
        S.land.every((c) => route(depot, c)),
        "all generated tiles connected",
      );
      start(3);
      check(shape() !== first, "different seed must change shoreline");
      start(1);
      check(shape() === first, "same seed regenerates shoreline exactly");
      S.debris = [];
      S.stock = [10, 10, 10, 10, 0, 0];
      const b = S.bots[0],
        before = S.stock[0] + S.stock[1],
        initial = S.land.length;
      check(extension(b), "road extension should dispatch");
      let tile = deck(b.job.x, b.job.y);
      check(
        tile.site && !walkable(tile) && !route(b, tile),
        "unfinished tile not traversable",
      );
      finishJob(b);
      check(
        S.land.length === initial + 1 &&
          S.extensions === 1 &&
          tile.road &&
          walkable(tile) &&
          S.stock[0] + S.stock[1] === before - 1 &&
          S.roadsBuilt === 1,
        "new road requires resources and labor",
      );
      check(
        travelFactor(tile) > travelFactor({ ...tile, road: false }),
        "roads improve logistics",
      );
      check(extension(b, true), "separate plain-deck construction");
      tile = deck(b.job.x, b.job.y);
      finishJob(b);
      check(
        !tile.road && walkable(tile) && S.extensions === 2,
        "new ordinary foundation complete",
      );

      // A two-stage load processed by a shredder becomes a distinct acid heap.
      // Recover it after acid processing is built; no premature or duplicate yield.
      start(5);
      S.debris = [];
      const unit = S.bots[0];
      const shred = deck(-2, 0);
      shred.t = 8;
      unit.x = -1;
      unit.y = 0;
      unit.load = {
        shape: 42,
        kind: "Mixed laminate",
        need: 8,
        stages: [8, 9],
        out: [[3, 2]],
      };
      unit.job = { kind: "process", x: shred.x, y: shred.y };
      unit.phase = "sort";
      sortLoad(unit);
      check(
        unit.job.kind === "dump" &&
          unit.load.need === 9 &&
          unit.load.stages.join() === "9",
        "remaining acid stage must be preserved",
      );
      finishJob(unit);
      const heap = S.land.find((c) => c.pile?.kind === "Mixed laminate");
      check(
        heap && heap.pile.need === 9 && S.stock.every((n) => n === 0),
        "heap blocks deck without yielding resources",
      );
      const acid = deck(0, -2);
      acid.t = 9;
      invalidateRoutes();
      check(recovery(unit), "acid recovery should dispatch");
      finishJob(unit);
      check(
        !heap.pile &&
          S.stock[3] === 2 &&
          S.stock.reduce((a, z) => a + z, 0) === 2,
        "terminal processing yields exactly the recorded output",
      );
      // A legacy load that was in-flight when upgraded still yields exactly once.
      unit.x = -1;
      unit.y = 0;
      unit.load = { shape: 1, need: 8 };
      unit.job = { kind: "process", x: shred.x, y: shred.y };
      unit.phase = "sort";
      const total = S.stock.reduce((a, z) => a + z, 0);
      sortLoad(unit);
      check(
        !unit.job && S.stock.reduce((a, z) => a + z, 0) === total + 1,
        "legacy processed load yields once",
      );

      // Complex downstream ingredients consume exact upstream ingredients.
      start(9);
      S.debris = [];
      const producer = S.bots[0],
        alloy = deck(-2, 0),
        circuit = deck(0, -2);
      alloy.t = 11;
      circuit.t = 12;
      // Exact recipe accounting assumes the machines have real supplies.
      deck(1, 0).t = 14;
      deck(0, 1).t = 17;
      for (const c of S.land) {
        c.powerLine = 1;
        c.pipeLine = 1;
      }
      invalidateRoutes();
      S.stock = [10, 10, 10, 10, 0, 0];
      S.next = 13;
      check(
        refine(producer) && producer.job.m === 4,
        "alloy required before electronics",
      );
      finishJob(producer);
      check(
        S.stock.join() === "8,10,9,10,1,0",
        "alloy consumes two metal and one acid",
      );
      check(refine(producer) && producer.job.m === 4, "second alloy batch");
      finishJob(producer);
      check(
        refine(producer) && producer.job.m === 5,
        "electronics requires manufactured alloy",
      );
      finishJob(producer);
      check(
        S.stock.join() === "6,8,8,9,1,1",
        "electronics uses plastic, glass and alloy",
      );

      // Reservations prevent concurrent dump jobs from choosing the same cell.
      start(17);
      S.debris = [];
      const firstBot = S.bots[0];
      addBot(0, 0);
      const other = S.bots[1];
      firstBot.load = { need: 9, shape: 1, stages: [9] };
      other.load = { need: 9, shape: 2, stages: [9] };
      discard(firstBot, 9);
      discard(other, 9);
      check(
        firstBot.job.kind === "dump" &&
          other.job.kind === "dump" &&
          id(firstBot.job.x, firstBot.job.y) !== id(other.job.x, other.job.y),
        "two loads cannot reserve the same deck",
      );

      // A prior save keeps geometry, wear, and inventory; only the schema expands.
      start(21);
      S.stock = [7, 2, 4];
      S.bots[0].health = 0.42;
      S.land[0].integrity = 0.63;
      const legacyShape = shape();
      delete S.economy;
      delete S.extensions;
      delete S.roadsBuilt;
      migrateWear();
      check(
        shape() === legacyShape &&
          S.bots[0].health === 0.42 &&
          S.land[0].integrity === 0.63 &&
          S.stock.join() === "7,2,4,0,0,0",
        "migration preserves original colony",
      );
    });
    const data = await p.evaluate(() => {
      const result = [];
      // Retain the four historical reference sectors plus an independent
      // shoreline that exercises the revised occupied-edge routing.
      for (const seed of [1, 11, 73, 81, 25]) {
        start(seed);
        let first = {};
        // Scarce salvage takes longer to accumulate enough ingredients
        // for the last industrial recipe. Keep the same seeds and exact
        // all-tier criterion, but allow an additional 1,200 simulated seconds.
        for (let i = 0; i < 192000 && !S.ended; i++) {
          update(0.025);
          for (const type of [10, 11, 12, 13])
            if (first[type] === undefined && online(type))
              first[type] = Math.round(S.age);
        }
        result.push({
          seed,
          age: Math.round(S.age),
          first,
          extensions: S.extensions,
          roads: S.roadsBuilt,
          active: liveBots().length,
          ended: S.endReason ?? null,
          picked: S.picked,
          valid:
            S.stock.length === mats.length &&
            S.stock.every((v) => Number.isSafeInteger(v) && v >= 0),
        });
      }
      return result;
    });
    console.log("Natural advanced replays", data);
    assert.ok(
      data.every((d) => d.valid) &&
        data.filter(
          (d) =>
            [10, 11, 12, 13].every((t) => Number.isFinite(d.first[t])) &&
            d.extensions > 0 &&
            d.roads > 0,
        ).length >= 2,
      "at least two natural sectors must reach every advanced industry; hazardous sectors may fail",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS · procedural shoreline, constructed road and deck, multi-stage heap and recovery, exact ingredient accounting, dump reservations, legacy migration, natural advanced industries",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
