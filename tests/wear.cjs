const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    await p.waitForFunction(() => typeof S !== "undefined" && S?.art && w);
    await p.evaluate(() => {
      start(19);
      S.debris = [];
      S.timer = 100;
      const b = S.bots[0],
        c = deck(0, 0),
        tile = deck(1, 0);
      const fail = (ok, text) => {
        if (!ok) throw Error(text);
      };
      const original = speed(b);
      for (let i = 0; i < 400; i++) update(0.025);
      fail(
        b.health < 1 && c.health < 1 && tile.integrity < 1,
        "all assets must decay",
      );
      b.health = 0.25;
      fail(speed(b) < original * 0.6, "robot movement must degrade");
      const dock = S.land.find((c) => c.t === 1);
      dock.t = 3;
      dock.health = 1;
      const reachBefore = reach();
      dock.health = 0.2;
      fail(reach() < reachBefore && online(3), "worn dock must weaken");
      dock.health = 0;
      fail(!online(3), "failed building must go offline");
      tile.integrity = 0;
      fail(!route(depot, tile), "failed deck must block access");
      // A survivor repairs a failed deck and machine using its real stock.
      start(21);
      S.debris = [];
      S.timer = 100;
      S.stock = [1, 1, 0];
      const repair = deck(1, 0);
      repair.t = 3;
      repair.integrity = repair.health = 0;
      fail(
        maintain(S.bots[0]),
        "repair should be dispatched from adjacent deck",
      );
      for (let i = 0; i < 800 && !operational(repair); i++) update(0.025);
      fail(
        operational(repair) &&
          repair.integrity > 0.99 &&
          repair.health > 0.99 &&
          S.stock[0] === 0 &&
          S.stock[1] === 0,
        "repair must restore both and consume resources",
      );
      // A second healthy robot can continue; hooked salvage releases on failure.
      start(23);
      S.timer = 100;
      S.stock = [5, 5, 0];
      let old = S.bots[0];
      beachDebris(S.debris[0]);
      old.health = 0.000001;
      old.job = { kind: "haul", uid: S.debris[0].uid };
      old.path = [];
      S.debris[0].claimed = S.debris[0].hooked = true;
      addBot(0, 0);
      let mill = deck(0, 0);
      mill.t = 5;
      update(0.025);
      fail(
        !alive(old) &&
          old.phase === "disabled" &&
          liveBots().length === 1 &&
          !S.ended,
        "other units must continue after a breakdown",
      );
      fail(
        !S.debris[0].claimed && !S.debris[0].hooked,
        "failed unit must release salvage",
      );
      let active = liveBots()[0];
      // The remaining robot uses a functioning mill and resources to create a replacement.
      fail(active.job?.kind === "fabricate", "replacement dispatched to mill");
      for (let i = 0; i < 800 && liveBots().length === 1; i++) update(0.025);
      fail(
        liveBots().length === 2 && S.bots.every(alive) && S.unitSerial === 3,
        "new robot replaces visible husk",
      );
      // Repeated replacements must not exhaust the six available chassis.
      for (let j = 0; j < 20; j++) {
        S.bots[0].health = 0;
        addBot(0, 0);
        fail(
          new Set(S.bots.map((b) => b.look.hull)).size === S.bots.length,
          "active hulls stay distinct",
        );
      }
      // Force a final breakdown mid-fabrication: no posthumous commission.
      start(24);
      S.timer = 100;
      S.stock = [2, 1, 0];
      deck(0, 0).t = 5;
      let last = S.bots[0];
      last.x = 1;
      last.y = 0;
      fail(fabricate(last), "fabrication should begin");
      last.health = 0.000001;
      update(0.025);
      fail(
        S.ended && S.endReason === "extinct" && liveBots().length === 0,
        "last unit failure ends game",
      );
      const frozen = S.age;
      update(10);
      fail(S.age === frozen && S.bots.length === 1, "extinction is terminal");
      fit();
      save();
    });
    await p.waitForSelector("#end");
    assert.match(
      await p.locator("#end").getAttribute("aria-label"),
      /All units disabled/i,
    );
    await p.reload();
    await p.waitForFunction(() => S?.ended && S?.endReason === "extinct");
    await p.waitForSelector("#end");
    assert.equal(await p.evaluate(() => liveBots().length), 0);
    await p.click("#reset");
    await p.click("#reset");
    assert.ok(
      await p.evaluate(
        () => !S.ended && liveBots().length === 1 && S.bots[0].health > 0.99,
      ),
    );
    // Migrate the existing format without resetting the sector or inventory.
    await p.evaluate(() => {
      start(25);
      S.stock = [4, 2, 1];
      S.ended = true;
      delete S.unitSerial;
      S.bots.forEach((b) => {
        delete b.health;
        delete b.unitId;
      });
      S.land.forEach((c) => {
        delete c.health;
        delete c.integrity;
      });
      save();
    });
    await p.reload();
    await p.waitForFunction(() => S?.ended && S?.unitSerial === 1);
    assert.ok(
      await p.evaluate(
        () =>
          S.stock.slice(0, 3).join() === "4,2,1" &&
          S.stock.length === mats.length &&
          S.stock.slice(3).every((v) => v === 0) &&
          S.land.every((c) => c.health === 1 && c.integrity === 1) &&
          S.bots[0].health === 1,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS · wear, degraded movement and facilities, failed deck, replacement, repeated chassis reuse, extinction, persistence, migration, mobile restart",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
