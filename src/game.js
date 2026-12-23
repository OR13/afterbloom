"use strict";
const $ = (id) => document.getElementById(id),
  screenMap = $("ocean"),
  p = screenMap.getContext("2d");
const iron = ["#ebae68", "#73e1f6", "#cff840"];
let w,
  h,
  X,
  Y,
  ocean,
  wrecks = [],
  zoom = 1,
  t = 0,
  last = 0,
  frame = 0;
const rand = (i) => {
  let a = Math.sin(i * 345.37) * 45657.87;
  return a - Math.floor(a);
};
function box(x, y, a, b, k) {
  p.fillStyle = k;
  p.fillRect(Math.round(x), Math.round(y), a, b);
}
function line(x, y, u, v, k) {
  let n = Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y), 1));
  for (let i = 0; i <= n; i++)
    box(x + ((u - x) * i) / n, y + ((v - y) * i) / n, 1, 1, k);
}
function halo(x, y, r, k) {
  let g = p.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, k);
  g.addColorStop(1, "transparent");
  box(x - r, y - r, r * 2, r * 2, g);
}
function ring(x, y, r, k) {
  for (let i = 0; i < r * 5; i++) {
    let a = (i * 1.257) / r;
    box(x + r * Math.cos(a), y + r * 0.45 * Math.sin(a), 1, 1, k);
  }
}
function fit() {
  let scale =
    Math.min(
      innerWidth / (radius() * 2 + 106),
      innerHeight / (radius() * 1.4 + 113),
      3.15,
    ) * zoom;
  w = screenMap.width = Math.round(innerWidth / scale);
  h = screenMap.height = Math.round(innerHeight / scale);
  X = Math.floor(w / 2);
  Y = Math.floor(h * 0.5 + 9);
  ocean = document.createElement("canvas");
  ocean.width = w;
  ocean.height = h;
  let q = ocean.getContext("2d"),
    im = q.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let i = (y * w + x) * 4,
        u = x - X,
        v = y - Y;
      let wave =
        Math.sin(
          y * 0.7 + Math.sin(x * 0.11) + Math.sin(x * 0.043 + y * 0.2) * 1.5,
        ) + Math.cos(y * 0.16 + Math.sin(x * 0.04) * 3);
      let haze = Math.max(0, 1 - Math.hypot((u / w) * 1.45, (v / h) * 1.45));
      let f =
        (wave * 0.075 + 0.54 + rand(y * 300 + Math.floor(x / 4)) * 0.15) * haze;
      im.data.set([4 + f * 15, 7 + f * 23, 10 + f * 27, 255], i);
    }
  q.putImageData(im, 0, 0);
  for (let i = 1; i < w * h * 0.031; i++) {
    let x = rand(i) * w,
      y = rand(i * 17 + 37) * h,
      n = rand(i * 11) * 9;
    q.fillStyle = i % 3 ? "#00061236" : "#62757812";
    q.fillRect(x | 0, y | 0, 1 + (n | 0), 1);
    q.fillRect((x + n) | 0, (y - 1) | 0, 1 + ((n * 0.6) | 0), 1);
  }
  // Slicks and windblown litter settle in different places in each sector.
  const pick = stream(S.art.seed ^ 719);
  for (let j = 0; j < 38; j++) {
    const x = pick(w),
      y = pick(h);
    for (let i = 0; i < 19; i++) {
      const z = pick(12) - 6;
      q.fillStyle = ["#070b10a1", "#39302136", "#30393235", "#35271e38"][
        pick(4)
      ];
      q.fillRect(x + pick(19) - 10, y + z, pick(19) + 2, 1);
    }
  }
  // Half-submerged rafts of wreckage at the limits of the lit water.
  wrecks = [];
  for (let j = 0; j < 16; j++) {
    let x = pick(w),
      y = pick(h);
    if (Math.hypot(x - X, (y - Y) * 1.6) < radius() + 32) continue;
    wrecks.push([x - X, y - Y]);
    for (let k = 0; k < 34; k++) {
      let dx = pick(39) - 19,
        dy = pick(9) - 4;
      q.fillStyle = ["#080a0b", "#151618", "#28221c", "#201f1d", "#3e3024"][
        pick(5)
      ];
      q.fillRect(x + dx, y + dy, 1 + pick(8), 1 + pick(3));
    }
    q.fillStyle = "#141619";
    q.fillRect(x - 5, y - 7, 10, 6);
    q.fillStyle = "#403328";
    q.fillRect(x - 5, y - 7, 10, 1);
    q.fillStyle = "#0a0e11";
    q.fillRect(x - 4, y - 5, 6, 2);
  }
  p.imageSmoothingEnabled = false;
}
function lamp(x, y, color, r) {
  halo(x, y, r, color + "54");
  box(x - 1, y, 3, 1, color);
  box(x, y, 1, 1, "#ffebad");
}
function sea() {
  p.drawImage(ocean, -X, -Y);
  for (let i = 1; i < (w * h) / 114; i++) {
    let x = rand(i) * w - X + Math.sin(t * 0.47 + i) * 3,
      y = rand(i * 17 + 37) * h - Y;
    let f = Math.sin(t * 1.25 + i * 120 + y * 0.5);
    if (f > 0.45) {
      box(
        x,
        y,
        1 + Math.floor(rand(i * 8) * 6),
        1,
        f > 0.92 ? "#818a7c21" : "#67747314",
      );
      box(x - 2, y + 1, 3, 1, "#5b9dae15");
    }
    if (i % 37 === 0 && f < -0.88)
      ring(x, y, Math.round(1 + (0.12 - Math.abs(f + 1)) * 39), "#a7aba428");
  }
  // Small uncollectable flecks are ordinary surface grime, never salvage.
  for (let j = 0; j < 48; j++) {
    let a = rand(S.art.seed + j),
      b = rand(S.art.seed - j * 17);
    let x = ((a * w + t * 1.8) % w) - X,
      y = b * h - Y + Math.sin(t * 0.4 + j);
    for (let l = 0; l < 4; l++) {
      box(
        x + rand(j * 44 + l) * 12,
        y + rand(j * 19 + l) * 6,
        (l % 3) + 1,
        1,
        ["#554637", "#323532", "#423630", "#757060"][l],
      );
    }
  }
  for (let c of S.land) {
    let [x, y] = grid(c.x, c.y);
    if (deck(c.x + 1, c.y) && deck(c.x, c.y + 1)) continue;
    let glow = (c.x + c.y) % 2 === 0;
    for (let j = 0; j < 44; j++) {
      let n = rand(j * 83 + x + 4),
        a = y + 10 + ((j * 1.73 + t * 2) % 42);
      let u = x + (n - 0.5) * (14 + j * 0.52) + Math.sin(j * 2 + t * 2) * 3;
      p.globalAlpha = (1 - (a - y - 10) / 42) * (0.2 + 0.5 * n);
      box(u, a, (j % 6) + 1, 1, glow ? "#b95927" : "#6d7566");
    }
    p.globalAlpha = 1;
  }
}
function diamond(x, y, k) {
  for (let i = -8; i <= 8; i++)
    box(x - 16 + 2 * Math.abs(i), y + i, 33 - 4 * Math.abs(i), 1, k);
}
function edges(c, fn) {
  let [x, y] = grid(c.x, c.y);
  for (let [a, b] of dirs) {
    if (deck(c.x + a, c.y + b)) continue;
    let u = x + (a - b) * 16,
      v = y + (a + b) * 8;
    fn(x, v, u, y, a + b > 0);
  }
}
function foundation(c) {
  let [x, y] = grid(c.x, c.y);
  edges(c, (a, b, u, v, front) => {
    for (let j = 0; j < 17; j++) {
      let i = a + ((u - a) * j) / 16,
        z = b + ((v - b) * j) / 16;
      box(i, z + 10, 1, 2, "#0b1927");
      box(i, z + 12, 1, 1, "#404746");
      if (front) {
        box(
          i,
          z,
          1,
          10,
          j % 4 === 0 ? "#08111b" : u < a ? "#24292a" : "#1b1c20",
        );
        box(i, z + 6, 1, 1, "#0c151f");
        if (j % 7 === 0) box(i, z + 2, 1, 7, "#3f4145");
      }
    }
    if (front) {
      let k = (c.x + c.y) % 2 === 0 ? "#d47034" : "#878260";
      box((a + u) / 2 - 2, (v + b) / 2 + 3, 5, 2, "#080f19");
      if (condition(c.integrity) > 0.22)
        lamp((a + u) / 2, (v + b) / 2 + 3, k, 6);
    }
  });
}
function ground(c) {
  let [x, y] = grid(c.x, c.y),
    n = c.x * 97 + 21 * c.y + S.art.seed;
  const paint = styles[S.art.theme];
  diamond(x, y, ["#34383a", "#313536", "#303133"][c.look.tone ?? 0]);
  for (let j = 0; j < 16; j++) {
    let v = Math.round(rand(n + j * 3) * 11 - 5),
      u = Math.round((rand(n + j * 4) - 0.5) * (25 - 4 * Math.abs(v)));
    box(
      x + u,
      y + v,
      2,
      1,
      ["#484341", "#262829", "#292b2c", "#544337"][j % 4],
    );
  }
  // Joined plates. No bright borders between adjoining slabs.
  for (let [a, b] of dirs)
    if (deck(c.x + a, c.y + b)) {
      let u = x + (a - b) * 8,
        v = y + (a + b) * 4;
      line(x, y, u, v, "#22272b");
    }
  if (c.t === -1) {
    const i = c.look.deck,
      k = i % 4,
      u = x + (k - 2) * 2,
      v = y + ((i >> 2) - 1);
    if (i < 4) {
      box(u - 3, v - 2, 7, 4, "#1a1d20");
      for (let j = 0; j <= k; j++) box(u - 3 + j * 2, v - 2, 1, 3, "#62605a");
    } else if (i < 8) {
      line(u - 3, v + 1, u + 3, v - 2, paint[2]);
      box(u + 2, v - 3, 3, 2, "#151819");
    } else if (i < 12) {
      box(u - 5, v - 2, 8, 4, "#252626");
      box(u - 4, v - 2, 6, 1, "#685442");
      box(u - 4 + k, v - 1, 2, 2, "#464039");
    } else {
      for (let j = 0; j < k + 1; j++)
        box(u - 4 + j * 2, v - j, 2, 2, "#755038");
    }
  }
  const wear = 1 - condition(c.integrity);
  for (let j = 0; j < Math.floor(wear * 26); j++) {
    const v = Math.floor(rand(n + j * 13) * 13 - 6);
    const u = Math.floor((rand(n + j * 19) - 0.5) * (26 - 3.6 * Math.abs(v)));
    box(x + u, y + v, 2, 1, j % 3 ? "#75513a" : "#18191b");
  }
  if (wear > 0.28) {
    line(x - 10, y - 2, x - 4, y + 2, "#10171a");
    line(x - 4, y + 2, x + 4, y - 1, "#10171a");
    if (wear > 0.65) line(x + 4, y - 1, x + 9, y + 3, "#0b1014");
  }
  if (wear >= 1) {
    diamond(x, y, "#111b23");
    line(x - 9, y - 3, x + 9, y + 3, "#504034");
    line(x - 9, y + 3, x + 9, y - 3, "#504034");
  }
  edges(c, (a, b, u, v) => {
    line(a, b, u, v, "#111418");
    line(a, b - 1, u, v - 1, "#5b5650");
    for (let j = 2; j < 16; j += 6)
      box(a + ((u - a) * j) / 16, b + ((v - b) * j) / 16 - 1, 2, 1, "#b67232");
  });
}
function structure(c) {
  let [x, y] = grid(c.x, c.y);
  if (c.site) {
    box(x - 5, y - 5, 11, 6, "#101c28");
    for (let j = -4; j <= 4; j += 4) box(x + j, y - 6, 2, 6, "#de883e");
    return;
  }
  if (c.pile) return dump(c, x, y);
  if (c.t < 0) return;
  const art = artwork(c);
  const health = Math.min(condition(c.health), condition(c.integrity));
  p.save();
  p.filter =
    "brightness(" +
    (0.44 + 0.56 * health) +
    ") saturate(" +
    (0.35 + 0.65 * health) +
    ")";
  p.drawImage(art.canvas, x - 32, y - 67);
  p.restore();
  // Corrosion is seeded and accumulates on the actual silhouette, never the air.
  for (let j = 0; j < Math.floor((1 - health) * 80); j++) {
    const u = Math.floor(rand(c.x * 13 + c.y * 37 + j * 17) * 64);
    const v = Math.floor(rand(c.x * 31 + c.y * 11 + j * 29) * 80);
    if (art.pix[(v * 64 + u) * 4 + 3])
      box(x + u - 32, y + v - 67, 1, 1, j % 3 ? "#79503b" : "#1e2224");
  }
  if (health > 0) halo(x, y - 4, 10, "rgba(255,141,53," + 0.22 * health + ")");
  if (health > 0 && (c.t === 1 || c.t === 4)) {
    let chimney = x + art.x - 32;
    for (let j = 0; j < 42; j++) {
      let f = (t * 0.19 + j * 0.057) % 1;
      let xx = chimney - f * 28 + Math.sin(f * 7 + j) * f * 6,
        yy = y + art.top - 74 - f * 34;
      box(
        xx,
        yy,
        3 + Math.floor(7 * f),
        3 + Math.floor(5 * f),
        "rgba(106,101,90," + 0.19 * (1 - f) + ")",
      );
    }
  }
}
function floatPos(d, paint = true) {
  let x = d.x,
    y = (d.hooked ? d.y : wave(d)) + Math.sin(t * 1.6 + d.uid) * 1.1;
  let b = S.bots.find((b) => b.job?.uid === d.uid && b.phase === "work");
  if (b) {
    let [u, v] = grid(b.x, b.y);
    x += (u - x) * b.time;
    y += (v - y) * b.time;
    if (paint) line(u, v - 4, x, y, "#81b7b5");
  }
  return [Math.round(x), Math.round(y)];
}
function scrap(d) {
  p.save();
  p.globalAlpha = d.hooked
    ? 1
    : Math.max(0, Math.min(1, (radius() + 98 - Math.abs(d.x)) / 26));
  drawScrap(d);
  p.restore();
}
// The shape seed only picks scraps of art. No material is assigned at sea.
function junk(x, y, shape) {
  const color = [
    "#60544f",
    "#86766b",
    "#513c38",
    "#364147",
    "#837d68",
    "#7f5140",
    "#445663",
    "#655956",
  ];
  box(x - 7, y - 1, 14, 3, "#0a151c");
  for (let i = 0; i < 9; i++) {
    let seed = shape + i * 91,
      dx = Math.round(rand(seed) * 10 - 5),
      dy = -Math.round(rand(seed * 3) * (6 - Math.abs(dx) * 0.65));
    let w = 2 + Math.floor(rand(seed + 2) * 4);
    box(x + dx - 2, y + dy - 2, w + 2, 4, "#121d24");
    box(
      x + dx - 1,
      y + dy - 2,
      w,
      3,
      color[Math.floor(rand(seed + 3) * color.length)],
    );
    box(x + dx - 1, y + dy - 2, w - 1, 1, i % 3 ? "#94755e" : "#a1a19a");
  }
  if (shape % 3 === 0) {
    line(x - 5, y - 4, x - 7, y - 10, "#987d65");
    line(x - 7, y - 10, x - 2, y - 8, "#9d8063");
    box(x + 1, y - 6, 6, 2, "#3d3533");
    box(x + 2, y - 6, 3, 1, "#b6a386");
  } else if (shape % 3 === 1) {
    box(x - 3, y - 8, 6, 6, "#121c24");
    box(x - 2, y - 9, 4, 1, "#536975");
    box(x - 1, y - 7, 2, 3, "#495356");
    line(x + 2, y - 1, x + 6, y - 8, "#92684f");
  } else {
    line(x - 6, y - 8, x + 4, y - 3, "#cbc1a4");
    line(x - 6, y - 7, x + 4, y - 2, "#7b7163");
    box(x + 2, y - 7, 4, 3, "#52565a");
  }
}
function dump(c, x, y) {
  let seed = c.pile.shape;
  junk(x - 5, y, seed);
  junk(x + 4, y + 1, seed + 1);
  junk(x, y - 5, seed + 4);
  for (let i = -6; i <= 6; i += 4)
    line(x + i, y + 4, x + i + 2, y + 2, "#eda24c");
  box(x - 2, y - 17, 5, 5, "#171718");
  box(x, y - 17, 1, 3, "#ff8c39");
  box(x, y - 13, 1, 1, "#ffac4d");
}
function drawScrap(d) {
  let [x, y] = floatPos(d);
  if (!d.hooked)
    for (let j = 0; j < 4; j++)
      box(x - 9 - j * 4, y + Math.sin(t * 2 + j) * 2, 3, 1, "#5196ab5c");
  ring(x, y + 1, 9, "#467282");
  junk(x, y, d.shape);
  box(x - 4, y + 3, 9, 1, "#518194");
  box(x + 2, y + 5, 3, 1, "#477282");
  if (d.claimed && !d.hooked) ring(x, y, 11, "#7ebacf");
}
function robot(b, i) {
  let [u, v] = grid(b.x, b.y),
    x = Math.round(u) + i * 5,
    y = Math.round(v) - 1;
  const health = condition(b.health),
    wear = 1 - health;
  y += Math.floor(wear * 3);
  const { hull, eye, ear, tone, leg } = b.look;
  const metal =
      health > 0.65
        ? styles[tone]
        : health > 0.25
          ? ["#181b1c", "#373330", "#514539", "#77624e", "#8d6643", "#ad9670"]
          : ["#15171a", "#24282a", "#343638", "#4a4540", "#54483d", "#736451"],
    dark = "#080c0f",
    light =
      wear < 0.1
        ? "#cbbd99"
        : wear < 0.55
          ? "#a38b6e"
          : wear < 0.85
            ? "#77675a"
            : "#494345";
  const step =
    alive(b) && b.path?.length
      ? Math.round(Math.sin(t * 19 * efficiency(b)))
      : 0;
  box(x - 5, y, 10, 2, "#101216");
  if (leg) {
    box(x - 4, y - 2, 9, 3, dark);
    box(x - 3 + step, y - 1, 6, 1, "#685a46");
  } else
    for (let i of [-1, 1])
      box(
        x + 2 * i - 1,
        y - 2,
        2,
        Math.max(1, 3 + i * step - (wear > 0.75 && i === -1 ? 2 : 0)),
        health > 0.5 ? "#9d8a72" : "#50483f",
      );
  box(x - 4, y - 7, 9, 6, dark);
  box(x - 3, y - 6, 7, 4, metal[4]);
  for (let i of [-1, 1]) box(x + 5 * i - 1, y - 6 + i * step, 2, 4, metal[3]);
  const r = [5, 4, 6, 4, 5, 3][hull],
    z = [6, 8, 5, 6, 7, 8][hull];
  box(x - r, y - 6 - z, 2 * r + 1, z + 1, dark);
  box(x - r + 1, y - 6 - z, 2 * r - 1, z, light);
  box(x - r + 1, y - 7, 2 * r - 1, 1, metal[3]);
  if (hull === 0 || hull === 3 || hull === 4) {
    box(x + ear * (r - 1), y - z - 10, 1, 5, metal[3]);
    box(x + ear * (r - 1), y - z - 10, 1, 1, metal[5]);
  }
  if (hull === 1 || hull === 3)
    box(x - r - 1, y - z - 4, 2 * r + 3, 2, metal[4]);
  if (hull === 2 || hull === 5) box(x - 2, y - z - 8, 5, 2, metal[3]);
  box(x - r + 1, y - 10, 2 * r - 1, 3, dark);
  const visor = !alive(b)
    ? "#101619"
    : health > 0.55
      ? "#88eee2"
      : health > 0.25
        ? "#d4a55b"
        : Math.floor(t * 4 + b.unitId) % 3
          ? "#993d25"
          : "#202322";
  if (eye === 0) box(x - 1, y - 10, 3, 2, visor);
  else if (eye === 1) {
    box(x - 2, y - 9, 1, 1, visor);
    box(x + 2, y - 9, 1, 1, visor);
  } else box(x - r + 2, y - 9, 2 * r - 3, 1, visor);
  if (health > 0.55) halo(x, y - 9, 5, "#53f7ff44");
  if (wear > 0.25) box(x - r + 1, y - 6 - z + 1, 2, 1, "#674134");
  if (wear > 0.5) line(x + r - 2, y - 6 - z, x + r - 3, y - 12, "#33292a");
  if (wear > 0.75) box(x - 3, y - 5, 3, 2, "#29282a");
  if (b.carry >= 0) box(x + 4, y - 9, 5, 6, iron[b.carry]);
  if (b.load) junk(x + 7, y - 4, b.load.shape);
  if (b.phase === "work" || b.phase === "sort") {
    box(x - 6, y - 17, 12, 2, "#090f1b");
    box(x - 6, y - 17, Math.floor(12 * b.time), 1, "#ffbc55");
    if (b.job.kind !== "haul" || b.phase === "sort")
      for (let j = 0; j < 5; j++)
        box(
          x + 4 + Math.cos(j + t * 19) * 6,
          y - 3 + Math.sin(j + t * 18) * 5,
          1,
          1,
          "#fff6aa",
        );
  }
}
function draw() {
  p.setTransform(1, 0, 0, 1, X, Y);
  sea();
  let land = S.land.slice().sort((a, b) => a.x + a.y - b.x - b.y);
  S.debris.filter((d) => d.side < 0 && !d.hooked).forEach(scrap);
  land.forEach(foundation);
  land.forEach(ground);
  land.forEach(structure);
  S.debris.filter((d) => d.side > 0 || d.hooked).forEach(scrap);
  S.bots.forEach(robot);
  for (let i = 0; i < (w * h) / 700; i++) {
    let x = ((rand(i) * w + w - ((t * 22) % w)) % w) - X,
      y = ((rand(i * 17 + 37) * h + t * 87) % h) - Y;
    line(x, y, x - 1, y + 3, "#afbbb421");
  }
}
const font = {
  A: "25755",
  B: "65656",
  C: "34443",
  D: "65556",
  E: "74647",
  F: "74644",
  G: "34553",
  H: "55755",
  I: "72227",
  J: "11152",
  K: "55655",
  L: "44447",
  M: "57755",
  N: "57775",
  O: "25552",
  P: "65644",
  Q: "25573",
  R: "65655",
  S: "34216",
  T: "72222",
  U: "55557",
  V: "55552",
  W: "55775",
  X: "55255",
  Y: "55222",
  Z: "71247",
  0: "75557",
  1: "26227",
  2: "71747",
  3: "71717",
  4: "55711",
  5: "74717",
  6: "34757",
  7: "71122",
  8: "75757",
  9: "75716",
  "+": "02720",
  "%": "51245",
  "/": "11244",
  "?": "61202",
  "-": "00700",
};
function letters(q, str, x, y, k) {
  q.fillStyle = k;
  for (const ch of str) {
    let pattern = font[ch] || "00000";
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 3; i++)
        if (pattern[j] & (4 >> i)) q.fillRect(x + i, y + j, 1, 1);
    x += 4;
  }
}
function plate(q, x, y, width, height) {
  let rect = (k, a, b, c, d) => {
    q.fillStyle = k;
    q.fillRect(x + a, y + b, c, d);
  };
  rect("#070c14", 0, 2, width, height - 3);
  rect("#070c14", 2, 0, width - 4, height);
  rect("#364852", 1, 2, width - 2, height - 5);
  rect("#51626a", 3, 1, width - 6, 1);
  rect("#131f29", 2, 3, width - 4, height - 7);
  rect("#23333f", 3, height - 4, width - 6, 1);
  for (let i of [3, width - 5]) {
    rect("#647882", i, 4, 1, 1);
    rect("#070e18", i, height - 6, 1, 1);
  }
}
const restart = $("reset"),
  statusBox = $("status");
