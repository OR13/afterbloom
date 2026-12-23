"use strict";
const key = "afterbloom-waste-1";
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
].map(([name, cost]) => [name, mats.map((_, i) => cost[i] ?? 0)]);
const order = [3, 8, 9, 5, 4, 10, 6, 11, 12, 7, 13];
const recipes = [
  { machine: 4, cost: [0, 2], m: 0 },
  { machine: 6, cost: [2, 0], m: 1 },
  { machine: 11, cost: [2, 0, 1], m: 4 },
  { machine: 12, cost: [0, 2, 0, 1, 1], m: 5 },
];
const maxTiles = 80;
const reservesTile = new Set(["build", "extend", "pave", "dump", "repair"]);
const economyVersion = 2;
const depot = { x: 0, y: 0 };
// Simulated seconds, not wall-clock time. Work accelerates corrosion.
const lifetime = { robot: 1100, building: 1800, deck: 2400 };
const condition = (v) => Math.max(0, Math.min(1, v ?? 1));
const alive = (b) => condition(b.health) > 0;
const liveBots = () => S.bots.filter(alive);
const walkable = (c) =>
  c && !c.pile && !(c.site && c.t === -1) && condition(c.integrity) > 0;
const operational = (c) =>
  c && !c.site && condition(c.health) > 0 && walkable(c);
