"use strict";
const key = "afterbloom-v1-1";
const mats = ["Metal", "Plastic", "Acid", "Glass", "Alloy", "Circuits"];
const plans = [
  ["Relay", [0, 0, 0]],
  ["Stack", [0, 0, 0]],
  ["Derrick", [0, 0, 0]],
  ["Winch dock", [1, 1, 0]],
  ["Slag furnace", [2, 1, 1]],
  ["Signal mill", [2, 2, 1]],
  ["Dormitory", [3, 2, 1, 1]],
  ["Control spire", [4, 3, 2, 1, 1, 1]],
  ["Shredder", [1, 1, 0]],
  ["Acid bath", [2, 2, 1]],
  ["Glass separator", [3, 2, 1]],
  ["Alloy works", [3, 2, 1, 2]],
  ["Circuit press", [3, 3, 1, 2, 1]],
  ["Tide station", [5, 4, 2, 3, 2, 2]],
  ["Wind turbine", [2, 2, 0]],
  ["Solar array", [2, 2, 1, 1]],
  ["Wave generator", [3, 2, 1, 1]],
  ["Supply hub", [2, 1, 0]],
].map(([name, cost]) => [name, mats.map((_, i) => cost[i] ?? 0)]);
const order = [3, 8, 9, 5, 14, 17, 4, 10, 6, 15, 11, 12, 7, 16, 13];
const recipes = [
  { machine: 4, cost: [0, 2], m: 0 },
  { machine: 6, cost: [2, 0], m: 1 },
  { machine: 11, cost: [2, 0, 1], m: 4 },
  { machine: 12, cost: [0, 2, 0, 1, 1], m: 5 },
];
const maxTiles = 120;
const reservesTile = new Set([
  "build",
  "extend",
  "pave",
  "dump",
  "repair",
  "powerline",
  "pipeline",
  "utilityRepair",
  "extinguish",
  "clearGrowth",
  "decontaminate",
  "stash",
]);
const economyVersion = 3;
const generators = new Set([14, 15, 16]);
const energyNeeds = { 4: 1.4, 6: 1, 7: 1.5, 10: 1.2, 11: 2, 12: 2, 13: 2.5 };
const waterNeeds = new Set([4, 9, 10, 11, 13]);
// The first acid bath remains bootstrap-capable; later baths share a
// water/coolant network (see pipeDemand).
const depot = { x: 0, y: 0 };
// Simulated seconds, not wall-clock time. Work accelerates corrosion.
const lifetime = {
  robot: 2950,
  building: 3500,
  deck: 4200,
  powerLine: 2700,
  pipeLine: 3200,
};
const condition = (v) => Math.max(0, Math.min(1, v ?? 1));
const hazard = (v) => Math.max(0, Math.min(1, v ?? 0));
const hazardEfficiency = (c) =>
  Math.max(0.35, 1 - hazard(c?.contamination) * 0.5 - hazard(c?.weeds) * 0.25);
const pacing = { travel: 1.28, work: 1.95 };

const alive = (b) => condition(b.health) > 0;
const liveBots = () => S.bots.filter(alive);
const walkable = (c) =>
  c &&
  !c.pile &&
  !(c.site && c.t === -1) &&
  condition(c.integrity) > 0 &&
  hazard(c.fire) < 0.72 &&
  hazard(c.weeds) < 0.92;
// A serviceable structure is not an aisle. Even a ruined building occupies
// its foundation until it is replaced; workers stand on the adjoining deck.
const traversable = (c) => !!(walkable(c) && c.t === -1 && !c.site);
const built = (c) => c && !c.site && condition(c.health) > 0 && walkable(c);
const operational = (c) => {
  if (!built(c) || hazard(c.fire) >= 0.32 || hazard(c.contamination) >= 0.86)
    return false;
  const state = networkStatus(c);
  return state.powered && state.piped;
};
function powerDemand(t) {
  return energyNeeds[t] ?? 0;
}
function pipeDemand(t) {
  return t !== 9 && waterNeeds.has(t);
} // bootstrap acid bath does not require a hub
function generatorOutput(c) {
  if (
    !built(c) ||
    !generators.has(c.t) ||
    hazard(c.fire) >= 0.32 ||
    hazard(c.contamination) >= 0.86
  )
    return 0;
  const a = S.age,
    phase = (c.x * 17 + c.y * 11) * 0.07;
  // Wind, solar and wave production are deterministic and scale with corrosion.
  const output =
    c.t === 14
      ? 9 + 1.5 * Math.sin(a / 28 + phase)
      : c.t === 15
        ? 10 * Math.max(0, Math.sin(a / 110 + phase))
        : 7 + 1.5 * Math.sin(a / 18 + phase);
  const w = S.weather?.severity ?? 0;
  const weatherFactor =
    c.t === 14 ? 1 + w * 0.28 : c.t === 15 ? 1 - w * 0.68 : 1 + w * 0.18;
  return (
    Math.max(0, output) *
    condition(c.health) *
    hazardEfficiency(c) *
    weatherFactor
  );
}
let utilityCache = null,
  utilityAt = -1;
