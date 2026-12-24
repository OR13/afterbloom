// Exercise repeated roles and retired designs without waiting for a long-running colony.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const chrome = await chromium.launch({ channel: "chrome" });
  try {
    for (let fallback of [false, true]) {
      const p = await chrome.newPage();
      if (fallback)
        await p.addInitScript(() => {
          const get = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, ...args) {
            return type === "webgl2" ? null : get.call(this, type, ...args);
          };
        });
      await p.goto(
        process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
      );
      const ready = () =>
        p.waitForFunction(() => typeof S !== "undefined" && S?.art && w);
      await ready();
      const snapshot = () =>
        p.evaluate(() =>
          JSON.stringify([
            S.land.map((c) => [c.look, c.t >= 0 && artwork(c).ink]),
            S.bots.map((b) => b.look),
          ]),
        );
      const results = await p.evaluate(() => {
        start(815);
        let theme = S.art.theme;
        let first = artwork(deck(0, 0)).ink;
        start(816);
        let second = artwork(deck(0, 0)).ink;
        const outlines = new Set(),
          names = new Set();
        for (let i = 0; i < 150; i++) {
          // Always replace the same foundation. Earlier outlines must stay reserved.
          const c = deck(0, 0);
          const next = { t: 3 + (i % 5) };
          if (!designTile(next)) throw Error("ran out of variants");
          Object.assign(c, next);
          outlines.add(artwork(c).shape);
          names.add(c.look.name);
        }
        for (let i = 1; i < 4; i++) {
          let b = bot(i, 0);
          S.bots.push(b);
          designBot(b);
        }
        const count = new Set(S.bots.map((b) => b.look.hull)).size;
        const floorTotal = S.land.filter((c) => c.t === -1).length;
        const floorCount = new Set(
          S.land.filter((c) => c.t === -1).map((c) => c.look.deck),
        ).size;
        const seen = Object.keys(S.art.seen).length;
        S.ended = true;
        save();
        return {
          renderer: gpu ? "WebGL" : "CPU",
          variation: first !== second,
          unique: outlines.size,
          names: names.size,
          count,
          floorCount,
          floorTotal,
          seen,
        };
      });
      console.log(results);
      assert.ok(
        results.variation &&
          results.count === 4 &&
          results.unique === 150 &&
          results.names === 150 &&
          results.floorCount === results.floorTotal &&
          results.seen === 306,
      );
      // Larger silhouettes must fit the same 64x80 artwork/picker envelope.
      // Check both generators; samples exercise each changed industrial role.
      const bounds = await p.evaluate(() => {
        const clipped = [];
        let minimumTop = 80;
        for (const type of [0, 1, 2, 3, 4, 11]) {
          for (let j = 0; j < 32; j++) {
            const art = renderDesign(
              type,
              Math.imul(j + 1, 91372213) >>> 0,
              j % 6,
            );
            const pixels = art.pix;
            minimumTop = Math.min(minimumTop, art.top);
            for (let x = 0; x < 64; x++)
              if (pixels[x * 4 + 3] > 128) {
                clipped.push({ type, j, edge: "top" });
                break;
              }
            for (let y = 0; y < 80; y++)
              if (
                pixels[y * 64 * 4 + 3] > 128 ||
                pixels[(y * 64 + 63) * 4 + 3] > 128
              ) {
                clipped.push({ type, j, edge: "side" });
                break;
              }
          }
        }
        return { clipped, minimumTop, checked: 192 };
      });
      assert.deepEqual(bounds.clipped, []);
      assert.ok(bounds.minimumTop > 0);
      console.log("PASS artwork envelope", bounds);
      let before = await snapshot();
      await p.reload();
      await ready();
      assert.equal(await snapshot(), before);
      assert.equal(
        await p.evaluate(() => Object.keys(S.art.seen).length),
        results.seen,
      );
      // Revision 6 (immediately preceding the foundry architecture renderer)
      // migrates without changing saved names, seeds or retired signatures.
      await p.evaluate(() => {
        S.art.styleRevision = 6;
        S.art.seen["retired-style-six-signature"] = true;
        save();
      });
      await p.reload();
      await ready();
      assert.equal(await snapshot(), before);
      assert.ok(
        await p.evaluate(
          () =>
            S.art.styleRevision === 7 &&
            S.art.seen["retired-style-six-signature"],
        ),
      );
      // A prior art-version save keeps its names, seeded designs and retired signatures.
      await p.evaluate(() => {
        delete S.art.version;
        S.art.seen["retired-version-one-signature"] = true;
        save();
      });
      await p.reload();
      await ready();
      assert.equal(await snapshot(), before);
      assert.ok(
        await p.evaluate(
          () =>
            S.art.version === 2 && S.art.seen["retired-version-one-signature"],
        ),
      );
      await p.evaluate(() => {
        delete S.art;
        S.land.forEach((c) => delete c.look);
        S.bots.forEach((b) => delete b.look);
        save();
      });
      await p.reload();
      await ready();
      assert.ok(
        await p.evaluate(
          () =>
            S.land.every((c) => c.look) &&
            S.bots.every((b) => b.look) &&
            S.ended,
        ),
      );
      await p.close();
    }
  } finally {
    await chrome.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