let armed = false,
  deadline;
function resetFace() {
  let q = restart.querySelector("canvas").getContext("2d");
  q.clearRect(0, 0, 66, 21);
  plate(q, 0, 0, 66, 21);
  const k = armed ? "#ff7543" : "#c08d63";
  for (let i = 0; i < 3; i++) {
    q.fillStyle = k;
    q.fillRect(52 + 3 * i, 7, 2, 6);
  }
  letters(
    q,
    armed ? "RESTART?" : "RESTART",
    18,
    8,
    armed ? "#ffcb8b" : "#b2c3c9",
  );
  q.fillStyle = k;
  [
    "0011100",
    "0100010",
    "1000001",
    "1001001",
    "1111001",
    "0000010",
    "0011100",
  ].forEach((r, j) =>
    [...r].forEach((a, i) => {
      if (+a) q.fillRect(7 + i, j + 7, 1, 1);
    }),
  );
  restart.setAttribute("aria-label", armed ? "Confirm restart" : "Restart");
}
restart.onclick = () => {
  if (!S) return;
  clearTimeout(deadline);
  if (!armed) {
    armed = true;
    deadline = setTimeout(() => {
      armed = false;
      resetFace();
    }, 3500);
  } else {
    armed = false;
    pointer = null;
    start();
    save();
    fit();
    t = 0;
    last = performance.now();
  }
  resetFace();
};
function readout() {
  let q = statusBox.getContext("2d");
  q.clearRect(0, 0, 124, 23);
  let text =
    S.until > S.age
      ? S.message
      : "AI 0" +
        level() +
        " / " +
        liveBots().length +
        (liveBots().length === 1 ? " UNIT" : " UNITS");
  letters(q, text, 3, 0, "#83a5b1");
  plate(q, 0, 7, 116, 16);
  for (let i = 0; i < 3; i++) {
    const x = 8 + i * 36;
    q.fillStyle = iron[i];
    if (i === 0) {
      q.fillRect(x, 12, 8, 2);
      q.fillRect(x + 2, 14, 4, 2);
      q.fillRect(x, 16, 8, 2);
    }
    if (i === 1) {
      q.fillRect(x + 1, 12, 6, 6);
      q.fillRect(x + 2, 11, 4, 1);
      q.clearRect(x + 3, 13, 2, 2);
    }
    if (i === 2) {
      q.fillRect(x + 2, 11, 3, 4);
      q.fillRect(x + 1, 15, 5, 1);
      q.fillRect(x, 16, 7, 2);
    }
    letters(q, String(S.stock[i]).padStart(2, "0"), x + 12, 12, "#c4d6d7");
  }
  statusBox.setAttribute(
    "aria-label",
    text + " · " + mats.map((m, i) => m + " " + S.stock[i]).join(", "),
  );
}
resetFace();
function loop(ms) {
  if (ms - frame < 32) {
    requestAnimationFrame(loop);
    return;
  }
  frame = ms;
  const dt = Math.min(0.15, (ms - last) / 1000);
  last = ms;
  const size = S.land.length,
    wasEnded = S.ended;
  // Small steps keep high-speed catches independent of display refresh rate.
  for (let left = dt; left > 0; left -= 0.025) update(Math.min(0.025, left));
  t = S.age;
  if (size !== S.land.length) fit();
  if (
    (!wasEnded && S.ended) ||
    (!S.ended && Math.floor(t) !== Math.floor(t - dt))
  )
    save();
  draw();
  readout();
  inspect();
  requestAnimationFrame(loop);
}
onresize = () => {
  if (S) fit();
};
onpagehide = () => {
  if (S) save();
};
atlas.onload = () => {
  decoder();
  try {
    S = JSON.parse(localStorage.getItem(key));
  } catch {}
  if (!S) start();
  else {
    migrateWear();
    if (!S.art) beginDesigns(S.seed);
  }
  fit();
  save();
  last = performance.now();
  requestAnimationFrame(loop);
};
atlas.src = weights;