function invalidateUtilities() {
  utilityCache = null;
  utilityAt = -1;
}
function utilityNode(c, field) {
  if (!c || c.site || condition(c.integrity) <= 0) return false;
  if (field === "powerLine" && generators.has(c.t) && built(c)) return true;
  if (field === "pipeLine" && c.t === 17 && built(c)) return true;
  return (c[field] ?? 0) > 0;
}
function utilityComponents(field) {
  const cells = new Map(S.land.map((c) => [id(c.x, c.y), c])),
    seen = new Set(),
    components = [];
  for (const c of S.land) {
    if (seen.has(id(c.x, c.y)) || !utilityNode(c, field)) continue;
    const pending = [c],
      group = [];
    while (pending.length) {
      const n = pending.pop(),
        k = id(n.x, n.y);
      if (seen.has(k) || !utilityNode(n, field)) continue;
      seen.add(k);
      group.push(n);
      for (const [x, y] of adjacent(n)) {
        const q = cells.get(id(x, y));
        if (q && !seen.has(id(x, y))) pending.push(q);
      }
    }
    components.push(group);
  }
  return components;
}
function utilityState() {
  if (utilityCache && utilityAt === S.age) return utilityCache;
  utilityAt = S.age;
  const states = new Map(
    S.land.map((c) => [
      id(c.x, c.y),
      {
        powered: powerDemand(c.t) === 0,
        piped: !pipeDemand(c.t),
        needsPower: powerDemand(c.t) > 0,
        needsPipe: pipeDemand(c.t),
        generation: generatorOutput(c),
        demand: powerDemand(c.t),
        availablePower: 0,
        powerConnected: false,
        powerGroup: null,
        pipeConnected: false,
        pipeSource: false,
      },
    ]),
  );
  for (const [groupId, group] of utilityComponents("powerLine").entries()) {
    const capacity = group.reduce((v, c) => v + generatorOutput(c), 0);
    const hasSource = group.some((c) => generators.has(c.t) && built(c));
    let remaining = capacity;
    // Fixed priority serves basic factories before more complex factories.
    const ranked = group
      .slice()
      .sort(
        (a, z) =>
          order.indexOf(a.t) + 1 - (order.indexOf(z.t) + 1) ||
          a.x - z.x ||
          a.y - z.y,
      );
    for (const c of ranked) {
      const v = states.get(id(c.x, c.y));
      v.powerConnected = hasSource;
      v.powerGroup = groupId;
      v.availablePower = capacity;
      if (
        v.needsPower &&
        built(c) &&
        hazard(c.fire) < 0.32 &&
        hazard(c.contamination) < 0.86 &&
        remaining + 1e-8 >= v.demand
      ) {
        v.powered = true;
        remaining -= v.demand;
      }
    }
  }
  for (const group of utilityComponents("pipeLine")) {
    const hasSource = group.some((c) => c.t === 17 && built(c));
    for (const c of group) {
      const v = states.get(id(c.x, c.y));
      v.pipeConnected = hasSource;
      v.pipeSource = c.t === 17 && built(c);
      if (hasSource && v.needsPipe && built(c)) v.piped = true;
    }
  }
  return (utilityCache = states);
}
function networkStatus(c) {
  return (
    utilityState().get(id(c.x, c.y)) ?? {
      powered: powerDemand(c.t) === 0,
      piped: !pipeDemand(c.t),
      needsPower: powerDemand(c.t) > 0,
      needsPipe: pipeDemand(c.t),
      generation: 0,
      demand: powerDemand(c.t),
      availablePower: 0,
      powerConnected: false,
      pipeConnected: false,
      pipeSource: false,
    }
  );
}
const efficiency = (b) => 0.3 + 0.7 * condition(b.health);
const percent = (v) => Math.ceil(100 * condition(v)) + "%";
function hazardRoll() {
  S.hazardSeed = (Math.imul(S.hazardSeed, 1664525) + 1013904223) >>> 0;
  return S.hazardSeed / 4294967296;
}
function initDebrisHazard(d) {
  if (Number.isInteger(d.shoreX)) d.washedAt ??= S.age;
  d.fire = hazard(d.fire);
  d.heat = hazard(d.heat);
  d.fuel = condition(d.fuel);
  d.coolUntil ??= 0;
}
function initializeHazards() {
  S.hazardSeed ??= ((S.art?.seed ?? S.seed) ^ 0xb7e15163) >>> 0;
  if (!S.weather)
    S.weather = {
      phase: "calm",
      severity: 0.1,
      until: S.age + 150 + hazardRoll() * 90,
      cycle: 0,
    };
  S.nextHazard ??= Math.floor(S.age) + 1;
  S.storms ??= 0;
  S.fireStarts ??= 0;
  S.fireBuildingsLost ??= 0;
  S.burned ??= 0;
  S.suppressed ??= 0;
  S.growthCleared ??= 0;
  S.decontaminated ??= 0;
  S.stormDamage ??= 0;
  for (const c of S.land) {
    c.fire = hazard(c.fire);
    c.weeds = hazard(c.weeds);
    c.contamination = hazard(c.contamination);
    c.lastVisit ??= S.age;
    if (c.trail) {
      c.trail = dirs.map((_, i) =>
        Number.isFinite(c.trail[i]) ? hazard(c.trail[i]) : 0,
      );
      if (!c.trail.some(Boolean)) delete c.trail;
    }
    c.stormDamage ??= 0;
    c.coolUntil ??= 0;
    if (c.pile) {
      c.pile.since ??= S.age;
      c.pile.heat = hazard(c.pile.heat);
      c.pile.fuel = condition(c.pile.fuel);
    }
  }
  for (const d of S.debris ?? []) initDebrisHazard(d);
}
function shoreExposure(c) {
  return adjacent(c).filter(([x, y]) => !deck(x, y)).length;
}
function weatherStep(at) {
  if (at < S.weather.until) return;
  const next =
    S.weather.phase === "calm"
      ? "rain"
      : S.weather.phase === "rain"
        ? "storm"
        : "calm";
  const variance = hazardRoll();
  const duration =
    next === "calm"
      ? 110 + variance * 120
      : next === "rain"
        ? 75 + variance * 65
        : 55 + variance * 55;
  const severity =
    next === "calm"
      ? 0.06 + hazardRoll() * 0.15
      : next === "rain"
        ? 0.3 + hazardRoll() * 0.27
        : 0.67 + hazardRoll() * 0.31;
  S.weather = {
    phase: next,
    severity,
    until: at + duration,
    cycle: S.weather.cycle + (next === "calm" ? 1 : 0),
  };
  if (next === "storm") {
    S.storms++;
    signal("STORM / SHORE EXPOSED");
  }
}
function exposure(b) {
  const c = deck(Math.round(b.x), Math.round(b.y));
  if (!c) return 0.0006;
  return (
    hazard(c.fire) * 0.0017 +
    hazard(c.contamination) * 0.00018 +
    (S.weather.phase === "storm"
      ? shoreExposure(c) * S.weather.severity * 0.00007
      : 0)
  );
}
function hazardStep(at) {
  weatherStep(at);
  const w = S.weather,
    dry = w.phase === "calm";
  const cells = new Map(S.land.map((c) => [id(c.x, c.y), c]));
  const prior = new Map(
    S.land.map((c) => [
      id(c.x, c.y),
      { fire: hazard(c.fire), cont: hazard(c.contamination) },
    ]),
  );
  const flotsam = new Map();
  const beachJunk = new Map();
  let burning =
    S.land.filter((c) => hazard(c.fire) > 0.035).length +
    S.debris.filter((d) => hazard(d.fire) > 0.035).length;
  const fireCap = Math.max(3, Math.ceil(S.land.length * 0.14));
  function ignite(target, field = "fire") {
    if (burning >= fireCap) return false;
    target[field] = 0.24;
    S.fireStarts++;
    burning++;
    return true;
  }
  // Stagnant mixed debris warms in dry weather; rain cools it. Ignition is a
  // function of exposure, fuel, weather and a seeded event stream, not an
  // independent chance of arbitrary building destruction.
  S.debris = S.debris.filter((d) => {
    initDebrisHazard(d);
    const c = cells.get(id(d.shoreX, d.shoreY));
    if (!c) return true;
    if (at - d.washedAt > 35)
      beachJunk.set(id(c.x, c.y), (beachJunk.get(id(c.x, c.y)) ?? 0) + 1);
    d.heat = hazard(d.heat + (dry ? 0.008 : -0.013));
    if (
      !d.fire &&
      dry &&
      at - d.washedAt > 38 &&
      at >= d.coolUntil &&
      d.fuel > 0.1 &&
      hazardRoll() < 0.00155 * d.heat * (0.65 + 0.35 * hazard(c.contamination))
    )
      ignite(d);
    if (d.fire > 0) {
      d.fire = hazard(d.fire + (dry ? 0.022 : -0.012) - (!d.fuel ? 0.06 : 0));
      d.fuel = Math.max(0, d.fuel - 0.024 * d.fire);
      flotsam.set(
        id(c.x, c.y),
        Math.max(flotsam.get(id(c.x, c.y)) ?? 0, d.fire),
      );
      if (!d.fuel) {
        S.burned++;
        return false;
      }
    }
    return true;
  });
  for (const c of S.land) {
    const k = id(c.x, c.y),
      old = prior.get(k),
      edges = shoreExposure(c);
    const near = adjacent(c)
      .map(([x, y]) => prior.get(id(x, y)))
      .filter(Boolean);
    const neighborFire = Math.max(0, ...near.map((n) => n.fire));
    const beachFire = flotsam.get(k) ?? 0;
    const pile = c.pile;
    if (pile) {
      pile.since ??= at;
      pile.heat = hazard(hazard(pile.heat) + (dry ? 0.012 : -0.016));
      pile.fuel = condition(pile.fuel);
    }
    c.fire = old.fire;
    if (!c.fire && at >= (c.coolUntil ?? 0)) {
      const hotPile =
        pile && at - pile.since > 24 && dry &&
        hazardRoll() < 0.002 * pile.heat * Math.max(...pileLoads(c).map(q=>q.abandoned?(q.combustibility??.1):1));
      const spread =
        (neighborFire > 0.45 &&
          dry &&
          hazardRoll() < 0.014 * neighborFire * (0.35 + old.cont)) ||
        (beachFire > 0.35 && hazardRoll() < 0.032 * beachFire);
      // Nearby sustained flames heat a dry structure instead of relying
      // on a rare independent spread roll each second. The same fire cap
      // and cooling interval apply; there is no spontaneous ignition.
      if (c.t >= 0 && !c.site && condition(c.health) > 0) {
        const heat = Math.max(neighborFire, beachFire);
        c.fireExposure = hazard((c.fireExposure ?? 0) +
          (dry && heat > 0.35 ? heat * 0.17 : -0.13));
        if (c.fireExposure === 0) delete c.fireExposure;
      }
      if (hotPile || spread || c.fireExposure >= 1) {
        if (ignite(c)) delete c.fireExposure;
      }
    } else if (c.fireExposure) {
      delete c.fireExposure;
    }
    if (c.fire > 0) {
      const fuel =
        pile?.fuel > 0 ||
        beachFire > 0.1 ||
        (c.t >= 0 && condition(c.health) > 0.12);
      c.fire = hazard(c.fire + (fuel && dry ? 0.014 : !dry ? -0.018 : -0.022));
      if (pile) {
        pile.fuel = Math.max(0, pile.fuel - 0.018 * c.fire);
        if (!pile.fuel) {
          const loads = pileLoads(c);
          S.scrapDestroyed += loads.filter((q) => q.origin).length;
          S.burned += loads.length;
          delete c.pile;
          S.cleared++;
        }
      }
      const damage = 0.005 * c.fire;
      c.integrity = condition(condition(c.integrity) - damage * 0.72);
      if (c.t >= 0) {
        const before = condition(c.health);
        // An unchecked indoor machinery fire destroys the structure far
        // faster than ordinary coastal corrosion. Rain still weakens it.
        c.health = condition(before - damage * (c.site ? 1.35 : 3.2));
        if (!c.site && before > 0 && c.health === 0) {
          c.fireCollapsedAt = at;
          S.fireBuildingsLost++;
          // The existing ruin renderer, service footprint and finite scrap
          // ledger own the collapse; no extra material or deleted tile.
          wreckBundle("building", c);
          for (const f of ["powerLine", "pipeLine"])
            if (c[f] !== undefined) c[f] = 0;
          invalidateUtilities();
          signal("BUILDING / FIRE COLLAPSE");
        }
      }
      for (const f of ["powerLine", "pipeLine"])
        if (c[f] !== undefined) c[f] = condition(c[f] - damage * 0.8);
    }
    if (w.phase === "storm" && edges) {
      // Only exposed tiles take direct breaker damage. Interior tiles may be
      // contaminated or lose power through a damaged coastal connection.
      const damage = 0.0009 * edges * w.severity;
      c.integrity = condition(condition(c.integrity) - damage);
      if (c.t >= 0) c.health = condition(condition(c.health) - damage * 0.8);
      for (const f of ["powerLine", "pipeLine"])
        if (c[f] !== undefined) c[f] = condition(c[f] - damage * 0.65);
      c.stormDamage = (c.stormDamage ?? 0) + damage;
      S.stormDamage += damage;
    }
    const runoff = w.phase === "storm" ? 0.015 : 0.006;
    const transfer = near.reduce((v, n) => v + n.cont - old.cont, 0) * runoff;
    const local =
      (pile?.need ? 0.0028 : 0) +
      Math.min(2, beachJunk.get(k) ?? 0) * 0.0014 +
      c.fire * 0.011 +
      beachFire * 0.007 +
      (w.phase === "storm" && edges ? 0.0005 * w.severity * edges : 0);
    c.contamination = hazard(
      old.cont + transfer + local - 0.00065 - (w.phase === "rain" ? 0.0004 : 0),
    );
    // Traffic wear is measured on actual completed edges. Rain, storm
    // runoff and ordinary weather gradually erase old footpaths.
    decayTrail(c, w);
    const neglected = at - (c.lastVisit ?? at) > 45;
    const habitat = c.t === -1 ? 1 : condition(c.health) < 0.45 ? 0.4 : 0;
    const wet =
      w.phase === "rain" ? 0.0022 : w.phase === "storm" ? 0.0014 : 0.0005;
    const growth = neglected
      ? wet * (c.road ? 0.24 : 1) * habitat * (1 - 0.6 * c.contamination)
      : -0.008;
    c.weeds = hazard(hazard(c.weeds) + growth - c.fire * 0.035);
  }
  invalidateRoutes();
}
function hazardWork(b, urgent, interrupt = false) {
  const tasks = [];
  for (const c of S.land) {
    // An unrelated maintenance/build reservation must not block an urgent
    // fire response. Only one robot is assigned to a fire frontage.
    const buildingFire = c.t >= 0 && hazard(c.fire) >= 0.2;
    if (urgent && buildingFire
      ? liveBots().some(u => u !== b && u.job?.kind === "extinguish" &&
          u.job.x === c.x && u.job.y === c.y)
      : reservedTile(c, b)) continue;
    const beach = S.debris.filter((d) => d.shoreX === c.x && d.shoreY === c.y);
    const fire = Math.max(hazard(c.fire), ...beach.map((d) => hazard(d.fire)));
    const cont = hazard(c.contamination),
      weeds = hazard(c.weeds);
    let kind, rank;
    const important =
      c.t >= 0 ||
      c.road ||
      adjacent(c).some(([x, y]) => {
        const n = deck(x, y);
        return n?.t === 0 || n?.t === 5;
      });
    const solo = liveBots().length < 2;
    const nearCargo = beach.some((d) => !d.claimed);
    if (urgent && fire >= (solo && !important ? 0.55 : 0.2)) {
      // A returning or already-busy worker only diverts for an immediate
      // threat. Idle workers attend smaller fires too.
      if (interrupt && (fire < 0.40 || !buildingFire)) continue;
      kind = "extinguish";
      rank = -fire * 18 - (important ? 4 : 0) - (buildingFire ? 5 : 0);
    } else if (
      !urgent &&
      (c.t >= 0 || c.road) &&
      cont >= (solo ? 0.74 : 0.52)
    ) {
      kind = "decontaminate";
      rank = -cont * 7;
    } else if (!urgent && weeds >= 0.86 && (important || nearCargo)) {
      kind = "clearGrowth";
      rank = -weeds * 5;
    } else if (
      !urgent &&
      cont >= (solo ? 0.86 : 0.7) &&
      (important || nearCargo)
    ) {
      kind = "decontaminate";
      rank = -cont * 5;
    } else continue;
    const access =
      kind === "extinguish" && (buildingFire || fire > 0.35)
        ? adjacentAccess(b, c)
        : walkable(c) && route(b, c)
          ? c
          : adjacentAccess(b, c);
    if (!access) continue;
    tasks.push({
      c,
      kind,
      access,
      rank: rank + routeDuration(b, access) * 0.6,
    });
  }
  const choice = tasks.sort((a, z) => a.rank - z.rank)[0];
  if (!choice) return false;
  const { c, access, kind } = choice;
  const task = { kind, x: c.x, y: c.y };
  if (kind === "extinguish") {
    task.supplied = networkStatus(c).pipeConnected;
    // Only an unladen robot on a tile centre can interrupt a trip. Release
    // its cargo claim before assigning the new cardinal route.
    if (interrupt) abandon(b);
  }
  if (kind === "decontaminate") {
    task.filter =
      S.stock[1] > (plans[S.next]?.[1][1] ?? 0) ||
      (hazard(c.contamination) > 0.88 && S.stock[1] > 0);
    task.filter=task.filter&&replacementBudget(b,[0,1]);
    if (task.filter) S.stock[1]--;
  }
  job(b, task, access);
  signal(
    kind === "extinguish"
      ? "SUPPRESSING FIRE"
      : kind === "clearGrowth"
        ? "CLEARING OVERGROWTH"
        : "CLEANING CONTAMINATION",
  );
  return true;
}
function completeHazardJob(b) {
  const c = deck(b.job.x, b.job.y),
    kind = b.job.kind;
  if (c) {
    if (kind === "extinguish") {
      c.fire = 0;
      c.coolUntil = S.age + 100;
      delete c.fireExposure;
      if (c.pile) c.pile.heat = 0;
      for (const d of S.debris)
        if (d.shoreX === c.x && d.shoreY === c.y) {
          d.fire = 0;
          d.heat = 0;
          d.coolUntil = S.age + 100;
        }
      S.suppressed++;
      signal("FIRE / SUPPRESSED");
    } else if (kind === "clearGrowth") {
      c.weeds = 0;
      c.lastVisit = S.age;
      S.growthCleared++;
      signal("DECK / GROWTH CLEARED");
    } else {
      c.contamination = b.job.filter ? 0.035 : 0.19;
      S.decontaminated++;
      signal("DECK / CLEANED");
    }
    invalidateRoutes();
  }
  idle(b);
}
function finish(reason) {
  S.ended = true;
  S.endReason = reason;
}
function migrateWear() {
  const legacy = S.economy !== economyVersion;
  S.stock = mats.map((_, i) => S.stock?.[i] ?? 0);
  S.extensions ??= 0;
  S.roadsBuilt ??= 0;
  S.powerLinesBuilt ??= 0;
  S.pipesBuilt ??= 0;
  S.utilityRepairs ??= 0;
  invalidateUtilities();
  S.economy = economyVersion;
  if (legacy && !S.ended) {
    // Preserve terrain, inventory, jobs and condition. Re-plan towards the new
    // intermediate industries; old completed buildings stay useful.
    S.next = order.find((t) => !hasFacility(t)) ?? 13;
    for (const c of S.land)
      if (c.t === -1 && !c.pile && (c.x === 0 || c.y === 0)) c.road = true;
  }
  invalidateRoutes();
  S.land.forEach((c) => {
    c.integrity = condition(c.integrity);
    c.health = condition(c.health);
  });
  S.bots.forEach((b, i) => {
    b.health = condition(b.health);
    b.unitId ??= i + 1;
  });
  S.unitSerial = Math.max(S.unitSerial ?? 0, ...S.bots.map((b) => b.unitId));
  S.serial = Math.max(S.serial ?? 0, ...(S.debris ?? []).map((d) => d.uid));
  initializeHazards();
  if (legacy) {
    for (const d of S.debris ?? []) {
      if (!Number.isInteger(d.shoreX)) beachDebris(d);
      d.claimed = false;
      delete d.hooked;
    }
    // An unfinished floating haul has not collected material yet. Cancel the
    // outdated intercept target and leave the beached load claimable.
    for (const b of S.bots)
      if (b.job?.kind === "haul" && !b.load) {
        b.x = Math.round(b.x);
        b.y = Math.round(b.y);
        idle(b);
      }
    for (const b of S.bots) {
      if (b.job?.kind === "refine" && !b.job.inputs && b.phase !== "return") {
        const recipe = recipes.find((r) => r.m === b.job.m);
        if (recipe) b.job.inputs = recipe.cost.slice();
      }
    }
  }
  migrateOccupancy();
  // Modern drifting saves retain their exact current and position; historic
  // floating records had no trajectory and can be grounded once on migration.
  for (const d of S.debris ?? []) {
    if (!Number.isInteger(d.shoreX) && !d.drift) beachDebris(d);
    // Older moving saves used .46–.68 grid units/s. Preserve the physical
    // position, lane and heading; convert only their intrinsic speed into
    // the new slower range once, rather than respawn or relocate cargo.
    if (d.drift?.speed >= 0.46) {
      d.drift.speed = 0.24 + 0.12 * Math.min(1, (d.drift.speed - 0.46) / 0.22);
      d.drift.phase += (S.age - d.drift.born) * (0.47 - 0.23);
    }
  }
  S.scrap ??= [];
  S.scrapCreated ??= 0;
  S.scrapStashed ??= 0;
  S.scrapRecovered ??= 0;
  S.scrapDestroyed ??= 0;
  // Existing dead assets predate this inventory; only new failures earn
  // salvage, so reloading a legacy ruin cannot repeatedly mint resources.
  for (const c of S.land)
    if (c.t >= 0 && !c.site && condition(c.health) === 0) c.wrecked ??= true;
  for (const b of S.bots) if (!alive(b)) b.wrecked ??= true;
  S.serial = Math.max(S.serial ?? 0, ...S.scrap.map((q) => q.uid));
  S.driftLanded ??= 0;
  S.driftSpawned ??= 0;
  S.driftSeed ??= ((S.art?.seed ?? S.seed) ^ 0xcd61a7f3) >>> 0;
  initializeWildlife();
}
const id = (x, y) => x + "," + y;
const dirs = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
function grid(x, y) {
  return [(x - y) * 16, (x + y) * 8];
}
function adjacent(a) {
  return dirs.map(([x, y]) => [a.x + x, a.y + y]);
}
function deck(x, y) {
  return S.land.find((b) => b.x === x && b.y === y);
}
function migrateOccupancy() {
  if (S.occupancy === 1) return;
  S.occupancy = 1;
  const free = S.land.filter(traversable);
  for (const d of S.debris ?? []) {
    const c = deck(d.shoreX, d.shoreY);
    if (c?.t >= 0) beachDebris(d);
  }
  for (const b of S.bots) {
    const current = deck(Math.round(b.x), Math.round(b.y));
    if (!traversable(current)) {
      const access = free
        .slice()
        .sort(
          (a, z) =>
            Math.abs(a.x - b.x) +
            Math.abs(a.y - b.y) -
            Math.abs(z.x - b.x) -
            Math.abs(z.y - b.y),
        )[0];
      if (access) {
        b.x = access.x;
        b.y = access.y;
      }
    } else {
      b.x = Math.round(b.x);
      b.y = Math.round(b.y);
    }
    if (!b.job) continue;
    let target;
    if (b.job.kind === "process") target = deck(b.job.x, b.job.y);
    else if (b.phase === "sort" || b.phase === "return")
      target = deck(depot.x, depot.y);
    else if (b.job.kind === "haul") {
      const d = S.debris.find((d) => d.uid === b.job.uid);
      target = d && deck(d.shoreX, d.shoreY);
      if (target && !traversable(target)) {
        const face = shoreFaces().find(({ c }) => route(b, c));
        if (face) {
          d.shoreX = face.c.x;
          d.shoreY = face.c.y;
          d.shoreSide = face.side;
          const [dx, dy] = dirs[face.side],
            [x, y] = grid(face.c.x, face.c.y),
            [u, v] = grid(dx, dy);
          d.x = x + u * 0.65;
          d.y = y + v * 0.65;
          target = face.c;
        }
      }
    } else target = deck(b.job.x, b.job.y);
    if (target && target.t === -1 && !traversable(target))
      target = adjacentAccess(b, target);
    if (b.job.kind === "dump" && target) target = adjacentAccess(b, target);
    const oldPhase = b.phase;
    setPath(b, target);
    if (b.path && b.path.length) {
      if (oldPhase === "sort") b.phase = "return";
      else if (oldPhase === "work") b.phase = "out";
    }
  }
}
function decayTrail(c, weather) {
  if (!c.trail) return 0;
  const loss =
    weather.phase === "storm"
      ? 0.0024
      : weather.phase === "rain"
        ? 0.0016
        : 0.0008;
  c.trail = c.trail.map((v) => Math.max(0, hazard(v) - loss));
  const strength = Math.max(...c.trail);
  if (!strength) delete c.trail;
  return strength;
}
function recordTraffic(from, to) {
  if (!from || !to) return;
  const i = dirs.findIndex(
    ([dx, dy]) => to.x - from.x === dx && to.y - from.y === dy,
  );
  if (i < 0) return;
  const a = deck(from.x, from.y),
    z = deck(to.x, to.y);
  if (!traversable(z) || !a || a.t !== -1 || a.site) return;
  const j = (i + 2) % 4;
  a.trail ??= [0, 0, 0, 0];
  z.trail ??= [0, 0, 0, 0];
  const wear = hazard(Math.max(a.trail[i] ?? 0, z.trail[j] ?? 0) + 0.14);
  if (a.trail[i] !== wear || z.trail[j] !== wear) {
    a.trail[i] = z.trail[j] = wear;
    // Completed traffic changes route weights, including requests from
    // another bot in this same simulation tick. Utility geometry is intact.
    routes.clear();
  }
}
function trailVegetation(c, i) {
  // Wear is local to the narrow travelled strip. Nearby weeds stay intact
  // and the aggregate tile obstruction still needs actual clearing labor.
  return hazard(c?.weeds) * (1 - 0.72 * hazard(c?.trail?.[i]));
}
function shore() {
  let slots = new Map();
  for (let cell of S.land)
    for (let [x, y] of adjacent(cell))
      if (!deck(x, y)) slots.set(id(x, y), { x, y });
  return [...slots.values()];
}
function bot(x, y) {
  return {
    x,
    y,
    job: null,
    path: [],
    carry: -1,
    phase: "idle",
    time: 0,
    health: 1,
  };
}
let S;
// Shared with the autonomous look-ahead worker: wildlife follows the same
// physical fixture selection as the actual bridge and rendered lamps.
const rand = i => { const n=Math.sin(i*345.37)*45657.87;return n-Math.floor(n); };
let fixtureWorld,fixtureAge=-1,fixtureList=new Set();
function buildingFixtureOn(c) {
  if(fixtureWorld!==S||fixtureAge!==S.age){
    fixtureWorld=S;fixtureAge=S.age;
    const equipped=S.land.filter(k=>k.t>=0&&!k.site&&!k.pile);
    const rank=k=>rand((S.art?.seed??S.seed)%41977+k.x*1187+k.y*4139+k.t*337);
    equipped.sort((a,b)=>rank(a)-rank(b)||a.x-b.x||a.y-b.y);
    fixtureList=new Set(equipped.slice(0,Math.max(1,Math.floor(equipped.length/5))));
  }
  return fixtureList.has(c);
}
function roll() {
  S.seed = (S.seed * 1664525 + 1013904223) >>> 0;
  return S.seed / 4294967296;
}
function terrain(seed) {
  // Independent seeded shoreline stream; a compact cross guarantees access to
  // the relay, while growth along randomized arms yields distinct connected shores.
  let n = (seed ^ 0x85ebca6b) >>> 0;
  const r = () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
  const cells = [
    [0, 0, 0],
    [-2, 0, 1],
    [0, -2, 2],
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [1, 1],
  ];
  const size = 34 + Math.floor(r() * 8);
  const wind = dirs[Math.floor(r() * 4)];
  while (cells.length < size) {
    const options = new Map();
    for (const [a, b] of cells)
      for (const [dx, dy] of dirs) {
        const x = a + dx,
          y = b + dy;
        if (
          Math.abs(x) > 6 ||
          Math.abs(y) > 6 ||
          cells.some(([i, j]) => i === x && j === y)
        )
          continue;
        const k = id(x, y);
        options.set(k, { x, y, weight: (options.get(k)?.weight ?? 0) + 1 });
      }
    const candidates = [...options.values()]
      .map((c) => ({
        ...c,
        score:
          c.weight * 0.7 +
          (c.x * wind[0] + c.y * wind[1]) * 0.2 -
          Math.hypot(c.x, c.y) * 0.27 +
          r() * 3,
      }))
      .sort((a, b) => b.score - a.score);
    cells.push([candidates[0].x, candidates[0].y]);
  }
  const pass = cells.filter((c) => c[2] === undefined);
  const seen = new Set([id(1, 1)]);
  const todo = [[1, 1]];
  while (todo.length) {
    const [x, y] = todo.pop();
    for (const [dx, dy] of dirs) {
      const a = x + dx,
        z = y + dy,
        k = id(a, z);
      if (!seen.has(k) && pass.some((c) => c[0] === a && c[1] === z)) {
        seen.add(k);
        todo.push([a, z]);
      }
    }
  }
  // Starter buildings can divide a very narrow procedural peninsula.
  // Grow the missing bypasses rather than treating their interiors as aisles.
  if (seen.size !== pass.length) {
    for (const [x, y] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [-2, 1],
      [-1, -2],
      [1, -2],
      [-2, -1],
      [0, -3],
      [-3, 0],
      [-3, 1],
      [1, -3],
    ])
      if (!cells.some((c) => c[0] === x && c[1] === y)) cells.push([x, y]);
  }
  return cells;
}
// Abandoned shoreline industry already contains physical scrap when a new
// colonist arrives. These are finite, staged loads, never stock credited by
// the renderer or a renewable spawn. Existing saves never enter this path.
function seedScrapyard(seed) {
  let rng = (seed ^ 0x3ab8cc19) >>> 0;
  const next = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 4294967296;
  const manifestFamilies = [
    ["Bent ferrous plate", [8], 0],
    ["Crushed motor housing", [8], 0],
    ["Flattened steel drums", [8], 0],
    ["Broken conduit bundle", [8, 9], 1],
    ["Cracked steel brackets", [8], 0],
    ["Fused polymer offcuts", [9], 1],
    ["Resin-caked wiring", [9], 1],
    ["Weathered insulation", [9], 1],
    ["Leaking chemical drums", [9], 2],
    ["Corroded filter banks", [8], 0],
    ["Shattered monitor glass", [8, 10], 3],
    ["Laminate glazing", [9, 10], 3],
    ["Spent alloy chassis", [8, 11], 4],
    ["Salt-damaged control board", [8, 10, 12], 5],
  ];
  const origin = S.bots[0], selected = [], initialFree = S.land.filter(traversable).length;
  const initialShore = S.land.filter(c => traversable(c) && shoreExposure(c) > 0).length;
  const target = Math.min(6, Math.max(5, Math.floor(initialFree * .15)));
  let loose = 0;
  for (let k = 0; k < target; k++) {
    // Exactly the same connectivity and machine-frontage guard used for
    // paid construction. Do not take roads, the robot, or all usable shore.
    const free = S.land.filter(traversable), shore = free.filter(c => shoreExposure(c)>0);
    const candidates = free.filter(c =>
      !c.road && (c.x !== origin.x || c.y !== origin.y) &&
      route(origin,c) && canOccupy(c) &&
      selected.every(p=>adjacent(p).some(([x,y])=>{const q=deck(x,y);return q!==c&&traversable(q);})) &&
      free.length > Math.max(17, initialFree-target) &&
      (!shoreExposure(c) || shore.length > Math.max(6, Math.ceil(initialShore*.68)))
    ).map(c => {
      const nearest = selected.length ? Math.min(...selected.map(q => Math.hypot(q.x-c.x,q.y-c.y))) : 3;
      const toYard = Math.hypot(c.x-origin.x,c.y-origin.y);
      // Some foreground waste, other heaps along quiet industrial margins.
      // A soft repulsion avoids either a line or a perfect ring of piles.
      const near = k<2 ? -Math.abs(toYard-2)*1.35 : -Math.abs(toYard-3.1)*.38;
      return {c,rank:near+Math.min(3,nearest)*.48+next()*2.6+shoreExposure(c)*.28};
    }).sort((a,b)=>b.rank-a.rank);
    const c = candidates[0]?.c;if(!c)break;
    selected.push(c);
    const n = k<2?5:3+Math.floor(next()*3);
    for(let j=0;j<n;j++){
      // Just three directly recoverable pieces, one of each starter input.
      // Everything else competes for actual processing buildings and time.
      let kind, stages, material;
      if(j===0 && loose<3){material=loose++;kind=["Loose metal fittings","Loose polymer fragments","Sealed acid canister"][material];stages=[];}
      else {const family=manifestFamilies[Math.floor(next()*manifestFamilies.length)];kind=family[0];stages=family[1].slice();material=family[2];}
      const uid=++S.serial,shape=Math.floor(next()*10000);
      putPile(c,{
        uid,shape,kind,stages,need:stages[0]??0,out:[[material,1]],
        source:"abandoned",abandoned:true,combustibility:[.025,.075,.11,.025,.04,.08][material],since:0,heat:next()*.12,fuel:.83+next()*.17,
      });
    }
    // Salt-weathered, long-neglected patches, still safely accessible and
    // repairable. Existing ecology/hazards continue evolving as usual.
    c.contamination=Math.max(c.contamination||0,.08+next()*.16);
    c.weeds=Math.max(c.weeds||0,.18+next()*.28);
  }
  S.abandonedScrapyard = {initialHeaps:selected.length,initialLoads:S.land.reduce((n,c)=>n+pileLoads(c).filter(q=>q.abandoned).length,0)};
}
function start(seed = crypto.getRandomValues(new Uint32Array(1))[0]) {
  S = {
    seed,
    hazardSeed: (seed ^ 0xb7e15163) >>> 0,
    land: [],
    bots: [bot(1, 1)],
    stock: mats.map(() => 0),
    economy: economyVersion,
    extensions: 0,
    roadsBuilt: 0,
    powerLinesBuilt: 0,
    pipesBuilt: 0,
    utilityRepairs: 0,
    debris: [],
    lost: 0,
    escaped: 0,
    timer: 3,
    picked: 0,
    placed: 0,
    next: 3,
    blocked: 0,
    cleared: 0,
    ended: false,
    message: "",
    until: 0,
    serial: 0,
    age: 0,
    unitSerial: 1,
  };
  for (let [x, y, t] of terrain(seed)) {
    S.land.push({
      x,
      y,
      t: t ?? -1,
      s: roll() * 8,
      integrity: 1,
      health: 1,
      road: t === undefined && (x === 0 || y === 0),
    });
  }

  migrateWear();
  // New camps have short paths worn by the crew, not a geometric road grid.
  // Keep relay service access while allowing routes to meander with the coast.
  let roadSeed = (seed ^ 0x312a5d37) >>> 0;
  const roadRand = () =>
    (roadSeed = (Math.imul(roadSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const c of S.land) c.road = false;
  const trails = S.land.filter(
    (c) => c.t === -1 && adjacent(c).some(([x, y]) => deck(x, y)?.t === 0),
  );
  const trail = trails[Math.floor(roadRand() * trails.length)];
  if (trail) trail.road = true;
  for (let i = 0; i < Math.min(8, Math.floor(S.land.length / 5)); i++) {
    const options = S.land.filter(
      (c) =>
        c.t === -1 && !c.road && adjacent(c).some(([x, y]) => deck(x, y)?.road),
    );
    if (!options.length) break;
    const chosen = options
      .map((c) => ({
        c,
        rank:
          roadRand() * 4 -
          adjacent(c).filter(([x, y]) => deck(x, y)?.road).length * 0.55,
      }))
      .sort((a, z) => z.rank - a.rank)[0].c;
    chosen.road = true;
  }
  invalidateRoutes();
  for (const c of S.land) {
    if (c.t === -1 && !c.road && shoreExposure(c) > 0)
      c.weeds = 0.08 + hazardRoll() * 0.17;
    if (shoreExposure(c) > 0) c.contamination = hazardRoll() * 0.07;
  }
  seedScrapyard(seed);
  beginDesigns(seed);
  for (let i = 0; i < 4; i++) spawn();
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(S));
  } catch {
    signal("SAVE FAILED");
  }
}
function signal(text) {
  S.message = text;
  S.until = S.age + 3;
}
function shoreFaces() {
  const out = [];
  for (const c of S.land)
    if (c.t === -1 && !c.site && condition(c.integrity) > 0)
      for (let i = 0; i < dirs.length; i++) {
        const [dx, dy] = dirs[i];
        if (!deck(c.x + dx, c.y + dy)) out.push({ c, side: i });
      }
  return out;
}
function beachDebris(d) {
  const faces = shoreFaces();
  // Each face holds one piece where space permits; when migrating a crowded
  // prior save, reuse faces rather than deleting existing salvage.
  const free = faces.filter(
    ({ c, side }) =>
      !(S.debris ?? []).some(
        (q) =>
          q !== d &&
          q.shoreX === c.x &&
          q.shoreY === c.y &&
          q.shoreSide === side,
      ),
  );
  const options = free.length ? free : faces;
  if (!options.length) return false;
  const choice = options
    .map((f) => ({ f, rank: roll() * 2 + (f.c.pile ? 0 : 1.5) }))
    .sort((a, z) => z.rank - a.rank)[0].f;
  const { c, side } = choice;
  const [dx, dy] = dirs[side],
    [x, y] = grid(c.x, c.y),
    [u, v] = grid(dx, dy);
  d.shoreX = c.x;
  d.shoreY = c.y;
  d.shoreSide = side;
  d.x = x + u * 0.65;
  d.y = y + v * 0.65;
  d.side = Math.sign(v) || 1;
  d.v = 0;
  d.gap = 0;
  delete d.drift;
  d.washedAt ??= S.age;
  return true;
}
function driftBounds() {
  return {
    minX: Math.min(...S.land.map((c) => c.x)),
    maxX: Math.max(...S.land.map((c) => c.x)),
    minY: Math.min(...S.land.map((c) => c.y)),
    maxY: Math.max(...S.land.map((c) => c.y)),
  };
}
function driftRoll() {
  S.driftSeed = (Math.imul(S.driftSeed, 1664525) + 1013904223) >>> 0;
  return S.driftSeed / 4294967296;
}
function currentHeading() {
  // Prevailing current shifts with the tide; existing floating debris keeps
  // its physical heading, while rain and storm accelerate drift.
  return (Math.floor(S.age / 45) + ((S.art?.seed ?? S.seed) >>> 30)) % 4;
}
function setDriftPosition(d) {
  [d.x, d.y] = grid(d.drift.u, d.drift.v);
  d.side = Math.sign(d.drift.du + d.drift.dv) || 1;
}
function spawn() {
  // A hostile stretch of ocean has sparse offshore traffic. Stop spawning
  // at eight floating pieces, and stop directing new traffic to shore when
  // fourteen pieces are already grounded. Existing pieces can still land;
  // never silently remove solids or claimed cargo.
  if (S.debris.filter((d) => d.drift).length >= 8) return false;
  const preferred = currentHeading();
  const freeFaces = shoreFaces().filter(({ c, side }) => {
    if (
      !traversable(c) ||
      S.debris.some(
        (d) => d.shoreX === c.x && d.shoreY === c.y && d.shoreSide === side,
      )
    )
      return false;
    const heading = (side + 2) % 4,
      [du, dv] = dirs[heading],
      axis = du ? "x" : "y",
      across = du ? "y" : "x",
      direction = du || dv;
    return (
      !S.land.some(
        (n) => n[across] === c[across] && (n[axis] - c[axis]) * direction < 0,
      ) &&
      !S.debris.some(
        (d) =>
          d.drift?.du === du &&
          d.drift?.dv === dv &&
          Math.abs(d.drift.lane - c[across]) < 0.5,
      )
    );
  });
  const bypass =
    driftRoll() < 0.24 ||
    !freeFaces.length ||
    S.debris.filter((d) => !d.drift).length >= 14;
  const favored = freeFaces.filter(({ side }) => side === (preferred + 2) % 4);
  const options = favored.length && driftRoll() < 0.72 ? favored : freeFaces;
  const face = bypass
    ? null
    : options[Math.floor(driftRoll() * options.length)];
  const heading = face ? (face.side + 2) % 4 : preferred;
  const [du, dv] = dirs[heading];
  const axis = du ? "x" : "y",
    across = du ? "y" : "x",
    direction = du || dv;
  const bounds = driftBounds(),
    low = axis === "x" ? bounds.minX : bounds.minY,
    high = axis === "x" ? bounds.maxX : bounds.maxY,
    crossLow = across === "x" ? bounds.minX : bounds.minY,
    crossHigh = across === "x" ? bounds.maxX : bounds.maxY;
  const lane =
    face?.c[across] ??
    (driftRoll() < 0.5
      ? crossLow - 1.5 - driftRoll() * 1.5
      : crossHigh + 1.5 + driftRoll() * 1.5);
  const position =
    (direction > 0 ? low : high) - direction * (4 + driftRoll() * 3);
  const d = {
    uid: ++S.serial,
    shape: Math.floor(driftRoll() * 10000),
    claimed: false,
    drift: {
      u: du ? position : lane,
      v: du ? lane : position,
      du,
      dv,
      lane,
      speed: 0.24 + driftRoll() * 0.12,
      phase: driftRoll() * Math.PI * 2,
      born: S.age,
    },
  };
  const offset =
    (0.11 + (S.weather?.severity ?? 0.1) * 0.1) * Math.sin(d.drift.phase);
  if (du) d.drift.v += offset;
  else d.drift.u += offset;
  setDriftPosition(d);
  initDebrisHazard(d);
  S.debris.push(d);
  S.driftSpawned++;
  return true;
}
function advanceDrift(dt) {
  if (!S.debris.some((d) => d.drift)) return;
  const bounds = driftBounds(),
    weather = S.weather?.severity ?? 0.1;
  // A modest cross-current oscillation within the floating lane, visible
  // against the rolling ocean, does not allow a piece to cross land.
  const occupied = new Set(
    S.debris
      .filter((d) => Number.isInteger(d.shoreX))
      .map((d) => id(d.shoreX, d.shoreY) + "," + d.shoreSide),
  );
  for (const d of S.debris) {
    const f = d.drift;
    if (!f) continue;
    const distance =
      f.speed *
      (0.86 + weather * 0.64 + 0.12 * Math.sin(S.age * 0.12 + f.phase)) *
      dt;
    const lateral =
      f.lane +
      (0.11 + weather * 0.1) * Math.sin((S.age - f.born) * 0.23 + f.phase);
    const cross = (prior) =>
      prior + Math.max(-0.12 * dt, Math.min(0.12 * dt, lateral - prior));
    const u = f.du ? f.u + f.du * distance : cross(f.u),
      v = f.dv ? f.v + f.dv * distance : cross(f.v);
    const cx = Math.round(u + f.du * 0.15),
      cy = Math.round(v + f.dv * 0.15);
    const c = deck(cx, cy);
    if (c) {
      const side = dirs.findIndex(([x, y]) => x === -f.du && y === -f.dv);
      const faceKey = id(cx, cy) + "," + side;
      const clear =
        traversable(c) && !deck(cx - f.du, cy - f.dv) && !occupied.has(faceKey);
      if (clear) {
        // Stop on the first actual contact at the outside lip of a valid face.
        // Only the primary coordinate is clamped, by at most one simulation step.
        f.u = f.du ? cx - f.du * 0.65 : u;
        f.v = f.dv ? cy - f.dv * 0.65 : v;
        setDriftPosition(d);
        d.shoreX = cx;
        d.shoreY = cy;
        d.shoreSide = side;
        d.washedAt = S.age;
        d.v = 0;
        d.gap = 0;
        delete d.drift;
        occupied.add(faceKey);
        S.driftLanded++;
      } else {
        // Heavy, occupied or ruined shore faces deflect flotsam back into
        // open water. No path through the foundation and no free cargo.
        f.du = -f.du;
        f.dv = -f.dv;
        setDriftPosition(d);
      }
      continue;
    }
    f.u = u;
    f.v = v;
    setDriftPosition(d);
    if (
      (f.du > 0 && u > bounds.maxX + 7) ||
      (f.du < 0 && u < bounds.minX - 7) ||
      (f.dv > 0 && v > bounds.maxY + 7) ||
      (f.dv < 0 && v < bounds.minY - 7) ||
      S.age - f.born > 180
    ) {
      d.escaped = true;
      S.escaped++;
    }
  }
  S.debris = S.debris.filter((d) => !d.escaped);
}
function wave(d) {
  return d.y ?? 0;
}
function radius() {
  return Math.max(
    65,
    ...S.land.map((c) => {
      let [x, y] = grid(c.x, c.y);
      return Math.hypot(x, y * 1.55) + 15;
    }),
  );
}
function level() {
  return 1 + order.filter(online).length;
}
function afford(t) {
  return plans[t][1].every((n, i) => S.stock[i] >= n);
}
// Keep the material for one actual replacement only while the yard's
// remaining crew is vulnerable, a mill is accessible/operational, and no
// replacement is already paid for. This is a spending decision, not stock
// creation; healthy crews and legacy saves retain the original budget.
function replacementReserve(b) {
  if(!S.abandonedScrapyard||S.bots.some(u=>u.job?.kind==="fabricate"))return false;
  const units=liveBots(),health=units.map(u=>condition(u.health)).sort((a,z)=>z-a);
  const endangered=(units.length===1&&health[0]<.78)||
    (units.length===2&&health[0]<.62)||
    (units.length===3&&health[0]<.39);
  return endangered&&!!processor(b,5);
}
function replacementBudget(b,cost) {
  if(!replacementReserve(b))return true;
  return [2,1].every((reserve,i)=>!(cost[i]>0)||S.stock[i]-cost[i]>=reserve);
}
function count(t) {
  return S.land.filter((c) => c.t === t && operational(c)).length;
}
function power(t) {
  return S.land
    .filter((c) => c.t === t && operational(c))
    .reduce((sum, c) => sum + condition(c.health) * hazardEfficiency(c), 0);
}
function online(t) {
  return count(t) > 0;
}
function hasFacility(t) {
  return S.land.some((c) => c.t === t && !c.site && condition(c.health) > 0);
}
let routes = new Map(),
  routesAt = -1;
