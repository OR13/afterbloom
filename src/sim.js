"use strict";
const key = "afterbloom-waste-1";
const mats = ["Metal", "Plastic", "Acid"];
const plans = [
  ["Relay", [0, 0, 0]],
  ["Stack", [0, 0, 0]],
  ["Derrick", [0, 0, 0]],
  ["Winch dock", [1, 1, 0]],
  ["Slag furnace", [2, 1, 1]],
  ["Signal mill", [2, 2, 1]],
  ["Dormitory", [3, 2, 1]],
  ["Control spire", [4, 3, 2]],
  ["Shredder", [2, 1, 0]],
  ["Acid bath", [2, 2, 1]],
];
const order = [3, 8, 4, 9, 5, 6, 7];
const depot = { x: 0, y: 0 };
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
  return { x, y, job: null, path: [], carry: -1, phase: "idle", time: 0 };
}
let S;
function roll() {
  S.seed = (S.seed * 1664525 + 1013904223) >>> 0;
  return S.seed / 4294967296;
}
function start(seed = crypto.getRandomValues(new Uint32Array(1))[0]) {
  S = {
    seed,
    land: [],
    bots: [bot(1, 1)],
    stock: [0, 0, 0],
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
  };
  for (let [x, y, t] of [
    [-2, 0, 1],
    [-2, 1],
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [-1, 2],
    [0, -2, 2],
    [0, -1],
    [0, 0, 0],
    [0, 1],
    [0, 2],
    [1, -1],
    [1, 0],
    [1, 1],
    [2, 0],
  ]) {
    S.land.push({ x, y, t: t ?? -1, s: roll() * 8 });
  }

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
  return S.land.filter((c) => c.t === t && !c.site).length;
}
function online(t) {
  return count(t) > 0;
}
function route(b, dest) {
  let seen = new Set(),
    queue = [[{ x: b.x, y: b.y }]];
  while (queue.length) {
    let path = queue.shift(),
      c = path.at(-1);
    if (c.x === dest.x && c.y === dest.y) return path.slice(1);
    if (seen.has(id(c.x, c.y))) continue;
    seen.add(id(c.x, c.y));
    for (let [x, y] of adjacent(c))
      if (deck(x, y) && !deck(x, y).pile) queue.push(path.concat({ x, y }));
  }
  return null;
}