const info = $("info"),
  ending = $("end");
const descriptions = [
  "Sorts incoming debris",
  "Vents industrial exhaust",
  "Shoreline cargo crane",
  "Extends retrieval range",
  "Turns plastic into metal",
  "Improves intercepts; builds units",
  "Improves crew speed",
  "Speeds construction",
  "Breaks compacted junk",
  "Dissolves fused junk",
];

let pointer = null;
function identify(e) {
  if (e.target === statusBox) {
    let r = statusBox.getBoundingClientRect(),
      index = Math.floor((((e.x - r.left) / r.width) * 124 - 4) / 36);
    if (index >= 0 && index < 3 && e.y > r.top + r.height * 0.32)
      return [
        mats[index] + " / " + S.stock[index],
        "Processed stock",
        "Next build / " + plans[S.next][1][index] + " needed",
      ];
    return [
      "Colony / AI 0" + level(),
      liveBots().length + " active / " + S.placed + " built",
      "Next / " + plans[S.next][0],
    ];
  }
  let x = (e.x * w) / innerWidth - X,
    y = (e.y * h) / innerHeight - Y;
  for (let [i, b] of S.bots.entries()) {
    let [u, v] = grid(b.x, b.y);
    if (Math.abs(x - u - i * 5) < 8 && Math.abs(y - v + 7) < 9) {
      let state =
        b.phase === "sort"
          ? "Processing junk"
          : b.phase === "return"
            ? "Transporting"
            : {
                dump: "Dumping rejected load",
                clear: "Clearing a heap",
                haul: b.phase === "work" ? "Winching" : "Intercepting",
                build: "Constructing",
                fabricate: "Building new unit",
                repair: "Repairing equipment",
                refine: "Recycling",
                retreat: "Returning",
              }[b.job?.kind] || "Scanning currents";
      return [
        "Unit " +
          String(b.unitId ?? i + 1).padStart(2, "0") +
          " / " +
          b.look.name,
        !alive(b) ? "Disabled" : S.ended ? "Stranded" : state,
        "Condition / " + percent(b.health),
      ];
    }
  }
  for (let d of S.debris) {
    const [u, v] = floatPos(d, false);
    if (Math.hypot(x - u, y - v + 4) < 11)
      return [
        "Drifting junk",
        d.hooked ? "Hooked" : d.claimed ? "Intercept planned" : "Unclaimed",
        "Contents unknown",
      ];
  }
  if (wrecks.some(([u, v]) => Math.abs(x - u) < 20 && Math.abs(y - v) < 7))
    return ["Sunken wreckage", "Below the waterline", "Out of reach"];
  let sorted = S.land.slice().sort((a, b) => b.x + b.y - a.x - a.y);
  for (let c of sorted) {
    let [u, v] = grid(c.x, c.y),
      dx = Math.round(x - u),
      dy = Math.round(y - v);
    if (Math.abs(dx) > 31 || dy > 7) continue;
    if (c.pile && Math.abs(dx) <= 13 && dy >= -18)
      return [
        c.pile.need === 8 ? "Compacted heap" : "Fused heap",
        "Path blocked",
        "Needs / " + plans[c.pile.need][0],
      ];
    if (c.site && Math.abs(dx) <= 8 && dy >= -9)
      return [
        "Work site",
        plans[c.t][0] + " / " + c.look.name,
        "Under construction",
      ];
    if (c.t < 0 || c.site || dy < -66) continue;
    if (!artwork(c).pix[((dy + 67) * 64 + dx + 32) * 4 + 3]) continue;
    return [
      plans[c.t][0] + " / " + c.look.name,
      descriptions[c.t],
      (operational(c) && route(depot, c) ? "Online" : "Offline") +
        " / " +
        percent(c.health),
    ];
  }
  const c = sorted.find((c) => {
    let [u, v] = grid(c.x, c.y);
    return Math.abs(x - u) + Math.abs(y - v) * 2 <= 16;
  });
  if (c)
    return [
      "Deck / " + c.x + " / " + c.y,
      route(depot, c) ? "Path open" : "Path blocked",
      "Integrity / " + percent(c.integrity),
    ];
}
function inspect() {
  ending.hidden = !S.ended;
  if (S.ended) {
    let q = ending.getContext("2d");
    plate(q, 0, 0, 148, 38);
    const extinct = S.endReason === "extinct";
    letters(
      q,
      extinct ? "COLONY EXTINCT" : "COLONY STRANDED",
      10,
      7,
      "#ff995d",
    );
    letters(
      q,
      extinct ? "ALL UNITS DISABLED" : "NO ROUTE TO THE WATER",
      10,
      16,
      "#d8e6ee",
    );
    letters(
      q,
      S.placed + " BUILT / " + S.picked + " PROCESSED",
      10,
      25,
      "#91b9bc",
    );
    ending.setAttribute(
      "aria-label",
      extinct
        ? "Colony extinct. All units disabled."
        : "Colony stranded. No route to the water.",
    );
  }
  const lines = pointer && identify(pointer);
  info.hidden = !lines;
  if (!lines) return;
  const q = info.getContext("2d");
  plate(q, 0, 0, 136, 35);
  lines.forEach((s, i) =>
    letters(
      q,
      s.toUpperCase(),
      9,
      6 + i * 9,
      ["#ffc481", "#d8e6ee", "#84bec1"][i],
    ),
  );
  info.setAttribute("aria-label", lines.join(" · "));
  info.style.left =
    Math.max(4, Math.min(pointer.x + 14, innerWidth - info.offsetWidth - 4)) +
    "px";
  info.style.top =
    (pointer.y < info.offsetHeight + 25
      ? pointer.y + 23
      : pointer.y - info.offsetHeight - 18) + "px";
}
for (const el of [screenMap, statusBox]) {
  el.onpointermove = (e) => {
    if (e.pointerType === "mouse") pointer = e;
  };
  el.onpointerleave = (e) => {
    if (e.pointerType === "mouse") pointer = null;
  };
  el.onpointerdown = (e) => {
    pointer = e;
  };
}
window.addEventListener("blur", () => (pointer = null));
