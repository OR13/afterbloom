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
    const result = await p.evaluate(() => {
      const check = (v, m) => {
        if (!v) throw Error(m);
      };
      const finishJob = (b, limit = 2400) => {
        for (let i = 0; i < limit && b.job && !S.ended; i++) stepBot(b, 0.025);
        check(!b.job && !S.ended, "dispatched job should complete");
      };
      start(7);
      check(
        S.land.length >= 34 && S.land.every((c) => route(depot, c)),
        "larger initial island must be connected",
      );
      // Resolve the real incoming tide without advancing the crew or wear.
      for (let i = 0; i < 8000 && S.debris.some((d) => d.drift); i++) {
        S.age += 0.025;
        advanceDrift(0.025);
      }
      check(
        S.debris.length >= 2 &&
          S.debris.every((d) => {
            const side = dirs[d.shoreSide];
            return (
              deck(d.shoreX, d.shoreY) &&
              !deck(d.shoreX + side[0], d.shoreY + side[1]) &&
              d.v === 0 &&
              Number.isFinite(wave(d))
            );
          }),
        "initial drift reaches exposed shoreline",
      );
      const inlet = S.land.find(
        (c) => adjacent(c).filter(([x, y]) => !deck(x, y)).length === 1,
      );
      const inland = S.land.find((c) =>
        adjacent(c).every(([x, y]) => deck(x, y)),
      );
      check(
        inlet &&
          inland &&
          coastalSite(16, inlet) &&
          coastalSite(17, inlet) &&
          !coastalSite(16, inland) &&
          !coastalSite(17, inland),
        "wave and intake sites require water",
      );
      const priorType = inlet.t;
      inlet.t = 17;
      const [ix, iy] = adjacent(inlet).find(([x, y]) => !deck(x, y));
      check(
        !preservesIntake({ x: ix, y: iy }),
        "extension preserves the last seaward face",
      );
      inlet.t = priorType;
      invalidateRoutes();
      const stationary = S.debris.map((d) => [d.uid, d.x, d.y]);
      S.timer = 100;
      S.bots[0].time = 100;
      for (let i = 0; i < 40; i++) update(0.025);
      check(
        JSON.stringify(S.debris.map((d) => [d.uid, d.x, d.y])) ===
          JSON.stringify(stationary),
        "beached debris holds position",
      );
      const first = S.bots[0];
      first.time = 0;
      addBot(0, 0);
      const second = S.bots[1];
      intercept(first);
      intercept(second);
      check(
        first.job?.kind === "haul" &&
          second.job?.kind === "haul" &&
          first.job.uid !== second.job.uid,
        "robots must reserve distinct beach loads",
      );
      const firstUID = first.job.uid,
        before = S.debris.length;
      abandon(second);
      check(
        !S.debris.find((d) => d.uid !== firstUID && d.claimed),
        "abandon releases other reservation",
      );
      for (let i = 0; i < 1200 && !first.load; i++) stepBot(first, 0.025);
      check(
        first.load &&
          S.debris.length === before - 1 &&
          !S.debris.some((d) => d.uid === firstUID),
        "physical haul removes exactly one beached piece",
      );
      check(
        first.load.need === undefined,
        "contents remain unknown until sorting",
      );

      start(8);
      S.debris = [];
      const b = S.bots[0],
        generator = deck(-2, 0),
        hub = deck(0, -2),
        consumer = deck(1, 0),
        linkA = deck(-1, 0),
        linkB = deck(0, -1),
        junction = deck(0, 0);
      generator.t = 14;
      hub.t = 17;
      consumer.t = 11;
      // Sources and consumers alone do not magically distribute anything.
      invalidateRoutes();
      check(
        !operational(consumer) &&
          !networkStatus(consumer).powered &&
          !networkStatus(consumer).piped,
        "unconnected factory must remain offline",
      );
      check(
        operational(generator) && operational(hub) && operational(junction),
        "sources and starter relay bootstrap without utilities",
      );
      S.stock = [20, 20, 10, 0, 0, 0];
      const inventory = S.stock.slice();
      for (let i = 0; i < 20 && !operational(consumer); i++) {
        check(
          utilityWork(b),
          "network planner should dispatch missing segment",
        );
        finishJob(b);
      }
      check(
        operational(consumer) && S.powerLinesBuilt > 0 && S.pipesBuilt > 0,
        "autonomous utility jobs restore functional networks",
      );
      check(
        S.stock[0] === inventory[0] - S.powerLinesBuilt &&
          S.stock[1] === inventory[1] - S.pipesBuilt,
        "line and pipe installation charges exact resources",
      );
      // Force a deterministic articulated connection for precise failure tests.
      for (const c of S.land) {
        delete c.powerLine;
        delete c.pipeLine;
      }
      for (const c of [linkA, junction, consumer]) c.powerLine = 1;
      for (const c of [linkB, junction, consumer]) c.pipeLine = 1;
      invalidateRoutes();
      check(
        operational(consumer) && processor(b, 11) === consumer,
        "verified connected consumer",
      );
      linkA.powerLine = 0;
      invalidateRoutes();
      check(
        !networkStatus(consumer).powered &&
          networkStatus(consumer).piped &&
          !processor(b, 11),
        "severed cable independently stops production",
      );
      const priorMetal = S.stock[0],
        priorRepair = S.utilityRepairs;
      check(
        utilityWork(b) &&
          b.job.kind === "utilityRepair" &&
          b.job.field === "powerLine",
        "broken cable has actual repair task",
      );
      finishJob(b);
      check(
        operational(consumer) &&
          S.stock[0] === priorMetal - 1 &&
          S.utilityRepairs === priorRepair + 1,
        "paid cable repair restores power",
      );
      linkB.pipeLine = 0;
      invalidateRoutes();
      check(
        networkStatus(consumer).powered &&
          !networkStatus(consumer).piped &&
          !processor(b, 11),
        "broken pipe independently halts the factory",
      );
      check(
        utilityWork(b) && b.job.field === "pipeLine",
        "pipe repair planned",
      );
      finishJob(b);
      check(operational(consumer), "pipe repaired by robot");

      // Capacity matters even when connectivity is physically sound.
      generator.health = 0.01;
      invalidateRoutes();
      check(
        networkStatus(consumer).powerConnected &&
          !networkStatus(consumer).powered,
        "connected underpowered factory must still be disabled",
      );
      const waveCell = deck(1, 1);
      waveCell.t = 16;
      invalidateRoutes();
      check(operational(consumer), "connected wave supply adds capacity");
      const solarCell = deck(0, 1);
      solarCell.t = 15;
      const output = [0, 170, 345, 520, 690].map((a) => {
        S.age = a;
        return generatorOutput(solarCell);
      });
      check(
        Math.max(...output) > 0 && Math.min(...output) === 0,
        "solar production varies with deterministic day cycle",
      );
      // A solar bus is still physically connected at night, even with no wattage.
      waveCell.t = -1;
      solarCell.t = -1;
      generator.t = 15;
      generator.health = 1;
      S.age = 800;
      invalidateRoutes();
      check(
        generatorOutput(generator) === 0 &&
          networkStatus(consumer).powerConnected &&
          !networkStatus(consumer).powered,
        "solar night is capacity failure, not a disconnected bus",
      );
      generator.t = 14;
      waveCell.t = 16;
      solarCell.t = 15;
      S.age = 0;
      invalidateRoutes();
      const priorLine = consumer.powerLine,
        priorPipe = consumer.pipeLine;
      b.time = 100;
      S.timer = 100;
      update(10);
      check(
        consumer.powerLine < priorLine && consumer.pipeLine < priorPipe,
        "both utility networks corrode independently",
      );

      // Legacy floating save migrates in place, keeping all salvage and stock.
      start(23);
      S.stock = [7, 5, 3, 2, 1, 0];
      S.debris = [
        { uid: 801, shape: 21, x: -200, side: 1, v: 20, claimed: true },
        { uid: 802, shape: 22, x: 250, side: -1, v: 15, claimed: false },
      ];
      S.bots[0].job = { kind: "haul", uid: 801 };
      delete S.economy;
      const landCount = S.land.length;
      migrateWear();
      check(
        S.land.length === landCount &&
          S.stock.join() === "7,5,3,2,1,0" &&
          S.debris.map((d) => d.shape).join() === "21,22" &&
          S.debris.every((d) => !d.claimed && Number.isInteger(d.shoreX)) &&
          !S.bots[0].job,
        "migration keeps inventory and makes old loads reachable",
      );
      return {
        initial: S.land.length,
        networks: "power/pipe failure and paid repair",
        salvage: "stationary and conserved",
      };
    });
    assert.deepEqual(errors, []);
    console.log("PASS · infrastructure", result);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