function reach() {
  return 37 + Math.min(18, count(3) * 6);
}
function speed() {
  return 2.35 + Math.min(1.4, count(6) * 0.38);
}
function job(b, j, c) {
  b.job = j;
  b.path = route(b, c);
  b.phase = "out";
  b.time = 0;
}
function idle(b) {
  b.job = null;
  b.phase = "idle";
  b.time = 0;
  b.carry = -1;
}
function chooseSite(t) {
  const options = shore().filter((c) =>
    adjacent(c).some(([x, y]) => deck(x, y) && route(depot, { x, y })),
  );
  const score = (c) => {
    const [x, y] = grid(c.x, c.y);
    const ns = adjacent(c)
      .map(([x, y]) => deck(x, y))
      .filter(Boolean);
    const access =
      t === 8 || t === 9
        ? y * 0.08
        : t === 3
          ? Math.abs(y) * 0.07
          : t >= 5
            ? -y * 0.08
            : 0;
    const align = ns.some((n) => n.t === t) ? -3 : 0;
    const clearance = S.land.some(
      (n) =>
        n.t >= 0 &&
        Math.abs(grid(n.x, n.y)[0] - x) < 13 &&
        Math.abs(y - grid(n.x, n.y)[1]) < 25,
    )
      ? -3
      : 0;
    return (
      ns.length * 2 +
      access +
      align +
      clearance -
      Math.hypot(x, 2 * y) * 0.054 +
      roll() * 3
    );
  };
  return options
    .map((c) => ({ ...c, score: score(c) }))
    .sort((a, b) => b.score - a.score)[0];
}
function construct(b) {
  const t = S.next;
  if (!afford(t) || S.land.some((c) => c.site)) return false;
  // At capacity, reclaim the oldest duplicate foundations instead of growing without bound.
  let c;
  if (S.land.length >= 56) {
    const candidates = S.land.filter(
      (n) =>
        n.t >= 3 &&
        n.t !== t &&
        count(n.t) > 1 &&
        !S.bots.some((u) => u.job?.x === n.x && u.job?.y === n.y),
    );
    if (!candidates.length) return false;
    c = candidates.sort((a, b) => a.born - b.born)[0];
  } else {
    const site = chooseSite(t);
    if (!site) return false;
    const { x, y } = site;
    c = { x, y };
    S.land.push(c);
  }
  const design = { t };
  if (!designTile(design)) {
    if (c.t === undefined) S.land.pop();
    return false;
  }
  Object.assign(c, {
    site: true,
    s: roll() * 8,
    t,
    born: S.age,
    look: design.look,
  });
  S.stock = S.stock.map((v, i) => v - plans[t][1][i]);
  job(b, { kind: "build", x: c.x, y: c.y, t }, c);
  signal("FABRICATING  /  " + plans[t][0].toUpperCase());
  return true;
}
function commission(b) {
  const { x, y, t } = b.job;
  deck(x, y).site = false;
  S.placed++;
  if (t === 5 && S.bots.length < 4) {
    const unit = bot(x, y);
    designBot(unit);
    S.bots.push(unit);
  }
  if (order.some((n) => !online(n))) S.next = order.find((n) => !online(n));
  else {
    // Favour docks after lost catches, mills while short-staffed, furnaces in a plastic glut.
    const choices = [3, 4, 5, 6, 7, 6, 7];
    if (S.lost > S.picked / 3) choices.push(3, 3);
    if (S.stock[1] > S.stock[0] + 3) choices.push(4, 4);
    if (S.bots.length < 4) choices.push(5, 5);
    S.next = choices[Math.floor(roll() * choices.length)];
  }
  signal(plans[t][0].toUpperCase() + "  /  ONLINE");
  idle(b);
}
function refine(b) {
  if (
    S.land.some((c) => c.site) ||
    S.bots.some((u) => u.job?.kind === "refine")
  )
    return false;
  const cost = plans[S.next][1];
  for (let i = 0; i <= 1; i++) {
    const c = S.land.find(
      (n) => n.t === (i === 1 ? 4 : 6) && !n.site && route(b, n),
    );
    if (c && S.stock[i] >= cost[i] + 2 && S.stock[1 - i] < cost[1 - i]) {
      S.stock[i] -= 2;
      job(b, { kind: "refine", x: c.x, y: c.y, m: 1 - i }, c);
      return true;
    }
  }
  return false;
}
function intercept(b) {
  let best,
    score = -Infinity;
  const range = reach(),
    precise = online(5);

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
      let eta = path.length / speed();
      let projected = d.x + d.v * (precise ? eta : eta * 0.47);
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
      !c.pile && adjacent(c).some(([x, y]) => !deck(x, y)) && route(depot, c),
  );
}
function processor(b, need) {
  return S.land.find((n) => n.t === need && !n.site && route(b, n));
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
  let spots = S.land.filter((c) => c.t === -1 && !c.pile && route(b, c));
  if (!spots.length) {
    S.ended = true;
    return;
  }
  const c = spots[Math.floor(roll() * spots.length)];
  const path = route(b, c);
  path.pop();
  b.job = { kind: "dump", x: c.x, y: c.y, need };
  b.path = path;
  b.phase = "out";
  b.time = 0;
  signal("REJECTED / NEED " + plans[need][0].toUpperCase());
}
function sortLoad(b) {
  // Appearance and trajectory carry no information about the eventual yield.
  if (b.load.need === undefined) {
    const r = roll();
    b.load.need = r < 0.22 ? 8 : r < 0.34 ? 9 : 0;
  }
  if (b.load.need && b.job.kind === "haul") {
    let machine = processor(b, b.load.need);
    if (!machine) {
      discard(b, b.load.need);
      return;
    }
    b.job = { kind: "process" };
    b.phase = "return";
    b.path = route(b, machine);
    b.time = 0;
    return;
  }
  let n = roll(),
    m = n < 0.44 ? 0 : n < 0.8 ? 1 : 2;
  S.stock[m]++;
  S.picked++;
  signal("+1  " + mats[m].toUpperCase());
  b.load = null;
  idle(b);
}
function stepBot(b, dt) {
  if (!b.job) {
    if (b.time > 0) {
      b.time -= dt;
      return;
    }
    if (!recovery(b) && !construct(b) && !refine(b)) {
      if (
        S.land.some((c) => c.pile) &&
        !accessibleShore() &&
        !S.bots.some((u) => u.job)
      ) {
        S.ended = true;
        return;
      }
      intercept(b);
    }
    if (!b.job) {
      b.time = 0.35;
      return;
    }
  }
  if (b.path.length) {
    const n = b.path[0],
      dx = n.x - b.x,
      dy = n.y - b.y,
      dist = Math.hypot(dx, dy),
      step = dt * speed();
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
    b.time += dt / 1.9;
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
    S.stock[b.carry]++;

    signal("+1  " + mats[b.carry].toUpperCase());
    idle(b);
    return;
  }
  let d = S.debris.find((d) => d.uid === b.job.uid);
  if (b.job.kind === "haul" && b.phase === "out") {
    let [x, y] = grid(b.x, b.y);
    if (!d || d.x > x + reach() || b.time > 1.4) {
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
    dt /
    (b.job.kind === "haul"
      ? 1.6 / (1 + 0.28 * count(3))
      : b.job.kind === "build"
        ? 3 / (1 + 0.18 * count(7))
        : 2);
  if (b.time < 1) return;
  if (b.job.kind === "dump") {
    deck(b.job.x, b.job.y).pile = b.load;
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
    S.cleared++;
    b.phase = "return";
    b.path = route(b, processor(b, b.load.need));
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
  S.timer -= dt;
  if (S.timer <= 0) {
    spawn();
    S.timer = 3.8 + roll() * 3.6;
  }
  let edge = radius() + 100;
  for (let d of S.debris) if (!d.hooked) d.x += dt * d.v;
  S.debris = S.debris.filter((d) => {
    if (d.hooked || d.x < edge) return true;
    S.escaped++;
    return false;
  });
  for (let b of S.bots) stepBot(b, dt);
}
