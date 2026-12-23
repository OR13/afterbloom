const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    // This is a deterministic simulation fixture. Suppress automatic browser
    // frame ticks before loading and reloading so hazards cannot legitimately
    // advance between storing a snapshot and asserting exact restoration.
    await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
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
        check(!b.job && !S.ended, "hazard response must finish");
      };
      const weatherReplay = (seed) => {
        start(seed);
        const phases = [{ ...S.weather }];
        for (let i = 0; i < 4; i++) {
          weatherStep(S.weather.until + 1);
          phases.push({ ...S.weather });
        }
        return phases;
      };
      const phases = weatherReplay(17);
      check(
        phases
          .slice(0, 4)
          .map((w) => w.phase)
          .join() === "calm,rain,storm,calm" &&
          phases[0].severity < phases[1].severity &&
          phases[1].severity < phases[2].severity,
        "weather alternates into a stronger seeded storm and back",
      );
      check(
        JSON.stringify(phases) === JSON.stringify(weatherReplay(17)),
        "weather replay deterministic",
      );

      start(8);
      S.debris = [];
      const coast = S.land.find((c) => shoreExposure(c) >= 2),
        inland = S.land.find((c) => shoreExposure(c) === 0);
      check(coast && inland, "coastal and sheltered cells available");
      coast.t = 3;
      inland.t = 3;
      coast.powerLine = coast.pipeLine = inland.powerLine = inland.pipeLine = 1;
      S.weather = { phase: "storm", severity: 0.95, until: 1000, cycle: 0 };
      invalidateRoutes();
      for (let t = 1; t <= 80; t++) hazardStep(t);
      check(
        coast.integrity < 0.9 &&
          coast.health < 0.93 &&
          coast.powerLine < 1 &&
          coast.pipeLine < 1 &&
          coast.stormDamage > 0 &&
          inland.integrity === 1 &&
          inland.health === 1 &&
          inland.powerLine === 1 &&
          inland.pipeLine === 1,
        "breakers damage exposed structures, deck and utilities; interior sheltered",
      );
      check(S.stormDamage > 0, "storm damage accounted");

      start(5);
      S.weather = { phase: "calm", severity: 0.1, until: 1000, cycle: 0 };
      const scrap = S.debris[0],
        original = S.debris.length;
      check(beachDebris(scrap), "fixture starts with stranded dry trash");
      scrap.fire = 0.95;
      scrap.fuel = 0.035;
      for (let i = 1; i <= 10; i++) hazardStep(i);
      check(
        S.debris.length === original - 1 &&
          !S.debris.some((d) => d.uid === scrap.uid) &&
          S.burned >= 1 &&
          S.stock.every((n) => n === 0),
        "unattended trash fire destroys salvage, cannot mint processed stock",
      );
      const doomed = deck(-2, 0);
      doomed.t = 3;
      doomed.health = 0.015;
      doomed.fire = 0.99;
      doomed.powerLine = 0.02;
      for (let i = 11; i < 25; i++) hazardStep(i);
      check(
        doomed.health === 0 &&
          !operational(doomed) &&
          doomed.integrity < 1 &&
          doomed.powerLine === 0,
        "fire can disable building and burn utility connection",
      );

      start(11);
      S.debris = [];
      S.stock = [4, 4, 0, 0, 0, 0];
      const b = S.bots[0],
        relay = deck(0, 0);
      relay.fire = 0.7;
      relay.health = 0.8;
      invalidateRoutes();
      check(
        hazardWork(b, true) && b.job.kind === "extinguish",
        "autonomous crew suppresses dangerous relay fire",
      );
      finishJob(b);
      check(
        !relay.fire &&
          relay.coolUntil > S.age &&
          relay.health === 0.8 &&
          S.suppressed === 1,
        "extinguishing stops fire but does not magically restore damage",
      );
      const road = deck(1, 0);
      road.weeds = 0.97;
      invalidateRoutes();
      check(
        !walkable(road) && !route(depot, road),
        "severe growth blocks a road",
      );
      check(
        hazardWork(b, false) && b.job.kind === "clearGrowth",
        "crew initiates actual growth clearance",
      );
      finishJob(b);
      check(
        road.weeds === 0 &&
          walkable(road) &&
          route(depot, road) &&
          S.growthCleared === 1,
        "clearing requires labor and restores a route",
      );
      relay.contamination = 0.94;
      invalidateRoutes();
      check(!operational(relay), "contaminated machinery stops operation");
      const plastic = S.stock[1];
      check(
        hazardWork(b, false) && b.job.kind === "decontaminate" && b.job.filter,
        "crew initiates filtered cleanup when supplies available",
      );
      finishJob(b);
      check(
        operational(relay) &&
          relay.contamination < 0.1 &&
          S.stock[1] === plastic - 1 &&
          S.decontaminated === 1,
        "filtered cleanup consumes one plastic, improves actual operation",
      );
      S.stock[1] = 0;
      relay.contamination = 0.94;
      invalidateRoutes();
      check(
        hazardWork(b, false) && !b.job.filter,
        "manual cleanup possible without filter, avoids lockout",
      );
      finishJob(b);
      check(
        operational(relay) && relay.contamination > 0.1 && S.stock[1] === 0,
        "manual cleanup takes effort and cannot mint materials",
      );

      start(12);
      for (const d of S.debris) beachDebris(d);
      const hauler = S.bots[0];
      intercept(hauler);
      const claimed = S.debris.find((d) => d.uid === hauler.job.uid);
      claimed.fire = 0.8;
      stepBot(hauler, 0.025);
      check(
        !claimed.claimed &&
          !claimed.hooked &&
          !hauler.load &&
          !hauler.job &&
          S.debris.includes(claimed),
        "ignition during haul cancels safely, leaves salvage and releases reservation",
      );

      // Old saves get new weather from the saved age forward, not retroactive damage.
      start(22);
      S.age = 800;
      S.stock = [2, 4, 6, 1, 2, 3];
      S.bots[0].health = 0.6;
      const originalLand = S.land.length,
        originalCargo = S.debris.length;
      delete S.weather;
      delete S.nextHazard;
      for (const c of S.land) {
        delete c.fire;
        delete c.weeds;
        delete c.contamination;
        delete c.lastVisit;
      }
      migrateWear();
      check(
        S.weather.phase === "calm" &&
          S.weather.until > 800 &&
          S.nextHazard === 801 &&
          S.stock.join() === "2,4,6,1,2,3" &&
          S.land.length === originalLand &&
          S.debris.length === originalCargo &&
          S.bots[0].health === 0.6,
        "migration preserves terrain, inventory, salvage and wear, initializes hazards prospectively",
      );

      // The new history is persisted and replayable.
      S.land[0].weeds = 0.8;
      S.land[0].contamination = 0.7;
      S.land[0].fire = 0.42;
      S.weather = { phase: "storm", severity: 0.91, until: 950, cycle: 2 };
      save();
      return {
        phase: S.weather.phase,
        stormSeverity: S.weather.severity,
        stored: [S.land[0].fire, S.land[0].weeds, S.land[0].contamination],
      };
    });
    await p.reload();
    await p.waitForFunction(() => S?.weather && w);
    const stored = await p.evaluate(() => ({
      phase: S.weather.phase,
      stormSeverity: S.weather.severity,
      stored: [S.land[0].fire, S.land[0].weeds, S.land[0].contamination],
    }));
    assert.deepEqual(stored, result);
    assert.deepEqual(errors, []);
    console.log(
      "PASS · seeded weather, storm exposure, destructive trash fires, real suppression and decontamination, overgrowth, safe haul cancellation, migration and persisted hazards",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
