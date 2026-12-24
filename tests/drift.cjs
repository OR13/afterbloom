const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    await p.waitForFunction(() => S?.art && w);
    const result = await p.evaluate(() => {
      const check = (a, m) => {
        if (!a) throw Error(m);
      };
      const observations = [];
      const layouts = new Set();
      for (const seed of [1, 3, 11, 19, 25, 42]) {
        start(seed);
        const roads = S.land.filter((c) => c.road);
        const reached = new Set([id(roads[0].x, roads[0].y)]);
        const todo = [roads[0]];
        while (todo.length)
          for (const [x, y] of adjacent(todo.pop())) {
            const c = deck(x, y),
              k = id(x, y);
            if (c?.road && !reached.has(k)) {
              reached.add(k);
              todo.push(c);
            }
          }
        check(
          reached.size === roads.length &&
            roads.some((c) => c.x !== 0 && c.y !== 0),
          "initial paths are connected and meander away from a cross",
        );
        layouts.add([...reached].sort().join(";"));
        const original = S.debris.map((d) => ({ uid: d.uid, x: d.x, y: d.y }));
        check(
          original.length === 4 &&
            S.debris.every(
              (d) => d.drift && !d.claimed && d.shoreX === undefined,
            ),
          "four scarce initial pieces spawn at sea",
        );
        check(
          S.debris.every((d) =>
            S.land.every(
              (c) => Math.hypot(d.drift.u - c.x, d.drift.v - c.y) > 3.9,
            ),
          ),
          "new trash starts well offshore",
        );
        intercept(S.bots[0]);
        check(!S.bots[0].job, "cannot claim floating load");
        const history = new Map();
        let maxStep = 0,
          firstLand = null;
        for (let i = 0; i < 8000; i++) {
          const prior = new Map(
            S.debris.map((d) => [d.uid, { x: d.x, y: d.y, beached: !d.drift }]),
          );
          S.age += 0.025;
          advanceDrift(0.025);
          const faces = new Set();
          for (const d of S.debris) {
            const old = prior.get(d.uid);
            if (old) {
              const step = Math.hypot(d.x - old.x, d.y - old.y);
              maxStep = Math.max(maxStep, step);
              check(step <= 0.25, "drift trajectory must not jump");
              if (old.beached)
                check(step === 0, "beached salvage remains grounded");
            }
            check(
              d.need === undefined &&
                d.out === undefined &&
                d.stages === undefined,
              "cargo contents hidden before sorting",
            );
            if (d.drift) {
              check(
                !deck(Math.round(d.drift.u), Math.round(d.drift.v)),
                "offshore path stays in water",
              );
            } else {
              firstLand ??= S.age;
              const c = deck(d.shoreX, d.shoreY),
                [dx, dy] = dirs[d.shoreSide];
              check(
                c && c.t === -1 && !deck(c.x + dx, c.y + dy),
                "landed on an exposed real deck",
              );
              const key = id(c.x, c.y) + "," + d.shoreSide;
              check(!faces.has(key), "one salvage per beach face");
              faces.add(key);
              history.set(d.uid, { x: d.x, y: d.y });
            }
          }
        }
        check(
          S.driftLanded > 0 && firstLand > 10,
          "physical journey takes time",
        );
        check(
          S.driftLanded + S.escaped === original.length,
          "all initial loads accounted for as escaped or stranded",
        );
        check(!S.stock.some(Boolean), "drift cannot mint inventory");
        observations.push({
          seed,
          firstLand: +firstLand.toFixed(2),
          landed: S.driftLanded,
          escaped: S.escaped,
          maxStep: +maxStep.toFixed(3),
        });
      }
      check(
        observations.some((o) => o.escaped > 0),
        "some debris drifts past and escapes",
      );
      check(layouts.size >= 5, "seeded camp paths are distinct");
      // Storm winds accelerate the same physical debris; its random choices
      // must never perturb the material recipe RNG.
      start(8);
      const originalSeed = S.seed;
      spawn();
      check(
        S.seed === originalSeed,
        "drift random stream is isolated from recovery",
      );
      const weatherSave = JSON.stringify(S);
      const primaryTravel = (severity) => {
        S = JSON.parse(weatherSave);
        S.weather.severity = severity;
        const d = S.debris[0],
          f = d.drift,
          before = f.du ? f.u : f.v;
        S.age += 0.025;
        advanceDrift(0.025);
        return Math.abs((f.du ? f.u : f.v) - before);
      };
      check(
        primaryTravel(0.95) > primaryTravel(0.05),
        "storm accelerates current",
      );
      // Mid-drift save restores exact state, position and heading, and
      // retains both landed and unlanded pieces without duplicate claims.
      start(9);
      S.age += 0.025;
      advanceDrift(0.025);
      const saved = JSON.stringify(S),
        flight = JSON.stringify(S.debris);
      S = JSON.parse(saved);
      migrateWear();
      check(
        JSON.stringify(S.debris) === flight &&
          S.driftSeed === JSON.parse(saved).driftSeed,
        "new save keeps exact moving trajectory",
      );
      S.age += 0.025;
      advanceDrift(0.025);
      check(
        JSON.stringify(S.debris) !== flight,
        "restored offshore motion resumes",
      );
      // Previous versions' saves may have an old fast trajectory. Slow it
      // without deleting, re-spawning, claiming or moving any floating piece.
      start(9);
      const before = S.debris[0];
      before.drift.speed = 0.6;
      const coords = [before.x,before.y,before.drift.u,before.drift.v];
      const uid = before.uid;
      const oldDriftSeed = S.driftSeed;
      const ledger = () => JSON.stringify([
        S.debris.map(d=>[d.uid,d.claimed,d.shoreX,d.shoreY]),
        S.driftSpawned,S.driftLanded,S.escaped,S.stock
      ]);
      const oldLedger=ledger();
      migrateWear();
      const converted = S.debris.find(d=>d.uid===uid);
      check(
        JSON.stringify([converted.x,converted.y,converted.drift.u,converted.drift.v]) === JSON.stringify(coords) &&
          converted.drift.speed >= 0.24 && converted.drift.speed <= 0.36 &&
          S.driftSeed===oldDriftSeed && ledger()===oldLedger,
        "fast legacy drift slows without moving or deleting salvage"
      );
      const newTrajectory=JSON.stringify(converted.drift);
      migrateWear();
      check(JSON.stringify(converted.drift)===newTrajectory,"migration is idempotent");
      start(23);
      for(let k=0;k<30;k++)spawn();
      check(S.debris.filter(d=>d.drift).length===8,"eight-object floating traffic ceiling");
      const beforeSpawn=S.driftSpawned;
      const beforeStock=JSON.stringify(S.stock);
      check(!spawn() && S.driftSpawned===beforeSpawn && JSON.stringify(S.stock)===beforeStock,
        "full offshore lanes neither spawn nor mint cargo");
      // Tidal interval is a real simulation timer and does not depend on
      // renderer frame rate or camera; no forced extra incoming debris.
      start(23);
      S.timer=0.025;
      update(0.025);
      check(S.timer>=8.6&&S.timer<=12.9,"sparse recurring tide interval");
      return observations;
    });
    console.log(result);
    assert.deepEqual(errors, []);
    console.log(
      "PASS · offshore distance, continuous drift, physical landing, escape, unique faces, hidden cargo, stationary shore and in-flight migration",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
