"use strict";
const key = "afterbloom-iron-1";
const mats = ["Metal", "Plastic", "Acid"];
const plans = [
  ["Relay", [0, 0, 0], "Local intelligence core"],
  ["Stack", [0, 0, 0], "Exhaust scrubbers"],
  ["Derrick", [0, 0, 0], "Salvage winch"],
  ["Flotation dock", [1, 1, 0], "Shortens retrieval time for every crew."],
  ["Slag furnace", [3, 1, 1], "A robot can smelt 2 plastic into 1 metal."],
  ["Signal mill", [2, 2, 1], "Second unit and automatic salvage."],
  ["Sleep block", [4, 3, 2], "A robot can strip 2 metal into 1 plastic."],
  ["Control spire", [6, 4, 3], "Complete the autonomous industrial zone."],
];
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
function start() {
  S = {
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
    land: [],
    bots: [bot(1, 1)],
    stock: [0, 0, 0],
    debris: [],
    jobs: [],
    timer: 13,
    picked: 0,
    placed: 0,
    auto: false,
    style: 0,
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
  for (let [m, a] of [
    [0, 2.6],
    [1, 0.36],
    [2, -1.05],
    [0, 3.65],
    [1, 1.48],
  ])
    spawn(m, a);
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(S));
  } catch {
    notify("Local save unavailable");
  }
}
function spawn(m, a) {
  if (S.debris.length >= 6) return;
  const dist = radius() + 27;
  for (let j = 0; j < 30; j++) {
    let angle = a ?? roll() * Math.PI * 2,
      r = dist + roll() * 21,
      x = Math.cos(angle) * r,
      y = Math.sin(angle) * r * 0.66;
    if (S.debris.every((d) => Math.hypot(d.x - x, d.y - y) > 27)) {
      S.debris.push({
        m: m ?? (S.serial % 5 === 2 ? 2 : S.serial % 2),
        x,
        y,
        angle,
        uid: ++S.serial,
      });
      return;
    }
    a = null;
  }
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
  return 1 + [3, 4, 5, 6, 7].filter(online).length;
}
function afford(t) {
  return plans[t][1].every((n, i) => S.stock[i] >= n);
}
function built(t) {
  return S.land.some((c) => c.t === t);
}
function online(t) {
  return S.land.some((c) => c.t === t && !c.site);
}
function unlocked(t) {
  return t === 3 || online(t - 1);
}
function variant(t) {
  return ((S.seed % 8) + Math.sin(S.placed + t) * 0.19 + S.style + 8) % 8;
}
function build(x, y, t) {
  if (
    !unlocked(t) ||
    !afford(t) ||
    !shore().some((c) => c.x === x && c.y === y)
  )
    return false;
  if (t > 3 && built(t)) return false;
  let s = variant(t);
  S.stock = S.stock.map((v, i) => v - plans[t][1][i]);
  S.land.push({ x, y, t, s, site: true });
  S.jobs.unshift({ kind: "build", x, y, t });
  for (let d of S.debris)
    if (!d.claimed && Math.hypot(d.x, d.y * 1.55) < radius() + 17) {
      d.x = Math.cos(d.angle) * (radius() + 23);
      d.y = Math.sin(d.angle) * (radius() + 23) * 0.66;
    }
  save();
  return true;
}
function salvage(d) {
  if (d.claimed) return;
  d.claimed = true;
  S.jobs.push({ kind: "haul", uid: d.uid });
  save();
}
function refine(t) {
  let m = t === 4 ? 1 : 0,
    c = S.land.find((c) => c.t === t && !c.site);
  if (!c || S.stock[m] < 2) return;
  S.stock[m] -= 2;
  S.jobs.push({ kind: "refine", x: c.x, y: c.y, m: 1 - m });
  save();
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
      if (deck(x, y)) queue.push(path.concat({ x, y }));
  }
  return [];
}
function target(b) {
  return S.debris.find((d) => d.uid === b.job?.uid);
}
function assign(b) {
  b.job = S.jobs.shift();
  b.phase = "out";
  let dest = b.job;
  if (dest.kind === "haul") {
    let d = target(b),
      distance = (c) => {
        let [x, y] = grid(c.x, c.y);
        return Math.hypot(x - d.x, y - d.y);
      };
    dest = S.land
      .filter((c) => adjacent(c).some(([x, y]) => !deck(x, y)))
      .sort((a, b) => distance(a) - distance(b))[0];
  }
  b.path = route(b, dest);
}
// Reserve queued loads before assigning the next collector.
function scavenge() {
  const next = plans.findIndex((_, i) => i >= 3 && !built(i));
  const needs = plans[next < 0 ? 3 : next][1].map((n, i) => n - S.stock[i]);
  for (let d of S.debris) if (d.claimed) needs[d.m]--;
  for (let b of S.bots) if (b.carry >= 0) needs[b.carry]--;
  const available = S.debris.filter((d) => !d.claimed);
  const best = available.sort((a, b) => needs[b.m] - needs[a.m])[0];
  if (best) salvage(best);
}
function update(dt) {
  S.age += dt;
  S.timer -= dt;
  if (S.timer <= 0) {
    spawn();
    S.timer = 14 + roll() * 5;
    save();
  }
  for (let b of S.bots) {
    if (!b.job && !S.jobs.length && S.auto && online(5)) scavenge();
    if (!b.job && S.jobs.length) assign(b);
    if (!b.job) continue;
    if (b.path.length) {
      let next = b.path[0],
        dx = next.x - b.x,
        dy = next.y - b.y,
        len = Math.hypot(dx, dy),
        step = dt * 2.45;
      if (len <= step) {
        b.x = next.x;
        b.y = next.y;
        b.path.shift();
      } else {
        b.x += (dx / len) * step;
        b.y += (dy / len) * step;
      }
      continue;
    }
    if (b.phase === "out") {
      b.phase = "work";
      b.time = 0;
    }
    if (b.phase === "work") {
      b.time +=
        dt /
        (b.job.kind === "haul"
          ? 2 / (1 + 0.38 * S.land.filter((c) => c.t === 3 && !c.site).length)
          : 2.4);
      if (b.time < 1) continue;
      if (b.job.kind === "build") {
        let c = deck(b.job.x, b.job.y);
        c.site = false;
        S.placed++;
        if (c.t === 5) {
          S.bots.push(bot(c.x, c.y));
          S.auto = true;
        }
        notify(
          c.t === 7
            ? "Control grid online · Sector assimilated"
            : plans[c.t][0] + " online · AI " + level(),
        );
        b.job = null;
        b.phase = "idle";
        save();
        continue;
      }
      if (b.job.kind === "haul") {
        let d = target(b);
        b.carry = d.m;
        S.debris.splice(S.debris.indexOf(d), 1);
      } else b.carry = b.job.m;
      b.phase = "return";
      b.path = route(b, { x: 1, y: 1 });
      continue;
    }
    S.stock[b.carry]++;
    if (b.job.kind === "haul") S.picked++;
    notify(
      "+1 " +
        mats[b.carry] +
        (S.picked === 1 ? " · Tap the island to build" : ""),
    );
    b.carry = -1;
    b.phase = "idle";
    b.job = null;
    save();
  }
}
