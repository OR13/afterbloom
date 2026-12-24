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
      assert.equal(
        await p.locator("#controls, #zoom-in, #zoom-out").count(),
        0,
      );
      assert.ok(!(await p.locator("#reset").isVisible()));
      assert.doesNotMatch(
        await p.locator("#status").getAttribute("aria-label"),
        /metal|plastic|acid|alloy|glass|circuits/i,
      );
      assert.ok(
        await p
          .locator("#status")
          .evaluate((el) => el.getBoundingClientRect().width <= 1),
      );
      if (process.env.SHOTS)
        await p.screenshot({
          path: "/tmp/afterbloom-initial-" + viewport.width + ".png",
        });
      const oldWidth = await p.evaluate(() => w);
      if (!mobile) {
        await p.keyboard.press("Equal");
        await p.waitForFunction((width) => w < width, oldWidth);
        const zoomWidth = await p.evaluate(() => w);
        await p.evaluate(() => fit());
        assert.equal(await p.evaluate(() => w), zoomWidth);
        await p.keyboard.press("Minus");
        await p.waitForFunction((width) => w > width, zoomWidth);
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
        const pinch = async (from, to) => {
          await session.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [
              { x: x - from, y, id: 1 },
              { x: x + from, y, id: 2 },
            ],
          });
          await session.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [
              { x: x - to, y, id: 1 },
              { x: x + to, y, id: 2 },
            ],
          });
          await session.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
        };
        await pinch(32, 68);
        await p.waitForFunction((z) => zoom > z * 1.5, initialZoom);
        const zoomWidth = await p.evaluate(() => w);
        await p.evaluate(() => fit());
        assert.equal(await p.evaluate(() => w), zoomWidth);
        await pinch(68, 32);
        await p.waitForFunction((width) => w > width, zoomWidth);
        await pinch(32, 60);
        await p.waitForFunction((z) => zoom > z * 1.4, initialZoom);
        // Holding empty ocean reveals an icon, but never restarts immediately.
        const empty = await p.evaluate(() => {
          for (let y = 20; y < innerHeight - 20; y += 20)
            for (let x = 20; x < innerWidth - 20; x += 20)
              if (
                document.elementFromPoint(x, y) === screenMap &&
                !identify({ x, y, target: screenMap })
              )
                return { x, y };
          throw Error("No empty water");
        });
        const seed = await p.evaluate(() => S.seed);
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ ...empty, id: 1 }],
        });
        await p.waitForSelector("#reset", { state: "visible" });
        await session.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        assert.equal(await p.evaluate(() => S.seed), seed);
        await p.evaluate(() => {
          restartUntil = 0;
          refreshRestart();
        });
        assert.ok(!(await p.locator("#reset").isVisible()));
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
        // Freeze only the isolated test scenario; position and render the
        // synthetic interaction fixtures using the normal game painter.
        // Offshore debris takes actual time to arrive. Let real simulation
        // reach first beaching before freezing the interaction fixture.
        for (
          let i = 0;
          i < 1200 &&
          S.debris.filter((d) => d.shoreX !== undefined).length < 2 &&
          !S.ended;
          i++
        )
          update(0.025);
        update = () => {};
        // Establish the final viewport after manually advancing to a
        // grounded salvage fixture; the slower sea can change the age.
        fit();
        t = S.age;
        const picks = [];
        // Shared contour vertices must map to the same physical shoreline
        // toe; otherwise disconnected fake islands or seams would recur.
        const endpoints = new Map();
        let checkedEdges = 0,
          joins = 0;
        for (const profile of coastProfiles().filter((p) => p.natural)) {
          for (const i of [0, profile.top.length - 1]) {
            const id = profile.top[i].join(","),
              toe = profile.foot[i].join(",");
            if (endpoints.has(id)) {
              if (endpoints.get(id) !== toe)
                throw Error("natural shoreline corner seam");
              joins++;
            }
            endpoints.set(id, toe);
          }
          if (profile.top.length !== profile.foot.length)
            throw Error("inconsistent shoreline");
          checkedEdges++;
        }
        if (checkedEdges < 4 || joins < 4)
          throw Error("no continuous natural shore");
        for (const d of S.debris.filter((d) => d.drift)) {
          const x = d.x,
            y = d.y,
            [u, v] = floatPos(d, false);
          if (
            u !== Math.round(x) ||
            v !== Math.round(y + waterLevel) ||
            d.x !== x ||
            d.y !== y
          )
            throw Error(
              "offshore visual elevation must not mutate simulated drift",
            );
        }
        const at = (x, y) => ({
          x: Math.round(((X + x) * innerWidth) / w),
          y: Math.round(((Y + y) * innerHeight) / h),
          target: screenMap,
        });
        const find = (match, x, y, minX, maxX, minY, maxY) => {
          for (let dy = minY; dy <= maxY; dy += 0.5)
            for (let dx = minX; dx <= maxX; dx += 0.5) {
              const point = at(x + dx, y + dy);
              if (
                point.x < 3 ||
                point.x > innerWidth - 3 ||
                point.y < 60 ||
                point.y > innerHeight - 3
              )
                continue;
              const label = identify(point),
                near = identify({
                  ...point,
                  x: point.x + 0.3,
                  y: point.y + 0.3,
                });
              if (label && near && match(label) && match(near))
                return { x: point.x, y: point.y, label: label[0] };
            }
        };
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
            if (hit?.[0] === "Path / " + c.x + " / " + c.y) {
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
        let salvage, shoreLabel;
        for (const d of S.debris.filter((d) => d.shoreX !== undefined)) {
          const [x, y] = floatPos(d, false);
          const hit = find((l) => l[0] === "Shore salvage", x, y, -9, 9, -9, 7);
          if (hit) {
            salvage = d;
            shoreLabel = identify({
              x: hit.x,
              y: hit.y,
              target: screenMap,
            }).join(" · ");
            break;
          }
        }
        // Choose a visible specimen after all synthetic buildings exist.
        const gen = cells[1],
          [gx, gy] = grid(gen.x, gen.y);
        const genPick = find(
          (l) => l[0].startsWith(plans[15][0] + " / "),
          gx,
          gy,
          -18,
          18,
          -50,
          5,
        );
        if (genPick) picks.push(genPick);
        if (salvage) {
          const [sx, sy] = floatPos(salvage, false);
          salvage.fire = 0.65;
          const dPick = find(
            (l) =>
              l[0] === "Shore salvage" && l.some((x) => x.startsWith("Fire /")),
            sx,
            sy,
            -8,
            8,
            -12,
            7,
          );
          if (dPick) picks.push(dPick);
        }
        // A visible offshore drifter must remain inspectable, but it is not
        // interchangeable with recoverable shore salvage.
        let driftPick = null;
        for (const d of S.debris.filter((d) => d.drift)) {
          const [x, y] = floatPos(d, false);
          driftPick = find(
            (l) =>
              l[0] === "Drifting junk" && l.some((v) => v.includes("current")),
            x,
            y,
            -9,
            9,
            -10,
            5,
          );
          if (driftPick) break;
        }
        if (driftPick) picks.push(driftPick);
        let hazardPick = null;
        for (const c of S.land.filter(
          (c) => c.road && c.t < 0 && !c.site && !c.pile,
        )) {
          c.fire = 0.6;
          c.weeds = 0.45;
          c.contamination = 0.35;
          c.stormDamage = 0.24;
          const [x, y] = grid(c.x, c.y);
          hazardPick = find(
            (l) =>
              l[0] === "Path / " + c.x + " / " + c.y &&
              l.some((x) => x.startsWith("Fire /")) &&
              l.some((x) => x.startsWith("Growth /")) &&
              l.some((x) => x.startsWith("Pollution /")),
            x,
            y,
            -8,
            8,
            -10,
            5,
          );
          if (hazardPick) break;
          c.fire = c.weeds = c.contamination = c.stormDamage = 0;
        }
        if (hazardPick) picks.push(hazardPick);
        // Put a real robot behind a structure and verify overlap with the
        // sprite alpha masks. An obscured robot must not take the hit.
        const bot = S.bots[0];
        bot.path = [];
        bot.phase = "idle";
        let overlap = null,
          frontPick = null;
        for (const c of cells.slice(1, 4)) {
          const [x, y] = grid(c.x, c.y);
          const candidates = S.land.filter(
            (k) =>
              k.t < 0 &&
              !k.site &&
              !k.pile &&
              Math.abs(k.x - c.x) + Math.abs(k.y - c.y) <= 3,
          );
          const positions = [];
          for (const pos of candidates) {
            positions.push([pos.x, pos.y]);
            for (const [dx, dy] of dirs) {
              const next = candidates.find(
                (j) => j.x === pos.x + dx && j.y === pos.y + dy,
              );
              if (next)
                for (const f of [0.25, 0.5, 0.75])
                  positions.push([pos.x + dx * f, pos.y + dy * f]);
            }
          }
          for (const [bx, by] of positions) {
            bot.x = bx;
            bot.y = by;
            const items = sceneSprites(),
              building = items.find((item) => item.c === c),
              unit = items.find((item) => item.b === bot);
            const [ux, uy] = grid(bx, by);
            if (unit.x !== ux || unit.y !== uy)
              throw Error(
                "robot sprite feet displaced from traversable grid motion",
              );
            const behind = unit.depth < building.depth;
            if ((behind && overlap) || (!behind && frontPick)) continue;
            // A legal transit segment, not a synthetic position inside a building.
            for (let dy = -11; dy <= 3; dy += 0.5)
              for (let dx = -5; dx <= 5; dx += 0.5) {
                const p = at(ux + dx, uy + dy),
                  xx = (p.x * w) / innerWidth - X,
                  yy = (p.y * h) / innerHeight - Y;
                if (!spriteHit(building, xx, yy) || !spriteHit(unit, xx, yy))
                  continue;
                const l = identify(p);
                if (behind && l?.[0].startsWith(plans[c.t][0] + " / "))
                  overlap = { x: p.x, y: p.y, label: l[0], x0: bx, y0: by };
                if (!behind && l?.[0].startsWith("Unit "))
                  frontPick = { x: p.x, y: p.y, label: l[0], x0: bx, y0: by };
              }
          }
          if (overlap && frontPick) break;
        }
        // Earlier picks were discovered before adding burning paths and
        // moving a robot for the depth test. Re-select each target in the
        // *finished* fixture, then exercise its actual pointer event.
        draw();
        const finalPicks = [];
        const chosenGen = find(
          l => l[0].startsWith(plans[15][0] + " / "),
          gx, gy, -18, 18, -50, 5
        );
        if (chosenGen) finalPicks.push(chosenGen);
        let chosenShore = null;
        for (const d of S.debris.filter(d => d.shoreX !== undefined)) {
          d.fire = 0.65;
          const [x,y] = floatPos(d,false);
          chosenShore = find(l => l[0] === "Shore salvage" &&
            l.some(v=>v.startsWith("Fire /")), x,y,-9,9,-12,7);
          if (chosenShore) break;
        }
        if (chosenShore) finalPicks.push(chosenShore);
        let chosenDrift = null;
        for (const d of S.debris.filter(d=>d.drift)) {
          const [x,y] = floatPos(d,false);
          chosenDrift = find(l=>l[0] === "Drifting junk" &&
            l.some(v=>v.includes("current")),x,y,-9,9,-10,5);
          if (chosenDrift) break;
        }
        if (chosenDrift) finalPicks.push(chosenDrift);
        let chosenHazard = null;
        for (const c of S.land.filter(c=>c.road && c.t<0 && c.fire>0.1)) {
          const [x,y]=grid(c.x,c.y);
          chosenHazard=find(l=>l[0]==="Path / "+c.x+" / "+c.y &&
            l.some(v=>v.startsWith("Fire /")) &&
            l.some(v=>v.startsWith("Growth /")) &&
            l.some(v=>v.startsWith("Pollution /")),x,y,-8,8,-10,5);
          if(chosenHazard)break;
        }
        if(chosenHazard)finalPicks.push(chosenHazard);
        draw();
        return {
          label,
          renders,
          utilityLabels,
          shoreLabel,
          picks: finalPicks,
          driftPick: chosenDrift,
          overlap,
          frontPick,
        };
      });
      assert.equal(fixture.renders, 8);
      assert.ok(
        fixture.label?.[0].startsWith("Path / "),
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
      assert.equal(
        fixture.picks.length,
        fixture.driftPick ? 4 : 3,
        JSON.stringify(fixture.picks),
      );
      assert.ok(
        fixture.overlap && fixture.frontPick,
        "both depth overlap cases",
      );
      const inspectPoint = async (point) => {
        if (mobile) await p.touchscreen.tap(point.x, point.y);
        else await p.mouse.move(point.x, point.y);
        try {
          await p.waitForFunction(
            (label) =>
              !document.getElementById("info").hidden &&
              document
                .getElementById("info")
                .getAttribute("aria-label")
                ?.startsWith(label),
            point.label,
            { timeout: 4000 },
          );
        } catch (err) {
          throw Error(
            JSON.stringify({
              point,
              viewport,
              observed: await p.locator("#info").getAttribute("aria-label"),
              visible: await p.locator("#info").isVisible(),
            }),
          );
        }
      };
      for (const point of fixture.picks) await inspectPoint(point);
      const blank = await p.evaluate(() => {
        for (let y = 80; y < innerHeight - 60; y += 24)
          for (let x = 16; x < innerWidth - 16; x += 24) {
            if (!identify({ x, y, target: screenMap })) return { x, y };
          }
      });
      assert.ok(blank, "blank water exists");
      if (mobile) await p.touchscreen.tap(blank.x, blank.y);
      else await p.mouse.move(blank.x, blank.y);
      await p.waitForFunction(() => document.getElementById("info").hidden);

      for (const point of [fixture.overlap, fixture.frontPick]) {
        await p.evaluate(({ x0, y0 }) => {
          S.bots[0].x = x0;
          S.bots[0].y = y0;
          draw();
        }, point);
        await inspectPoint(point);
      }
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        viewport.width,
        "controls, hidden inventory, zoom, input, utilities, beached salvage, hazards and sprite depth interactions",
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
