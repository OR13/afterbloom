// Small, bounded browser playtests: no injected stock, buildings or wear.
// Run with the local index.html or give a deployment URL.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1200, height: 850 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    await p.waitForFunction(() => typeof S !== "undefined" && S?.art && w);
    const seeds = [1, 3, 11, 19, 25, 42];
    const run = async (seed) =>
      p.evaluate((seed) => {
        start(seed);
        const initial = S.land.length;
        const shape = S.land
          .map((c) => id(c.x, c.y))
          .sort()
          .join(";");
        const initialIds = new Set(S.land.map((c) => id(c.x, c.y)));
        const initialRoads = S.land.filter((c) => c.road && !c.site).length;
        let firstSecond = null;
        let firstRoad = null;
        let firstAdvanced = null;
        let firstCircuit = null;
        let expanded = false;
        let valid = true;
        let maxBacklog = 0;
        for (let i = 0; i < 144000 && !S.ended; i++) {
          update(0.025);
          if (i % 200 === 0) {
            valid &&=
              S.stock.length === mats.length &&
              S.stock.every((v) => Number.isSafeInteger(v) && v >= 0) &&
              new Set(S.land.map((c) => id(c.x, c.y))).size === S.land.length &&
              S.bots.every((b) => Number.isFinite(b.x) && Number.isFinite(b.y));
          }
          if (firstSecond === null && liveBots().length > 1)
            firstSecond = Math.round(S.age);
          if (
            firstRoad === null &&
            S.land.some(
              (c) => c.road && !c.site && !initialIds.has(id(c.x, c.y)),
            )
          )
            firstRoad = Math.round(S.age);
          if (
            firstAdvanced === null &&
            S.land.some((c) => c.t >= 10 && c.t <= 13 && !c.site)
          )
            firstAdvanced = Math.round(S.age);
          if (firstCircuit === null && online(12))
            firstCircuit = Math.round(S.age);
          expanded ||= S.land.some(
            (c) => !c.site && !initialIds.has(id(c.x, c.y)),
          );
          maxBacklog = Math.max(maxBacklog, S.blocked - S.cleared);
        }
        return {
          seed,
          shape,
          initial,
          final: S.land.length,
          initialRoads,
          roads: S.land.filter((c) => c.road && !c.site).length,
          expanded,
          firstRoad,
          firstSecond,
          firstAdvanced,
          firstCircuit,
          age: Math.round(S.age),
          live: liveBots().length,
          ended: S.ended ? (S.endReason ?? "unknown") : null,
          built: S.placed,
          picked: S.picked,
          cleared: S.cleared,
          maxBacklog,
          types: [...new Set(S.land.map((c) => c.t))].sort((a, b) => a - b),
          stock: S.stock,
          valid,
        };
      }, seed);
    const rows = [];
    for (const seed of seeds) {
      const row = await run(seed);
      console.log(JSON.stringify(row));
      rows.push(row);
    }
    assert.ok(
      rows.every((r) => r.valid),
      "no negative/undefined material or overlapping cells",
    );
    assert.ok(
      new Set(rows.map((r) => r.shape)).size >= 5,
      "procedural sectors must differ",
    );
    assert.ok(
      rows.filter((r) => r.expanded).length >= 3,
      "several colonies should extend their shore",
    );
    assert.ok(
      rows.filter((r) => r.firstRoad !== null).length >= 3,
      "new roads must be constructed",
    );
    assert.ok(
      rows.some((r) => r.firstSecond !== null),
      "replacement must be achievable in natural play",
    );
    assert.ok(
      rows.filter((r) => r.firstAdvanced !== null).length >= 4,
      "advanced factories must be reachable naturally",
    );
    assert.ok(
      rows.filter((r) => r.firstCircuit !== null).length >= 2,
      "layered circuit recipes must be reachable naturally",
    );
    const again = await run(seeds[0]);
    assert.deepEqual(again, rows[0], "same seed must replay deterministically");
    assert.deepEqual(errors, []);
    console.log(
      "PASS · procedural sectors, natural building and road expansion, deterministic replay, model invariants",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