const efficiency = (b) => 0.3 + 0.7 * condition(b.health);
const percent = (v) => Math.ceil(100 * condition(v)) + "%";
function finish(reason) {
  S.ended = true;
  S.endReason = reason;
}
function migrateWear() {
  const legacy = S.economy !== economyVersion;
  S.stock = mats.map((_, i) => S.stock?.[i] ?? 0);
  S.extensions ??= 0;
  S.roadsBuilt ??= 0;
  S.economy = economyVersion;
  if (legacy && !S.ended) {
    // Preserve terrain, inventory, jobs and condition. Re-plan towards the new
    // intermediate industries; old completed buildings stay useful.
    S.next = order.find((t) => !online(t)) ?? 13;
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
  const size = 17 + Math.floor(r() * 5);
  const wind = dirs[Math.floor(r() * 4)];
  while (cells.length < size) {
    const options = new Map();
    for (const [a, b] of cells)
      for (const [dx, dy] of dirs) {
        const x = a + dx,
          y = b + dy;
        if (
          Math.abs(x) > 4 ||
          Math.abs(y) > 4 ||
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
  return cells;
}
function start(seed = crypto.getRandomValues(new Uint32Array(1))[0]) {
  S = {
    seed,
    land: [],
    bots: [bot(1, 1)],
    stock: mats.map(() => 0),
    economy: economyVersion,
    extensions: 0,
    roadsBuilt: 0,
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
  beginDesigns(seed);
  spawn(-37, 1, 9, 12);
  spawn(-91, 1, 11, 14);
  spawn(43, -1, 18, 36);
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
function spawn(x, side, v, gap) {
  const uid = ++S.serial;
  S.debris.push({
    uid,
    shape: Math.floor(roll() * 10000),
    x: x ?? -radius() - 98,
    side: side ?? (roll() < 0.7 ? 1 : -1),
    v: v ?? 10 + roll() * 17,
    gap: gap ?? 9 + roll() * 32,
    claimed: false,
  });
}
function wave(d, x = d.x) {
  let limit = 0;
  for (let c of S.land) {
    const [u, v] = grid(c.x, c.y);
    limit = Math.max(limit, d.side * v + 8 - Math.abs(x - u) * 0.42);
  }
  return (
    d.side * (Math.max(15, limit) + d.gap + Math.sin(0.06 * x + d.uid) * 3) +
    (d.side === 1 ? 11 : -12)
  );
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
function count(t) {
  return S.land.filter((c) => c.t === t && operational(c)).length;
}
function power(t) {
  return S.land
    .filter((c) => c.t === t && operational(c))
    .reduce((sum, c) => sum + condition(c.health), 0);
}
function online(t) {
  return count(t) > 0;
}
let routes = new Map(),
  routesAt = -1;
function invalidateRoutes() {
  routes.clear();
  routesAt = -1;
}
function travelFactor(c) {
  return (0.45 + 0.55 * condition(c?.integrity)) * (c?.road ? 1.5 : 1);
}
function routeTree(b) {
  if (routesAt !== S.age) {
    routes.clear();
    routesAt = S.age;
  }
  const origin = id(b.x, b.y);
  if (routes.has(origin)) return routes.get(origin);
  const cells = new Map(S.land.map((c) => [id(c.x, c.y), c]));
  const found = new Map([[origin, { dist: 0, path: [] }]]);
  const pending = [{ x: b.x, y: b.y, dist: 0 }];
  while (pending.length) {
    pending.sort((a, z) => z.dist - a.dist);
    const c = pending.pop(),
      k = id(c.x, c.y),
      here = found.get(k);
    if (c.dist !== here.dist) continue;
    for (const [x, y] of adjacent(c)) {
      const nid = id(x, y),
        n = cells.get(nid);
      if (!walkable(n)) continue;
      const dist = c.dist + 1 / travelFactor(n);
      if ((found.get(nid)?.dist ?? Infinity) <= dist) continue;
      found.set(nid, { dist, path: here.path.concat({ x, y }) });
      pending.push({ x, y, dist });
    }
  }
  routes.set(origin, found);
  return found;
}
function route(b, dest) {
  if (!dest || !walkable(deck(dest.x, dest.y))) return null;
  return routeTree(b).get(id(dest.x, dest.y))?.path ?? null;
}
function routeDuration(b, c) {
  return (routeTree(b).get(id(c.x, c.y))?.dist ?? Infinity) / speed(b);
}

function reach() {
  return 37 + Math.min(18, power(3) * 6) + Math.min(12, power(13) * 8);
}
function speed(b) {
  return (2.35 + Math.min(1.4, power(6) * 0.38)) * (b ? efficiency(b) : 1);
}
function job(b, j, c) {
  b.job = j;
  b.path = route(b, c);
  b.phase = "out";
  b.time = 0;
}
function idle(b) {
  b.job = null;
  b.path = [];
  b.phase = "idle";
  b.time = 0;
  b.carry = -1;
}
function reservedTile(c, b) {
  return liveBots().some(
    (u) =>
      u !== b &&
      reservesTile.has(u.job?.kind) &&
      u.job.x === c.x &&
      u.job.y === c.y,
  );
}
function adjacentAccess(b, c) {
  return adjacent(c)
    .map(([x, y]) => deck(x, y))
    .filter((n) => walkable(n) && route(b, n))
    .sort((a, z) => routeDuration(b, a) - routeDuration(b, z))[0];
}
function chooseSite(t, b = depot) {
  // Construction builds on existing empty deck, not magically on water.
  const options = S.land.filter(
    (c) =>
      c.t === -1 &&
      !c.road &&
      !c.site &&
      walkable(c) &&
      route(b, c) &&
      !reservedTile(c, b),
  );
  return options
    .map((c) => ({
      c,
      score:
        adjacent(c).filter(([x, y]) => !deck(x, y)).length * 1.6 +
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
  const options = [0, 1].filter((i) => S.stock[i] > (forced ? 0 : cost[i]));
  if (!options.length) return false;
  const mat = options.sort((a, z) => S.stock[z] - S.stock[a])[0];
  // Exposed lanes prefer a connection to a road; an independent frontier
  // branch opens access rather than filling every recess.
  const spots = shore()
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
  if (
    S.stock[0] <= (plans[S.next]?.[1][0] ?? 0) ||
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
  const missing = order.find((n) => !online(n));
  if (missing !== undefined) return missing;
  const choices = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  return choices[Math.floor(roll() * choices.length)];
}
function construct(b) {
  const t = S.next;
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
  if (!afford(t)) return false;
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
          !reservedTile(n, b),
      )
      .sort((a, z) => routeDuration(b, a) - routeDuration(b, z))[0];
  }
  if (!c) {
    c = S.land
      .filter(
        (n) =>
          n.t >= 3 &&
          n.t !== t &&
          count(n.t) > 1 &&
          route(b, n) &&
          !reservedTile(n, b),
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
  });
  S.stock = S.stock.map((v, i) => v - plans[t][1][i]);
  invalidateRoutes();
  job(b, { kind: "build", x: c.x, y: c.y, t }, c);
  signal("FABRICATING / " + plans[t][0].toUpperCase());
  return true;
}
function commission(b) {
  const { x, y, t } = b.job;
  deck(x, y).site = false;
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
    if (!want[recipe.m]) continue;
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
      { kind: "refine", x: machine.x, y: machine.y, m: recipe.m },
      machine,
    );
    signal("MAKING / " + mats[recipe.m].toUpperCase());
    return true;
  }
  return false;
}
function intercept(b) {
  if (!route(b, depot)) return;
  let best,
    score = -Infinity;
  const range = reach(),
    precision = 0.47 + 0.53 * Math.min(1, power(5) + 0.3 * power(13));

  for (let d of S.debris) {
    if (
      d.claimed ||
      d.retry > S.age ||
      d.x > radius() + 15 ||
      d.x < -radius() - 45
    )
      continue;
    for (let c of S.land) {
      if (!adjacent(c).some(([x, y]) => !deck(x, y))) continue;
      let [x, y] = grid(c.x, c.y);
      let path = route(b, c);
      if (!path) continue;
      let eta = routeDuration(b, c);
      let projected = d.x + d.v * eta * precision;
      let distance = Math.hypot(projected - x, wave(d, projected) - y);
      if (distance > range + 8 || projected > x + range) continue;
      let rank = -distance - eta * 3;
      if (rank > score) {
        score = rank;
        best = { d, c };
      }
    }
  }
  if (best) {
    let { d, c } = best;
    d.claimed = true;
    job(b, { kind: "haul", uid: d.uid }, c);
  }
}

function accessibleShore() {
  return S.land.some(
    (c) =>
      walkable(c) &&
      adjacent(c).some(([x, y]) => !deck(x, y)) &&
      route(depot, c),
  );
}
function processor(b, need) {
  return S.land.find((n) => n.t === need && operational(n) && route(b, n));
}
function recovery(b) {
  for (let c of S.land) {
    if (!c.pile || c.pile.reserved || !processor(b, c.pile.need)) continue;
    let access = adjacent(c)
      .map(([x, y]) => deck(x, y))
      .filter((n) => n && route(b, n))
      .sort((a, z) => route(b, a).length - route(b, z).length)[0];
    if (!access) continue;
    c.pile.reserved = true;
    job(b, { kind: "clear", x: c.x, y: c.y }, access);
    return true;
  }
  return false;
}
function discard(b, need) {
  // Leave the last step clear for the robot to retreat along the same path.
  const available = S.land.filter(
    (c) => c.t === -1 && walkable(c) && route(b, c),
  );
  const spots = available.filter((c) => !reservedTile(c, b));
  if (!spots.length) {
    if (available.length) {
      // Wait for a real construction reservation to clear; do not lose a
      // load or strand an entire colony on a transient conflict.
      b.phase = "sort";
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
  } else if (r < 0.33) {
    kind = "Fused polymer";
    stages = [9];
    out = [
      [1, 1],
      [2, 1],
    ];
  } else if (r < 0.43 && (online(8) || online(9))) {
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
  if (b.load.need === undefined) manifest(b);
  b.load.stages ??= b.load.need ? [b.load.need] : [];
  // A processor removes exactly its own leading stage. Rejected material can
  // wait on a deck and be recovered later without losing the remaining chain.
  if (b.job.kind === "process" && b.load.stages.length) {
    const c = deck(Math.round(b.x), Math.round(b.y));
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
    b.path = route(b, machine);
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
  signal("RECOVERED / " + mats[out[0][0]].toUpperCase());
  b.load = null;
  idle(b);
}
// Disabled units remain visible until a newly built unit takes their slot.
function addBot(x, y) {
  const unit = bot(x, y);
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
  job(b, { kind: "fabricate", x: mill.x, y: mill.y }, mill);
  signal("FABRICATING / NEW UNIT");
  return true;
}
function maintain(b) {
  if (S.stock[0] < 1 || S.bots.some((u) => u.job?.kind === "repair"))
    return false;
  const needs = S.land.filter(
    (c) =>
      !c.pile &&
      !reservedTile(c, b) &&
      (condition(c.integrity) < 0.25 ||
        (!c.site && c.t >= 0 && condition(c.health) < 0.25 && S.stock[1] >= 1)),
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
      !c.site && c.t >= 0 && condition(c.health) < 0.25 && S.stock[1] >= 1;
    S.stock[0]--;
    if (building) S.stock[1]--;
    job(b, { kind: "repair", x: c.x, y: c.y, building }, access);
    return true;
  }
  return false;
}
function stepBot(b, dt) {
  if (!alive(b)) return;
  if (b.path?.length && !walkable(deck(b.path[0].x, b.path[0].y))) abandon(b);
  if (b.job && !b.path?.length && !walkable(deck(b.x, b.y))) abandon(b);
  const j = b.job;
  if (
    j &&
    ["refine", "fabricate", "process"].includes(j.kind) &&
    j.x !== undefined &&
    !operational(deck(j.x, j.y))
  )
    abandon(b);
  if (!b.job) {
    if (b.time > 0) {
      b.time -= dt;
      return;
    }
    if (
      !fabricate(b) &&
      !maintain(b) &&
      !recovery(b) &&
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
      dist = Math.hypot(dx, dy),
      step = dt * speed(b) * travelFactor(deck(n.x, n.y));
    if (dist <= step) {
      b.x = n.x;
      b.y = n.y;
      b.path.shift();
    } else {
      b.x += (dx * step) / dist;
      b.y += (dy * step) / dist;
    }
    return;
  }
  if (b.phase === "sort") {
    const machine = deck(Math.round(b.x), Math.round(b.y));
    if (!operational(machine)) {
      abandon(b);
      return;
    }
    b.time +=
      (dt * efficiency(b) * (0.3 + 0.7 * condition(machine.health))) / 1.9;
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
    let [x, y] = grid(b.x, b.y);
    if (!d || d.x > x + reach() || b.time > 1.4 * efficiency(b)) {
      if (d) {
        d.claimed = false;
        d.retry = S.age + 2;
      }
      S.lost++;
      idle(b);
      return;
    }
    if (Math.hypot(d.x - x, wave(d) - y) > reach()) {
      b.time += dt;
      return;
    }
    // Only a successful hook stops a moving piece. A reservation never stops the tide.
    d.hooked = true;
    d.y = wave(d);
  }
  if (b.phase === "out") {
    b.phase = "work";
    b.time = 0;
  }
  b.time +=
    (dt *
      efficiency(b) *
      (["refine", "fabricate"].includes(b.job.kind)
        ? 0.3 + 0.7 * condition(deck(b.job.x, b.job.y)?.health)
        : 1)) /
    (b.job.kind === "haul"
      ? 1.6 / (1 + 0.28 * power(3))
      : b.job.kind === "build"
        ? 3 / (1 + 0.18 * power(7))
        : b.job.kind === "extend" || b.job.kind === "pave"
          ? 2.7
          : b.job.kind === "fabricate"
            ? 5
            : 2);
  if (b.time < 1) return;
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
    if (b.job.building) c.health = 1;
    invalidateRoutes();
    signal("MAINTENANCE / COMPLETE");
    idle(b);
    return;
  }
  if (b.job.kind === "dump") {
    const tile = deck(b.job.x, b.job.y);
    if (!tile || tile.t !== -1 || !walkable(tile) || reservedTile(tile, b)) {
      discard(b, b.load.need);
      return;
    }
    tile.pile = b.load;
    invalidateRoutes();
    S.blocked++;
    b.load = null;
    signal("DECK BLOCKED");
    b.job = { kind: "retreat" };
    b.phase = "return";
    b.path = route(b, depot);
    b.time = 0;
    return;
  }
  if (b.job.kind === "clear") {
    let c = deck(b.job.x, b.job.y);
    b.load = c.pile;
    delete c.pile;
    invalidateRoutes();
    S.cleared++;
    b.phase = "return";
    const machine = processor(b, b.load.need);
    if (!machine) {
      c.pile = b.load;
      invalidateRoutes();
      delete c.pile.reserved;
      S.cleared--;
      abandon(b);
      return;
    }
    b.job = { kind: "process", x: machine.x, y: machine.y };
    b.path = route(b, machine);
    b.time = 0;
    return;
  }
  if (b.job.kind === "build") {
    commission(b);
    return;
  }
  if (d) {
    b.load = { shape: d.shape };
    S.debris.splice(S.debris.indexOf(d), 1);
  } else b.carry = b.job.m;
  b.phase = "return";
  b.path = route(b, depot);
}
function update(dt) {
  if (S.ended) return;
  S.age += dt;
  for (const c of S.land) {
    c.integrity = Math.max(0, condition(c.integrity) - dt / lifetime.deck);
    if (c.t >= 0 && !c.site)
      c.health = Math.max(0, condition(c.health) - dt / lifetime.building);
  }
  for (const b of S.bots)
    if (alive(b)) {
      b.unitId ??= ++S.unitSerial;
      b.health = Math.max(
        0,
        condition(b.health) - (dt * (b.job ? 1.2 : 1)) / lifetime.robot,
      );
      if (!alive(b)) {
        abandon(b);
        b.phase = "disabled";
        signal("UNIT " + b.unitId + " / FAILED");
      }
    }
  if (!liveBots().length) {
    finish("extinct");
    return;
  }
  S.timer -= dt;
  if (S.timer <= 0) {
    spawn();
    S.timer = 3.2 + roll() * 3.4;
  }
  let edge = radius() + 100;
  for (let d of S.debris) if (!d.hooked) d.x += dt * d.v;
  S.debris = S.debris.filter((d) => {
    if (d.hooked || d.x < edge) return true;
    S.escaped++;
    return false;
  });
  for (let b of [...S.bots]) {
    if (!S.ended) stepBot(b, dt);
  }
}
