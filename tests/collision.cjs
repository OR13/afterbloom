const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 900, height: 700 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    await p.waitForFunction(() => S?.art && w);
    const result = await p.evaluate(() => {
      const check = (condition, label) => {
        if (!condition) throw Error(label);
      };
      start(1);
      const unit = S.bots[0],
        relay = deck(0, 0);
      const path = route(unit, relay);
      check(
        path && path.every((n) => traversable(deck(n.x, n.y))),
        "relay route avoids its own foundation",
      );
      const end = path.at(-1) ?? unit;
      check(
        Math.abs(end.x - relay.x) + Math.abs(end.y - relay.y) === 1,
        "service frontage is adjacent",
      );
      // Multiple jobs dispatched in one tick can share a route origin
      // and destination, but not the mutable list of remaining waypoints.
      // Completing one edge must not remove another robot's unfinished
      // corner; otherwise that robot travels diagonally through a tile.
      const sibling = bot(unit.x, unit.y);
      S.bots.push(sibling);
      const goal = S.land.find(c => traversable(c) && route(unit,c)?.length >= 3);
      check(goal, "route-sharing fixture has a multi-edge destination");
      job(unit, {kind:"pave",x:goal.x,y:goal.y}, goal);
      job(sibling, {kind:"pave",x:goal.x,y:goal.y}, goal);
      const originalPath = JSON.stringify(sibling.path);
      const first = unit.path[0], length = unit.path.length;
      unit.from = {x:unit.x,y:unit.y};
      unit.x = first.x + 0.001 * (unit.from.x-first.x);
      unit.y = first.y + 0.001 * (unit.from.y-first.y);
      stepBot(unit, 0.025);
      check(unit.path.length === length-1 && JSON.stringify(sibling.path) === originalPath,
        "shared origin and destination have independent in-flight waypoints");
      const trimmed = route(sibling,goal);
      trimmed.pop();
      check(JSON.stringify(route(sibling,goal)) === originalPath && JSON.stringify(sibling.path) === originalPath,
        "service-frontage trimming cannot mutate the route cache or active jobs");
      start(7);
      // A construction site may not occupy a robot or its route, even while
      // the worker has not yet arrived. Ruins remain structural obstructions.
      S.debris = [];
      const worker = S.bots[0],
        target = deck(1, 1);
      check(!canOccupy(target), "occupied deck not buildable");
      const frontier = S.land.find((c) => canOccupy(c));
      check(frontier, "a real buildable site exists");
      job(worker, { kind: "pave", x: frontier.x, y: frontier.y }, frontier);
      check(!canOccupy(frontier), "active route not buildable");
      // Reserve the departure centre until an edge traversal finishes:
      // hazard-induced rerouting may still need to retreat along that edge.
      worker.from = { x: frontier.x, y: frontier.y };
      worker.path = [];
      worker.access = null;
      check(!canOccupy(frontier), "in-flight departure centre is reserved");

      idle(worker);
      frontier.t = 3;
      frontier.health = 0;
      invalidateRoutes();
      check(
        route(worker, frontier)?.every(
          (n) => n.x !== frontier.x || n.y !== frontier.y,
        ),
        "ruin never becomes a path",
      );
      check(canOccupy(frontier), "ruin can be refurbished in same footprint");
      frontier.site = true;
      frontier.health = 1;
      invalidateRoutes();
      check(
        route(worker, frontier)?.every(
          (n) => n.x !== frontier.x || n.y !== frontier.y,
        ),
        "construction never becomes a path",
      );
      // Old live saves may place a robot inside the relay, with material
      // already collected. Migrate its coordinates without deleting cargo.
      start(19);
      delete S.occupancy;
      const old = S.bots[0];
      Object.assign(old, {
        x: 0,
        y: 0,
        job: { kind: "haul", uid: -1 },
        phase: "sort",
        time: 0.7,
        path: [],
        load: { shape: 21, need: 0, stages: [], out: [[0, 1]] },
      });
      migrateWear();
      check(
        traversable(deck(old.x, old.y)) && old.load.out[0][1] === 1,
        "legacy in-flight load intact outside building",
      );
      const before = S.stock[0];
      for (let i = 0; i < 1800 && old.job; i++) stepBot(old, 0.025);
      check(
        S.stock[0] === before + 1 && !old.job,
        "legacy relay service credits exactly once",
      );
      // An older saved route can approach and cross the relay before
      // sorting. Reroute a fractional in-transit unit and conserve cargo.
      start(19);
      delete S.occupancy;
      const transit = S.bots[0];
      Object.assign(transit, {
        x: 1,
        y: 0.4,
        job: { kind: "haul", uid: -1 },
        phase: "return",
        time: 0,
        path: [
          { x: 1, y: 0 },
          { x: 0, y: 0 },
        ],
        load: { shape: 31, need: 0, stages: [], out: [[1, 2]] },
      });
      const prior = JSON.stringify(transit.load),
        stockBefore = S.stock[1];
      migrateWear();
      check(
        traversable(deck(transit.x, transit.y)) &&
          transit.path.every((n) => traversable(deck(n.x, n.y))) &&
          JSON.stringify(transit.load) === prior,
        "fractional legacy route rerouted without cargo loss",
      );
      for (let i = 0; i < 1800 && transit.job; i++) stepBot(transit, 0.025);
      check(
        !transit.job && S.stock[1] === stockBefore + 2,
        "rerouted legacy cargo credited exactly once",
      );
      const observations = [];
      for (const seed of [1, 3, 11, 19, 25, 42, 73, 81]) {
        start(seed);
        let collision = 0,
          pending = 0,
          diagonal = 0;
        for (let i = 0; i < 144000 && !S.ended; i++) {
          const prev = new Map(S.bots.map((b) => [b, { x: b.x, y: b.y }]));
          update(0.025);
          // Sample the finite salvage ledger during long autonomous runs,
          // including interruption, stacked heaps, recovery and fire loss.
          if (i % 40 === 0 || S.ended) {
            const bundles = [
              ...S.scrap,
              ...S.bots.map((b) => b.load).filter(Boolean),
              ...S.land.flatMap(pileLoads),
            ].filter((q) => q.origin);
            const ids = bundles.map((q) => q.uid);
            check(
              new Set(ids).size === ids.length,
              "duplicate live scrap custody seed " + seed,
            );
            check(
              ids.length + S.scrapRecovered + S.scrapDestroyed ===
                S.scrapCreated,
              "natural scrap conservation seed " + seed + " time " + S.age,
            );
          }
          for (const b of S.bots) {
            const c = deck(Math.round(b.x), Math.round(b.y));
            if (c?.t >= 0) collision++;
            if (b.path?.some((n) => deck(n.x, n.y)?.t >= 0)) pending++;
            const old = prev.get(b);
            if (
              old &&
              alive(b) &&
              Math.abs(old.x - b.x) > 1e-7 &&
              Math.abs(old.y - b.y) > 1e-7
            )
              diagonal++;
          }
        }
        observations.push({
          seed,
          age: Math.round(S.age),
          collision,
          pending,
          diagonal,
          picked: S.picked,
          buildings: S.land.filter((c) => c.t >= 3 && !c.site).length,
          bots: liveBots().length,
          scrapCreated: S.scrapCreated,
          scrapRecovered: S.scrapRecovered,
          scrapDestroyed: S.scrapDestroyed,
        });
      }
      return observations;
    });
    console.log(JSON.stringify(result));
    assert(
      result.every(
        (x) => x.collision === 0 && x.pending === 0 && x.diagonal === 0,
      ),
      "no actual or planned clipping, no diagonal shortcuts",
    );
    assert(
      result.filter((x) => x.buildings >= 5).length >= 6,
      "autonomous colony retains progression",
    );
    assert.deepEqual(errors, []);
    console.log("Collision regression passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