function invalidateRoutes() {
  routes.clear();
  routesAt = -1;
  invalidateUtilities();
}
function travelFactor(c) {
  return (
    (0.45 + 0.55 * condition(c?.integrity)) *
    (c?.road ? 1.5 : 1) *
    hazardEfficiency(c)
  );
}
// A trail is a real shared cardinal edge, not a whole clear tile. Only
// reciprocal worn strips speed travel; a one-sided old record cannot
// create a cheap direction, and obstructed edges never receive a bonus.
// At full wear an unpaved edge is still slower than a paid paved road.
const wornEdgeBonus = 0.18;
function edgeTrailStrength(from, to) {
  if (!from || !to || !from.trail || !to.trail) return 0;
  const i = dirs.findIndex(([dx, dy]) => to.x-from.x===dx && to.y-from.y===dy);
  if (i < 0 || !traversable(from) || !traversable(to)) return 0;
  return Math.min(hazard(from.trail[i]), hazard(to.trail[(i+2)%4]));
}
function edgeTravelFactor(from, to) {
  return travelFactor(to) * (1 + wornEdgeBonus * edgeTrailStrength(from, to));
}
function routeTree(b) {
  if (routesAt !== S.age) {
    routes.clear();
    routesAt = S.age;
  }
  const px = Math.round(b.x),
    py = Math.round(b.y);
  const origin = id(px, py);
  if (routes.has(origin)) return routes.get(origin);
  const cells = new Map(S.land.map((c) => [id(c.x, c.y), c]));
  const found = new Map([[origin, { dist: 0, path: [] }]]);
  const pending = [{ x: px, y: py, dist: 0 }];
  while (pending.length) {
    pending.sort((a, z) => z.dist - a.dist);
    const c = pending.pop(),
      k = id(c.x, c.y),
      here = found.get(k);
    if (c.dist !== here.dist) continue;
    const from = cells.get(k);
    for (const [x, y] of adjacent(c)) {
      const nid = id(x, y),
        n = cells.get(nid);
      if (!traversable(n)) continue;
      const dist = c.dist + 1 / edgeTravelFactor(from, n);
      if ((found.get(nid)?.dist ?? Infinity) <= dist) continue;
      found.set(nid, { dist, path: here.path.concat({ x, y }) });
      pending.push({ x, y, dist });
    }
  }
  routes.set(origin, found);
  return found;
}
function routeEntry(b, dest) {
  const c = dest && deck(dest.x, dest.y);
  if (!c) return null;
  const tree = routeTree(b);
  if (traversable(c)) return tree.get(id(c.x, c.y)) ?? null;
  if (c.t < 0) return null;
  return (
    adjacent(c)
      .filter(([x, y]) => traversable(deck(x, y)))
      .map(([x, y]) => tree.get(id(x, y)))
      .filter(Boolean)
      .sort((a, z) => a.dist - z.dist)[0] ?? null
  );
}
function route(b, dest) {
  // The route tree is cached per origin for this simulation tick. Each
  // robot (and discard's service-frontage trimming) owns its waypoint
  // list so shifting one completed edge cannot remove another's turn.
  return routeEntry(b, dest)?.path.slice() ?? null;
}
function routeDuration(b, c) {
  return (routeEntry(b, c)?.dist ?? Infinity) / speed(b);
}
function serviceCell(b, target) {
  const path = route(b, target);
  if (!path) return null;
  const position = path.at(-1) ?? { x: Math.round(b.x), y: Math.round(b.y) };
  return deck(position.x, position.y);
}
function setPath(b, target) {
  b.path = route(b, target);
  const endpoint = b.path?.at(-1) ?? { x: Math.round(b.x), y: Math.round(b.y) };
  b.access = { x: endpoint.x, y: endpoint.y };
}
// Construction cannot close a travel corridor, an occupied cell, or a
// machine's only service frontage. Maintain the reachable component.
function occupiedByRoute(c, except = null) {
  return S.bots.some(
    (b) =>
      b !== except &&
      ((Math.round(b.x) === c.x && Math.round(b.y) === c.y) ||
        (b.from?.x === c.x && b.from?.y === c.y) ||
        b.path?.some((n) => n.x === c.x && n.y === c.y) ||
        (b.access?.x === c.x && b.access?.y === c.y && b.job)),
  );
}
function canOccupy(c) {
  if (c.t >= 3 && !c.site) {
    // Refurbishment keeps exactly the same solid footprint. A repairable
    // redundant or ruined structure needs a reachable service frontage,
    // not a free floor under the existing walls.
    return (
      !occupiedByRoute(c) &&
      adjacent(c).some(([x, y]) => traversable(deck(x, y)))
    );
  }
  if (!traversable(c) || occupiedByRoute(c)) return false;
  if (S.debris.some((d) => d.shoreX === c.x && d.shoreY === c.y)) return false;
  const neighbors = adjacent(c)
    .map(([x, y]) => deck(x, y))
    .filter(traversable);
  if (!neighbors.length) return false;
  const seen = new Set([id(c.x, c.y), id(neighbors[0].x, neighbors[0].y)]);
  const queue = [neighbors[0]];
  while (queue.length)
    for (const [x, y] of adjacent(queue.pop())) {
      const k = id(x, y),
        n = deck(x, y);
      if (!seen.has(k) && traversable(n)) {
        seen.add(k);
        queue.push(n);
      }
    }
  if (!neighbors.every((n) => seen.has(id(n.x, n.y)))) return false;
  return adjacent(c).every(([x, y]) => {
    const n = deck(x, y);
    return (
      !n ||
      n.t < 0 ||
      adjacent(n).some(
        ([a, z]) => (a !== c.x || z !== c.y) && traversable(deck(a, z)),
      )
    );
  });
}

