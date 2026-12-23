// Test topology and raster continuity at every isometric edge, including intersections.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
    );
    await page.waitForFunction(() => S?.art && w);
    const result = await page.evaluate(() => {
      const centers = [
        [0.5, 0],
        [0, 0.5],
        [-0.5, 0],
        [0, -0.5],
      ];
      for (let mask = 0; mask < 16; mask++) {
        if (!roadShape(0, 0, mask, 0.23)) throw Error("empty junction");
        for (let i = 0; i < 4; i++) {
          if (roadShape(...centers[i], mask, 0.23) !== Boolean(mask & (1 << i)))
            throw Error("incorrect connected edge " + mask + "/" + i);
        }
      }
      start(19);
      for (let i = 0; i < 18000 && !S.ended; i++) update(0.025);
      const roads = S.land.filter(
        (c) => c.road && !c.site && condition(c.integrity) > 0,
      );
      let links = 0,
        seamless = 0,
        landings = 0,
        joinedLandings = 0;
      for (const c of roads)
        for (let i = 0; i < 4; i++) {
          const [a, b] = dirs[i],
            other = deck(c.x + a, c.y + b);
          if (!other || other.site || condition(other.integrity) <= 0) continue;
          if (other.t >= 0 && !other.road) {
            const [x, y] = grid(a, b).map((v) => v / 2);
            const pix = (tile, u, v) =>
              Array.from(
                surfacePrint(tile)
                  .getContext("2d")
                  .getImageData((u + 16) * artScale, (v + 8) * artScale, 1, 1)
                  .data,
              ).join(",");
            landings++;
            if (pix(c, x, y) === pix(other, -x, -y)) joinedLandings++;
          }
          if (!other.road) continue;
          if (
            !(roadLinks(c) & (1 << i)) ||
            !(roadLinks(other) & (1 << ((i + 2) % 4)))
          )
            throw Error("non-reciprocal road");
          links++;
          const [x, y] = grid(a, b).map((v) => v / 2);
          const pixel = (tile, u, v) =>
            Array.from(
              surfacePrint(tile)
                .getContext("2d")
                .getImageData((u + 16) * artScale, (v + 8) * artScale, 1, 1)
                .data,
            ).join(",");
          if (pixel(c, x, y) === pixel(other, -x, -y)) seamless++;
        }
      return {
        roads: roads.length,
        links,
        seamless,
        landings,
        joinedLandings,
        cache: surfacePrints.size,
      };
    });
    assert.ok(result.roads >= 4 && result.links > 0);
    assert.equal(result.seamless, result.links);
    assert.ok(result.landings > 0);
    assert.equal(result.joinedLandings, result.landings);
    assert.deepEqual(errors, []);
    console.log("PASS: 16 road masks and shared-edge continuity", result);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
