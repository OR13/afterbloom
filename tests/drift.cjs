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
          original.length >= 6 &&
            S.debris.every(
              (d) => d.drift && !d.claimed && d.shoreX === undefined,
            ),
          "initial pieces spawn at sea",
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
        for (let i = 0; i < 4800; i++) {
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
              check(step <= 0.65, "drift trajectory must not jump");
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
          S.driftLanded > 0 && firstLand > 5,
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