function reach() {
  return 37 + Math.min(18, power(3) * 6) + Math.min(12, power(13) * 8);
}
function speed(b) {
  return (
    (pacing.travel + Math.min(0.52, power(6) * 0.16)) * (b ? efficiency(b) : 1)
  );
}
function job(b, j, c) {
  b.job = j;
  setPath(b, c);
  b.phase = "out";
  b.time = 0;
}
function idle(b) {
  b.job = null;
  b.path = [];
  delete b.access;
  delete b.from;
  b.phase = "idle";
  b.time = 0;
  b.carry = -1;
}
function reservedTile(c, b) {
  return liveBots().some(
    (u) =>
      u !== b &&
      ((reservesTile.has(u.job?.kind) && u.job.x === c.x && u.job.y === c.y) ||
        (u.job?.kind === "salvage" &&
          u.job.stashX === c.x &&
          u.job.stashY === c.y)),
  );
}
function adjacentAccess(b, c) {
  return adjacent(c)
    .map(([x, y]) => deck(x, y))
    .filter((n) => traversable(n) && route(b, n))
    .sort((a, z) => routeDuration(b, a) - routeDuration(b, z))[0];
}
function utilityDistance(c, field) {
  const nodes = S.land.filter((n) => utilityNode(n, field));
  return nodes.length
    ? Math.min(...nodes.map((n) => Math.abs(n.x - c.x) + Math.abs(n.y - c.y)))
    : 0;
}
function coastalSite(t, c) {
  return !(t === 16 || t === 17) || adjacent(c).some(([x, y]) => !deck(x, y));
}
function preservesIntake(c) {
  return adjacent(c).every(([x, y]) => {
    const n = deck(x, y);
    return (
      !n ||
      !(n.t === 16 || n.t === 17) ||
      adjacent(n).filter(([a, b]) => !deck(a, b)).length > 1
    );
  });
}
function chooseSite(t, b = depot) {
  // Construction builds on existing empty deck, not magically on water.
  const options = S.land.filter(
    (c) =>
      c.t === -1 &&
      !c.road &&
      !c.site &&
      walkable(c) &&
      hazard(c.fire) < 0.18 &&
      hazard(c.weeds) < 0.8 &&
      hazard(c.contamination) < 0.8 &&
      route(b, c) &&
      !reservedTile(c, b) &&
      canOccupy(c) &&
      (!(t === 16 || t === 17) || adjacent(c).some(([x, y]) => !deck(x, y))),
  );
  return options
    .map((c) => ({
      c,
      score:
        adjacent(c).filter(([x, y]) => !deck(x, y)).length *
          (t === 16 || t === 17 ? 4 : 1.6) -
        (powerDemand(t) > 0
          ? utilityDistance(c, "powerLine") * 2
          : generators.has(t)
            ? utilityDistance(c, "powerLine") * 1.5
            : 0) -
        (pipeDemand(t) ? utilityDistance(c, "pipeLine") * 1.8 : 0) +
        adjacent(c).filter(([x, y]) => deck(x, y)?.road).length * 0.8 -
        routeDuration(b, c) * 0.18 +
        roll() * 3,
    }))
    .sort((a, z) => z.score - a.score)[0]?.c;
}
function extension(b, forced = false) {
  if (S.land.length >= maxTiles || S.land.some((c) => c.site)) return false;
  if (liveBots().some((u) => u.job?.kind === "extend")) return false;
  const cost = plans[S.next]?.[1] ?? plans[3][1];
  // Consume reclaimed industrial material, never an ingredient reserved for
  // an otherwise affordable building except when a new foundation is required.
  const options = [0, 1].filter((i) => S.stock[i] > (forced ? 0 : cost[i]) && replacementBudget(b,i?[0,1]:[1,0]));
  if (!options.length) return false;
  const mat = options.sort((a, z) => S.stock[z] - S.stock[a])[0];
  // Exposed lanes prefer a connection to a road; an independent frontier
  // branch opens access rather than filling every recess.
  const spots = shore()
    .filter(preservesIntake)
    .filter(
      (c) =>
        !S.debris.some((d) => {
          const side = dirs[d.shoreSide];
          return (
            side && d.shoreX + side[0] === c.x && d.shoreY + side[1] === c.y
          );
        }),
    )
    .map((c) => ({ c, via: adjacentAccess(b, c) }))
    .filter((v) => v.via)
    .map((v) => ({
      ...v,
      score:
        (v.via.road ? 2.2 : 0) +
        0.65 * adjacent(v.c).filter(([x, y]) => deck(x, y)).length -
        0.1 * routeDuration(b, v.via) +
        roll() * 4,
    }));
  let pair = spots.sort((a, z) => z.score - a.score)[0];
  if (!pair) return false;
  const { x, y } = pair.c;
  const tile = {
    x,
    y,
    t: -1,
    site: true,
    road: !forced,
    s: roll() * 8,
    born: S.age,
    health: 1,
    integrity: 1,
    fire: 0,
    weeds: 0,
    contamination: 0,
    lastVisit: S.age,
    stormDamage: 0,
    coolUntil: 0,
  };
  if (designTile(tile) === false) return false;
  S.land.push(tile);
  S.stock[mat]--;
  invalidateRoutes();
  job(b, { kind: "extend", x, y, t: -1 }, pair.via);
  signal(forced ? "BUILDING / NEW DECK" : "BUILDING / NEW ROAD");
  return true;
}
function pave(b) {
  if (liveBots().length < 2 && !online(5)) return false;
  if (
    S.stock[0] <= (plans[S.next]?.[1][0] ?? 0) ||
    !replacementBudget(b,[1,0]) ||
    S.bots.some((u) => u.job?.kind === "pave")
  )
    return false;
  const c = S.land
    .filter(
      (c) =>
        c.t === -1 &&
        !c.road &&
        !c.site &&
        walkable(c) &&
        route(b, c) &&
        !reservedTile(c, b),
    )
    .filter((c) => adjacent(c).some(([x, y]) => deck(x, y)?.road))
    .sort((a, z) => routeDuration(b, a) - routeDuration(b, z))[0];
  if (!c || S.land.filter((c) => c.t === -1 && !c.road && !c.pile).length < 6)
    return false;
  S.stock[0]--;
  job(b, { kind: "pave", x: c.x, y: c.y }, c);
  signal("PAVING / LOGISTICS");
  return true;
}
function selectNext() {
  // Early waste processors and a replacement mill precede the later factory tiers.
  const missing = order.find((n) => !hasFacility(n));
  if (missing !== undefined) return missing;
  const brownout = S.land.some(
    (c) =>
      built(c) &&
      networkStatus(c).needsPower &&
      networkStatus(c).powerConnected &&
      !networkStatus(c).powered,
  );
  if (brownout) return roll() < 0.5 ? 14 : 16;
  const choices = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  return choices[Math.floor(roll() * choices.length)];
}
function construct(b) {
  let t = S.next;
  const currentGenerators = S.land.filter(
    (c) => generators.has(c.t) && built(c),
  );
  const totalDemand = S.land
    .filter(built)
    .reduce((n, c) => n + powerDemand(c.t), 0);
  const totalCapacity = currentGenerators.reduce(
    (n, c) => n + generatorOutput(c),
    0,
  );
  const brownout = S.land.some(
    (c) =>
      built(c) &&
      networkStatus(c).needsPower &&
      networkStatus(c).powerConnected &&
      !networkStatus(c).powered,
  );
  if (
    !generators.has(t) &&
    currentGenerators.length >= 2 &&
    brownout &&
    totalCapacity < totalDemand &&
    afford(14)
  ) {
    t = 14;
  }
  const unfinished = S.land.find((c) => c.site);
  if (unfinished) {
    if (liveBots().some((u) => ["build", "extend"].includes(u.job?.kind)))
      return false;
    const via =
      unfinished.t === -1 ? adjacentAccess(b, unfinished) : unfinished;
    if (!via || !route(b, via)) return false;
    job(
      b,
      {
        kind: unfinished.t === -1 ? "extend" : "build",
        x: unfinished.x,
        y: unfinished.y,
        t: unfinished.t,
      },
      via,
    );
    return true;
  }
  // The colony builds infrastructure independently. Every few commissions,
  // expand if materials are in surplus; a missing empty site requires a road.
  if (S.extensions < Math.floor((S.placed + 2) / 2) && extension(b))
    return true;
  if (!afford(t) || !replacementBudget(b,plans[t][1])) return false;
  let c = chooseSite(t, b);
  if (!c) {
    // Allow an already-built road to become a factory frontage, but preserve
    // other lanes and prefer new expansion where possible.
    if (extension(b, true)) return true;
    c = S.land
      .filter(
        (n) =>
          n.t === -1 &&
          !n.site &&
          walkable(n) &&
          route(b, n) &&
          !reservedTile(n, b) &&
          canOccupy(n) &&
          coastalSite(t, n),
      )
      .sort((a, z) => routeDuration(b, a) - routeDuration(b, z))[0];
  }
  if (!c) {
    c = S.land
      .filter(
        (n) =>
          n.t >= 3 &&
          n.t !== t &&
          (count(n.t) > 1 || condition(n.health) === 0) &&
          canOccupy(n) &&
          route(b, n) &&
          !reservedTile(n, b) &&
          canOccupy(n) &&
          coastalSite(t, n),
      )
      .sort((a, z) => a.born - z.born)[0];
  }
  if (!c) return false;
  const design = { t };
  if (!designTile(design)) return false;
  Object.assign(c, {
    site: true,
    s: roll() * 8,
    t,
    born: S.age,
    health: 1,
    integrity: 1,
    look: design.look,
    wrecked: false,
    salvaged: false,
  });
  delete c.fireCollapsedAt;
  S.stock = S.stock.map((v, i) => v - plans[t][1][i]);
  S.next = t;
  invalidateRoutes();
  job(b, { kind: "build", x: c.x, y: c.y, t }, c);
  signal("FABRICATING / " + plans[t][0].toUpperCase());
  return true;
}
function commission(b) {
  const { x, y, t } = b.job;
  deck(x, y).site = false;
  invalidateRoutes();
  S.placed++;
  if (t === 5 && liveBots().length < 4) addBot(x, y);
  S.next = selectNext();
  signal(plans[t][0].toUpperCase() + " / ONLINE");
  idle(b);
}
function refine(b) {
  if (
    S.land.some((c) => c.site) ||
    S.bots.some((u) => u.job?.kind === "refine")
  )
    return false;
  const demand = plans[S.next]?.[1] ?? plans[3][1];
  // Recursively resolve a missing intermediate for the current tier.
  const want = demand.map((n, i) => Math.max(0, n - S.stock[i]));
  for (const recipe of recipes.slice().reverse()) {
    if (!want[recipe.m] || recipe.m < 3) continue;
    recipe.cost.forEach((n, i) => {
      want[i] = Math.max(want[i], n - S.stock[i]);
    });
  }
  for (const recipe of recipes) {
    if (!want[recipe.m] || !replacementBudget(b,recipe.cost)) continue;
    const machine = processor(b, recipe.machine);
    if (!machine) continue;
    if (
      !recipe.cost.every(
        (n, i) =>
          S.stock[i] >= n + (recipe.m < 3 && i !== recipe.m ? demand[i] : 0),
      )
    )
      continue;
    S.stock = S.stock.map((v, i) => v - (recipe.cost[i] ?? 0));
    job(
      b,
      {
        kind: "refine",
        x: machine.x,
        y: machine.y,
        m: recipe.m,
        inputs: recipe.cost.slice(),
      },
      machine,
    );
    signal("MAKING / " + mats[recipe.m].toUpperCase());
    return true;
  }
  return false;
}
function intercept(b) {
  if (!route(b, depot)) return;
  let best = null,
    score = Infinity;
  for (const d of S.debris) {
    if (d.claimed || d.retry > S.age || hazard(d.fire) > 0.18) continue;
    const c = deck(d.shoreX, d.shoreY);
    if (!traversable(c) || !route(b, c)) continue;
    const time = routeDuration(b, c);
    if (time < score) {
      best = { d, c };
      score = time;
    }
  }
  if (best) {
    best.d.claimed = true;
    job(b, { kind: "haul", uid: best.d.uid }, best.c);
  }
}
function accessibleShore() {
  return liveBots().some(
    (b) =>
      route(b, depot) &&
      S.land.some(
        (c) =>
          traversable(c) &&
          adjacent(c).some(([x, y]) => !deck(x, y)) &&
          route(b, c),
      ),
  );
}
function processor(b, need) {
  return S.land.find((n) => n.t === need && operational(n) && route(b, n));
}
function wreckBundle(source, asset) {
  if (asset.wrecked) return;
  asset.wrecked = true;
  const x = Math.round(asset.x),
    y = Math.round(asset.y);
  const sourceId =
    source === "robot" ? asset.unitId : id(x, y) + ":" + (asset.born ?? 0);
  // Recover one component, not an entire build recipe. Repaired frames
  // cannot grant the same component again; a paid replacement resets it.
  const out = [[0, 1]];
  const shape = ((++S.serial * 1664525 + 1013904223) >>> 0) % 10000;
  S.scrap.push({
    uid: S.serial,
    x,
    y,
    shape,
    source,
    sourceId,
    sourceX: x,
    sourceY: y,
    origin: source,
    kind: source === "robot" ? "Worn chassis" : "Ruined machinery",
    need: 0,
    stages: [],
    out,
    claimed: false,
    since: S.age,
    heat: 0,
    fuel: 1,
  });
  S.scrapCreated++;
}
function pileLoads(c) {
  return c.pile ? [c.pile, ...(c.pile.more ?? [])] : [];
}
function putPile(c, load, front = false) {
  delete load.claimed;
  delete load.reserved;
  delete load.more;
  load.since ??= S.age;
  load.heat ??= 0;
  load.fuel ??= 1;
  const entries = pileLoads(c);
  if (entries.length) delete entries[0].more;
  if (front) entries.unshift(load);
  else entries.push(load);
  c.pile = entries[0];
  if (entries.length > 1) c.pile.more = entries.slice(1);
  if (entries.length === 1) S.blocked++;
  invalidateRoutes();
}
function takePile(c, index) {
  const entries = pileLoads(c),
    [load] = entries.splice(index, 1);
  if (!load) return null;
  delete load.more;
  delete load.reserved;
  if (entries.length) {
    c.pile = entries[0];
    delete c.pile.reserved;
    if (entries.length > 1) c.pile.more = entries.slice(1);
    else delete c.pile.more;
  } else {
    delete c.pile;
    S.cleared++;
  }
  invalidateRoutes();
  return load;
}
function stashSite(b) {
  const choices = S.land
    .filter(
      (c) =>
        c.t === -1 &&
        !reservedTile(c, b) &&
        hazard(c.fire) < 0.18 &&
        !c.pile?.reserved &&
        ((c.pile && pileLoads(c).length < 5) ||
          (!c.pile && canOccupy(c) && !c.road)),
    )
    .map((c) => ({ c, access: adjacentAccess(b, c) }))
    .filter((p) => p.access);
  return choices.sort(
    (a, z) =>
      (a.c.pile ? -15 : 0) +
      routeDuration(b, a.access) -
      ((z.c.pile ? -15 : 0) + routeDuration(b, z.access)),
  )[0];
}
function salvage(b) {
  if (
    !S.scrap.length ||
    liveBots().some((u) => u.job?.kind === "salvage" || u.job?.kind === "stash")
  )
    return false;
  const destination = stashSite(b);
  if (!destination) return false;
  const candidates = S.scrap
    .filter((q) => !q.claimed && hazard(deck(q.x, q.y)?.fire) < 0.18)
    .map((q) => ({
      q,
      access:
        adjacentAccess(b, q) ??
        (traversable(deck(q.x, q.y)) ? deck(q.x, q.y) : null),
    }))
    .filter((p) => p.access && route(b, p.access))
    .sort((a, z) => routeDuration(b, a.access) - routeDuration(b, z.access));
  if (!candidates.length) return false;
  const { q, access } = candidates[0];
  q.claimed = true;
  job(
    b,
    {
      kind: "salvage",
      uid: q.uid,
      x: q.x,
      y: q.y,
      stashX: destination.c.x,
      stashY: destination.c.y,
    },
    access,
  );
  return true;
}
function stash(b) {
  let c = deck(b.job.stashX, b.job.stashY);
  let access =
    c &&
    c.t === -1 &&
    (c.pile ? pileLoads(c).length < 5 : canOccupy(c)) &&
    !reservedTile(c, b) &&
    !c.pile?.reserved &&
    hazard(c.fire) < 0.18
      ? adjacentAccess(b, c)
      : null;
  if (!access) {
    const spot = stashSite(b);
    c = spot?.c;
    access = spot?.access;
  }
  if (!access) {
    abandon(b);
    return false;
  }
  job(b, { kind: "stash", x: c.x, y: c.y }, access);
  return true;
}
function scrapyardConstruction(b) {
  return !!(S.abandonedScrapyard && afford(S.next) &&
    S.land.some(c=>c.pile&&pileLoads(c).some(q=>q.abandoned)) && construct(b));
}
function recovery(b) {
  for (let c of S.land) {
    if (
      !c.pile ||
      c.pile.reserved ||
      reservedTile(c, b) ||
      hazard(c.fire) > 0.18
    )
      continue;
    const loads=pileLoads(c),eligible=loads.map((load,index)=>({load,index})).filter(({load})=>
      processor(b, load.need??0) &&
      // An old industrial heap is a known stored manifest. Do not carry a
      // half-processed object across the island solely to reject it again.
      (!load.abandoned || (load.stages||[]).every(stage=>processor(b,stage)))
    );
    const missing=plans[S.next]?.[1]||[],useful=load=>(load.out||[]).some(([m,count])=>(missing[m]||0)>(S.stock[m]||0));
    const index=(eligible.find(q=>q.load.abandoned&&useful(q.load))||eligible[0])?.index??-1;
    if (index < 0) continue;
    let access = adjacent(c)
      .map(([x, y]) => deck(x, y))
      .filter((n) => traversable(n) && route(b, n))
      .sort((a, z) => route(b, a).length - route(b, z).length)[0];
    if (!access) continue;
    c.pile.reserved = true;
    job(b, { kind: "clear", x: c.x, y: c.y, index }, access);
    return true;
  }
  return false;
}
function discard(b, need) {
  if (S.abandonedScrapyard) {
    // The abandoned yard has actual storage heaps. Return a rejected load
    // to an accessible, not-full pile rather than spreading an arbitrary
    // obstruction across another road or the last usable shore.
    const spot=S.land.filter(c=>c.pile&&!c.pile.reserved&&!c.site&&
      c.t===-1&&pileLoads(c).length<5&&!reservedTile(c,b)&&hazard(c.fire)<.18)
      .map(c=>({c,access:adjacentAccess(b,c)})).filter(q=>q.access)
      .sort((a,z)=>routeDuration(b,a.access)-routeDuration(b,z.access))[0];
    if(spot){job(b,{kind:"dump",x:spot.c.x,y:spot.c.y,need},spot.access);
      signal("REJECTED / TO HEAP");return;}
  }
  // Leave the last step clear for the robot to retreat along the same path.
  const available = S.land.filter(
    (c) => c.t === -1 && walkable(c) && route(b, c),
  );
  const spots = available.filter(
    (c) =>
      !reservedTile(c, b) &&
      (Math.round(b.x) !== c.x || Math.round(b.y) !== c.y) &&
      !occupiedByRoute(c, b) &&
      (!S.abandonedScrapyard || (canOccupy(c) &&
        S.land.filter(n=>n!==c&&traversable(n)&&shoreExposure(n)>0&&route(b,n)).length>=2 &&
        S.land.filter(n=>n.pile).every(n=>adjacent(n).some(([x,y])=>{const q=deck(x,y);return q!==c&&traversable(q);}))
      )),
  );
  if (!spots.length) {
    if (available.length) {
      // Wait for a real construction reservation to clear; do not lose a
      // load or strand an entire colony on a transient conflict.
      b.phase = "wait-dump";
      b.time = 0.25;
      return;
    }
    finish("stranded");
    return;
  }
  const c = spots
    .map((c) => ({
      c,
      score:
        (!c.road ? 3 : 0) +
        adjacent(c).filter(([x, y]) => !deck(x, y)).length * 1.2 -
        routeDuration(b, c) * 0.15 +
        roll() * 2,
    }))
    .sort((a, z) => z.score - a.score)[0].c;
  const path = route(b, c);
  path.pop();
  b.job = { kind: "dump", x: c.x, y: c.y, need };
  b.path = path;
  b.access = path.at(-1) ?? { x: b.x, y: b.y };
  b.phase = "out";
  b.time = 0;
  signal("REJECTED / NEED " + plans[need][0].toUpperCase());
}
function manifest(b) {
  // The physical appearance of floating waste is not a contents oracle.
  // Each load gets a seeded material family and a processing chain at relay.
  const r = roll(),
    n = roll();
  let kind, stages, out;
  if (online(5) && r < 0.16) {
    kind = "Crusted glass";
    stages = n < 0.33 ? [8, 10] : n < 0.66 ? [9, 10] : [10];
    out = [
      [3, 1 + Math.floor(roll() * 2)],
      [0, 1],
    ];
  } else if (r < 0.2) {
    kind = "Compacted scrap";
    stages = [8];
    out = [[0, 1 + Math.floor(roll() * 2)]];
  } else if (r < 0.33 && (online(9) || r < 0.27)) {
    kind = "Fused polymer";
    stages = [9];
    out = [
      [1, 1],
      [2, 1],
    ];
  } else if (r >= 0.33 && r < 0.43 && (online(8) || online(9))) {
    kind = "Mixed laminate";
    stages = n < 0.5 ? [8, 9] : [9, 8];
    out = [
      [1, 1],
      [0, 1],
    ];
  } else {
    kind = "Loose salvage";
    stages = [];
    out = [[n < 0.43 ? 0 : n < 0.8 ? 1 : 2, 1]];
  }
  Object.assign(b.load, { kind, stages, out, need: stages[0] ?? 0 });
}
function sortLoad(b) {
  const machine =
    b.job.kind === "process" ? deck(b.job.x, b.job.y) : deck(depot.x, depot.y);
  if (machine && machine.t >= 0)
    machine.contamination = hazard(
      hazard(machine.contamination) +
        (machine.t === 9 ? 0.14 : machine.t === 10 ? 0.08 : 0.024),
    );
  if (b.load.need === undefined) manifest(b);
  b.load.stages ??= b.load.need ? [b.load.need] : [];
  // A processor removes exactly its own leading stage. Rejected material can
  // wait on a deck and be recovered later without losing the remaining chain.
  if (b.job.kind === "process" && b.load.stages.length) {
    const c = machine;
    if (c?.t === b.load.stages[0]) b.load.stages.shift();
    b.job = { kind: "sort" };
  }
  b.load.need = b.load.stages[0] ?? 0;
  if (b.load.need) {
    let machine = processor(b, b.load.need);
    if (!machine) {
      discard(b, b.load.need);
      return;
    }
    b.job = { kind: "process", x: machine.x, y: machine.y };
    b.phase = "return";
    setPath(b, machine);
    b.time = 0;
    return;
  }
  let out = b.load.out;
  if (!out) {
    const n = roll();
    out = [[n < 0.44 ? 0 : n < 0.8 ? 1 : 2, 1]];
  }
  for (const [m, count] of out) S.stock[m] += count;
  S.picked++;
  if (b.load.origin) S.scrapRecovered++;
  signal("RECOVERED / " + mats[out[0][0]].toUpperCase());
  b.load = null;
  idle(b);
}
// Disabled units remain visible until a newly built unit takes their slot.
function addBot(x, y) {
  const target = deck(x, y);
  const access = traversable(target)
    ? target
    : adjacent({ x, y })
        .map(([a, z]) => deck(a, z))
        .find(traversable);
  if (!access) return;
  const unit = bot(access.x, access.y);
  unit.unitId = ++S.unitSerial;
  const retired = S.bots.findIndex((b) => !alive(b));
  if (retired >= 0) S.bots.splice(retired, 1);
  designBot(unit);
  S.bots.push(unit);
}
function abandon(b) {
  if (b.job?.kind === "haul") {
    const d = S.debris.find((d) => d.uid === b.job.uid);
    if (d) {
      d.claimed = false;
      delete d.hooked;
    }
  }
  if (b.job?.kind === "clear") {
    const c = deck(b.job.x, b.job.y);
    if (c?.pile) delete c.pile.reserved;
  }
  if (b.job?.kind === "salvage") {
    const q = S.scrap.find((q) => q.uid === b.job.uid);
    if (q) q.claimed = false;
  }
  // A carried wreck component survives interrupted transport at the worker's
  // actual location. Its UID and finite payload remain the same.
  if (b.load?.origin) {
    const q = b.load;
    q.x = Math.round(b.x);
    q.y = Math.round(b.y);
    q.claimed = false;
    delete q.reserved;
    delete q.more;
    S.scrap.push(q);
  }
  // Interrupted construction is left as an unfinished site for another unit.
  b.load = null;
  idle(b);
  b.x = Math.round(b.x);
  b.y = Math.round(b.y);
}
function fabricate(b) {
  if (liveBots().length >= 4 || S.bots.some((u) => u.job?.kind === "fabricate"))
    return false;
  if (
    liveBots().length >= 2 &&
    liveBots().every((u) => condition(u.health) > 0.45)
  )
    return false;
  const mill = processor(b, 5);
  if (!mill || S.stock[0] < 2 || S.stock[1] < 1) return false;
  S.stock[0] -= 2;
  S.stock[1]--;
  job(b, { kind: "fabricate", x: mill.x, y: mill.y, inputs: [2, 1] }, mill);
  signal("FABRICATING / NEW UNIT");
  return true;
}
// Find a low-construction-cost utility route from any working source.
// Conduits can run under occupied yards; a robot must be able to access each
// installation tile itself or safely from a reachable neighboring tile.
function utilityPath(target, field, excludeGroup = null) {
  const source = (c) =>
    built(c) && (field === "powerLine" ? generators.has(c.t) : c.t === 17);
  const sources = S.land.filter(
      (c) =>
        source(c) &&
        !(
          field === "powerLine" &&
          excludeGroup !== null &&
          networkStatus(c).powerGroup === excludeGroup
        ),
    ),
    cells = new Map(S.land.map((c) => [id(c.x, c.y), c]));
  if (!sources.length) return null;
  const found = new Map(),
    todo = [];
  for (const c of sources) {
    found.set(id(c.x, c.y), { cost: 0, path: [] });
    todo.push({ c, cost: 0 });
  }
  while (todo.length) {
    todo.sort((a, z) => z.cost - a.cost);
    const { c, cost } = todo.pop(),
      current = found.get(id(c.x, c.y));
    if (current.cost !== cost) continue;
    if (c === target) return current.path;
    for (const [x, y] of adjacent(c)) {
      const n = cells.get(id(x, y));
      if (!n || n.site || condition(n.integrity) <= 0) continue;
      const k = id(x, y),
        step = source(n)
          ? 0.05
          : (n[field] ?? 0) > 0
            ? 0.12
            : n[field] === 0
              ? 0.8
              : 1;
      const value = cost + step;
      if ((found.get(k)?.cost ?? Infinity) <= value) continue;
      found.set(k, { cost: value, path: current.path.concat(n) });
      todo.push({ c: n, cost: value });
    }
  }
  return null;
}
function utilityWork(b) {
  // Restore severed consumers before preventative maintenance. Multiple
  // robots may work different segments; same-tile jobs are reserved.
  const choices = [];
  for (const target of S.land) {
    if (!built(target)) continue;
    const state = networkStatus(target);
    for (const [field, mat, needed, connected] of [
      ["powerLine", 0, state.needsPower, state.powerConnected],
      ["pipeLine", 1, state.needsPipe, state.pipeConnected],
    ]) {
      if (!needed || S.stock[mat] < 1) continue;
      const path = utilityPath(target, field);
      if (!path) continue;
      for (const c of path) {
        if (reservedTile(c, b)) continue;
        const value = c[field] ?? 0;
        if (
          value > 0.23 ||
          (value > 0 && S.stock[mat] <= (plans[S.next]?.[1][mat] ?? 0))
        )
          continue;
        const access = walkable(c) && route(b, c) ? c : adjacentAccess(b, c);
        if (!access) continue;
        choices.push({
          c,
          access,
          field,
          mat,
          rank:
            (connected ? 20 : 0) +
            routeDuration(b, access) +
            (c[field] === undefined ? 1 : 0),
        });
        break;
      }
    }
  }
  if (S.stock[0] > 0) {
    // Brownout is a capacity problem, not a missing connection. Join distinct
    // generation buses so they can share wind/solar/tide output.
    const sourceGroups = new Set(
      S.land
        .filter((c) => generators.has(c.t) && built(c))
        .map((c) => networkStatus(c).powerGroup),
    );
    if (sourceGroups.size > 1) {
      const brownout = S.land.some(
        (c) =>
          built(c) &&
          networkStatus(c).needsPower &&
          networkStatus(c).powerConnected &&
          !networkStatus(c).powered,
      );
      if (brownout || S.stock[0] > (plans[S.next]?.[1][0] ?? 0) + 1) {
        for (const target of S.land.filter(
          (c) => generators.has(c.t) && built(c),
        )) {
          const path = utilityPath(
            target,
            "powerLine",
            networkStatus(target).powerGroup,
          );
          if (!path) continue;
          for (const c of path) {
            if (utilityNode(c, "powerLine") || reservedTile(c, b)) continue;
            const access =
              walkable(c) && route(b, c) ? c : adjacentAccess(b, c);
            if (!access) continue;
            choices.push({
              c,
              access,
              field: "powerLine",
              mat: 0,
              rank: (brownout ? 4 : 24) + routeDuration(b, access),
            });
            break;
          }
        }
      }
    }
  }
  if (!choices.length) return false;
  const choice=choices.sort((a,z)=>a.rank-z.rank).find(q=>replacementBudget(b,q.mat?[0,1]:[1,0]));
  if(!choice)return false;
  const { c, access, field, mat } = choice;
  S.stock[mat]--;
  const repair = c[field] !== undefined;
  job(
    b,
    {
      kind: repair
        ? "utilityRepair"
        : field === "powerLine"
          ? "powerline"
          : "pipeline",
      x: c.x,
      y: c.y,
      field,
    },
    access,
  );
  signal(
    repair
      ? "UTILITY MAINTENANCE"
      : field === "powerLine"
        ? "INSTALLING / POWER LINE"
        : "INSTALLING / PIPE",
  );
  return true;
}
function interruptProcess(b) {
  b.x = Math.round(b.x);
  b.y = Math.round(b.y);
  if (b.job.kind === "process" && b.load) {
    // A blackout pauses the supply chain, not the inventory ledger. Leave
    // the remaining stages as a reclaimable sorted heap.
    discard(b, b.load.need);
    return;
  }
  if (b.job.inputs)
    for (let i = 0; i < b.job.inputs.length; i++)
      S.stock[i] += b.job.inputs[i] ?? 0;
  idle(b);
}
function repairThreshold(c) {
  return generators.has(c.t) || c.t === 17 ? 0.55 : 0.25;
}
function maintain(b) {
  if (S.stock[0] < 1 || S.bots.some((u) => u.job?.kind === "repair"))
    return false;
  const needs = S.land.filter(
    (c) =>
      !c.pile &&
      hazard(c.fire) < 0.25 &&
      !reservedTile(c, b) &&
      (condition(c.integrity) < 0.25 ||
        (!c.site &&
          c.t >= 0 &&
          condition(c.health) < repairThreshold(c) &&
          S.stock[1] >= 1)),
  );
  needs.sort(
    (a, z) =>
      Math.min(condition(a.integrity), condition(a.health)) -
      Math.min(condition(z.integrity), condition(z.health)),
  );
  for (const c of needs) {
    const access = [c, ...adjacent(c).map(([x, y]) => deck(x, y))].find(
      (n) => walkable(n) && route(b, n),
    );
    if (!access) continue;
    const building =
      !c.site &&
      c.t >= 0 &&
      condition(c.health) < repairThreshold(c) &&
      S.stock[1] >= 1;
    if(!replacementBudget(b,[1,building?1:0])&&!(condition(c.integrity)<.035||
      (building&&[0,5].includes(c.t)&&condition(c.health)<.14)))continue;
    S.stock[0]--;
    if (building) S.stock[1]--;
    job(b, { kind: "repair", x: c.x, y: c.y, building }, access);
    return true;
  }
  return false;
}
function stepBot(b, dt) {
  if (!alive(b)) return;
  const standing = deck(Math.round(b.x), Math.round(b.y));
  if (standing) standing.lastVisit = S.age;
  if (b.path?.length && !traversable(deck(b.path[0].x, b.path[0].y))) {
    // Invalidate an obstructed route before entering the cell. The previous
    // centre is still physically accessible along the same cardinal edge.
    const from = b.from ?? { x: Math.round(b.x), y: Math.round(b.y) };
    delete b.from;
    if (from) {
      b.x = from.x;
      b.y = from.y;
    }
    const goal = b.access && deck(b.access.x, b.access.y);
    const alternate = goal && route(b, goal);
    if (alternate && from) b.path = alternate;
    else {
      abandon(b);
      return;
    }
  }
  if (b.job && !b.path?.length && !traversable(deck(b.x, b.y))) abandon(b);
  const j = b.job;
  if (j?.kind === "haul" && !b.load && b.phase !== "return") {
    const cargo = S.debris.find((d) => d.uid === j.uid);
    if (!cargo || hazard(cargo.fire) > 0.18) {
      S.lost++;
      abandon(b);
      return;
    }
  }
  if (
    ["clear", "salvage", "stash"].includes(j?.kind) &&
    hazard(deck(j.x, j.y)?.fire) > 0.18
  ) {
    abandon(b);
    return;
  }
  if (
    j &&
    ["refine", "fabricate", "process"].includes(j.kind) &&
    j.x !== undefined &&
    !(j.kind === "refine" && b.phase === "return" && b.carry >= 0) &&
    !operational(deck(j.x, j.y))
  ) {
    interruptProcess(b);
    return;
  }
  // A robot approaching ordinary salvage can stop at the next actual
  // tile centre and respond to a serious fire without losing materials,
  // overriding a charged construction task, or cutting a diagonal.
  if (
    j && (j.kind === "haul" && b.phase === "out" || j.kind === "retreat") &&
    !b.load && !(Number.isInteger(b.carry) && b.carry >= 0) &&
    Number.isInteger(b.x) && Number.isInteger(b.y) &&
    S.land.some(c => c.t >= 0 && hazard(c.fire) >= 0.4)
  ) hazardWork(b, true, true);
  if (!b.job) {
    if (b.time > 0) {
      b.time -= dt;
      return;
    }
    if (
      !hazardWork(b, true) &&
      !fabricate(b) &&
      !maintain(b) &&
      !utilityWork(b) &&
      !scrapyardConstruction(b) &&
      !recovery(b) &&
      !salvage(b) &&
      !hazardWork(b, false) &&
      !construct(b) &&
      !refine(b) &&
      !pave(b)
    ) {
      if (
        S.land.some((c) => !walkable(c) && !c.site) &&
        !accessibleShore() &&
        !S.bots.some((u) => u.job)
      ) {
        finish("stranded");
        return;
      }
      intercept(b);
    }
    if (!b.job) {
      b.time = 0.35;
      return;
    }
  }
  if (!b.path) {
    abandon(b);
    return;
  }
  if (b.path.length) {
    const n = b.path[0],
      dx = n.x - b.x,
      dy = n.y - b.y,
      dist = Math.hypot(dx, dy);
    if (Number.isInteger(b.x) && Number.isInteger(b.y))
      b.from = { x: b.x, y: b.y };
    const previous = b.from && deck(b.from.x, b.from.y);
    // Follow the very same directional wear that priced the route. The
    // departure centre persists throughout this crossing and across saves.
    const step = dt * speed(b) * edgeTravelFactor(previous, deck(n.x,n.y));
    if (dist <= step) {
      recordTraffic(b.from, n);
      delete b.from;
      b.x = n.x;
      b.y = n.y;
      b.path.shift();
    } else {
      b.x += (dx * step) / dist;
      b.y += (dy * step) / dist;
    }
    return;
  }
  if (b.phase === "wait-dump") {
    b.time -= dt;
    if (b.time <= 0) discard(b, b.load.need);
    return;
  }
  if (b.phase === "sort") {
    const machine =
      b.job.kind === "process"
        ? deck(b.job.x, b.job.y)
        : deck(depot.x, depot.y);
    if (
      !operational(machine) ||
      Math.abs(machine.x - b.x) + Math.abs(machine.y - b.y) !== 1
    ) {
      if (b.load?.need) discard(b, b.load.need);
      else abandon(b);
      return;
    }
    b.time +=
      (dt *
        efficiency(b) *
        (0.3 + 0.7 * condition(machine.health)) *
        hazardEfficiency(machine)) /
      (1.9 * pacing.work);
    if (b.time >= 1) sortLoad(b);
    return;
  }
  if (b.phase === "return" && b.job.kind === "retreat") {
    idle(b);
    return;
  }
  if (b.phase === "return" && b.load) {
    b.phase = "sort";
    b.time = 0;
    signal("SORTING");
    return;
  }
  if (b.phase === "return") {
    if (!Number.isInteger(b.carry) || b.carry < 0 || b.carry >= mats.length) {
      abandon(b);
      return;
    }
    S.stock[b.carry]++;

    signal("+1  " + mats[b.carry].toUpperCase());
    idle(b);
    return;
  }
  let d = S.debris.find((d) => d.uid === b.job.uid);
  if (b.job.kind === "haul" && b.phase === "out") {
    if (
      !d ||
      hazard(d.fire) > 0.18 ||
      d.shoreX !== Math.round(b.x) ||
      d.shoreY !== Math.round(b.y)
    ) {
      if (d) {
        d.claimed = false;
        delete d.hooked;
        d.retry = S.age + 2;
      }
      S.lost++;
      idle(b);
      return;
    }
    d.hooked = true;
  }
  if (
    ["build", "refine", "fabricate"].includes(b.job.kind) &&
    Math.abs(b.job.x - b.x) + Math.abs(b.job.y - b.y) !== 1
  ) {
    abandon(b);
    return;
  }
  if (b.phase === "out") {
    b.phase = "work";
    b.time = 0;
  }
  // Actual suppression starts only after reaching safe adjacent deck.
  // Spray reduces the active fire throughout the work, not only when a
  // cosmetic progress bar happens to complete.
  if (b.job.kind === "extinguish") {
    const c = deck(b.job.x, b.job.y);
    if (!c || !traversable(standing) ||
        (c.t >= 0 && Math.abs(c.x-b.x) + Math.abs(c.y-b.y) !== 1)) {
      abandon(b);
      return;
    }
    if (c.t >= 0) {
      const amount = dt * efficiency(b) * (b.job.supplied ? 0.26 : 0.14);
      c.fire = hazard(c.fire - amount);
      for (const q of S.debris)
        if (q.shoreX===c.x && q.shoreY===c.y) q.fire = hazard(q.fire-amount);
    }
  }
  b.time +=
    (dt *
      efficiency(b) *
      hazardEfficiency(standing) *
      (["refine", "fabricate"].includes(b.job.kind)
        ? 0.3 + 0.7 * condition(deck(b.job.x, b.job.y)?.health)
        : 1)) /
    (pacing.work *
      (b.job.kind === "haul"
        ? 1.6 / (1 + 0.28 * power(3))
        : b.job.kind === "build"
          ? 3 / (1 + 0.18 * power(7))
          : b.job.kind === "extend" ||
              b.job.kind === "pave" ||
              ["powerline", "pipeline", "utilityRepair"].includes(b.job.kind)
            ? 2.7
            : b.job.kind === "fabricate"
              ? 5
              : ["salvage", "stash"].includes(b.job.kind)
                ? 3
                : b.job.kind === "extinguish"
                  ? b.job.supplied
                    ? 2.2
                    : 4
                  : b.job.kind === "decontaminate"
                    ? b.job.filter
                      ? 3
                      : 5.5
                    : b.job.kind === "clearGrowth"
                      ? 3
                      : 2));
  if (b.time < 1) return;
  if (["extinguish", "clearGrowth", "decontaminate"].includes(b.job.kind)) {
    completeHazardJob(b);
    return;
  }
  if (["powerline", "pipeline", "utilityRepair"].includes(b.job.kind)) {
    const c = deck(b.job.x, b.job.y);
    if (c && condition(c.integrity) > 0) {
      c[b.job.field] = 1;
      if (b.job.kind === "utilityRepair") S.utilityRepairs++;
      else if (b.job.field === "powerLine") S.powerLinesBuilt++;
      else S.pipesBuilt++;
      invalidateUtilities();
      signal("UTILITY / CONNECTED");
    }
    idle(b);
    return;
  }
  if (b.job.kind === "extend" || b.job.kind === "pave") {
    const tile = deck(b.job.x, b.job.y);
    if (tile && !tile.pile && tile.t === -1) {
      if (b.job.kind === "extend") {
        tile.site = false;
        S.extensions++;
      } else tile.road = true;
      if (tile.road) S.roadsBuilt++;
      invalidateRoutes();
      signal(tile.road ? "ROAD / COMPLETE" : "DECK / COMPLETE");
    }
    idle(b);
    return;
  }
  if (b.job.kind === "fabricate") {
    addBot(b.job.x, b.job.y);
    signal("NEW UNIT / ONLINE");
    idle(b);
    return;
  }
  if (b.job.kind === "repair") {
    const c = deck(b.job.x, b.job.y);
    c.integrity = 1;
    if (b.job.building) {
      c.health = 1;
      delete c.fireCollapsedAt;
    }
    invalidateRoutes();
    signal("MAINTENANCE / COMPLETE");
    idle(b);
    return;
  }
  if (b.job.kind === "salvage") {
    const q = S.scrap.find((q) => q.uid === b.job.uid);
    if (!q || Math.abs(q.x - b.x) + Math.abs(q.y - b.y) > 1) {
      abandon(b);
      return;
    }
    S.scrap.splice(S.scrap.indexOf(q), 1);
    if (q.source === "robot") {
      const dead = S.bots.find((u) => u.unitId === q.sourceId && !alive(u));
      if (dead) dead.salvaged = true;
    } else {
      const c = deck(q.sourceX ?? q.x, q.sourceY ?? q.y);
      if (
        c?.wrecked &&
        condition(c.health) === 0 &&
        q.sourceId === id(c.x, c.y) + ":" + (c.born ?? 0)
      )
        c.salvaged = true;
    }
    b.load = q;
    q.claimed = false;
    stash(b);
    return;
  }
  if (b.job.kind === "stash") {
    const c = deck(b.job.x, b.job.y);
    if (
      !c ||
      Math.abs(c.x - b.x) + Math.abs(c.y - b.y) !== 1 ||
      c.t !== -1 ||
      c.pile?.reserved ||
      reservedTile(c, b) ||
      hazard(c.fire) >= 0.18 ||
      (c.pile ? pileLoads(c).length >= 5 : !canOccupy(c))
    ) {
      stash(b);
      return;
    }
    putPile(c, b.load);
    S.scrapStashed++;
    b.load = null;
    idle(b);
    return;
  }
  if (b.job.kind === "dump") {
    const tile = deck(b.job.x, b.job.y);
    const intoHeap=S.abandonedScrapyard&&tile?.t===-1&&tile.pile&&!tile.site&&
      !tile.pile.reserved&&pileLoads(tile).length<5&&hazard(tile.fire)<.18&&
      Math.abs(tile.x-b.x)+Math.abs(tile.y-b.y)===1;
    if (
      (!intoHeap&&!traversable(tile)) ||
      reservedTile(tile, b) ||
      occupiedByRoute(tile, b)
    ) {
      discard(b, b.load.need);
      return;
    }
    putPile(tile, b.load);
    b.load = null;
    signal("DECK BLOCKED");
    b.job = { kind: "retreat" };
    b.phase = "return";
    setPath(b, depot);
    b.time = 0;
    return;
  }
  if (b.job.kind === "clear") {
    const c = deck(b.job.x, b.job.y),
      index = b.job.index ?? 0,
      load = pileLoads(c)[index];
    if (!load) {
      abandon(b);
      return;
    }
    const machine = processor(b, load.need ?? 0);
    if (!machine) {
      abandon(b);
      return;
    }
    b.load = takePile(c, index);
    b.phase = "return";
    b.job = { kind: "process", x: machine.x, y: machine.y };
    setPath(b, machine);
    b.time = 0;
    return;
  }
  if (b.job.kind === "build") {
    commission(b);
    return;
  }
  if (d) {
    b.load = { shape: d.shape, uid:d.uid, source:'drift' };
    S.debris.splice(S.debris.indexOf(d), 1);
  } else b.carry = b.job.m;
  b.phase = "return";
  setPath(b, depot);
}
// Small persistent habitat agents. Their RNG, movement and decisions are
// isolated from the resource, hazard and colony route streams.
function wildlifeRoll() {
  S.wildlifeSeed = (Math.imul(S.wildlifeSeed, 1664525) + 1013904223) >>> 0;
  return S.wildlifeSeed / 4294967296;
}
function groundHabitat(c) {
  // Tiny rats can skirt a heap or weeds on a deck edge, never cross the
  // interior of a solid facility, and avoid collapsed/burning ground.
  return !!(
    c &&
    c.t === -1 &&
    !c.site &&
    condition(c.integrity) > 0 &&
    hazard(c.fire) < 0.72
  );
}
function ratEdge(a, z) {
  if (Math.abs(a.x - z.x) + Math.abs(a.y - z.y) !== 1) return false;
  const x = (a.x + z.x) / 2,
    y = (a.y + z.y) / 2;
  return a.x === z.x
    ? groundHabitat(deck(x - 0.5, y)) || groundHabitat(deck(x + 0.5, y))
    : groundHabitat(deck(x, y - 0.5)) || groundHabitat(deck(x, y + 0.5));
}
function ratGraph() {
  const graph = new Map();
  for (const c of S.land)
    if (groundHabitat(c))
      for (const dx of [-0.5, 0.5])
        for (const dy of [-0.5, 0.5]) {
          const x = c.x + dx,
            y = c.y + dy,
            k = id(x, y);
          if (!graph.has(k)) graph.set(k, { x, y });
        }
  return graph;
}
function nearbyHabitat(a) {
  return [-0.5, 0.5]
    .flatMap((dx) => [-0.5, 0.5].map((dy) => deck(a.x + dx, a.y + dy)))
    .filter(Boolean);
}
function ratHabitat(a, storm) {
  const near = nearbyHabitat(a);
  return near.reduce(
    (score, c) =>
      Math.max(
        score,
        storm
          ? (c.t >= 0 ? 3 : 0) + hazard(c.weeds) + (c.pile ? 1.5 : 0)
          : (c.pile ? 5 : 0) +
              (c.t >= 0 && condition(c.health) < 0.3 ? 3 : 0) +
              hazard(c.weeds) * 2 +
              (S.scrap.some((q) => q.x === c.x && q.y === c.y) ? 2 : 0),
      ),
    0,
  );
}
function robotNear(a, radius = 1.15) {
  return S.bots.some((b) => alive(b) && Math.hypot(b.x - a.x, b.y - a.y) < radius);
}
// Fixed physical refuge descriptors are shared with the terrain renderer.
// No RNG, material, route, or stock mutation: precisely one lee tunnel on
// a building face, its entire corridor in the adjacent deck's shoulder.
function denOpen(s, active=true) {
  const c=deck(s.buildingX,s.buildingY),n=deck(s.openX,s.openY);
  return c?.t>=0&&!c.site&&n?.t===-1&&!n.site&&condition(n.integrity)>0&&
    (!active || (hazard(c.fire)<.5&&hazard(n.fire)<.5));
}
function refreshDens() {
  const prior=S.wildlifeShelters||[],next=[];
  for(const c of S.land){
    if(c.t<0||c.site)continue;
    const old=prior.find(d=>d.buildingX===c.x&&d.buildingY===c.y);
    if(old&&(denOpen(old,false)||S.wildlife?.some(a=>a.shelterId===old.id))){next.push(old);continue;}
    const sideOffset=((Math.imul(c.x,17)^Math.imul(c.y,31)^(S.art?.seed??0))>>>0)%4;
    for(let j=0;j<4;j++){
      const side=(j+sideOffset)%4,[dx,dy]=dirs[side],n=deck(c.x+dx,c.y+dy);
      if(!n||n.t!==-1||n.site||condition(n.integrity)<=0)continue;
      const sign=((Math.imul(c.x+1,109)^Math.imul(c.y+3,67)^(S.art?.seed??0))&1)?1:-1;
      const tx=-dy*sign,ty=dx*sign,P=(u,v)=>({x:c.x+dx*u+tx*v,y:c.y+dy*u+ty*v});
      next.push({id:'den:'+c.x+','+c.y+':'+side+':'+sign,buildingX:c.x,buildingY:c.y,openX:n.x,openY:n.y,side,node:P(.5,.5),entrance:P(.54,.33),inside:P(.54,.18)});
      break;
    }
  }
  // A removed building's occupied hole remains until its animal has left,
  // rather than swallowing an inhabitant with a terrain rebuild.
  for(const d of prior)if(!next.some(q=>q.id===d.id)&&S.wildlife?.some(a=>a.shelterId===d.id))next.push(d);
  S.wildlifeShelters=next;
}
function denOf(a){return S.wildlifeShelters?.find(d=>d.id===a.shelterId);}
function denAvailable(d,a){return denOpen(d)&&!S.wildlife.some(q=>q!==a&&q.consumedAt===undefined&&q.shelterId===d.id);}
function denPath(nodes,start,limit=12){
  const first=nodes.get(id(start.x,start.y));if(!first)return new Map();
  const seen=new Map([[id(first.x,first.y),[]]]),queue=[first];
  while(queue.length){const c=queue.shift(),path=seen.get(id(c.x,c.y));if(path.length>=limit)continue;
    for(const [dx,dy] of dirs){const n=nodes.get(id(c.x+dx,c.y+dy)),k=n&&id(n.x,n.y);
      if(n&&!seen.has(k)&&ratEdge(c,n)){seen.set(k,path.concat(n));queue.push(n);}}}
  return seen;
}
function beginDen(a,d,path){
  a.shelterId=d.id;a.denPhase='approach';a.denPath=path;
  if(a.kind==='rat'){a.path=path.slice();if(!a.path.length){a.denPhase='entry';a.state='den-enter';}else a.state='travel';}
  else{a.state='den-approach';a.denApproach='node';}
}
function abandonDen(a){
  delete a.shelterId;delete a.denPhase;delete a.denPath;delete a.denApproach;delete a.denUntil;
  a.denRetry=S.age+8;
}
function wantsDen(a,near){
  return S.age>=(a.denRetry??0)&&(near||S.weather.phase==='storm'||(a.energy>.5&&S.age>=(a.restAt??a.bornAt+18)));
}
function chooseDen(a,seen){
  let best=null;
  for(const d of S.wildlifeShelters??[]){
    if(!denAvailable(d,a))continue;
    const path=seen.get(id(d.node.x,d.node.y));if(!path)continue;
    const rank=path.length + Math.hypot(d.inside.x-a.x,d.inside.y-a.y)*.18;
    if(!best||rank<best.rank)best={d,path,rank};
  }
  return best;
}
// Both species physically pass the very same entrance and inner point that
// terrain makes into a metal/brick tunnel. Render their bodies even inside;
// opaque sides/roof naturally hide them, never a visibility toggle.
function stepDen(a,dt){
  const d=denOf(a);if(!d){abandonDen(a);a.state='forage';a.until=S.age;return false;}
  if(a.denPhase==='approach')return false;
  const rat=a.kind==='rat',slow=a.speed*(rat?.55:.48),Z=0;
  if(a.denPhase==='entry'){
    a.state='den-enter';
    if(!denOpen(d)){a.denPhase='exit';return true;}
    if(moveWild(a,{...d.entrance,z:Z},dt,slow,5))a.denPhase='inside';
  }else if(a.denPhase==='inside'){
    a.state='den-enter';
    if(!denOpen(d)){a.denPhase='exit';return true;}
    if(moveWild(a,{...d.inside,z:Z},dt,slow,5)){
      a.denPhase='hidden';a.state='den-hidden';a.denUntil=S.age+(rat?8:5)+wildlifeRoll()*7;
    }
  }else if(a.denPhase==='hidden'){
    a.state='den-hidden';
    if(!denOpen(d)||S.age>=a.denUntil)a.denPhase='exit';
  }else if(a.denPhase==='exit'){
    a.state='den-exit';
    if(moveWild(a,{...d.entrance,z:Z},dt,slow,5))a.denPhase='depart';
  }else if(a.denPhase==='depart'){
    a.state='den-exit';
    if(moveWild(a,{...d.node,z:Z},dt,slow,5)){
      if(rat){a.node={...d.node};a.path=[];a.until=S.age+1;a.state='forage';}
      else{a.state='seek';a.checkAt=S.age;}
      a.restAt=S.age+18+wildlifeRoll()*18;abandonDen(a);
    }
  }
  return true;
}
function segmentGround(a,b){
  const steps=Math.max(2,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)*10));
  for(let i=1;i<=steps;i++){
    const x=a.x+(b.x-a.x)*i/steps,y=a.y+(b.y-a.y)*i/steps;
    const c=deck(Math.round(x),Math.round(y));
    if(c?.t>=0&&Math.abs(x-c.x)<.46&&Math.abs(y-c.y)<.46)return false;
  }
  return true;
}
function insectDen(a,dt){
  if(a.denPhase&&a.denPhase!=='approach')return stepDen(a,dt);
  if(a.denPhase==='approach'){
    const d=denOf(a);
    if(!d||!denOpen(d)){abandonDen(a);a.checkAt=S.age;return false;}
    const next=a.denPath?.[0]||d.node;
    a.state='den-approach';
    if(moveWild(a,{...next,z:1.15},dt,a.speed,5)){
      if(a.denPath?.length)a.denPath.shift();
      if(!a.denPath?.length){a.denPhase='entry';a.state='den-enter';}
    }
    return true;
  }
  if(!wantsDen(a,robotNear(a,.8)))return false;
  const graph=ratGraph(),nodes=[...graph.values()].sort((p,q)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(a.x-q.x,a.y-q.y));
  for(const node of nodes.slice(0,8)){
    if(!segmentGround(a,node))continue;
    const best=chooseDen(a,denPath(graph,node,10));if(!best)continue;
    beginDen(a,best.d,[node,...best.path]);return true;
  }
  a.denRetry=S.age+5;return false;
}
function chooseRat(a) {
  const nodes = ratGraph(),
    start = id(a.node.x, a.node.y);
  if (!nodes.has(start)) {
    a.state = "shelter";
    a.until = S.age + 4;
    return;
  }
  const seen = new Map([[start, []]]),
    queue = [a.node];
  while (queue.length) {
    const c = queue.shift(),
      path = seen.get(id(c.x, c.y));
    if (path.length >= 8) continue;
    for (const [dx, dy] of dirs) {
      const n = nodes.get(id(c.x + dx, c.y + dy));
      if (n && !seen.has(id(n.x, n.y)) && ratEdge(c, n)) {
        seen.set(id(n.x, n.y), path.concat(n));
        queue.push(n);
      }
    }
  }
  const storm = S.weather.phase === "storm", nest = wildlifeNest(a);
  const fleeing = robotNear(a) || S.age < (a.fleeUntil ?? 0);
  if(wantsDen(a,fleeing)){
    const refuge=chooseDen(a,seen);
    if(refuge){beginDen(a,refuge.d,refuge.path);return;}
    a.denRetry=S.age+5;
  }
  const returning = nest && (fleeing || (a.energy > 0.55 && S.age >= a.breedAt));
  if (returning && Math.hypot(a.x-nest.x,a.y-nest.y)<0.01 && !robotNear(a,0.7)) {
    a.path=[];
    a.state="shelter";
    a.until=S.age+6;
    return;
  }
  const candidates = [...seen.values()]
    .filter((path) => path.length)
    .map((path) => ({
      path,
      score:
        (returning ? 14 - Math.hypot(path.at(-1).x - nest.x, path.at(-1).y - nest.y) * 4 : ratHabitat(path.at(-1), storm)) +
        (fleeing ? Math.min(5, ...S.bots.filter(alive).map((b) => Math.hypot(path.at(-1).x-b.x, path.at(-1).y-b.y))) * 3 : 0) -
        path.length * 0.22 +
        wildlifeRoll() * 1.7,
    }));
  const best = candidates.sort((a, z) => z.score - a.score)[0];
  if (!best) {
    a.state = "shelter";
    a.until = S.age + 4;
    return;
  }
  a.path = best.path;
  a.state = fleeing ? "flee" : "travel";
  a.until = S.age;
}
function moveWild(a, target, dt, speed, climb = 12) {
  const dx = target.x - a.x,
    dy = target.y - a.y,
    d = Math.hypot(dx, dy);
  if (d > 1e-8) {
    a.dx = dx / d;
    a.dy = dy / d;
    const step = Math.min(d, dt * speed);
    a.x += a.dx * step;
    a.y += a.dy * step;
    a.phase += step;
  }
  const dz = target.z - a.z;
  a.z += Math.sign(dz) * Math.min(Math.abs(dz), climb * dt);
  return d <= dt * speed + 1e-8 && Math.abs(dz) <= climb * dt + 1e-8;
}
function stepRat(a, dt) {
  if(a.denPhase&&a.denPhase!=='approach'){stepDen(a,dt);return;}
  if(a.denPhase==='approach'&&!denOpen(denOf(a)||{})){abandonDen(a);a.path=a.path?.slice(0,1)||[];}
  const fleeing = robotNear(a);
  if (fleeing && !a.denPhase && S.age >= (a.fleeUntil ?? 0)) {
    a.fleeUntil = S.age + 4;
    if (Math.hypot(a.x - a.node.x, a.y - a.node.y) < 1e-8) {
      a.path = [];
      a.until = S.age;
    } else if (a.path?.length) a.path = a.path.slice(0, 1);
  }
  if (!a.path?.length) {
    if (S.age < a.until) return;
    chooseRat(a);
    if (!a.path?.length) return;
  }
  const next = a.path[0];
  if (!ratEdge(a.node, next)) {
    // The edge became blocked during construction or a fire. Retreat
    // continuously along the actually travelled joint, then re-plan.
    a.state = "shelter";
    if(a.denPhase==='approach')abandonDen(a);
    if(moveWild(a,{...a.node,z:0},dt,a.speed)){
      a.path=[];a.until=S.age+2;
    }
    return;
  }
  a.state = S.age < (a.fleeUntil ?? 0) ? "flee" : "travel";
  if (moveWild(a, { ...next, z: 0 }, dt, a.speed * (a.state === "flee" ? 1.35 : 1))) {
    a.x = next.x;
    a.y = next.y;
    a.node = { ...next };
    a.path.shift();
    if (!a.path.length) {
      if(a.denPhase==='approach'){a.denPhase='entry';a.state='den-enter';return;}
      const nest = wildlifeNest(a);
      const atNest = nest && Math.hypot(a.x-nest.x, a.y-nest.y) < 0.01;
      a.state = S.weather.phase === "storm" || (atNest && (S.age < (a.fleeUntil ?? 0) || S.age>=a.breedAt)) ? "shelter" : "forage";
      a.until = S.age + (S.age < (a.fleeUntil ?? 0) && !atNest ? 0.1 : 2 + wildlifeRoll() * 5);
    }
  }
}
function birdFace(a) {
  const faces = shoreFaces();
  return faces
    .map((f) => {
      const [dx, dy] = dirs[f.side],
        c = f.c;
      const x = c.x + dx * 0.5 + dy * 0.5,
        y = c.y + dy * 0.5 + dx * 0.5;
      const garbage = S.land.some(
        (n) => n.pile && Math.abs(n.x - c.x) + Math.abs(n.y - c.y) <= 2,
      );
      return {
        x,
        y,
        shoreX: c.x,
        shoreY: c.y,
        side: f.side,
        score:
          (garbage ? 3 : 0) +
          (S.wildlifeShelters?.some(d=>Math.hypot(d.entrance.x-x,d.entrance.y-y)<1.7)?1.4:0) +
          hazard(c.weeds) -
          Math.hypot(a.x - x, a.y - y) * 0.3 +
          wildlifeRoll() * 2,
      };
    })
    .sort((a, z) => z.score - a.score)[0];
}
function birdApproach(a) {
  const nest = wildlifeNest(a);
  const home = nest && (S.age >= a.breedAt || a.energy > 0.60) ? nest : birdFace(a);
  if (!home) {
    birdDepart(a);
    return;
  }
  a.home = home;
  const [dx, dy] = dirs[home.side];
  a.target = { x: home.x + dx * 1.6, y: home.y + dy * 1.6, z: 19 };
  a.state = "approach";
}
function birdDepart(a) {
  const home = a.home;
  const [dx, dy] = home
    ? dirs[home.side]
    : dirs[Math.floor(wildlifeRoll() * 4)];
  const bounds = driftBounds();
  // The bird flies to a real offshore waypoint and turns back only after
  // reaching it. Its identity and coordinates always persist.
  const x =
    dx > 0
      ? bounds.maxX + 5 + wildlifeRoll() * 3
      : dx < 0
        ? bounds.minX - 5 - wildlifeRoll() * 3
        : a.x + (wildlifeRoll() - 0.5) * 3;
  const y =
    dy > 0
      ? bounds.maxY + 5 + wildlifeRoll() * 3
      : dy < 0
        ? bounds.minY - 5 - wildlifeRoll() * 3
        : a.y + (wildlifeRoll() - 0.5) * 3;
  a.target = { x, y, z: 34 };
  a.state = "depart";
}
function stepBird(a, dt) {
  if (a.state !== "depart" && a.z < 8 && robotNear(a, 1.5)) {
    a.fleeUntil = S.age + 8;
    birdDepart(a);
  }
  if (a.state === "hunt") {
    const prey = S.wildlife.find((b) => b.id === a.preyId && b.state !== "dead");
    if (!prey || S.age >= a.huntUntil || S.weather.phase === "storm") {
      delete a.preyId;
      birdDepart(a);
    } else {
      moveWild(a, { x: prey.x, y: prey.y, z: prey.z + 1.3 }, dt, a.speed * 1.22, 10);
      return;
    }
  }
  if (a.state === "perch") {
    if (
      S.age < a.until &&
      S.weather.phase !== "storm" &&
      groundHabitat(deck(a.home.shoreX, a.home.shoreY))
    )
      return;
    birdDepart(a);
  }
  if (S.weather.phase === "storm" && a.state !== "depart") birdDepart(a);
  if (!a.target) birdApproach(a);
  if (!moveWild(a, a.target, dt, a.speed, 10)) return;
  if (a.state === "depart") {
    birdApproach(a);
  } else if (a.state === "approach") {
    if (
      S.weather.phase === "storm" ||
      !groundHabitat(deck(a.home.shoreX, a.home.shoreY))
    ) {
      birdDepart(a);
      return;
    }
    a.state = "circle";
    a.target = { x: a.home.x, y: a.home.y, z: 2.5 };
  } else {
    if (!groundHabitat(deck(a.home.shoreX, a.home.shoreY))) {
      birdDepart(a);
      return;
    }
    a.state = "perch";
    a.until = S.age + 5 + wildlifeRoll() * 9;
    delete a.target;
  }
}
function lampHabitat(c) {
  if (!c || c.t < 0 || !operational(c)) return false;
  // The world exposes only a few real fixtures. Attraction must follow the
  // same purely deterministic selector as the visible lamps.
  if (typeof buildingFixtureOn === "function" && !buildingFixtureOn(c)) return false;
  const state = networkStatus(c);
  return !!((state.needsPower && state.powered) || state.generation > 0);
}
function insectHabitat(a) {
  const storm = S.weather.phase === "storm";
  const choices = S.land
    .filter((c) => groundHabitat(c) || (!storm && lampHabitat(c)))
    .map((c) => ({
      c,
      lamp: !storm && lampHabitat(c),
      score:
        (storm
          ? (c.t === -1 ? 1 : 0) + hazard(c.weeds) * 2
          : (lampHabitat(c) ? 5 : 0) +
            hazard(c.weeds) * 2 +
            hazard(c.contamination) +
            (shoreExposure(c) > 0 ? 0.6 : 0)) -
        Math.hypot(a.x - c.x, a.y - c.y) * 0.25 +
        wildlifeRoll() * 1.2,
    }));
  const best = choices.sort((a, z) => z.score - a.score)[0];
  if (!best) {
    a.state = "shelter";
    a.checkAt = S.age + 3;
    return;
  }
  const { c, lamp } = best;
  // Lamp attraction happens in the accessible shoulder outside the
  // building, not an orbital path through the solid machinery.
  const face=lamp?dirs.find(([dx,dy])=>groundHabitat(deck(c.x+dx,c.y+dy))):null;
  a.attractor = face?{ x:c.x+face[0]*.75,y:c.y+face[1]*.75,lamp:true }:{x:c.x,y:c.y,lamp:false};
  if(lamp&&!face)a.attractor={x:a.x,y:a.y,lamp:false};
  a.state = storm ? "shelter" : a.attractor.lamp ? "orbit" : "seek";
  a.checkAt = S.age + 3 + wildlifeRoll() * 3;
}
function stepInsect(a, dt) {
  if(insectDen(a,dt))return;
  if (robotNear(a, 0.8) && S.age >= (a.fleeUntil ?? 0)) {
    a.fleeUntil = S.age + 3;
    const nest = wildlifeNest(a);
    if (nest) a.attractor = { x:nest.x, y:nest.y, lamp:false };
    a.checkAt = S.age + 3;
    a.state = "shelter";
  }
  if (S.age >= a.checkAt || !a.attractor) {
    const nest = wildlifeNest(a);
    if(nest && S.age >= a.breedAt && a.energy > 0.65) {
      a.attractor={x:nest.x,y:nest.y,lamp:false};
      a.checkAt=S.age+7;
      a.state="shelter";
    } else insectHabitat(a);
  }
  if (!a.attractor) return;
  const c = deck(a.attractor.x, a.attractor.y);
  // Validate an operating lamp only on the bounded decision cadence.
  const storm = S.weather.phase === "storm" || S.age < (a.fleeUntil ?? 0);
  if (storm && a.state !== "shelter") {
    a.checkAt = S.age;
    insectHabitat(a);
  }
  const centre = a.attractor;
  a.orbit += dt * (storm ? 0.5 : 1.7);
  const resting = a.state==="shelter";
  const radius = storm || resting ? 0.17 : centre.lamp ? .20 : .36;
  const target = {
    x: centre.x + Math.cos(a.orbit) * radius,
    y: centre.y + Math.sin(a.orbit) * radius,
    z: storm || resting
      ? 1.2
      : centre.lamp
        ? 5.5 + Math.sin(a.orbit) * 1.3
        : 3.5 + Math.sin(a.orbit) * 1.1,
  };
  moveWild(a, target, dt, a.speed, 7);
}
function initializeWildlife() {
  S.wildlifeSeed ??= ((S.art?.seed ?? S.seed) ^ 0x4f1bbcdc) >>> 0;
  if (Array.isArray(S.wildlife)) {
    initializeEcology();
    return;
  }
  S.wildlife = [];
  const nodes = [...ratGraph().values()];
  // A visible resident ecosystem starts on actual route nodes; saved animals
  // are preserved verbatim and still follow the existing life cycle.
  for (let i = 0; i < 5 && nodes.length; i++) {
    const node = nodes.splice(Math.floor(wildlifeRoll() * nodes.length),1)[0];
    S.wildlife.push({
      id: "rat-" + i,
      kind: "rat",
      ...node,
      z: 0,
      dx: 1,
      dy: 0,
      phase: 0,
      node: { ...node },
      path: [],
      state: "forage",
      until: S.age + 1 + wildlifeRoll() * 3,
      speed: 0.8 + wildlifeRoll() * 0.35,
    });
  }
  const bounds = driftBounds();
  for (let i = 0; i < 4; i++) {
    const a = {
      id: "bird-" + i,
      kind: "bird",
      x: i % 2 ? bounds.maxX + 6 : bounds.minX - 6,
      y: (bounds.minY + bounds.maxY) / 2 + (i % 2 ? 3 : -3) + Math.floor(i/2)*1.7,
      z: 30,
      dx: i % 2 ? -1 : 1,
      dy: 0,
      phase: 0,
      speed: 0.65 + wildlifeRoll() * 0.32,
      state: "approach",
      until: S.age,
    };
    // Two coastal residents are present at birth of the sector; others
    // approach continuously from offshore. No render-only teleporting birds.
    if(i<2){const home=birdFace(a);if(home){a.home=home;a.x=home.x;a.y=home.y;a.z=2.5;a.state="perch";a.until=S.age+5+wildlifeRoll()*8;}else birdApproach(a);}
    else birdApproach(a);
    S.wildlife.push(a);
  }
  const insectGround=S.land.filter(groundHabitat);
  for (let i = 0; i < 9 && insectGround.length; i++) {
    const c = insectGround.splice(Math.floor(wildlifeRoll() * insectGround.length),1)[0];
    S.wildlife.push({
      id: "insect-" + i,
      kind: "insect",
      x: c.x + 0.3,
      y: c.y - 0.3,
      z: 3,
      dx: 1,
      dy: 0,
      phase: 0,
      orbit: wildlifeRoll() * Math.PI * 2,
      speed: 0.7 + wildlifeRoll() * 0.3,
      state: "seek",
      checkAt: S.age + wildlifeRoll() * 2,
    });
  }
  initializeEcology();
}
const wildlifeCaps = {rat: 7, bird: 5, insect: 12};
function wildlifeNest(a) {
  return S.wildlifeNests?.find(n => n.id === a.nestId && nestValid(n));
}
function nestValid(n) {
  if (n.kind === "bird") return groundHabitat(deck(n.shoreX, n.shoreY));
  if (n.kind === "rat") return nearbyHabitat(n).some(groundHabitat);
  return groundHabitat(deck(n.x,n.y));
}
function newNest(a) {
  let home;
  if (a.kind === "rat") {
    const nodes = [...ratGraph().values()];
    home = nodes.map(n=>({n, rank: ratHabitat(n,false) - Math.hypot(n.x-a.x,n.y-a.y)*0.55 - (robotNear(n,1.5)?3:0)})).sort((a,b)=>b.rank-a.rank)[0]?.n;
  } else if (a.kind === "bird") {
    home = birdFace(a);
  } else {
    home = S.land.filter(groundHabitat).map(c=>({c,rank:hazard(c.weeds)*3+(c.pile?2:0)-Math.hypot(c.x-a.x,c.y-a.y)*0.3})).sort((a,b)=>b.rank-a.rank)[0]?.c;
  }
  if (!home) return null;
  // Several animals share local shelter; no disposable or moving nests.
  const existing = S.wildlifeNests.find(n=>n.kind===a.kind && nestValid(n) && Math.hypot(n.x-home.x,n.y-home.y)<1);
  if (existing) return existing;
  if (S.wildlifeNests.length >= 24) return null;
  const nest = {id:"nest-"+(++S.wildlifeNestSerial), kind:a.kind, x:home.x,y:home.y,z:a.kind==="bird"?2.5:0, createdAt:S.age};
  if(a.kind==="bird") Object.assign(nest,{shoreX:home.shoreX,shoreY:home.shoreY,side:home.side});
  S.wildlifeNests.push(nest);
  return nest;
}
function initializeEcology() {
  refreshDens();
  S.wildlifeNests ??= [];
  S.wildlifeNestSerial ??= 0;
  S.wildlifeSerial ??= 0;
  S.wildlifeEvents ??= [];
  S.wildlifeStats ??= {births:0,deaths:0,predation:0,scavenged:0};
  S.wildlifeNext ??= S.age + 1;
  for (const a of S.wildlife) {
    a.restAt ??= S.age+12+(String(a.id).charCodeAt(String(a.id).length-1)%9)*2;
    if (a.bornAt !== undefined) continue;
    a.bornAt = S.age - 35;
    a.energy = 0.8;
    a.lifeUntil = S.age + (a.kind==="rat"?720:500) + wildlifeRoll()*450;
    a.breedAt = S.age + (a.kind==="insect"?24:65) + wildlifeRoll()*35;
    a.nestId = newNest(a)?.id;
  }
}
function wildlifeEvent(type, a, other, cause) {
  S.wildlifeEvents.push({at:S.age,type,id:a.id,kind:a.kind,x:a.x,y:a.y,z:a.z,other:other?.id,cause,nestId:a.nestId});
  if(S.wildlifeEvents.length>128) S.wildlifeEvents.shift();
}
function wildlifeDeath(a,cause,other) {
  if (a.state === "dead") return;
  a.deathCause=cause;
  a.deathAt=S.age;
  a.state="dead";
  // Keep a tunnel death at its actual ground location until decay. A
  // physical corpse occupies the den until it is consumed or removed.
  if(!a.denPhase||a.denPhase==='approach')abandonDen(a);
  a.path=[];
  delete a.target;
  S.wildlifeStats.deaths++;
  if(cause==="predation") S.wildlifeStats.predation++;
  wildlifeEvent("death",a,other,cause);
}
function wildlifeBirth(parent,nest) {
  const kind=parent.kind;
  if(S.wildlife.filter(a=>a.kind===kind && a.state!=="dead").length>=wildlifeCaps[kind]) return null;
  const a={id:kind+"-b"+(++S.wildlifeSerial),kind,x:nest.x,y:nest.y,z:nest.z,dx:1,dy:0,phase:0,speed:parent.speed*0.9,state:kind==="rat"?"shelter":kind==="bird"?"perch":"shelter",until:S.age+4,bornAt:S.age,lifeUntil:S.age+(kind==="rat"?720:500)+wildlifeRoll()*450,breedAt:S.age+(kind==="insect"?24:130)+wildlifeRoll()*50,energy:0.72,nestId:nest.id};
  a.restAt=S.age+12+(String(a.id).charCodeAt(String(a.id).length-1)%9)*2;
  if(kind==="rat") Object.assign(a,{node:{x:a.x,y:a.y},path:[]});
  if(kind==="bird") a.home=nest;
  if(kind==="insect") Object.assign(a,{orbit:wildlifeRoll()*Math.PI*2,checkAt:S.age+4,attractor:{x:nest.x,y:nest.y,lamp:false}});
  S.wildlife.push(a);
  parent.energy-=0.24;
  parent.breedAt=S.age+(kind==="insect"?18:65)+wildlifeRoll()*45;
  S.wildlifeStats.births++;
  wildlifeEvent("birth",a,parent);
  return a;
}
function wildlifeEcology() {
  refreshDens();
  // Once per simulated second: this is separate from every colony RNG and
  // never consumes recoverable materials. Food is biological detritus/animals.
  for (const a of S.wildlife.filter(a=>a.state!=="dead")) {
    if (!wildlifeNest(a)) a.nestId=newNest(a)?.id;
    const nest=wildlifeNest(a), c=deck(Math.round(a.x),Math.round(a.y));
    const near=a.kind==="rat"?nearbyHabitat(a.node):c?[c]:[];
    const food=near.some(c=>c.pile || hazard(c.weeds)>0.12 || hazard(c.contamination)>0.12);
    const detritus=a.kind==="insect" ? 0.025 : a.kind==="rat" ? 0.015 : 0.012;
    const canFeed=a.kind==="rat"?(a.state==="forage" || ((a.state==="shelter" || a.state==="den-hidden") && !robotNear(a,1.1))):a.kind==="bird"?a.state==="perch":!a.attractor?.lamp;
    a.energy=Math.max(0,Math.min(1,a.energy-0.0025+(canFeed&&food?detritus:0)));
    const fire=near.some(c=>hazard(c.fire)>0.75);
    if(fire && a.z<3) a.energy=Math.max(0,a.energy-0.035);
    if(a.energy<=0 || S.age>=a.lifeUntil) {
      wildlifeDeath(a,a.energy<=0?(fire?"fire":"starvation"):"age");
      continue;
    }
    if(a.energy<0.65 && S.age>=(a.feedAt??0) && (a.kind==="rat"||a.kind==="bird")) {
      const prey=S.wildlife.find(q=>q!==a && q.denPhase!=="hidden" && (q.kind==="insect" || (a.kind==="bird" && q.kind==="rat")) && Math.hypot(q.x-a.x,q.y-a.y)<0.65 && Math.abs(q.z-a.z)<(a.kind==="rat"?1.8:3) && (q.state!=="dead" || !q.consumedAt) && (q.state==="dead" || (S.age-q.bornAt>15 && !(q.state==="shelter" && wildlifeNest(q) && Math.hypot(q.x-wildlifeNest(q).x,q.y-wildlifeNest(q).y)<0.5))));
      if(prey) {
        if(prey.state!=="dead") wildlifeDeath(prey,"predation",a);
        else S.wildlifeStats.scavenged++;
        prey.consumedAt=S.age;
        if(prey.shelterId)abandonDen(prey);
        a.energy=Math.min(1,a.energy+0.35);
        a.feedAt=S.age+25;
        wildlifeEvent("feed",a,prey);
        if(a.kind==="bird" && a.state==="hunt") birdDepart(a);
      } else if(a.kind==="bird" && a.energy<0.55 && a.state!=="hunt" && S.weather.phase!=="storm" && S.age>=(a.fleeUntil??0)) {
        const target=S.wildlife.filter(q=>q.state!=="dead" && q.denPhase!=="hidden" && (q.kind==="insect" || q.kind==="rat")).sort((x,y)=>Math.hypot(x.x-a.x,x.y-a.y)-Math.hypot(y.x-a.x,y.y-a.y))[0];
        if(target && Math.hypot(a.x-target.x,a.y-target.y)<4) { a.state="hunt"; a.preyId=target.id; a.huntUntil=S.age+10; }
      }
    }
    const atNest=nest&&Math.hypot(a.x-nest.x,a.y-nest.y)<(a.kind==="rat"?0.02:0.5)&&Math.abs(a.z-nest.z)<4;
    // Offspring only appear *at* a persistent nest, not along a route or at
    // arbitrary view-dependent locations. Reproductive cooldown + species caps.
    if(atNest && a.energy>(a.kind==="rat"?0.73:0.82) && S.age>=a.breedAt && S.age-a.bornAt>(a.kind==="insect"?18:45) && S.weather.phase!=="storm" && !robotNear(a,1.3)) wildlifeBirth(a,nest);
  }
  S.wildlife=S.wildlife.filter(a=>a.state!=="dead" || S.age-a.deathAt<(a.consumedAt!==undefined?8:35));
  // Invalid empty shelters may be lost to new construction, but never move.
  S.wildlifeNests=S.wildlifeNests.filter(n=>nestValid(n)||S.wildlife.some(a=>a.nestId===n.id));
}
function advanceWildlife(dt) {
  for (const a of S.wildlife ?? []) {
    if(a.state==="dead") { a.z=Math.max(0,a.z-dt*10); continue; }
    if(a.bornAt!==undefined && S.age-a.bornAt<4) continue;
    if (a.kind === "rat") stepRat(a, dt);
    else if (a.kind === "bird") stepBird(a, dt);
    else if (a.kind === "insect") stepInsect(a, dt);
  }
  if (S.age >= S.wildlifeNext) {
    S.wildlifeNext=S.age+1;
    wildlifeEcology();
  }
}
function update(dt) {
  if (S.ended) return;
  S.age += dt;
  while (S.nextHazard <= S.age) {
    hazardStep(S.nextHazard);
    S.nextHazard += 1;
  }
  for (const c of S.land) {
    for (const field of ["powerLine", "pipeLine"])
      if (c[field] !== undefined)
        c[field] = Math.max(0, c[field] - dt / lifetime[field]);
    c.integrity = Math.max(0, condition(c.integrity) - dt / lifetime.deck);
    if (c.t >= 0 && !c.site) {
      c.health = Math.max(0, condition(c.health) - dt / lifetime.building);
      if (c.health === 0) wreckBundle("building", c);
    }
  }
  for (const b of S.bots)
    if (alive(b)) {
      b.unitId ??= ++S.unitSerial;
      b.health = Math.max(
        0,
        condition(b.health) -
          (dt * (b.job ? 1.2 : 1)) / lifetime.robot -
          dt * exposure(b),
      );
      if (!alive(b)) {
        abandon(b);
        wreckBundle("robot", b);
        b.phase = "disabled";
        signal("UNIT " + b.unitId + " / FAILED");
      }
    }
  if (!liveBots().length) {
    finish("extinct");
    return;
  }
  advanceDrift(dt);
  S.timer -= dt;
  if (S.timer <= 0) {
    spawn();
    S.timer = 8.6 + driftRoll() * 4.3;
  }
  for (let b of [...S.bots]) {
    if (!S.ended && !(typeof manualDrive === "function" && manualDrive(b, dt)))
      stepBot(b, dt);
  }
  if (!S.ended) advanceWildlife(dt);
}
