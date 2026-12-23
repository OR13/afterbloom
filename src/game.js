"use strict";
const $ = (id) => document.getElementById(id),
  screenMap = $("ocean"),
  p = screenMap.getContext("2d");
const cargoPaint = [
  "#ebae68",
  "#73e1f6",
  "#a9ae52",
  "#b1c6bd",
  "#9b9493",
  "#a7bb78",
];
let w,
  h,
  X,
  Y,
  ocean,
  waterSeed = null,
  waterChunks = new Map(),
  wrecks = [],
  zoom = 1,
  cameraX = 0,
  cameraY = 0,
  cameraFrame = 0,
  manualScale = null,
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
// Cached world-space water blocks prevent expensive pixel generation during pan/zoom.
const waterSize = 128;
function waterTile(tx, ty) {
  const id = tx + "," + ty;
  if (waterChunks.has(id)) {
    const value = waterChunks.get(id);
    waterChunks.delete(id);
    waterChunks.set(id, value);
    return value;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = waterSize;
  const q = canvas.getContext("2d"),
    im = q.createImageData(waterSize, waterSize);
  for (let y = 0; y < waterSize; y++)
    for (let x = 0; x < waterSize; x++) {
      const u = x + tx * waterSize,
        v = y + ty * waterSize,
        i = (y * waterSize + x) * 4;
      const wave =
        Math.sin(
          v * 0.56 +
            Math.sin(u * 0.085) * 1.3 +
            Math.sin((u + v) * 0.034) * 1.5,
        ) + Math.cos(v * 0.16 + Math.sin(u * 0.04) * 3);
      const depth =
        0.35 +
        0.32 * Math.sin(u * 0.004 + v * 0.008) +
        0.16 * Math.sin((u - v) * 0.021);
      const haze = Math.max(0, 1 - Math.hypot(u / 260, v / 200));
      const light =
        0.24 +
        depth * 0.35 +
        wave * 0.047 +
        rand(v * 300 + Math.floor(u / 4)) * 0.1 +
        haze * 0.13;
      im.data[i] = 5 + light * 15;
      im.data[i + 1] = 9 + light * 30;
      im.data[i + 2] = 15 + light * 38;
      im.data[i + 3] = 255;
    }
  q.putImageData(im, 0, 0);
  waterChunks.set(id, canvas);
  if (waterChunks.size > 144)
    waterChunks.delete(waterChunks.keys().next().value);
  return canvas;
}
function fit() {
  const limit = radius() + 80;
  cameraX = Math.max(-limit, Math.min(limit, cameraX));
  cameraY = Math.max(-limit * 0.8, Math.min(limit * 0.8, cameraY));
  let scale = Math.max(
    0.72,
    manualScale ??
      Math.min(
        innerWidth / (radius() * 2 + 36),
        innerHeight / (radius() * 1.4 + 95),
        3.45,
      ) * zoom,
    Math.sqrt((innerWidth * innerHeight) / 1700000),
  );
  w = Math.round(innerWidth / scale);
  h = Math.round(innerHeight / scale);
  if (screenMap.width !== w) screenMap.width = w;
  if (screenMap.height !== h) screenMap.height = h;
  X = Math.floor(w / 2 - cameraX);
  Y = Math.floor(h * 0.5 + 9 - cameraY);
  if (waterSeed !== S.art.seed) {
    waterSeed = S.art.seed;
    waterChunks.clear();
  }
  ocean ??= document.createElement("canvas");
  if (ocean.width !== w) ocean.width = w;
  if (ocean.height !== h) ocean.height = h;
  const q = ocean.getContext("2d");
  q.imageSmoothingEnabled = false;
  for (
    let ty = Math.floor(-Y / waterSize);
    ty < Math.ceil((h - Y) / waterSize);
    ty++
  )
    for (
      let tx = Math.floor(-X / waterSize);
      tx < Math.ceil((w - X) / waterSize);
      tx++
    )
      q.drawImage(waterTile(tx, ty), X + tx * waterSize, Y + ty * waterSize);
  // World-anchored scratch streaks: same water coordinates before and after pan/zoom.
  for (let v = Math.floor(-Y / 5) * 5; v < h - Y; v += 5)
    for (let u = Math.floor(-X / 10) * 10; u < w - X; u += 10) {
      const i = u * 113 + v * 79 + S.art.seed;
      if (rand(i) < 0.28) continue;
      const x = X + u + rand(i + 1) * 8,
        y = Y + v + rand(i + 2) * 4,
        n = rand(i + 3) * 9;
      q.fillStyle = rand(i + 4) < 0.55 ? "#00061236" : "#62757812";
      q.fillRect(x | 0, y | 0, 1 + (n | 0), 1);
      q.fillRect((x + n) | 0, (y - 1) | 0, 1 + ((n * 0.6) | 0), 1);
    }
  // Slicks and windblown litter settle in different places in each sector.
  const pick = stream(S.art.seed ^ 719);
  for (let j = 0; j < 82; j++) {
    const x = X + pick(1400) - 700,
      y = Y + pick(1000) - 500;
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
    const pick = stream(S.art.seed ^ Math.imul(j + 1, 0x6c8e9cf5));
    let x = X + pick(1200) - 600,
      y = Y + pick(980) - 490;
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
          j % 5 === 0 ? "#10181c" : u < a ? "#333938" : "#262b2e",
        );
        box(i, z + 1, 1, 1, "#565953");
        box(i, z + 5, 1, 1, "#11191e");
        box(i, z + 8, 1, 1, "#10161a");
        if (j % 5 === 0) box(i, z + 2, 1, 6, "#4e514a");
        if (j === 3 || j === 12) box(i, z + 7, 2, 1, "#8b7659");
      }
    }
    if (front) {
      const shade = condition(c.integrity) > 0.5 ? "#434a48" : "#4c4035";
      // Recessed bay and diagonal stiffeners below the upper structural flange.
      line(a, b + 4, u, v + 4, "#10191e");
      line(a, b + 5, u, v + 5, shade);
      line(a, b + 9, u, v + 9, "#343d3b");
      for (let j = 2; j < 15; j += 6) {
        const f = j / 16,
          g = (j + 3) / 16;
        line(
          a + (u - a) * f,
          b + (v - b) * f + 5,
          a + (u - a) * g,
          b + (v - b) * g + 8,
          shade,
        );
      }
      let k = (c.x + c.y) % 2 === 0 ? "#d47034" : "#878260";
      box((a + u) / 2 - 2, (v + b) / 2 + 3, 5, 2, "#080f19");
      if (
        condition(c.integrity) > 0.22 &&
        (c.x * 3 + c.y * 5 + (u < a ? 1 : 0)) % 3 === 0
      )
        lamp((a + u) / 2, (v + b) / 2 + 3, k, 4);
    }
  });
}
// Rasterize in tile-local isometric coordinates, not screen-space strokes.
// A road arm reaches exactly to the neighboring tile's shared edge.
const surfacePrints = new Map();
function roadLinks(c) {
  return dirs.reduce((mask, [a, b], i) => {
    const other = deck(c.x + a, c.y + b);
    return (
      mask |
      (other &&
      !other.site &&
      condition(other.integrity) > 0 &&
      (other.road || other.t >= 0)
        ? 1 << i
        : 0)
    );
  }, 0);
}
function roadShape(a, b, mask, half) {
  // Each arm and the intersection have the same width in world space.
  if (Math.abs(a) <= half && Math.abs(b) <= half) return true;
  return !!(
    (mask & 1 && a >= 0 && Math.abs(b) <= half) ||
    (mask & 2 && b >= 0 && Math.abs(a) <= half) ||
    (mask & 4 && a <= 0 && Math.abs(b) <= half) ||
    (mask & 8 && b <= 0 && Math.abs(a) <= half)
  );
}
function surfacePrint(c) {
  const road = !!c.road && !c.site;
  // Factory loading pads continue the neighboring service deck beneath the machine.
  const landing = !road && c.t >= 0 && !c.site && condition(c.integrity) > 0;
  const mask = road
    ? roadLinks(c)
    : landing
      ? dirs.reduce((bits, [a, b], i) => {
          const next = deck(c.x + a, c.y + b);
          return (
            bits |
            (next?.road && !next.site && condition(next.integrity) > 0
              ? 1 << i
              : 0)
          );
        }, 0)
      : 0;
  const paved = road || (landing && mask !== 0);
  const seed =
    (Math.imul(c.x + 79, 91771) ^ Math.imul(c.y + 193, 8179) ^ S.art.seed) >>>
    0;
  const variant = seed % 12;
  const tone = c.look?.tone ?? 0;
  const key = [tone, variant, road, paved, mask, c.t === -1].join("/");
  if (surfacePrints.has(key)) return surfacePrints.get(key);
  const sheet = document.createElement("canvas");
  sheet.width = 33;
  sheet.height = 17;
  const q = sheet.getContext("2d");
  const field = ["#57564e", "#4f5553", "#53554f"][tone];
  for (let y = -8; y <= 8; y++)
    for (let x = -16; x <= 16; x++) {
      if (Math.abs(x) + 2 * Math.abs(y) > 16) continue;
      const a = x / 32 + y / 16;
      const b = -x / 32 + y / 16;
      const u = Math.abs(a),
        v = Math.abs(b);
      let k = field;
      // Recessed perpendicular joints, a bevel catching light, and bolt heads.
      if (u >= 0.46 || v >= 0.46) k = "#242c30";
      else if (a < -0.39 || b < -0.39) k = "#5c6058";
      else if ((variant % 2 === 0 ? u : v) < 0.035) k = "#394141";
      else if (Math.abs(u - 0.35) < 0.032 && Math.abs(v - 0.35) < 0.05)
        k = "#807b6d";
      else if (rand(variant * 223 + x * 39 + y * 71) < 0.14)
        k = (x + y + variant) % 3 ? "#51514b" : "#6d5d4e";
      // The route is a flush, machined traction deck set between dark drainage slots.
      if (paved && roadShape(a, b, mask, 0.36)) {
        if (!roadShape(a, b, mask, 0.29)) k = "#182329";
        else if (!roadShape(a, b, mask, 0.23)) {
          k = a < 0 && b < 0 ? "#7b7e70" : "#596360";
          // Short raised kerb plates rather than continuous painted stripes.
          if ((Math.floor((a + 0.5) * 8) + Math.floor((b + 0.5) * 8)) % 5 === 0)
            k = "#505956";
        } else {
          k = "#303e46";
          if (rand(variant * 47 + x * 11 + y * 81) < 0.17) k = "#354148";
          // Longitudinal traction grooves on straight segments; uninterrupted junctions.
          if ((u > 0.26 && v < 0.06) || (v > 0.26 && u < 0.06)) k = "#29363d";
          if (u > 0.42 || v > 0.42) k = "#303e46";
        }
      } else if (!paved && c.t === -1 && u < 0.34 && v < 0.34) {
        // Alternate removable service hatches, chequer plates and slotted grating.
        if (variant % 3 === 0 && a > -0.18 && a < 0.18) {
          k = Math.floor((b + 0.5) * 15) % 3 === 0 ? "#72776f" : "#263033";
        } else if (variant % 3 === 1 && u < 0.22 && v < 0.22) {
          k = u > 0.14 || v > 0.14 ? "#252c2d" : "#62635a";
        } else if (a > -0.2 && a < 0.16 && b > -0.26 && b < 0.27) {
          k = Math.floor((a + 0.5) * 14) % 3 === 0 ? "#686a61" : "#454a45";
        }
      }
      q.fillStyle = k;
      q.fillRect(x + 16, y + 8, 1, 1);
    }
  surfacePrints.set(key, sheet);
  if (surfacePrints.size > 384)
    surfacePrints.delete(surfacePrints.keys().next().value);
  return sheet;
}
function ground(c) {
  let [x, y] = grid(c.x, c.y),
    n = c.x * 97 + 21 * c.y + S.art.seed;
  p.drawImage(surfacePrint(c), x - 16, y - 8);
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
    line(a, b - 1, u, v - 1, "#585c56");
    for (let j = 4; j < 16; j += 8) {
      const tx = a + ((u - a) * j) / 16;
      const ty = b + ((v - b) * j) / 16;
      box(tx - 1, ty - 2, 3, 2, "#20282a");
      box(tx - 1, ty - 3, 2, 1, "#777363");
    }
  });
}
function structure(c) {
  let [x, y] = grid(c.x, c.y);
  if (c.site && c.t < 0) {
    // Scaffold mesh and beams on the visibly unfinished extension.
    diamond(x, y, "#1a262d");
    line(x - 14, y, x, y - 7, "#78684d");
    line(x, y - 7, x + 14, y, "#78684d");
    line(x + 14, y, x, y + 7, "#584839");
    line(x, y + 7, x - 14, y, "#584839");
    for (let j = -6; j <= 6; j += 4)
      line(x + j - 6, y - 4, x + j + 6, y + 4, "#78684a");
    return;
  }
  if (c.site) {
    box(x - 5, y - 5, 11, 6, "#101c28");
    for (let j = -4; j <= 4; j += 4) box(x + j, y - 6, 2, 6, "#de883e");
    return;
  }
  if (c.pile) return dump(c, x, y);
  if (c.t < 0) return;
  const art = artwork(c);
  const health = Math.min(condition(c.health), condition(c.integrity));
  for (let j = 0; j < 5; j++)
    box(x + 1 + j, y + 1 + j / 3, 8 - j, 1, "#0e171d");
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
  if (health > 0 && [1, 4, 11].includes(c.t)) {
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
  const variant = Math.abs(shape) % 4;
  if (variant === 0) {
    // Buckled corrugated cargo panel over a broken conduit.
    line(x - 7, y - 3, x + 1, y - 8, "#6e7371");
    line(x + 1, y - 8, x + 7, y - 5, "#999d90");
    for (let j = 0; j < 5; j++) {
      box(
        x - 5 + j * 2,
        y - 5 + Math.floor(j / 3),
        2,
        4,
        color[(j + shape) % 8],
      );
      box(x - 5 + j * 2, y - 6 + Math.floor(j / 3), 1, 1, "#b7a78d");
    }
  } else if (variant === 1) {
    // A damaged pressure drum with ribbed endcaps.
    box(x - 5, y - 6, 10, 6, "#333f44");
    box(x - 4, y - 7, 8, 5, "#786d60");
    box(x - 4, y - 7, 8, 1, "#aa9d84");
    for (let j of [-4, 3]) box(x + j, y - 7, 1, 6, "#282e30");
    box(x + 3, y - 5, 2, 2, "#aa8b70");
  } else if (variant === 2) {
    // Twisted truss with open negative space.
    line(x - 7, y - 4, x + 6, y - 7, "#a29a88");
    line(x - 5, y - 1, x + 7, y - 4, "#605d55");
    for (let j = -5; j < 6; j += 4) {
      line(x + j, y - 4, x + j + 2, y - 2, "#79766a");
      line(x + j, y - 2, x + j + 2, y - 5, "#404747");
    }
  } else {
    // Fractured control enclosure with exposed inset components.
    box(x - 5, y - 7, 10, 7, "#555f61");
    box(x - 4, y - 6, 8, 5, "#202a30");
    box(x - 3, y - 5, 3, 2, "#6b8b88");
    box(x + 1, y - 5, 2, 3, "#806247");
    box(x - 4, y - 7, 8, 1, "#aea294");
    box(x + 4, y - 4, 2, 4, "#3b464c");
  }
  // Small shards integrate the principal shape into the heap.
  for (let i = 0; i < 4; i++) {
    let seed = shape + i * 91,
      dx = Math.round(rand(seed) * 12 - 6),
      dy = -Math.round(rand(seed * 3) * 2);
    box(
      x + dx - 1,
      y + dy - 1,
      2 + (i % 3),
      2,
      color[Math.floor(rand(seed + 3) * color.length)],
    );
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
  // The actual material hints at the recovery process; no floating warning icon.
  if (c.pile.need === 9) {
    box(x - 5, y - 7, 4, 3, "#657949");
    box(x - 4, y - 8, 2, 1, "#a9ad62");
    box(x + 2, y - 2, 5, 1, "#7e9256");
  } else if (c.pile.need === 10) {
    line(x - 7, y - 5, x - 3, y - 9, "#8bb5b2");
    line(x - 3, y - 9, x + 1, y - 5, "#bdd0c4");
  } else if (c.pile.need === 8) {
    line(x - 6, y - 6, x + 5, y - 4, "#ada383");
    line(x - 5, y - 4, x + 4, y - 2, "#171a20");
  }
}
function drawScrap(d) {
  let [x, y] = floatPos(d);
  if (!d.hooked)
    for (let j = 0; j < 4; j++)
      box(x - 9 - j * 4, y + Math.sin(t * 2 + j) * 2, 3, 1, "#5196ab5c");
  ring(x, y + 1, 9, "#3b5966");
  junk(x, y, d.shape);
  box(x - 4, y + 3, 9, 1, "#518194");
  box(x + 2, y + 5, 3, 1, "#477282");
  if (d.claimed && !d.hooked) ring(x, y, 11, "#678c9b");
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
    for (let j = -3; j <= 3; j += 2)
      box(x + j, y - 1, 1, 1, health > 0.5 ? "#9b8c73" : "#55524a");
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
  // Thin ribbed utility panel and bolts are part of the chassis, not a HUD.
  box(x - 2, y - 6, 4, 1, metal[3]);
  box(x - 2, y - 4, 1, 2, dark);
  box(x + 1, y - 4, 1, 2, metal[1]);
  box(x + 3, y - 3, 1, 1, metal[2]);
  for (let i of [-1, 1]) {
    const arm = x + 5 * i - 1,
      yy = y - 6 + i * step;
    box(arm, yy, 2, 4, metal[3]);
    box(arm, yy + 1, 1, 1, dark);
    box(arm + (i > 0 ? 1 : 0), yy + 3, 1, 2, metal[2]);
  }
  const r = [5, 4, 6, 4, 5, 3][hull],
    z = [6, 8, 5, 6, 7, 8][hull];
  box(x - r, y - 6 - z, 2 * r + 1, z + 1, dark);
  box(x - r + 1, y - 6 - z, 2 * r - 1, z, light);
  box(x - r + 2, y - 6 - z, Math.max(2, r - 1), 1, metal[3]);
  box(x + r - 2, y - 6 - z + 1, 1, Math.max(1, z - 3), metal[3]);
  box(x - r + 1, y - 6 - z + 1, 1, 1, metal[1]);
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
  if (b.carry >= 0) box(x + 4, y - 9, 5, 6, cargoPaint[b.carry] ?? "#b3a68f");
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
  letters(
    q,
    armed ? "CONFIRM" : "RESTART",
    21,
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
    cameraX = cameraY = 0;
    manualScale = null;
    zoom = 1;
    start();
    save();
    fit();
    t = 0;
    last = performance.now();
  }
  resetFace();
  drawZoomButtons();
};
function readout() {
  const q = statusBox.getContext("2d");
  q.clearRect(0, 0, 124, 23);
  const active = liveBots().length;
  const roads = S.land.filter((c) => c.road && !c.site).length;
  const text = "SECTOR / " + active + (active === 1 ? " UNIT" : " UNITS");
  letters(q, text, 3, 3, "#b2c8ce");
  letters(q, S.land.length + " PLATES / " + roads + " ROADS", 3, 12, "#8da4ae");
  statusBox.setAttribute(
    "aria-label",
    text + " · " + S.land.length + " deck plates · " + roads + " roads",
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
  drawZoomButtons();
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
  "Separates salvaged glass",
  "Smelts metal into alloy",
  "Fabricates electronic circuits",
  "Tracks tidal currents",
];

function materialInputs(cost) {
  return (cost ?? [])
    .map((qty, i) => (qty ? qty + " " + (mats[i] ?? "material") : ""))
    .filter(Boolean)
    .join(" / ");
}
function buildRecipe(type) {
  const input = materialInputs(plans[type]?.[1]);
  return input ? ["Build / " + input] : [];
}
let pointer = null;
function identify(e) {
  if (e.target === statusBox) {
    return [
      "Colony / AI " + level(),
      liveBots().length + " active / " + S.placed + " built",
      S.land.filter((c) => c.road && !c.site).length + " road plates",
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
                extend: "Building a deck plate",
                pave: "Paving a road",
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
        c.pile.kind ||
          ({
            8: "Compacted heap",
            9: "Fused heap",
            10: "Glazed heap",
            11: "Metallic slag",
            12: "Circuit debris",
          }[c.pile.need] ??
            "Unprocessed heap"),
        "Path blocked",
        "Needs / " + (plans[c.pile.need]?.[0] ?? "Processor"),
        ...(c.pile.stages?.length > 1
          ? [c.pile.stages.length + " stages remaining"]
          : []),
      ];
    if (c.site && Math.abs(dx) <= 8 && dy >= -9)
      return [
        "Work site",
        c.t < 0 ? "Deck extension" : plans[c.t]?.[0] + " / " + c.look?.name,
        "Under construction",
        ...(c.t >= 0 ? buildRecipe(c.t) : ["Build / 1 reclaimed plate"]),
      ];
    if (c.t < 0 || c.site || dy < -66) continue;
    if (!artwork(c).pix[((dy + 67) * 64 + dx + 32) * 4 + 3]) continue;
    return [
      (plans[c.t]?.[0] ?? "Machine") + " / " + (c.look?.name ?? "Industrial"),
      descriptions[c.t] ?? "Processes salvage",
      (operational(c) && route(depot, c) ? "Online" : "Offline") +
        " / " +
        percent(c.health),
      ...buildRecipe(c.t),
      ...(typeof recipes !== "undefined" &&
      recipes.find((r) => r.machine === c.t)
        ? [
            "Refines / " +
              materialInputs(recipes.find((r) => r.machine === c.t).cost),
            "Makes / " + mats[recipes.find((r) => r.machine === c.t).m],
          ]
        : []),
    ];
  }
  const c = sorted.find((c) => {
    let [u, v] = grid(c.x, c.y);
    return Math.abs(x - u) + Math.abs(y - v) * 2 <= 16;
  });
  if (c)
    return [
      (c.road ? "Road" : "Deck") + " / " + c.x + " / " + c.y,
      route(depot, c)
        ? c.road
          ? "Fast transit"
          : "Path open"
        : "Path blocked",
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
  // Recipe and processing descriptions wrap in the same unobtrusive pixel panel.
  const wrapped = lines.flatMap((value) => {
    let current = "",
      parts = [];
    for (const token of String(value ?? "").split(/\s+/)) {
      if (current && current.length + token.length + 1 > 29) {
        parts.push(current);
        current = token;
      } else current += (current ? " " : "") + token;
    }
    if (current) parts.push(current);
    return parts;
  });
  const height = 8 + 9 * Math.max(3, wrapped.length);
  if (info.height !== height) info.height = height;
  const q = info.getContext("2d");
  q.clearRect(0, 0, 136, height);
  plate(q, 0, 0, 136, height);
  wrapped.forEach((s, i) =>
    letters(
      q,
      s.slice(0, 29).toUpperCase(),
      9,
      6 + i * 9,
      i === 0 ? "#ffc481" : i === 1 ? "#d8e6ee" : "#a4c4c7",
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
const zoomIn = $("zoom-in"),
  zoomOut = $("zoom-out");
const minZoom = 0.65,
  maxZoom = 3.2;
function drawZoomButtons() {
  for (const [el, plus] of [
    [zoomOut, false],
    [zoomIn, true],
  ]) {
    const q = el.querySelector("canvas").getContext("2d");
    q.clearRect(0, 0, 22, 22);
    plate(q, 0, 0, 22, 22);
    q.fillStyle = "#b7c9cd";
    q.fillRect(6, 10, 10, 2);
    if (plus) q.fillRect(10, 6, 2, 10);
  }
  zoomOut.disabled = zoom <= minZoom + 0.001;
  zoomIn.disabled = zoom >= maxZoom - 0.001;
}
function queueCamera() {
  if (cameraFrame) return;
  cameraFrame = requestAnimationFrame(() => {
    cameraFrame = 0;
    if (S?.art) {
      fit();
      draw();
    }
    drawZoomButtons();
  });
}
function setZoom(z, px = innerWidth / 2, py = innerHeight / 2) {
  if (!S?.art || !w) return;
  const next = Math.max(minZoom, Math.min(maxZoom, z));
  if (Math.abs(next - zoom) < 0.001) return;
  // Keep the inspected point in place, and retain the user-selected camera scale during expansion.
  const previousScale = manualScale ?? innerWidth / w;
  const nextScale = Math.max(
    0.72,
    Math.sqrt((innerWidth * innerHeight) / 1700000),
    (previousScale * next) / zoom,
  );
  cameraX += (px - innerWidth / 2) * (1 / previousScale - 1 / nextScale);
  cameraY += (py - innerHeight / 2) * (1 / previousScale - 1 / nextScale);
  manualScale = nextScale;
  zoom = next;
  pointer = null;
  queueCamera();
}
zoomIn.onclick = () => setZoom(zoom * 1.27);
zoomOut.onclick = () => setZoom(zoom / 1.27);
drawZoomButtons();
screenMap.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    setZoom(
      zoom * Math.exp(-Math.max(-130, Math.min(130, e.deltaY)) * 0.003),
      e.clientX,
      e.clientY,
    );
  },
  { passive: false },
);
window.addEventListener("keydown", (e) => {
  if (e.target?.tagName === "BUTTON" || e.ctrlKey || e.metaKey || e.altKey)
    return;
  if (e.key === "+" || e.key === "=") {
    e.preventDefault();
    setZoom(zoom * 1.27);
  }
  if (e.key === "-" || e.key === "_") {
    e.preventDefault();
    setZoom(zoom / 1.27);
  }
  if (e.key === "0") {
    cameraX = cameraY = 0;
    manualScale = null;
    zoom = 1;
    queueCamera();
  }
});
const touches = new Map();
let moved = false,
  priorSpan = 0,
  priorMid = null;
function gestureMetrics() {
  const a = [...touches.values()];
  if (a.length < 2) return null;
  return {
    span: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y),
    x: (a[0].x + a[1].x) / 2,
    y: (a[0].y + a[1].y) / 2,
  };
}
screenMap.onpointerdown = (e) => {
  if (e.button !== 0) return;
  if (!touches.size) moved = false;
  touches.set(e.pointerId, {
    x: e.clientX,
    y: e.clientY,
    sx: e.clientX,
    sy: e.clientY,
  });
  screenMap.setPointerCapture(e.pointerId);
  if (touches.size > 1) {
    moved = true;
    pointer = null;
    const m = gestureMetrics();
    priorSpan = m.span;
    priorMid = m;
  } else pointer = e;
};
screenMap.onpointermove = (e) => {
  const prev = touches.get(e.pointerId);
  if (!prev) {
    if (e.pointerType === "mouse") pointer = e;
    return;
  }
  touches.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });
  if (touches.size > 1) {
    const m = gestureMetrics();
    if (priorSpan > 4 && m.span > 4)
      setZoom((zoom * m.span) / priorSpan, m.x, m.y);
    if (priorMid && w) {
      cameraX -= ((m.x - priorMid.x) * w) / innerWidth;
      cameraY -= ((m.y - priorMid.y) * h) / innerHeight;
      queueCamera();
    }
    priorSpan = m.span;
    priorMid = m;
    moved = true;
    pointer = null;
  } else {
    if (Math.hypot(e.clientX - prev.sx, e.clientY - prev.sy) > 5) moved = true;
    if (moved && w) {
      screenMap.classList.add("dragging");
      manualScale ??= innerWidth / w;
      cameraX -= ((e.clientX - prev.x) * w) / innerWidth;
      cameraY -= ((e.clientY - prev.y) * h) / innerHeight;
      pointer = null;
      queueCamera();
    } else if (e.pointerType === "mouse") pointer = e;
  }
};
function endGesture(e, cancelled = false) {
  if (!touches.has(e.pointerId)) return;
  touches.delete(e.pointerId);
  if (!touches.size) {
    if (!cancelled && !moved) pointer = e;
    screenMap.classList.remove("dragging");
    priorSpan = 0;
    priorMid = null;
  } else {
    const m = gestureMetrics();
    priorSpan = m?.span ?? 0;
    priorMid = m;
    moved = true;
    pointer = null;
  }
}
screenMap.onpointerup = (e) => endGesture(e);
screenMap.onpointercancel = (e) => endGesture(e, true);
screenMap.onlostpointercapture = (e) => endGesture(e, true);
screenMap.onpointerleave = (e) => {
  if (e.pointerType === "mouse" && !touches.size) pointer = null;
};
statusBox.onpointermove = (e) => {
  if (e.pointerType === "mouse") pointer = e;
};
statusBox.onpointerdown = (e) => {
  pointer = e;
};
statusBox.onpointerleave = (e) => {
  if (e.pointerType === "mouse") pointer = null;
};
window.addEventListener("blur", () => {
  pointer = null;
  touches.clear();
  priorSpan = 0;
  priorMid = null;
  screenMap.classList.remove("dragging");
});
