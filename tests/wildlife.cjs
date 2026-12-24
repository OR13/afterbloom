const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1000, height: 800 } });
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
      start(1);
      S.debris = [];
      S.timer = 10000;
      // First isolate movement, weather and lamp behavior from lifecycle.
      S.wildlifeNext = 1e9;
      S.wildlife.forEach(a=>a.breedAt=1e9);

      S.bots=[];
      const ids = S.wildlife.map((a) => a.id).join(),
        rng = [S.seed, S.hazardSeed, S.driftSeed].join();
      check(
        S.wildlife.length === 8 &&
          new Set(S.wildlife.map((a) => a.id)).size === 8,
        "bounded fixed wildlife population",
      );
      const dump = S.land.find((c) => c.t === -1 && !c.road);
      dump.pile = { need: 8, shape: 4 };
      for (const c of S.land) if (c.t === -1) c.weeds = 0.3;
      const stateSets = new Map(S.wildlife.map((a) => [a.id, new Set()]));
      let maxStep = 0,
        movingRats = 0,
        forageNear = 0,
        perches = 0,
        departures = 0,
        orbit = 0;
      const step = (weather, ticks) => {
        S.weather.phase = weather;
        for (let i = 0; i < ticks; i++) {
          const before = S.wildlife.map((a) => ({
            x: a.x,
            y: a.y,
            z: a.z,
            state: a.state,
          }));
          S.age += 0.025;
          advanceWildlife(0.025);
          check(
            S.wildlife.map((a) => a.id).join() === ids,
            "no animals pop into/out of population",
          );
          S.wildlife.forEach((a, k) => {
            const from = before[k],
              distance = Math.hypot(a.x - from.x, a.y - from.y);
            maxStep = Math.max(maxStep, distance);
            check(
              distance <= 0.04 && Math.abs(a.z - from.z) <= 0.31,
              "bounded continuous translation and altitude",
            );
            check(
              [a.x, a.y, a.z, a.phase, a.dx, a.dy].every(Number.isFinite),
              "finite world coordinates",
            );
            stateSets.get(a.id).add(a.state);
            if (a.kind === "rat") {
              check(
                a.z === 0 &&
                  !S.land.some(
                    (c) =>
                      c.t >= 0 &&
                      Math.abs(a.x - c.x) < 0.499 &&
                      Math.abs(a.y - c.y) < 0.499,
                  ),
                "rat never enters building interior",
              );
              if (distance > 0.0001) {
                movingRats++;
                check(
                  Math.abs(a.x - from.x) < 1e-7 ||
                    Math.abs(a.y - from.y) < 1e-7,
                  "rat follows cardinal open boundary",
                );
                check(
                  a.path.length ? ratEdge(a.node, a.path[0]) : true,
                  "ground edge remains real deck strip",
                );
              }
              if (
                a.state === "forage" &&
                Math.hypot(a.x - dump.x, a.y - dump.y) <= 2
              )
                forageNear++;
            } else if (a.kind === "bird") {
              if (a.state === "perch") perches++;
              if (a.state === "depart") departures++;
            } else if (a.state === "orbit") orbit++;
          });
        }
      };
      step("calm", 3600);
      check(
        movingRats > 100 && forageNear > 0 && perches > 0 && departures > 0,
        "rats forage near actual garbage; birds perch and depart",
      );
      // Equip the existing built structures as functioning generators,
      // letting the seeded fixture selector choose the actually lit one.
      // The isolated fixture neither spawns an extra solid tile nor forces
      // an unlit building to act as an artificial insect attractor.
      const litCandidates = S.land.filter(c=>c.t>=0 && !c.site);
      for(const c of litCandidates) { c.t=14;c.health=1; }
      invalidateRoutes();
      S.age+=0.025;
      const actual=litCandidates.filter(lampHabitat);
      check(actual.length>0,"at least one real operating generator lamp");
      if(typeof buildingFixtureOn==="function") {
        check(actual.length<litCandidates.length && actual.every(buildingFixtureOn) &&
          litCandidates.filter(c=>!buildingFixtureOn(c)).every(c=>!lampHabitat(c)),
          "insect lamp attractors must match rare visible building fixtures");
      }
      step("calm", 3200);
      check(orbit > 0, "insects find real operating generator lamp");
      for(const c of litCandidates)c.health=0;
      invalidateRoutes();
      step("calm", 320);
      check(
        S.wildlife
          .filter((a) => a.kind === "insect")
          .every((a) => !a.attractor?.lamp),
        "lamp failure makes insects seek alternate habitat",
      );
      step("storm", 320);
      check(
        S.wildlife
          .filter((a) => a.kind === "insect")
          .every((a) => a.state === "shelter"),
        "storm sends insects to shelter",
      );
      check(
        S.wildlife
          .filter((a) => a.kind === "bird")
          .every((a) => a.state !== "perch"),
        "storm birds depart",
      );
      check(
        [S.seed, S.hazardSeed, S.driftSeed].join() === rng &&
          !S.stock.some(Boolean),
        "wildlife cannot perturb colony random streams or resources",
      );
      // Save in mid-motion; migrate and replay exactly the same subsequent ticks.
      const saved = JSON.stringify(S);
      S.age += 0.025;
      advanceWildlife(0.025);
      const expected = JSON.stringify(S.wildlife),
        wildSeed = S.wildlifeSeed;
      S = JSON.parse(saved);
      migrateWear();
      check(
        JSON.stringify(S.wildlife) ===
          JSON.stringify(JSON.parse(saved).wildlife),
        "mid-flight save position exact",
      );
      S.age += 0.025;
      advanceWildlife(0.025);
      check(
        JSON.stringify(S.wildlife) === expected && S.wildlifeSeed === wildSeed,
        "next movement after reload exactly reproducible",
      );
      // Old saves seed once, keep the actual colony stock and leave its RNG untouched.
      delete S.wildlife;
      delete S.wildlifeSeed;
      const stock = S.stock.join(),
        geometry = S.land.map((c) => [c.x, c.y, c.t]).join(";");
      migrateWear();
      const once = JSON.stringify(S.wildlife);
      migrateWear();
      check(
        S.wildlife.length === 8 &&
          JSON.stringify(S.wildlife) === once &&
          S.stock.join() === stock &&
          S.land.map((c) => [c.x, c.y, c.t]).join(";") === geometry &&
          [S.seed, S.hazardSeed, S.driftSeed].join() === rng,
        "legacy animals initialize once without economy side effects",
      );
      // A changing colony invalidates a real rat edge mid-crossing.
      start(3);
      const rat = S.wildlife.find((a) => a.kind === "rat");
      rat.until = S.age;
      chooseRat(rat);
      check(rat.path.length > 0, "rat planned a real route");
      stepRat(rat, 0.025);
      const next = rat.path[0],
        mx = (next.x + rat.node.x) / 2,
        my = (next.y + rat.node.y) / 2;
      const sides = (
        next.x === rat.node.x
          ? [deck(mx - 0.5, my), deck(mx + 0.5, my)]
          : [deck(mx, my - 0.5), deck(mx, my + 0.5)]
      ).filter(groundHabitat);
      const prior = sides.map((c) => c.t);
      sides.forEach((c) => {
        c.t = 3;
      });
      const stopped = [rat.x, rat.y];
      stepRat(rat, 0.025);
      check(
        rat.state === "shelter" && rat.x === stopped[0] && rat.y === stopped[1],
        "construction blocks rat edge without clipping or teleporting",
      );
      sides.forEach((c, i) => {
        c.t = prior[i];
      });
      stepRat(rat, 0.025);
      check(
        Math.hypot(rat.x - stopped[0], rat.y - stopped[1]) > 0,
        "restored deck edge resumes actual travel",
      );
      // Also exercise all persistent animals during a real growing sector.
      start(1);
      const naturalIds = new Set(S.wildlife.map((a) => a.id));
      let observedBirths=0, observedDeaths=0;
      let samples = 0,
        naturalRatDistance = 0;
      for (let i = 0; i < 36000 && !S.ended; i++) {
        update(0.025);
        if (i % 40 === 0) {
          samples++;
          const current=new Set(S.wildlife.map(a=>a.id));
          for (const a of S.wildlife) if(!naturalIds.has(a.id)) {
            check(a.bornAt >= 0 && S.wildlifeEvents.some(e=>e.type==="birth"&&e.id===a.id),"new animal must be born at its persistent nest");
            naturalIds.add(a.id); observedBirths++;
          }
          check(S.wildlife.filter(a=>a.state!=="dead").length<=24,"bounded live population");
          observedDeaths=S.wildlifeStats.deaths;
          for (const a of S.wildlife.filter((a) => a.kind === "rat")) {
            check(
              !S.land.some(
                (c) =>
                  c.t >= 0 &&
                  Math.abs(a.x - c.x) < 0.499 &&
                  Math.abs(a.y - c.y) < 0.499,
              ),
              "natural construction never clips rat",
            );
          }
        }
      }
      naturalRatDistance = S.wildlife
        .filter((a) => a.kind === "rat")
        .reduce((n, a) => n + a.phase, 0);
      check(
        samples >= 800 && S.placed > 2,
        "real colony grows while wildlife remains active",
      );
      const natural={observedBirths,observedDeaths,stats:{...S.wildlifeStats},alive:S.wildlife.filter(a=>a.state!=="dead").map(a=>a.kind)};
      // Focused ecology fixture: actual nest, robot flight, birth, food and
      // explicit death, and exact next-step persistence with separate RNG.
      start(19);
      const r=S.wildlife.find(a=>a.kind==="rat"), insect=S.wildlife.find(a=>a.kind==="insect");
      const nest=wildlifeNest(r);
      check(nest && nestValid(nest),"rat has a physical persistent nest");
      S.bots=[{x:r.x,y:r.y,health:1}];
      stepRat(r,0.025);
      check(r.fleeUntil>S.age && (r.state==="flee"||r.state==="shelter"),"lit robot scares real rat");
      S.bots=[];
      r.x=nest.x; r.y=nest.y; r.node={x:r.x,y:r.y}; r.path=[]; r.state="forage"; r.energy=0.95; r.breedAt=S.age;
      S.age=100;
      S.weather.phase="calm";
      const before=S.wildlife.length;
      wildlifeEcology();
      const child=S.wildlife.find(a=>a.kind==="rat"&&a.bornAt===S.age);
      check(S.wildlife.length>before && child&&child.nestId===nest.id&&child.x===nest.x&&child.y===nest.y,"offspring born at actual parent nest");
      r.energy=0.4;
      Object.assign(insect,{x:r.x+0.1,y:r.y,z:1,state:"seek"});
      wildlifeEcology();
      check(insect.state==="dead"&&insect.deathCause==="predation"&&r.energy>0.5&&S.wildlifeStats.predation>0,"rat consumes actual nearby insect");
      const bird=S.wildlife.find(a=>a.kind==="bird");
      Object.assign(bird,{x:r.x,y:r.y,z:2,state:"perch",energy:0.4});
      wildlifeEcology();
      check(r.state==="dead"&&r.deathCause==="predation"&&bird.energy>0.5,"bird can prey on rat");
      const frozen=JSON.stringify(S);
      migrateWear();
      check(JSON.stringify(S)===frozen,"ecology IDs, nest positions and events persist");
      return {
        natural,
        fixture:{nest:nest.id,child:child.id,stats:S.wildlifeStats},
        naturalRatDistance,
        samples,
        maxStep,
        movingRats,
        forageNear,
        perches,
        departures,
        orbit,
        states: [...stateSets].map(([id, s]) => [id, [...s]]),
      };
    });
    console.log(JSON.stringify(result));
    assert.deepEqual(errors, []);
    console.log(
      "PASS · persistent wildlife, actual habitat/ground routes, continuity, lamp failures, storms, save and legacy migration",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
