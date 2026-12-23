const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
      { width: 320, height: 640 },
    ]) {
      const mobile = viewport.width < 421;
      const p = await browser.newPage({
        viewport,
        hasTouch: mobile,
        isMobile: mobile,
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(
        process.argv[2] || pathToFileURL(process.cwd() + "/index.html").href,
      );
      await p.waitForFunction(() => S?.art && w);
      await p.evaluate(() => {
        start(19);
        cameraX = cameraY = 0;
        manualScale = null;
        zoom = 1;
        fit();
        draw();
      });
      await p.waitForTimeout(150);
      assert.equal(await p.locator("#controls button").count(), 3);
      assert.doesNotMatch(
        await p.locator("#status").getAttribute("aria-label"),
        /metal|plastic|acid|alloy|glass|circuits/i,
      );
      const bounds = await p.evaluate(() => {
        const a = document.getElementById("status").getBoundingClientRect(),
          b = document.getElementById("controls").getBoundingClientRect();
        return {
          collision: !(
            a.right <= b.left ||
            a.left >= b.right ||
            a.bottom <= b.top ||
            a.top >= b.bottom
          ),
          fits:
            b.right <= innerWidth &&
            b.bottom <= innerHeight &&
            a.right <= innerWidth &&
            a.bottom <= innerHeight,
        };
      });
      assert.ok(bounds.fits && !bounds.collision, JSON.stringify(bounds));
      if (process.env.SHOTS)
        await p.screenshot({
          path: "/tmp/afterbloom-initial-" + viewport.width + ".png",
        });
      const oldWidth = await p.evaluate(() => w);
      await p.locator("#zoom-in").click();
      await p.waitForFunction((width) => w < width, oldWidth);
      const zoomWidth = await p.evaluate(() => w);
      // A new map extent does not replace the manually selected camera scale.
      await p.evaluate(() => fit());
      assert.equal(await p.evaluate(() => w), zoomWidth);
      await p.locator("#zoom-out").click();
      await p.waitForFunction((width) => w > width, zoomWidth);
      if (!mobile) {
        await p.mouse.move(viewport.width * 0.4, viewport.height * 0.4);
        await p.mouse.wheel(0, -100);
        await p.waitForFunction(() => zoom > 1);
        const wheelZoom = await p.evaluate(() => zoom);
        await p.locator("#ocean").click({ position: { x: 600, y: 300 } });
        await p.keyboard.press("Equal");
        await p.waitForFunction((z) => zoom > z, wheelZoom);
        const beforePan = await p.evaluate(() => cameraX);
        await p.mouse.move(600, 300);
        await p.mouse.down();
        await p.mouse.move(690, 340, { steps: 5 });
        await p.mouse.up();
        await p.waitForFunction((v) => cameraX < v, beforePan);
      } else {
        const session = await p.context().newCDPSession(p);
        const x = viewport.width / 2,
          y = viewport.height / 2;
        const initialZoom = await p.evaluate(() => zoom);
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [
            { x: x - 32, y, id: 1 },
            { x: x + 32, y, id: 2 },
          ],
        });
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            { x: x - 68, y, id: 1 },
            { x: x + 68, y, id: 2 },
          ],
        });
        await session.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        await p.waitForFunction((z) => zoom > z * 1.5, initialZoom);
        await session.detach();
      }
      if (process.env.SHOTS)
        await p.screenshot({
          path: "/tmp/afterbloom-magnified-" + viewport.width + ".png",
        });
      // Reset camera independent of colony restart.
      await p.evaluate(() => {
        cameraX = cameraY = 0;
        manualScale = null;
        zoom = 1;
        fit();
      });
      // The initial roads are visible on inspection and the new archetypes draw.
      const fixture = await p.evaluate(() => {
        // Search the actual visible road surface, avoiding overlapping tall sprites.
        let label = null;
        for (const c of S.land.filter(
          (c) => c.road && c.t === -1 && !c.pile && !c.site,
        )) {
          const [x, y] = grid(c.x, c.y);
          for (const [dx, dy] of [
            [0, 0],
            [0, 2],
            [4, 2],
            [-4, 2],
            [0, 5],
          ]) {
            const hit = identify({
              x: ((X + x + dx) * innerWidth) / w,
              y: ((Y + y + dy) * innerHeight) / h,
              target: screenMap,
            });
            if (hit?.[0] === "Road / " + c.x + " / " + c.y) {
              label = hit;
              break;
            }
          }
          if (label) break;
        }
        let renders = 0;
        for (let type = 10; type < 18; type++) {
          const test = { t: type };
          if (
            designTile(test) &&
            artwork(test).pix.some((v, i) => i % 4 === 3 && v)
          )
            renders++;
        }
        // Inspect real generator/hub silhouettes in the canvas, not just metadata.
        const cells = S.land.filter((c) => c.t === -1 && !c.site && !c.pile);
        const utilityLabels = [];
        for (let type = 14; type < 18; type++) {
          const c = cells[type - 14];
          c.t = type;
          designTile(c);
          c.powerLine = 0.64;
          c.pipeLine = 0.45;
          if (typeof invalidateUtilities === "function") invalidateUtilities();
          const [x, y] = grid(c.x, c.y);
          let hit = null;
          for (let dy = -42; dy <= 5 && !hit; dy++)
            for (let dx = -18; dx <= 18; dx++) {
              let item = identify({
                x: ((X + x + dx) * innerWidth) / w,
                y: ((Y + y + dy) * innerHeight) / h,
                target: screenMap,
              });
              if (item?.[0].startsWith(plans[type][0] + " / ")) {
                hit = item;
                break;
              }
            }
          utilityLabels.push(hit?.join(" · "));
        }
        const salvage = S.debris.find((d) => d.shoreX !== undefined);
        let shoreLabel;
        if (salvage) {
          const [x, y] = floatPos(salvage, false);
          for (let dy = -6; dy <= 4 && !shoreLabel; dy++)
            for (let dx = -7; dx <= 7; dx++) {
              const hit = identify({
                x: ((X + x + dx) * innerWidth) / w,
                y: ((Y + y + dy) * innerHeight) / h,
                target: screenMap,
              });
              if (hit?.[0] === "Shore salvage") {
                shoreLabel = hit.join(" · ");
                break;
              }
            }
        }
        draw();
        return { label, renders, utilityLabels, shoreLabel };
      });
      assert.equal(fixture.renders, 8);
      assert.ok(
        fixture.label?.[0].startsWith("Road / "),
        "visible road is inspectable",
      );
      assert.equal(fixture.utilityLabels.length, 4);
      fixture.utilityLabels.forEach((label, i) => {
        assert.match(label ?? "", /Cable \/ 64%.*Pipe \/ 45%/i);
        assert.match(
          label ?? "",
          i === 3 ? /Water intake \/ Online/i : /Power output \/ /i,
        );
      });
      assert.match(
        fixture.shoreLabel ?? "",
        /Shore salvage.*Contents unknown/i,
      );
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        viewport.width,
        "controls, hidden inventory, zoom, input, utilities and beached salvage",
      );
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
