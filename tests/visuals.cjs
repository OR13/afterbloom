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
        const c = S.land.find((c) => c.road && c.t === -1 && !c.pile);
        const [x, y] = grid(c.x, c.y);
        const label = identify({
          x: ((X + x) * innerWidth) / w,
          y: ((Y + y + 2) * innerHeight) / h,
          target: screenMap,
        });
        let renders = 0;
        for (let type = 10; type < 14; type++) {
          const test = { t: type };
          if (
            designTile(test) &&
            artwork(test).pix.some((v, i) => i % 4 === 3 && v)
          )
            renders++;
        }
        return { label, renders };
      });
      assert.equal(fixture.renders, 4);
      if (fixture.label && fixture.label[0].startsWith("Deck"))
        throw Error("road inspection called it a deck");
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        viewport.width,
        "controls, hidden inventory, zoom, input, advanced artwork",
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
