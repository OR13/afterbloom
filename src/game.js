"use strict";
const $ = (id) => document.getElementById(id),
  screenMap = $("ocean");
let p = screenMap.getContext("2d");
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
  renderDensity = 1,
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
  // Small mechanical details use the actual bounded backing-pixel grid.
  const d = a < 1.2 || b < 0.9 ? renderDensity : 1;
  p.fillRect(Math.round(x * d) / d, Math.round(y * d) / d, a, b);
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
      im.data[i] = 4 + light * 12;
      im.data[i + 1] = 9 + light * 24;
      im.data[i + 2] = 10 + light * 23;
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
  const coords = S.land.map((c) => grid(c.x, c.y));
  const left = Math.min(...coords.map(([x]) => x)) - 16,
    right = Math.max(...coords.map(([x]) => x)) + 16;
  const top = Math.min(...coords.map(([, y]) => y)) - 48,
    bottom = Math.max(...coords.map(([, y]) => y)) + 29;
  if (manualScale === null) {
    cameraX = (left + right) * 0.5;
    cameraY = (top + bottom) * 0.5 + 9;
  }
  cameraX = Math.max(-limit, Math.min(limit, cameraX));
  cameraY = Math.max(-limit * 0.8, Math.min(limit * 0.8, cameraY));
  let scale = Math.max(
    0.72,
    manualScale ??
      Math.min(
        innerWidth / (right - left + (innerWidth < 600 ? 20 : 100)),
        innerHeight / (bottom - top + (innerWidth < 600 ? 100 : 160)),
        5.2,
      ) * zoom,
    Math.sqrt((innerWidth * innerHeight) / 1700000),
  );
  w = Math.round(innerWidth / scale);
  h = Math.round(innerHeight / scale);
  renderDensity = Math.max(
    1,
    Math.min(3, Math.floor(Math.sqrt(2400000 / (w * h)))),
  );
  if (screenMap.width !== w * renderDensity)
    screenMap.width = w * renderDensity;
  if (screenMap.height !== h * renderDensity)
    screenMap.height = h * renderDensity;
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
function weatherSeverity() {
  return Math.max(0, Math.min(1, S.weather?.severity ?? 0.35));
}
function sea() {
  p.drawImage(ocean, -X, -Y);
  // Sparse surface glints ride wave crests instead of filling open water
  // with evenly spaced pixel confetti.
  for (let i = 1; i < (w * h) / 1250; i++) {
    const xx = rand(i * 91) * w - X,
      yy = rand(i * 47 + 37) * h - Y;
    const f = Math.sin(t * 0.8 + i * 19 + yy * 0.14);
    if (f > 0.75)
      worldStroke(
        [
          [xx, yy],
          [xx + 2 + rand(i + 4) * 4, yy + 0.35],
        ],
        "#7d96912f",
        0.45,
      );
  }
  // Wind stretches swell crests across the water. World-anchored, gently
  // evolving curves remain coherent when the camera moves or zooms.
  for (let gy = Math.floor(-Y / 32) * 32; gy < h - Y + 32; gy += 32) {
    for (let gx = Math.floor(-X / 48) * 48; gx < w - X + 48; gx += 48) {
      const n = gx * 71 + gy * 113 + S.art.seed;
      if (rand(n) < 0.18) continue;
      const cx = gx + rand(n + 1) * 32,
        cy = gy + rand(n + 2) * 23;
      const phase = t * (0.55 + weatherSeverity() * 0.9) + rand(n + 3) * 6.28;
      const len = 23 + rand(n + 4) * 28;
      const crest = [];
      for (let j = 0; j <= 8; j++) {
        const f = j / 8;
        crest.push([
          cx + len * f,
          cy +
            Math.sin(f * 3.7 + phase) * (1.1 + weatherSeverity() * 2.6) +
            f * 1.4,
        ]);
      }
      worldStroke(
        crest.map(([x, y]) => [x, y + 1.5]),
        "#08191e6c",
        1.6,
      );
      worldStroke(crest.slice(1, 5), "#38534e50", 0.75);
      if (Math.sin(phase + 0.91) > 0.0)
        worldStroke(crest.slice(6), "#38534e42", 0.65);
      if (Math.sin(phase) > 0.4) {
        worldStroke(crest.slice(2, 7), "#58767262", 0.65);
        worldStroke(
          crest.slice(4, 6).map(([x, y]) => [x, y + 0.7]),
          "#84948350",
          0.32,
        );
      }
    }
  }
  // Small uncollectable flecks are ordinary surface grime, never salvage.
  for (let j = 0; j < 16; j++) {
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
function edges(c, fn, originalOnly = false) {
  let [x, y] = grid(c.x, c.y);
  for (let [a, b] of dirs) {
    const neighbor = deck(c.x + a, c.y + b);
    if (neighbor && (!originalOnly || neighbor.born === undefined)) continue;
    let u = x + (a - b) * 16,
      v = y + (a + b) * 8;
    fn(x, v, u, y, a + b > 0);
  }
}
// The original island is rock and weathered concrete; extensions stand on
// engineered piles. This adds vertical depth without altering traversable cells.
function worldPoly(points, fill, outline = null, width = 0.5) {
  p.beginPath();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  p.fillStyle = fill;
  p.fill();
  if (outline) {
    p.strokeStyle = outline;
    p.lineWidth = width;
    p.stroke();
  }
}
function worldStroke(points, color, width = 0.6) {
  p.beginPath();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.strokeStyle = color;
  p.lineWidth = width;
  p.lineJoin = "round";
  p.stroke();
}
function shoreDepth(x, y) {
  return (
    18 +
    4 * Math.sin(x * 0.08 + y * 0.04) +
    4 * rand(x * 71 + y * 37 + S.art.seed)
  );
}
function cliff(c, a, b, u, v, surfOnly = false, front = true) {
  if (c.site || (!surfOnly && c.born !== undefined)) return;
  const n = c.x * 113 + c.y * 97 + a * 11 + u * 13 + S.art.seed;
  const depthA = c.born === undefined ? shoreDepth(a, b) : 20,
    depthB = c.born === undefined ? shoreDepth(u, v) : 20;
  const dx = u - a,
    dy = v - b;
  const rock = [];
  const count = 5;
  for (let j = 0; j <= count; j++) {
    const f = j / count,
      x = a + dx * f,
      y = b + dy * f;
    const drift = j === 0 || j === count ? 0 : (rand(n + j * 61) - 0.5) * 4;
    rock.push([
      x + drift,
      y + depthA * (1 - f) + depthB * f + Math.sin(j * 2 + n) * 2,
    ]);
  }
  // Irregular foam on exposed coast, not a continuous bright rim. Strong
  // weather raises the water wash and spreads chemical slicks below deck.
  const [cx, cy] = grid(c.x, c.y),
    mx = (a + u) / 2 - cx,
    my = (b + v) / 2 - cy;
  if (
    surfOnly &&
    !deck(
      c.x + Math.round(mx / 16 + my / 8),
      c.y + Math.round(-mx / 16 + my / 8),
    )
  ) {
    const severity = weatherSeverity();
    const normalX = Math.sign(mx),
      normalY = Math.sign(my);
    // Water lies at the bottom of the cliff or piles. Each breaker has a
    // dark leading trough and discontinuous curled white/green foam. Far-side
    // contact is hidden by the deck naturally, not drawn along roof height.
    function breakArc(start, len, distance, phase, alpha, band) {
      const crest = [],
        wash = [];
      for (let k = 0; k <= 7; k++) {
        const f = start + (len * k) / 7;
        const base = a + dx * f,
          baseY = b + dy * f + depthA * (1 - f) + depthB * f;
        const arc =
          Math.sin((Math.PI * k) / 7) * (1.1 + severity * 2.1) +
          0.55 * Math.sin(k * 2.1 + n + band);
        const offset = distance + arc;
        const x = base + normalX * offset * 0.82;
        const y = baseY + normalY * offset * 0.52;
        crest.push([x, y]);
        wash.push([
          x + normalX * (1.4 + severity * 0.7),
          y + normalY * (0.8 + severity * 0.5),
        ]);
      }
      worldPoly(
        [...crest, ...wash.slice().reverse()],
        "rgba(72,104,101," + alpha * 0.19 + ")",
      );
      worldStroke(
        wash,
        "rgba(8,25,30," + alpha * 0.4 + ")",
        1.4 + severity * 0.7,
      );
      worldStroke(
        crest,
        "rgba(137,168,156," + alpha * 0.56 + ")",
        0.65 + severity * 0.55,
      );
      // Windward portion breaks into a few whitecaps, never a bright full outline.
      const foamed = crest.slice(2, 5);
      if (phase > 0.24)
        worldStroke(
          foamed,
          "rgba(190,210,193," + alpha * 0.53 + ")",
          0.45 + severity * 0.5,
        );
      for (let k = 0; k < 5; k++) {
        if (rand(n + band * 97 + k * 53) < 0.27) continue;
        const i = (2 + k) % crest.length;
        const [x, y] = crest[i];
        p.fillStyle = "rgba(170,192,179," + alpha * 0.35 + ")";
        p.fillRect(
          x + normalX * rand(n + k + band) * 1.5,
          y + normalY * rand(n + k * 7 + band),
          0.5,
          0.35,
        );
      }
    }
    // Near water contact: smaller broken surge under rock and around pier feet.
    for (let j = 0; j < 2; j++) {
      const phase = 0.5 + 0.5 * Math.sin(t * (0.8 + severity) + n + j * 2.7);
      if (phase < 0.12 && !severity) continue;
      breakArc(
        j * 0.46 + rand(n + j * 81) * 0.08,
        0.25 + rand(n + j * 71) * 0.17,
        2 + phase * 2.3,
        phase,
        0.4 + severity * 0.45,
        j,
      );
    }
    // Offshore bands approach the coast along its projected outward normal.
    for (let band = 1; band <= 3; band++) {
      const phase =
        (t * (0.32 + severity * 0.4) + rand(n + band * 97) + band * 0.29) % 1;
      const distance = 4 + band * 5 + (1 - phase) * (5 + severity * 12);
      const fade = Math.sin(Math.PI * phase) * (0.36 + severity * 0.47);
      const start = rand(n + band * 111) * 0.2;
      breakArc(
        start,
        0.48 + rand(n + band * 67) * 0.24,
        distance,
        phase,
        fade,
        band + 2,
      );
    }
    const dirty = Math.max(
      Number(c.contamination) || 0,
      0.12 + rand(n + 73) * 0.1,
    );
    for (let j = 0; j < 7; j++) {
      let f = rand(n + j * 61),
        xx = a + dx * f,
        yy = b + dy * f + depthA * (1 - f) + depthB * f + 5 + j * 0.65;
      if (rand(n + j * 3) > dirty * 2) continue;
      worldPoly(
        [
          [xx - 4, yy],
          [xx + 1, yy - 1],
          [xx + 6, yy + 1],
          [xx + 2, yy + 2],
        ],
        dirty > 0.45 ? "#46562d76" : "#38412c50",
      );
    }
  }
  if (surfOnly) return;
  worldPoly(
    [[a, b + 5], [u, v + 5], ...rock.slice().reverse()],
    "#242d32",
    "#142129",
    0.65,
  );
  for (let j = 0; j < count; j++) {
    const f = j / count,
      g = (j + 1) / count;
    const p0 = [a + dx * f, b + dy * f + 5 + Math.sin(j * 2.5 + n) * 1.2],
      p1 = [a + dx * g, b + dy * g + 5 + Math.sin((j + 1) * 2.5 + n) * 1.2];
    const r0 = rock[j],
      r1 = rock[j + 1];
    const split = [
      (p0[0] + r0[0]) * 0.5 + (rand(n + j * 77) - 0.5) * 2,
      (p0[1] + r0[1]) * 0.5,
    ];
    const split1 = [
      (p1[0] + r1[0]) * 0.5 + (rand(n + j * 81) - 0.5) * 2,
      (p1[1] + r1[1]) * 0.5,
    ];
    const shades =
      u < a
        ? ["#283033", "#393f3e", "#222b32", "#303737"]
        : ["#202b31", "#2d373b", "#19242b", "#2c353a"];
    worldPoly(
      [p0, p1, split1, split],
      shades[Math.floor(rand(n + j * 13) * 4)],
    );
    worldPoly(
      [split, split1, r1, r0],
      shades[Math.floor(rand(n + j * 17 + 3) * 4)],
      "#222b30",
      0.4,
    );
    worldStroke([p0, split, r0], "#20292e", 0.65);
    if (j % 2 === 0)
      worldStroke(
        [split, [split[0] + (r1[0] - split[0]) * 0.4, split[1] + 3]],
        "#7f71636c",
        0.5,
      );
  }
}
function foundation(c) {
  let [x, y] = grid(c.x, c.y);
  edges(c, (a, b, u, v, front) => {
    if (front) {
      if (
        c.born === undefined &&
        !c.site &&
        (c.x * 19 + c.y * 11 + (u < a ? 2 : 0)) % 7 === 0
      ) {
        const xx = (a + u) / 2,
          yy = (b + v) / 2,
          dep = shoreDepth(xx, yy);
        const path = [
          [xx - 2, yy + 2],
          [xx - 2, yy + 8],
          [xx + 0.8, yy + 8],
          [xx + 0.8, yy + dep - 4],
          [xx + 2.5, yy + dep - 4],
        ];
        worldStroke(path, "#152027", 3.3);
        worldStroke(path, "#9a7051", 2.4);
        worldStroke(path, "#c2966b", 0.55);
        for (let j = 0; j < 10; j++) {
          const f = (t * 1.6 + j * 0.29) % 1;
          worldStroke(
            [
              [xx + 2.5 + f, yy + dep - 3.5 + f * 4],
              [xx + 3 + f, yy + dep - 2.2 + f * 4],
            ],
            "#9ebfc080",
            0.45,
          );
        }
      }
    }
    if (front && c.born !== undefined && !c.site) {
      // Pile legs and cross-brace carry newly constructed platforms to water.
      for (const f of [0.16, 0.84]) {
        const xx = a + (u - a) * f,
          yy = b + (v - b) * f;
        worldPoly(
          [
            [xx - 1, yy + 7],
            [xx + 1, yy + 7],
            [xx + 1, yy + 20],
            [xx - 1, yy + 19],
          ],
          "#3f4849",
          "#171e25",
        );
        worldStroke(
          [
            [xx - 0.85, yy + 8],
            [xx - 0.85, yy + 19],
          ],
          "#73817b",
          0.45,
        );
      }
      worldStroke(
        [
          [a + (u - a) * 0.16, b + (v - b) * 0.16 + 10],
          [a + (u - a) * 0.84, b + (v - b) * 0.84 + 19],
        ],
        "#4b5552",
        0.7,
      );
    }
    if (
      front &&
      c.born === undefined &&
      !c.site &&
      rand(c.x * 77 + c.y * 137 + a * 19 + S.art.seed) > 0.32
    ) {
      // Ancient uneven concrete ring at the rock edge, chipped and missing
      // large slabs; newer engineered extensions are the only regular quay.
      const n = c.x * 77 + c.y * 137 + a * 19 + S.art.seed;
      const pts = [
        [a, b],
        [u, v],
        [u, v + 3 + rand(n + 21) * 2],
        [a + (u - a) * 0.69, b + (v - b) * 0.69 + 5 + rand(n + 3) * 3],
        [a + (u - a) * 0.37, b + (v - b) * 0.37 + rand(n + 7) * 2.5 + 3],
        [a, b + 5],
      ];
      worldPoly(pts, "#343932", "#1b2424", 0.65);
      const f = 0.3 + rand(n + 14) * 0.35,
        tx = a + (u - a) * f,
        ty = b + (v - b) * f;
      worldStroke(
        [
          [tx, ty + 0.4],
          [tx - 0.2, ty + 2.5],
          [tx + 1.3, ty + 4.4],
        ],
        "#1c2423",
        0.65,
      );
      worldStroke(
        [
          [a, b + 0.7],
          [a + (u - a) * 0.37, b + (v - b) * 0.37 + 0.7],
        ],
        "#656258",
        0.55,
      );
    } else if (front && c.born !== undefined) {
      // The supporting face belongs only to newly engineered quay platforms.
      worldPoly(
        [
          [a, b],
          [u, v],
          [u, v + 8],
          [a, b + 8],
        ],
        u < a ? "#2e3635" : "#212b31",
        "#192329",
        0.7,
      );
      worldStroke(
        [
          [a, b + 1.1],
          [u, v + 1.1],
        ],
        "#5f6055",
        0.65,
      );
      worldStroke(
        [
          [a, b + 4.2],
          [u, v + 4.2],
        ],
        "#222d31",
        0.55,
      );
      worldStroke(
        [
          [a, b + 7.3],
          [u, v + 7.3],
        ],
        "#58615c",
        0.45,
      );
      for (let j = 1; j < 16; j += 5) {
        let tx = a + ((u - a) * j) / 16,
          ty = b + ((v - b) * j) / 16;
        worldStroke(
          [
            [tx, ty + 1],
            [tx, ty + 7],
          ],
          "#1d272b",
          0.5,
        );
        p.fillStyle = "#8a8171";
        p.fillRect(tx + 0.3, ty + 2, 0.6, 0.6);
        if (rand(c.x * 121 + c.y * 137 + j * 53 + S.art.seed) > 0.54) {
          worldPoly(
            [
              [tx + 0.5, ty + 1.8],
              [tx + 2.6, ty + 2.4],
              [tx + 1.8, ty + 3.8],
              [tx + 1.3, ty + 6.8],
              [tx + 0.55, ty + 6.2],
              [tx + 0.2, ty + 3.8],
            ],
            "#594436ca",
          );
          worldStroke(
            [
              [tx + 0.6, ty + 2.2],
              [tx + 0.95, ty + 4.9],
              [tx + 0.7, ty + 6],
            ],
            "#987052a6",
            0.46,
          );
          worldStroke(
            [
              [tx + 1.8, ty + 2.2],
              [tx + 2.35, ty + 2.5],
            ],
            "#a4a18c80",
            0.5,
          );
        }
      }
    } else
      worldStroke(
        [
          [a, b],
          [u, v],
        ],
        "#535b55",
        0.5,
      );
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
  const variant = seed % 24;
  const tone = c.look?.tone ?? 0;
  const key = [tone, variant, road, paved, mask, c.t === -1].join("/");
  if (surfacePrints.has(key)) return surfacePrints.get(key);
  const sheet = document.createElement("canvas");
  sheet.width = 33 * artScale;
  sheet.height = 17 * artScale;
  const q = sheet.getContext("2d");
  const field = ["#343329", "#2c3836", "#343931"][tone];
  for (let yy = 0; yy < sheet.height; yy++)
    for (let xx = 0; xx < sheet.width; xx++) {
      const x = xx / artScale - 16,
        y = yy / artScale - 8;
      if (Math.abs(x) + 2 * Math.abs(y) > 16.33) continue;
      const a = x / 32 + y / 16;
      const b = -x / 32 + y / 16;
      const u = Math.abs(a),
        v = Math.abs(b);
      let k = field;
      // Recessed perpendicular joints, a bevel catching light, and bolt heads.
      if (u >= 0.492 || v >= 0.492) k = "#202a2a";
      else if (a < -0.45 || b < -0.45) k = "#4b4e44";
      else if ((variant % 2 === 0 ? u : v) < 0.035) k = "#2b3537";
      else if (Math.abs(u - 0.35) < 0.032 && Math.abs(v - 0.35) < 0.05)
        k = "#6e6450";
      else if (rand(variant * 223 + x * 39 + y * 71) < 0.045)
        k = (x + y + variant) % 3 ? "#3b403e" : "#5d4435";
      // The route is a flush, machined traction deck set between dark drainage slots.
      if (paved && roadShape(a, b, mask, 0.36)) {
        if (!roadShape(a, b, mask, 0.29)) k = "#182329";
        else if (!roadShape(a, b, mask, 0.23)) {
          k = a < 0 && b < 0 ? "#565950" : "#434d4d";
          // Short raised kerb plates rather than continuous painted stripes.
          if ((Math.floor((a + 0.5) * 8) + Math.floor((b + 0.5) * 8)) % 5 === 0)
            k = "#3f4848";
        } else {
          k = "#26302e";
          if (rand(variant * 47 + x * 11 + y * 81) < 0.08) k = "#303832";
          // Longitudinal traction grooves on straight segments; uninterrupted junctions.
          if ((u > 0.26 && v < 0.06) || (v > 0.26 && u < 0.06)) k = "#303832";
          if (u > 0.42 || v > 0.42) k = "#26302e";
        }
      } else if (!paved && c.t === -1 && u < 0.34 && v < 0.34) {
        // Alternate removable service hatches, chequer plates and slotted grating.
        if (variant % 3 === 0 && a > -0.18 && a < 0.18) {
          k = Math.floor((b + 0.5) * 15) % 3 === 0 ? "#525b56" : "#20282d";
        } else if (variant % 3 === 1 && u < 0.22 && v < 0.22) {
          k = u > 0.14 || v > 0.14 ? "#202727" : "#484c43";
        } else if (a > -0.2 && a < 0.16 && b > -0.26 && b < 0.27) {
          k = Math.floor((a + 0.5) * 14) % 3 === 0 ? "#4a5149" : "#373d38";
        }
      }
      if (!paved && variant % 3 === 1 && u < 0.44 && v < 0.44) {
        const grit = rand(variant * 51 + xx * 17 + yy * 23);
        const crust =
          Math.sin((a + variant * 0.06) * 19 + Math.sin(b * 18)) *
          Math.cos(b * 11);
        if (crust > 0.44 && grit > 0.78)
          k = grit > 0.92 ? "#604934" : "#48382a";
        else if (crust < -0.7 && grit > 0.72) k = "#5b594c";
      }
      // Plate failure exposes concrete aggregate and wet-black standing water.
      // Stains and fractured edges vary across cells rather than repeating a grid.
      if (u < 0.46 && v < 0.46) {
        const seamNoise =
          Math.sin((a + variant * 0.081) * 12 + Math.sin(b * 13)) *
          Math.cos((b - variant * 0.037) * 19);
        const basin =
          Math.sin((a + variant * 0.11) * 7) *
          Math.cos((b + variant * 0.07) * 9.4);
        const chip = rand(
          variant * 173 + Math.floor(xx / 2) * 31 + Math.floor(yy / 2) * 73,
        );
        if (!road && basin > 0.38) {
          k =
            seamNoise > 0.57
              ? "#5b4a37"
              : seamNoise < -0.42
                ? "#383229"
                : "#484034";
          if (chip > 0.97) k = "#645441";
        }
        if (basin < -0.47 && seamNoise < 0.33) {
          k = basin < -0.68 ? "#1b2524" : "#2b3630";
          if (Math.abs(basin + 0.5) < 0.036 && seamNoise > -0.58) k = "#596054";
        }
        if (variant % 4 === 0 && !paved && (u > 0.22 || v > 0.23)) {
          const clast = Math.sin(a * 43 + Math.cos(b * 15)) * Math.sin(b * 45);
          if (clast > 0.43 && chip > 0.24)
            k = chip > 0.66 ? "#65584a" : "#504338";
          else if (clast < -0.75) k = "#222827";
        }
        if (
          paved &&
          roadShape(a, b, mask, 0.24) &&
          Math.sin(a * 24 + variant) * Math.cos(b * 17) > 0.62
        ) {
          k = chip > 0.62 ? "#514738" : "#3c3b32";
        }
      }
      q.fillStyle = k;
      q.fillRect(xx, yy, 1, 1);
    }
  surfacePrints.set(key, sheet);
  if (surfacePrints.size > 384)
    surfacePrints.delete(surfacePrints.keys().next().value);
  return sheet;
}
function shoreRubble(land) {
  for (const c of land) {
    if (c.born !== undefined || c.site) continue;
    edges(c, (a, b, u, v, front) => {
      if (!front) return;
      const key = c.x * 327 + c.y * 191 + a * 43 + v * 17 + S.art.seed;
      const f = 0.22 + rand(key + 2) * 0.42,
        x = a + (u - a) * f,
        y = b + (v - b) * f;
      const z = shoreDepth(x, y) + 2;
      const xx = x + Math.sign(u - a) * 2,
        yy = y + z;
      // A sloped muddy embankment with heavy clasts at the waterline.
      worldPoly(
        [
          [xx - 10, yy - 1],
          [xx - 5, yy - 7],
          [xx + 2, yy - 8],
          [xx + 11, yy - 2],
          [xx + 8, yy + 3],
          [xx - 3, yy + 4],
        ],
        "#2c322a",
        "#1b2424",
        0.52,
      );
      for (let j = 0; j < 6; j++) {
        const h = rand(key + j * 17 + 1),
          ox = (h - 0.5) * 18,
          oy = (rand(key + j * 37) - 0.5) * 5;
        worldPoly(
          [
            [xx + ox - 1.9, yy + oy - 0.3],
            [xx + ox - 1, yy + oy - 2.3],
            [xx + ox + 1.4, yy + oy - 1.6],
            [xx + ox + 2.1, yy + oy + 0.4],
            [xx + ox - 0.8, yy + oy + 1],
          ],
          j % 3 === 0 ? "#5a4b3c" : j % 3 === 1 ? "#3b4037" : "#4e493d",
          "#1c2725",
          0.35,
        );
      }
      // Battered sheet and severed rebar lie among the rubble. This permanent
      // embankment isn't a selectable or harvestable resource.
      p.save();
      p.translate(xx - 1, yy - 1.2);
      p.scale(0.58, 0.58);
      junk(0, 0, [6, 2, 5, 3][Math.floor(rand(key + 12) * 4)]);
      if (rand(key + 7) > 0.35)
        junk(8, 2, [1, 5, 7, 4][Math.floor(rand(key + 21) * 4)]);
      if (rand(key + 8) > 0.7)
        junk(-11, 2, [4, 3, 1][Math.floor(rand(key + 98) * 3)]);
      p.restore();
      worldStroke(
        [
          [xx - 8, yy + 1],
          [xx - 4, yy + 2.1],
          [xx - 1, yy + 2.1],
        ],
        "#77857b6d",
        0.47,
      );
    });
  }
}
function ground(c) {
  let [x, y] = grid(c.x, c.y),
    n = c.x * 97 + 21 * c.y + S.art.seed;
  p.drawImage(surfacePrint(c), x - 16, y - 8, 33, 17);
  if (c.t < 0 && !c.road && !c.site && !c.pile && rand(n + 73) > 0.57) {
    const u = (rand(n + 44) - 0.5) * 8,
      v = (rand(n + 636) - 0.5) * 3,
      a = 3.7 + rand(n + 72) * 3.3;
    worldPoly(
      [
        [x + u - a, y + v],
        [x + u - a * 0.5, y + v - 2],
        [x + u + 0.6, y + v - 2.3],
        [x + u + a, y + v + 0.6],
        [x + u + a * 0.5, y + v + 2.3],
        [x + u - a * 0.32, y + v + 1.9],
      ],
      "#172523d2",
      "#303b33",
      0.43,
    );
    worldStroke(
      [
        [x + u - a * 0.5, y + v - 1.8],
        [x + u + 0.7, y + v - 2],
        [x + u + 1.9, y + v - 1.5],
      ],
      "#6871658e",
      0.4,
    );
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
  edges(c, (a, b, u, v, front) => {
    line(a, b, u, v, "#111418");
    line(a, b - 1, u, v - 1, "#494e48");
    for (let j = 4; j < 16; j += 8) {
      const tx = a + ((u - a) * j) / 16;
      const ty = b + ((v - b) * j) / 16;
      box(tx - 1, ty - 2, 3, 2, "#20282a");
      box(tx - 1, ty - 3, 2, 1, "#777363");
    }
    // Exposed edges get actual safety rails, with a break at shoreline machinery.
    if (
      !c.site &&
      c.t === -1 &&
      !c.road &&
      (c.born !== undefined || rand(n + a * 71) > 0.81)
    ) {
      worldStroke(
        [
          [a, b - 3],
          [u, v - 3],
        ],
        "#9d9b88",
        0.4,
      );
      worldStroke(
        [
          [a, b - 1.4],
          [u, v - 1.4],
        ],
        "#626d69",
        0.4,
      );
      for (let j = 0; j <= 16; j += 4) {
        const xx = a + ((u - a) * j) / 16,
          yy = b + ((v - b) * j) / 16;
        worldStroke(
          [
            [xx, yy],
            [xx, yy - 3],
          ],
          "#697571",
          0.55,
        );
      }
    }
  });
}
function hazardGround(c) {
  if (c.site) return;
  const [x, y] = grid(c.x, c.y),
    n = c.x * 179 + c.y * 73 + S.art.seed;
  const growth = Math.max(0, Math.min(1, c.weeds ?? 0)),
    dirty = Math.max(0, Math.min(1, c.contamination ?? 0)),
    storm = Math.max(0, Math.min(1, c.stormDamage ?? 0));
  if (dirty > 0.005)
    for (let j = 0; j < Math.ceil(dirty * 16); j++) {
      const yy = (rand(n + j * 11) - 0.5) * 10,
        xx = (rand(n + j * 21) - 0.5) * (24 - 3 * Math.abs(yy)),
        size = 0.8 + rand(n + j * 6) * 3;
      worldPoly(
        [
          [x + xx - size, y + yy],
          [x + xx, y + yy - size * 0.38],
          [x + xx + size, y + yy - 0.1],
          [x + xx + size * 0.4, y + yy + size * 0.45],
          [x + xx - size * 0.5, y + yy + size * 0.2],
        ],
        j % 3 ? "#253628a8" : "#566032a0",
      );
      if (j % 5 === 0)
        worldStroke(
          [
            [x + xx - 0.5, y + yy],
            [x + xx + size * 0.5, y + yy + 0.2],
          ],
          "#7d805958",
          0.4,
        );
    }
  if (growth > 0.005)
    for (let j = 0; j < Math.ceil(growth * 22); j++) {
      const yy = (rand(n + j * 62) - 0.5) * 11,
        xx = (rand(n + j * 37) - 0.5) * (24 - 3 * Math.abs(yy)),
        z = 1 + rand(n + j * 5) * 2.8,
        gx = x + xx,
        gy = y + yy;
      worldPoly(
        [
          [gx - 1, gy],
          [gx, gy - 0.6],
          [gx + 1.2, gy],
          [gx + 0.2, gy + 0.45],
        ],
        "#263323",
      );
      for (let i = 0; i < 3; i++)
        worldStroke(
          [
            [gx, gy],
            [gx + (i - 1) * z * 0.5, gy - z * (0.55 + rand(n + i + j) * 0.4)],
          ],
          i === 1 ? "#536338" : "#34432c",
          0.5,
        );
    }
  if (storm > 0.01 || condition(c.integrity) < 0.65) {
    const f = Math.max(storm, 1 - condition(c.integrity)),
      dx = (rand(n + 25) - 0.5) * 9;
    worldStroke(
      [
        [x - 12, y - 2],
        [x + dx - 2, y - 2.4],
        [x + dx - 1, y + 1],
        [x + dx + 5, y + 1.7],
        [x + 10, y + 4],
      ],
      "#100f12",
      0.55 + f * 0.7,
    );
    worldStroke(
      [
        [x + dx - 1, y + 1.4],
        [x + dx - 3, y + 3.5],
        [x + dx - 1, y + 5],
      ],
      "#131b1d",
      0.6,
    );
    if (f > 0.55)
      worldPoly(
        [
          [x - 10, y],
          [x - 7, y - 2],
          [x - 3, y],
          [x - 4, y + 2],
        ],
        "#263231",
        "#0c171c",
        0.5,
      );
  }
}
function flame(x, y, intensity, key) {
  const fire = Math.max(0, Math.min(1, intensity ?? 0));
  if (fire < 0.015) return;
  const severity = weatherSeverity(),
    gale = 0.45 + severity * 1.7,
    base = 1.7 + fire * 2.2;
  for (let j = 0; j < 4; j++) {
    const phase = t * 3 + j * 2.3 + key,
      dx = (rand(key + j * 21) - 0.5) * base,
      h = (3 + fire * 6) * (0.65 + 0.34 * Math.sin(phase));
    const lean = Math.sin(phase * 0.6) * 0.7 - gale * h * 0.11;
    worldPoly(
      [
        [x + dx - 1.4, y],
        [x + dx - 1.1, y - h * 0.45],
        [x + dx + lean, y - h],
        [x + dx + 0.9, y - h * 0.55],
        [x + dx + 1.5, y],
      ],
      "#b54d24",
    );
    worldPoly(
      [
        [x + dx - 0.8, y],
        [x + dx + lean * 0.55, y - h * 0.62],
        [x + dx + 0.75, y],
      ],
      "#eab45c",
    );
    if (j % 2 === 0)
      worldPoly(
        [
          [x + dx - 0.4, y],
          [x + dx + lean * 0.24, y - h * 0.35],
          [x + dx + 0.48, y],
        ],
        "#ffdd8c",
      );
  }
  halo(x, y - 1, 4 + fire * 4, "rgba(217,89,34," + 0.17 * fire + ")");
  for (let j = 0; j < 10; j++) {
    const f = (t * (0.23 + severity * 0.15) + rand(key + j * 113)) % 1,
      xx = x - f * (8 + 8 * severity) + Math.sin(f * 7 + j) * f * 2,
      yy = y - 4 - f * (12 + fire * 11);
    halo(xx, yy, 1.2 + f * 3.5, "rgba(14,18,16," + 0.26 * fire * (1 - f) + ")");
    if (j < 4 && f < 0.45) box(xx, yy, 0.55, 0.55, "#de9b55");
  }
}
function hazardFire(c) {
  if (!(c.fire > 0.015)) return;
  const [x, y] = grid(c.x, c.y),
    key = c.x * 193 + c.y * 67 + S.art.seed;
  const point =
    c.t >= 0 && !c.site
      ? Math.min(7, Math.max(2, 67 - artwork(c).top) * 0.28)
      : 0;
  flame(x + 2, y - point, c.fire, key);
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
    // Worksite reads as an unfinished structure, not a floating warning symbol.
    worldPoly(
      [
        [x - 10, y],
        [x, y - 5],
        [x + 10, y],
        [x, y + 5],
      ],
      "#444c4b",
      "#212b30",
    );
    for (let j of [-7, 7]) {
      worldStroke(
        [
          [x + j, y - 1],
          [x + j, y - 8],
        ],
        "#887254",
        0.8,
      );
      worldStroke(
        [
          [x + j, y - 1],
          [x + j * 0.4, y - 6],
        ],
        "#625749",
        0.65,
      );
    }
    worldStroke(
      [
        [x - 7, y - 8],
        [x, y - 11],
        [x + 7, y - 8],
      ],
      "#aa8c60",
      0.7,
    );
    worldStroke(
      [
        [x - 9, y + 2],
        [x - 3, y + 5],
        [x + 5, y + 1],
      ],
      "#a58d60",
      0.75,
    );
    for (let j = -8; j < 3; j += 3)
      worldStroke(
        [
          [x + j, y + 2],
          [x + j, y + 0.1],
        ],
        "#a58d60",
        0.6,
      );
    return;
  }
  if (c.pile) return dump(c, x, y);
  if (c.t < 0) return;
  const art = artwork(c);
  const health = Math.min(condition(c.health), condition(c.integrity));
  const network = typeof networkStatus === "function" ? networkStatus(c) : null;
  const running =
    (!network ||
      ((!network.needsPower || network.powered) &&
        (!network.needsPipe || network.piped))) &&
    health > 0;
  for (let j = 0; j < 5; j++)
    box(x + 1 + j, y + 1 + j / 3, 8 - j, 1, "#0e171d");
  p.save();
  p.filter =
    "brightness(" +
    ((running ? 0.57 : 0.37) + (running ? 0.34 : 0.24) * health) +
    ") saturate(" +
    (0.35 + 0.65 * health) +
    ")";
  p.drawImage(art.canvas, x - 32, y - 67, 64, 80);
  p.restore();
  // Emissive accents are reserved for real operating facilities. The lamp is
  // registered to the same facade coordinate as the drawn fixture.
  if (running && art.serviceLamp) {
    const [lx, ly] = art.serviceLamp;
    const sx = x - 32 + lx,
      sy = y - 67 + ly;
    const powerActive =
      (network?.needsPower && network.powered) ||
      (network?.generation ?? 0) > 0;
    const wet = network?.needsPipe && network.piped;
    const color = wet ? "#9eae69" : powerActive ? "#80b9bf" : "#e1a867";
    halo(sx, sy, 3.8, color + "49");
    worldPoly(
      [
        [sx - 0.25, sy + 0.2],
        [sx + 0.45, sy + 0.2],
        [sx + 5.3, sy + 8.2],
        [sx - 0.7, sy + 8.2],
      ],
      powerActive ? "#9ab7b215" : "#e5be7713",
    );

    box(sx - 0.4, sy - 0.35, 0.85, 0.65, color);
    // The practical lamp projects a short pool onto the entry threshold.
    worldStroke(
      [
        [sx, sy + 3],
        [sx + 2.1, sy + 4.1],
      ],
      wet ? "#9f9c6580" : "#c18e5475",
      0.55,
    );
  }

  // Corrosion is seeded and accumulates on the actual silhouette, never the air.
  for (let j = 0; j < Math.floor((1 - health) * 80); j++) {
    const u = Math.floor(rand(c.x * 13 + c.y * 37 + j * 17) * 64);
    const v = Math.floor(rand(c.x * 31 + c.y * 11 + j * 29) * 80);
    if (art.pix[(v * 64 + u) * 4 + 3])
      box(x + u - 32, y + v - 67, 1, 1, j % 3 ? "#79503b" : "#1e2224");
  }
  // Fractured wall panels, exposed black ribs and punctured cladding.
  const damage = Math.max(1 - health, Math.min(1, c.stormDamage ?? 0));
  if (damage > 0.32) {
    const key = c.x * 173 + c.y * 653 + S.art.seed;
    for (let j = 0; j < Math.ceil(damage * 7); j++) {
      const dx = 16 + Math.floor(rand(key + j * 37) * 31),
        dy = 35 + Math.floor(rand(key + j * 13) * 27);
      if (art.pix[(dy * 64 + dx) * 4 + 3] < 128) continue;
      box(x - 32 + dx, y - 67 + dy, 1.2, 1.1, "#151b1a");
      if (damage > 0.6) {
        if (art.pix[((dy + 1) * 64 + dx) * 4 + 3] > 128)
          box(x - 32 + dx, y - 67 + dy + 1, 0.9, 1.1, "#242421");
        if (art.pix[((dy + 1) * 64 + dx + 1) * 4 + 3] > 128)
          box(x - 32 + dx + 1, y - 67 + dy + 1, 0.6, 0.65, "#785237");
      }
    }
  }
  if (art.turbineHub) {
    const [hx, hy] = art.turbineHub,
      cx = x - 32 + hx,
      cy = y - 67 + hy;
    const rpm =
      (typeof generatorOutput === "function" ? generatorOutput(c) : 1) > 0
        ? 0.8 + t * 0.7
        : 0.8;
    for (let j = 0; j < 3; j++) {
      const a = rpm + (j * Math.PI * 2) / 3,
        r = 9.3;
      const tip = [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.91];
      worldStroke([[cx, cy], tip], "#1a252a", 1.05);
      worldStroke([[cx, cy], tip], "#9a9b8a", 0.63);
      worldStroke(
        [[cx + Math.cos(a) * 3, cy + Math.sin(a) * 3 * 0.91], tip],
        "#b2aa93",
        0.38,
      );
    }
    box(cx - 0.5, cy - 0.5, 1.1, 1.1, "#a1a08f");
  }
  if (running && art.smokestacks?.length && c.t < 14) {
    for (const [sx, sy] of art.smokestacks) {
      for (let j = 0; j < 22; j++) {
        const f = (t * 0.28 + j * 0.066) % 1;
        const xx = x - 32 + sx - f * 22 + Math.sin(f * 6 + j) * f * 3.3;
        const yy = y - 67 + sy - f * 24;
        const r = 2.1 + f * 6;
        halo(xx, yy, r, "rgba(10,16,16," + 0.28 * (1 - f) * health + ")");
      }
    }
  }
}
function floatPos(d, paint = true) {
  let x = d.x,
    y =
      d.shoreX !== undefined || d.hooked
        ? d.y
        : wave(d) + Math.sin(t * 1.6 + d.uid) * 1.1;
  let b = S.bots.find((b) => b.job?.uid === d.uid && b.phase === "work");
  if (b && d.hooked) {
    let [u, v] = grid(b.x, b.y);
    x += (u - x) * b.time;
    y += (v - y) * b.time;
    if (paint) line(u, v - 4, x, y, "#81b7b5");
  }
  return [Math.round(x), Math.round(y)];
}
function scrap(d) {
  p.save();
  p.globalAlpha =
    d.hooked || d.shoreX !== undefined
      ? 1
      : Math.max(0, Math.min(1, (radius() + 98 - Math.abs(d.x)) / 26));
  drawScrap(d);
  p.restore();
}
// The shape seed only picks scraps of art. No material is assigned at sea.
function junk(x, y, shape) {
  const n = Math.abs(shape),
    variant = n % 8;
  // Salvage of one material family is not one identical icon. Preserve its
  // seeded appearance, but mirror, tilt and scale each real fragment.
  p.save();
  p.translate(x, y);
  p.rotate((rand(n + 17) - 0.5) * 0.22);
  const size = 0.8 + rand(n * 39 + 19) * 0.44;
  p.scale(
    (rand(n + 91) > 0.5 ? -1 : 1) * size,
    size * (0.88 + rand(n + 31) * 0.24),
  );
  x = y = 0;
  const edge = "#172128",
    rust = "#6b4c38",
    light = "#716654",
    steel = "#465557";
  const poly = (pts, k) =>
    worldPoly(
      pts.map(([u, v]) => [x + u, y + v]),
      k,
      edge,
      0.45,
    );
  const stroke = (pts, k, w = 0.55) =>
    worldStroke(
      pts.map(([u, v]) => [x + u, y + v]),
      k,
      w,
    );
  if (variant === 0) {
    // Hull fragment from an old workboat, partly submerged.
    poly(
      [
        [-7, -1],
        [-5, 1],
        [4, 2],
        [7, 0],
        [4, -3],
        [-4, -4],
      ],
      "#4d413a",
    );
    poly(
      [
        [-6, -2],
        [-3, -4],
        [4, -3],
        [6, -0.7],
        [2, 0.2],
        [-4, -0.2],
      ],
      "#625c51",
    );
    stroke(
      [
        [-5, -2],
        [2, -1.3],
        [5, -2],
      ],
      "#746e5d",
      0.6,
    );
    poly(
      [
        [-2, -3],
        [2, -2.6],
        [2, -6.4],
        [-2, -6.8],
      ],
      "#6d756d",
    );
    poly(
      [
        [2, -6.4],
        [3.3, -5.2],
        [3.3, -2],
        [2, -2.6],
      ],
      steel,
    );
    stroke(
      [
        [-1.6, -5.4],
        [1.4, -5],
      ],
      "#354a53",
      0.8,
    );
    stroke(
      [
        [0, -6.8],
        [0.5, -9],
      ],
      rust,
      0.6,
    );
  } else if (variant === 1) {
    // Damaged pressure drum with ribbed ends and protruding pipe.
    poly(
      [
        [-6, -5],
        [-3, -7],
        [4, -6],
        [6, -3],
        [3, 0],
        [-4, -1],
      ],
      "#62564a",
    );
    poly(
      [
        [-5, -5],
        [-2, -6],
        [4, -5],
        [4, -2],
        [1, 0],
        [-4, -1],
      ],
      "#5f665c",
    );
    for (let j of [-4, 0, 3])
      stroke(
        [
          [j, -5.9],
          [j + 1, -3.4],
          [j, -1.3],
        ],
        "#303c3d",
        0.9,
      );
    stroke(
      [
        [4, -4],
        [6, -4.8],
        [7, -3],
      ],
      rust,
      1.3,
    );
    stroke(
      [
        [-3, -6],
        [3, -5.2],
      ],
      light,
      0.5,
    );
  } else if (variant === 2) {
    // Torn folded corrugated roofing, I-beam and twisted cable: irregular
    // solids rather than a repetitive white X of lattice sprites.
    poly(
      [
        [-6, -0.7],
        [-4, -5],
        [-1, -4.6],
        [2, -6.3],
        [6, -2.4],
        [4, 0.6],
        [-2, 1.5],
      ],
      "#51483f",
    );
    poly(
      [
        [-4, -5],
        [-1, -4.6],
        [1, -1.5],
        [-2, 1.5],
        [-6, -0.7],
      ],
      "#3f4843",
    );
    for (let j = 0; j < 4; j++) {
      stroke(
        [
          [-4.3 + j * 0.91, -3.7 + j * 0.04],
          [-4 + j * 1.1, -1.1 + j * 0.37],
        ],
        j % 2 ? "#252f2e" : "#766955",
        0.52,
      );
    }
    poly(
      [
        [2, -6.3],
        [6, -2.4],
        [4, 0.6],
        [1, -1.5],
      ],
      "#6d5140",
    );
    stroke(
      [
        [2.2, -5.8],
        [3.9, -2.7],
        [3.9, -0.2],
      ],
      "#332e29",
      0.79,
    );
    stroke(
      [
        [-7, 1],
        [-3, -0.5],
        [3, 1.1],
        [6, 0.5],
      ],
      "#1b2425",
      1.4,
    );
    stroke(
      [
        [-7, 0.7],
        [-3, -0.8],
        [3, 0.8],
        [6, 0.2],
      ],
      "#77664f",
      0.58,
    );
    stroke(
      [
        [-5, -1],
        [-3, -2.4],
        [-1.1, -0.8],
        [-0.8, 0.6],
        [-3, 0.8],
      ],
      "#3b3028",
      0.64,
    );
  } else if (variant === 3) {
    // Broken cargo enclosure and delaminating sheets.
    poly(
      [
        [-5, -5],
        [0.5, -7],
        [6, -4],
        [0.5, -2],
      ],
      "#6d5b49",
    );
    poly(
      [
        [-5, -5],
        [0.5, -2],
        [0.5, 1],
        [-5, -1],
      ],
      rust,
    );
    poly(
      [
        [0.5, -2],
        [6, -4],
        [6, -1],
        [0.5, 1],
      ],
      "#4b5151",
    );
    for (let j = -4; j < 0; j += 1.2)
      stroke(
        [
          [j, -4.6],
          [j, -1],
        ],
        "#4b443e",
        0.43,
      );
    stroke(
      [
        [-3, -5],
        [0.5, -6.4],
        [4, -4.3],
      ],
      light,
      0.42,
    );
    poly(
      [
        [2, -1],
        [5, -5],
        [7, -3],
        [4, 0],
      ],
      steel,
    );
  } else if (variant === 4) {
    // Two old cathode-ray monitors, visible deep moulded backs, smashed
    // curved glass and vent slots. Their perspective and tilt differ.
    for (const [u, v, sc] of [
      [-4, -1.7, 1],
      [2.4, 0.9, 0.72],
    ]) {
      const pt = (a, b) => [u + a * sc, v + b * sc];
      poly(
        [pt(-3.3, -5), pt(0.8, -6.7), pt(3.5, -5.1), pt(-0.2, -3.7)],
        "#736a5b",
      );
      poly(
        [pt(-0.2, -3.7), pt(3.5, -5.1), pt(3.5, -1.3), pt(-0.2, 0.1)],
        "#3a433e",
      );
      poly(
        [pt(-3.3, -5), pt(-0.2, -3.7), pt(-0.2, 0.1), pt(-3.3, -1.3)],
        "#625e4f",
      );
      poly(
        [pt(-2.9, -4.35), pt(-0.65, -3.45), pt(-0.65, -0.63), pt(-2.9, -1.55)],
        "#202b2c",
      );
      stroke([pt(-2.65, -3.82), pt(-0.9, -3.17)], "#8c9b8b", 0.3);
      stroke(
        [pt(-2, -3.65), pt(-1.9, -2.85), pt(-1.05, -2.36), pt(-1.6, -1.85)],
        "#758278",
        0.33,
      );
      for (let a = 0.2; a < 2.9; a += 0.48)
        stroke(
          [pt(a, -3.55 - a * 0.35), pt(a, -2.55 - a * 0.35)],
          "#222f31",
          0.35,
        );
      stroke(
        [pt(1.5, -0.95), pt(2.8, -0.4), pt(3.35, 0), pt(1.5, 0.65)],
        rust,
        0.51,
      );
    }
  } else if (variant === 5) {
    // Tire carcasses and torn cable.
    for (const [u, v, r] of [
      [-4, -0.4, 2.8],
      [1, -1.2, 3.1],
      [4, 0.2, 2.1],
    ]) {
      p.fillStyle = "#141819";
      p.beginPath();
      p.ellipse(x + u, y + v, r, r * 0.55, 0, 0, Math.PI * 2);
      p.fill();
      p.strokeStyle = "#414744";
      p.lineWidth = 0.65;
      p.stroke();
      p.fillStyle = "#5d5945";
      p.beginPath();
      p.ellipse(x + u, y + v, r * 0.44, r * 0.26, 0, 0, Math.PI * 2);
      p.fill();
    }
    stroke(
      [
        [-1, 0],
        [2, -2.8],
        [5, -3.2],
        [6, -1],
      ],
      "#876342",
      0.7,
    );
  } else if (variant === 6) {
    // Rebar twisted through fractured concrete.
    poly(
      [
        [-6, -1],
        [-4, -4],
        [0, -3],
        [1, -0.5],
        [-2, 1],
      ],
      "#696355",
    );
    poly(
      [
        [1, -1],
        [3, -4],
        [6, -3],
        [7, 0],
        [3, 1],
      ],
      "#4f5146",
    );
    for (let j = 0; j < 5; j++) {
      const u = -5 + j * 2.5;
      stroke(
        [
          [u, -0.5],
          [u + 0.3, -2.5],
          [u + (j % 2 ? 1.6 : -1.4), -5.1 + rand(n + j) * 2],
        ],
        "#825338",
        0.75,
      );
    }
  } else {
    // Collapsed chemical drums with bent handles and oily residue.
    poly(
      [
        [-7, 0],
        [-4, -1],
        [4, -1],
        [7, 1],
        [1, 2],
      ],
      "#2b3427",
    );
    for (const [u, v, h] of [
      [-4, -1, 4],
      [0.3, -1.4, 5],
      [4, -0.5, 2.7],
    ]) {
      poly(
        [
          [u - 1.5, v - h],
          [u + 1.4, v - h],
          [u + 1.7, v],
          [u - 1.6, v],
        ],
        "#76533b",
      );
      stroke(
        [
          [u - 1.4, v - h + 0.8],
          [u + 1.4, v - h + 0.8],
        ],
        "#796952",
        0.75,
      );
      stroke(
        [
          [u - 1.5, v - 1],
          [u + 1.5, v - 1],
        ],
        "#493c32",
        0.65,
      );
      stroke(
        [
          [u - 1.45, v - h],
          [u, v - h - 0.55],
          [u + 1.4, v - h],
        ],
        "#826c53",
        0.45,
      );
    }
  }
  // A few fine torn pieces near each object.
  for (let j = 0; j < 3; j++) {
    const dx = (rand(n + j * 17) - 0.5) * 11,
      dy = rand(n + j * 31) * 1.5;
    p.fillStyle = j === 1 ? light : steel;
    p.fillRect(x + dx, y + dy - 0.5, 1.2, 0.55);
  }
  p.restore();
}
function dump(c, x, y) {
  let seed = c.pile.shape;
  junk(x - 5, y, seed);
  junk(x + 4, y + 1, seed + 1);
  junk(x, y - 5, seed + 4);
  // Piles remain visually distinct by their silhouette and processing clues;
  // no high-contrast game-like warning stripes.
  // The actual material hints at the recovery process; no floating warning icon.
  if (c.pile.need === 9) {
    box(x - 5, y - 7, 4, 3, "#657949");
    box(x - 4, y - 8, 2, 1, "#a9ad62");
    box(x + 2, y - 2, 5, 1, "#7e9256");
  } else if (c.pile.need === 10) {
    worldPoly(
      [
        [x - 7, y - 5],
        [x - 3, y - 9],
        [x + 1, y - 5],
        [x - 3, y - 2],
      ],
      "#466661",
      "#263a39",
      0.6,
    );
    worldStroke(
      [
        [x - 6.8, y - 5],
        [x - 3, y - 8.7],
      ],
      "#78948a",
      0.48,
    );
  } else if (c.pile.need === 8) {
    line(x - 6, y - 6, x + 5, y - 4, "#ada383");
    line(x - 5, y - 4, x + 4, y - 2, "#171a20");
  }
}
function drawScrap(d) {
  const [x, y] = floatPos(d);
  if (d.shoreX !== undefined && !d.hooked) {
    // Wet contact shadow and shallow lapping streaks, no floating target ring.
    worldPoly(
      [
        [x - 5, y - 1],
        [x + 1, y - 3],
        [x + 5, y + 1],
        [x - 1, y + 3],
      ],
      "#101a20b0",
    );
    const n = dirs[d.shoreSide] ?? [1, 0];
    const dx = (n[0] - n[1]) * 2,
      dy = n[0] + n[1];
    for (let j = 0; j < 3; j++) {
      const flow = 0.4 * Math.sin(t * 0.8 + j + d.uid);
      worldStroke(
        [
          [x - 3 + dx * (j + 1) * 0.4, y + dy * (j + 1) + flow],
          [x + 2 + dx * (j + 1) * 0.4, y + dy * (j + 1) + flow + 0.25],
        ],
        "#617c7959",
        0.42,
      );
    }
  } else if (!d.hooked) {
    const wave = Math.sin(t * 1.6 + d.uid) * 0.5;
    worldStroke(
      [
        [x - 10, y + 1 + wave],
        [x - 6, y + 2 + wave],
        [x, y + 3 + wave],
        [x + 7, y + 2 + wave],
      ],
      "#52818666",
      1,
    );
    worldStroke(
      [
        [x - 12, y + 3],
        [x - 7, y + 4.2],
        [x - 3, y + 4.7],
      ],
      "#9ab9ba69",
      0.55,
    );
    for (let j = 0; j < 3; j++)
      worldStroke(
        [
          [x - 8 - j * 4, y + Math.sin(t + j) * 1.3],
          [x - 11 - j * 4, y + Math.sin(t + j) * 1.3 + 0.5],
        ],
        "#4d777e55",
        0.4,
      );
  }
  // Distinguish actual recoverable heaps by unusually large heavy pieces,
  // mixed with a second smaller object at the contact point.
  p.save();
  p.translate(x, y);
  p.scale(0.65, 0.65);
  junk(-8, 2, d.shape + 4);
  p.restore();
  p.save();
  p.translate(x, y);
  p.scale(1.08, 1.08);
  p.filter = "brightness(.84) saturate(.82)";
  junk(0, 0, d.shape);
  p.restore();
  if (d.fire > 0.015) flame(x, y - 2, d.fire, d.uid);
  if (d.claimed && !d.hooked)
    worldStroke(
      [
        [x - 1.5, y - 1],
        [x + 1.5, y - 1],
      ],
      "#b7d2cc",
      0.6,
    );
}
function robot(b, i) {
  const [u, v] = grid(b.x, b.y);
  let x = u,
    y = v - 1;
  const health = condition(b.health),
    wear = 1 - health,
    { hull, eye, ear, tone, leg } = b.look;
  const metal = styles[tone];
  const armor = health > 0.6 ? metal[3] : health > 0.25 ? "#7e6754" : "#4a4642";
  const dark = "#11191f",
    shadow = "#252f33",
    trim = health > 0.4 ? metal[4] : "#6c493d";
  y += wear * 2.4;
  const step =
    alive(b) && b.path?.length ? Math.sin(t * 17 * efficiency(b)) * 0.7 : 0;
  const headW = [2.8, 2.5, 3.3, 2.6, 3, 2.4][hull];
  const headH = [2.8, 3.1, 2.4, 2.9, 2.7, 3.3][hull];
  function r(dx, dy, w, h, k) {
    p.fillStyle = k;
    p.fillRect(x + dx, y + dy, w, h);
  }
  function part(points, k) {
    worldPoly(
      points.map(([a, b]) => [x + a, y + b]),
      k,
      dark,
      0.45,
    );
  }
  // Feet contact the deck at predictable points even as condition falls.
  p.fillStyle = "#10171cb0";
  p.beginPath();
  p.ellipse(x, y + 0.3, 3.3, 1.25, 0, 0, Math.PI * 2);
  p.fill();
  if (leg) {
    part(
      [
        [-2.6, -2.8],
        [2.6, -2.8],
        [2.9, 0],
        [-2.9, 0],
      ],
      shadow,
    );
    for (let j = -2; j <= 2; j += 1) r(j, -0.8, 0.55, 0.55, armor);
  } else
    for (let side of [-1, 1]) {
      const z = side * step;
      part(
        [
          [side * 1.45 - 0.7, -3],
          [side * 1.45 + 0.65, -3],
          [side * 1.7 + 0.7, -0.6 + z],
          [side * 1.7 - 0.75, -0.6 + z],
        ],
        armor,
      );
      r(side * 1.5 - 0.75, -0.55 + z, 1.6, 0.65, dark);
    }
  part(
    [
      [-2.1, -6.8],
      [1.35, -7.1],
      [2.3, -5.9],
      [1.6, -3],
      [-1.55, -2.8],
      [-2.4, -5],
    ],
    armor,
  );
  part(
    [
      [1.35, -7.1],
      [2.3, -5.9],
      [1.6, -3],
      [0.8, -3.1],
      [1.4, -5.8],
    ],
    shadow,
  );
  r(-1.6, -5.8, 2.1, 1.25, shadow);
  r(-1.35, -5.65, 0.65, 0.6, trim);
  for (let j = 0; j < 3; j++) r(-0.2 + j * 0.5, -5.62, 0.22, 0.8, "#a4a297");
  for (let side of [-1, 1]) {
    const z = side * step,
      a = side * 2.45;
    part(
      [
        [a - 0.7, -6.5],
        [a + 0.65, -6.5],
        [a + 0.55, -4.45 + z],
        [a - 0.55, -4.45 + z],
      ],
      armor,
    );
    worldStroke(
      [
        [x + a, y - 4.8 + z],
        [x + a + side * 0.55, y - 3.35 + z],
      ],
      shadow,
      0.95,
    );
    worldStroke(
      [
        [x + a + side * 0.55, y - 3.35 + z],
        [x + a + side * 0.65, y - 2.65 + z],
      ],
      trim,
      0.58,
    );
  }
  let headY = -7 - headH;
  part(
    [
      [-headW * 0.6, headY + 0.4],
      [-headW * 0.35, headY],
      [headW * 0.5, headY + 0.2],
      [headW * 0.65, headY + headH - 0.5],
      [headW * 0.35, headY + headH],
      [-headW * 0.6, headY + headH],
    ],
    armor,
  );
  r(-headW * 0.52, headY + 0.8, headW * 0.99, 1.2, dark);
  const visor = !alive(b)
    ? "#141b20"
    : health > 0.55
      ? "#80ded6"
      : health > 0.25
        ? "#cfaa68"
        : Math.floor(t * 4 + b.unitId) % 3
          ? "#c36243"
          : "#20272a";
  if (eye === 0) r(-0.6, headY + 1, 0.95, 0.55, visor);
  else if (eye === 1) {
    r(-0.85, headY + 1, 0.48, 0.48, visor);
    r(0.35, headY + 1, 0.48, 0.48, visor);
  } else r(-headW * 0.41, headY + 1, headW * 0.78, 0.4, visor);
  if (hull === 0 || hull === 3 || hull === 4) {
    worldStroke(
      [
        [x + ear * 0.8, y + headY],
        [x + ear * 1.1, y + headY - 1.5],
      ],
      "#687371",
      0.45,
    );
    r(ear * 1.1 - 0.2, headY - 1.65, 0.4, 0.4, trim);
  }
  if (wear > 0.25) r(-1.1, headY + 0.2, 0.8, 0.45, "#674134");
  if (wear > 0.55)
    worldStroke(
      [
        [x + 0.7, y + headY + 0.1],
        [x + 0.33, y + headY + 1.5],
      ],
      "#433432",
      0.45,
    );
  if (health > 0.55) halo(x, y + headY + 1, 2.2, "#54e4df35");
  if (b.carry >= 0)
    part(
      [
        [3, -5],
        [5.6, -5],
        [5.6, -1.8],
        [3, -1.8],
      ],
      cargoPaint[b.carry] ?? armor,
    );
  if (b.load) junk(x + 5, y - 3, b.load.shape);
  if ((b.phase === "work" || b.phase === "sort") && b.job && alive(b)) {
    const jid = b.job.x !== undefined ? grid(b.job.x, b.job.y) : [u + 4, v];
    const direction = jid[0] < u ? -1 : 1;
    const contactX = x + direction * 3.9,
      contactY = y - 1.25;
    worldStroke(
      [
        [x + direction * 2.4, y - 3.25],
        [contactX - direction * 0.7, contactY - 0.8],
        [contactX, contactY],
      ],
      "#a39275",
      0.85,
    );
    const cadence = Math.floor(t * 7 + b.unitId * 0.37);
    const flash = cadence % 5 !== 4;
    if (flash) {
      box(contactX - 0.4, contactY - 0.35, 0.8, 0.65, "#ffdb8d");
      // Short-lived hot fragments are emitted forward from the tip in a fan;
      // they cool to amber and fall onto the work surface.
      for (let j = 0; j < 10; j++) {
        const n = (b.unitId ?? 1) * 131 + j * 53;
        const age = (t * 5 + rand(n)) % 1;
        if (age > 0.71) continue;
        const vx = direction * (1.4 + rand(n + 3) * 4.7),
          vy = -0.7 - rand(n + 6) * 4.6;
        const sx = contactX + vx * age,
          sy = contactY + vy * age + 2.6 * age * age;
        const shade =
          age < 0.23 ? "#fff1b6" : age < 0.48 ? "#eeb75e" : "#a76339";
        worldStroke(
          [
            [sx, sy],
            [sx - vx * 0.08, sy - vy * 0.06],
          ],
          shade,
          0.46,
        );
      }
    }
  }
}
function castShadow(c) {
  if (c.site || c.t < 0 || c.pile) return;
  const [x, y] = grid(c.x, c.y);
  const silhouette = artwork(c),
    height = Math.max(4, Math.min(30, 67 - silhouette.top));
  const dx = height * 0.45,
    dy = height * 0.16;
  worldPoly(
    [
      [x - 9, y - 1],
      [x + 3, y - 3],
      [x + dx + 8, y + dy],
      [x + dx - 1, y + dy + 5],
    ],
    "#08121875",
  );
}
function groundLighting(c) {
  if (c.site || c.pile || condition(c.integrity) <= 0) return;
  const [x, y] = grid(c.x, c.y);
  const n =
    typeof networkStatus === "function" && c.t >= 0 ? networkStatus(c) : null;
  if (
    c.t >= 0 &&
    condition(c.health) > 0.15 &&
    (!n || ((!n.needsPower || n.powered) && (!n.needsPipe || n.piped)))
  ) {
    // A hooded light at the entrance projects an oval pool on the wet pavement.
    p.save();
    p.translate(x - 2, y + 1);
    p.scale(1, 0.46);
    halo(0, 0, 16, "rgba(181,173,113," + 0.46 * condition(c.health) + ")");
    p.restore();
  } else if (c.road && (c.x * 17 + c.y * 11) % 7 === 0) {
    p.save();
    p.translate(x + 3, y + 2);
    p.scale(1, 0.5);
    halo(0, 0, 11, "#af834c22");
    p.restore();
    worldStroke(
      [
        [x + 3, y + 2],
        [x + 3, y - 7],
        [x + 6, y - 7],
      ],
      "#404b4c",
      0.75,
    );
    worldStroke(
      [
        [x + 4.5, y - 7],
        [x + 6.7, y - 7],
      ],
      "#a5a28a",
      0.9,
    );
    p.fillStyle = "#eed7a5";
    p.fillRect(x + 5.1, y - 6.6, 1.4, 0.4);
  }
}
// The render uses only installed infrastructure and real source endpoints.
function segmentHealth(c, field) {
  const source =
    field === "powerLine" ? [14, 15, 16].includes(c.t) : c.t === 17;
  if (source && !c.site && !c.pile)
    return Math.min(condition(c.health), condition(c.integrity));
  return typeof c[field] === "number"
    ? Math.min(c[field], condition(c.integrity))
    : undefined;
}
function utilitySpans(land) {
  for (const c of land) {
    if (c.site || c.pile) continue;
    const [x, y] = grid(c.x, c.y);
    const power = segmentHealth(c, "powerLine"),
      pipe = segmentHealth(c, "pipeLine");
    for (const [field, health, ox, oy] of [
      ["powerLine", power, -5, -1],
      ["pipeLine", pipe, 5, 2],
    ]) {
      if (health === undefined) continue;
      for (const [a, b] of dirs.slice(0, 2)) {
        const other = deck(c.x + a, c.y + b);
        if (!other || other.site || other.pile) continue;
        const target = segmentHealth(other, field);
        if (target === undefined) continue;
        const [u, v] = grid(other.x, other.y);
        const h = Math.min(health, target);
        if (field === "powerLine") {
          const pts = [];
          for (let j = 0; j <= 8; j++) {
            let f = j / 8;
            pts.push([
              x + ox + (u - x) * f,
              y +
                oy -
                10 +
                (v - y) * f +
                (2.6 + (1 - h) * 3) * Math.sin(f * Math.PI),
            ]);
          }
          if (h === 0) {
            worldStroke(pts.slice(0, 4), "#322f2b", 0.85);
            worldStroke(pts.slice(6), "#322f2b", 0.85);
          } else {
            worldStroke(pts, "#10181f", 1.15);
            worldStroke(pts, h > 0.45 ? "#857463" : "#5d4b3e", 0.5);
          }
        } else {
          const pts = [
            [x + ox, y + oy - 1],
            [u + ox, v + oy - 1],
          ];
          if (h === 0) {
            const mx = (x + u) / 2 + ox,
              my = (y + v) / 2 + oy - 1;
            worldStroke([pts[0], [mx - 1.8, my]], "#654436", 1.8);
            worldStroke([[mx + 1.5, my + 0.3], pts[1]], "#654436", 1.8);
          } else {
            worldStroke(pts, "#131d23", 2.6);
            worldStroke(pts, h > 0.45 ? "#835b42" : "#5d4136", 1.85);
            worldStroke(pts, h > 0.45 ? "#b58a5f" : "#8a6447", 0.5);
            const mx = (x + u) / 2 + ox,
              my = (y + v) / 2 + oy - 1;
            worldStroke(
              [
                [mx - 1, my - 1.15],
                [mx + 1, my + 1.15],
              ],
              "#59473c",
              0.65,
            );
          }
        }
      }
      if (field === "powerLine") {
        worldStroke(
          [
            [x + ox, y + oy],
            [x + ox, y + oy - 10],
          ],
          "#11191e",
          1.35,
        );
        worldStroke(
          [
            [x + ox, y + oy],
            [x + ox, y + oy - 10],
          ],
          health === 0 ? "#4c4037" : "#7c6c54",
          0.65,
        );
        worldStroke(
          [
            [x + ox - 1.75, y + oy - 10],
            [x + ox + 1.75, y + oy - 10],
          ],
          "#716953",
          0.75,
        );
        box(x + ox - 1.5, y + oy - 10.75, 0.55, 0.6, "#9c9d88");
        box(x + ox + 1, y + oy - 10.75, 0.55, 0.6, "#9c9d88");
      } else {
        worldStroke(
          [
            [x + ox - 1.5, y + oy],
            [x + ox + 1.5, y + oy],
          ],
          "#252d30",
          1.3,
        );
        box(
          x + ox - 0.8,
          y + oy - 2.15,
          1.6,
          1.65,
          health === 0 ? "#5c3e30" : "#8e6b4a",
        );
        if (health === 0 && Math.floor(t * 3 + c.x + c.y) % 5 < 3) {
          for (let j = 0; j < 3; j++)
            box(
              x + ox + 1.1 + j * 0.45,
              y + oy + ((t * 2 + j * 0.4) % 1.6),
              0.45,
              0.45,
              "#77969780",
            );
        }
      }
    }
  }
}
// The same ordered scene is used by the painter and the alpha hit test.
// Objects are grounded by their feet/bases, not painted in global sprite layers.
function sceneSprites() {
  const result = [];
  for (const c of S.land)
    if (c.t >= 0 || c.site || c.pile || c.fire > 0.015) {
      const [x, y] = grid(c.x, c.y);
      result.push({
        x,
        y,
        depth: y + (c.t >= 0 && !c.site ? 5.7 : 1.5),
        kind: 0,
        c,
        paint: () => structure(c),
      });
    }
  for (const d of S.debris) {
    if (d.shoreX === undefined && d.side < 0 && !d.hooked) continue;
    const [x, y] = floatPos(d, false);
    result.push({ x, y, depth: y + 1, kind: 1, d, paint: () => scrap(d) });
  }
  for (const [i, b] of S.bots.entries()) {
    const [x0, y] = grid(b.x, b.y);
    result.push({
      x: x0,
      y,
      depth: y,
      kind: 2,
      b,
      i,
      paint: () => robot(b, i),
    });
  }
  return result.sort(
    (a, b) => a.depth - b.depth || a.kind - b.kind || a.x - b.x,
  );
}
const pickSurface = document.createElement("canvas");
pickSurface.width = pickSurface.height = 7;
const pickCtx = pickSurface.getContext("2d", { willReadFrequently: true });
function spriteHit(item, x, y) {
  const dx = x - item.x,
    dy = y - item.y;
  if (item.kind === 0 && (Math.abs(dx) > 34 || dy < -68 || dy > 10))
    return false;
  if (item.kind === 1 && (Math.abs(dx) > 17 || dy < -15 || dy > 9))
    return false;
  if (item.kind === 2 && (Math.abs(dx) > 10 || dy < -15 || dy > 5))
    return false;
  // Render exactly this sprite with the current scale/position into a tiny
  // isolated surface centered on the requested point. Transparent pixels
  // cannot win over a behind object. Wispy smoke and halos are not hit targets.
  const main = p,
    density = renderDensity;
  try {
    p = pickCtx;
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.clearRect(0, 0, 7, 7);
    p.imageSmoothingEnabled = false;
    p.setTransform(
      density,
      0,
      0,
      density,
      3.5 - x * density,
      3.5 - y * density,
    );
    item.paint();
    if (item.kind === 0 && item.c.fire > 0.015) hazardFire(item.c);
    return p.getImageData(3, 3, 1, 1).data[3] >= 150;
  } finally {
    p = main;
  }
}
function draw() {
  p.setTransform(
    renderDensity,
    0,
    0,
    renderDensity,
    X * renderDensity,
    Y * renderDensity,
  );
  sea();
  let land = S.land.slice().sort((a, b) => a.x + a.y - b.x - b.y);
  S.debris
    .filter((d) => d.shoreX === undefined && d.side < 0 && !d.hooked)
    .forEach(scrap);
  for (const c of land)
    edges(c, (a, b, u, v, front) => cliff(c, a, b, u, v, true, front));
  for (const c of land)
    if (c.born === undefined)
      edges(
        c,
        (a, b, u, v, front) => {
          if (front) cliff(c, a, b, u, v);
        },
        true,
      );
  land.forEach(foundation);
  shoreRubble(land);
  land.forEach(ground);
  land.forEach(hazardGround);
  land.forEach(castShadow);
  land.forEach(groundLighting);
  utilitySpans(land);
  sceneSprites().forEach((item) => {
    item.paint();
    if (item.kind === 0) hazardFire(item.c);
  });
  const rain = weatherSeverity();
  for (
    let i = 0;
    i < ((w * h) / 760) * (rain < 0.2 ? 0.07 : 0.42 + rain * 1.7);
    i++
  ) {
    let x = ((rand(i) * w + w - ((t * 22) % w)) % w) - X,
      y = ((rand(i * 17 + 37) * h + t * 87) % h) - Y;
    worldStroke(
      [
        [x, y],
        [x - 1.2 - rain * 2.7, y + 3.5 + rain * 5],
      ],
      rain > 0.65 ? "#a5b5a62e" : "#8da39c24",
      0.35,
    );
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
    else migrateArchitecture();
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
  "Generates power from wind",
  "Generates power from daylight",
  "Generates power from wave motion",
  "Supplies industrial water",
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
function utilityInfo(c) {
  const network = typeof networkStatus === "function" ? networkStatus(c) : null;
  if (!network) return [];
  const text = [];
  if (network.needsPower)
    text.push(
      "Power / " +
        (network.powered
          ? "Online"
          : network.powerConnected
            ? "Insufficient"
            : "Disconnected"),
    );
  if (network.needsPipe)
    text.push("Water / " + (network.piped ? "Supplied" : "Disconnected"));
  if ([14, 15, 16].includes(c.t))
    text.push(
      "Power output / " + Math.round((network.generation ?? 0) * 10) / 10,
    );
  if (c.t === 17)
    text.push("Water intake / " + (operational(c) ? "Online" : "Offline"));
  if (typeof c.powerLine === "number")
    text.push("Cable / " + percent(c.powerLine));
  if (typeof c.pipeLine === "number")
    text.push("Pipe / " + percent(c.pipeLine));
  return text;
}
function hazardInfo(c) {
  const result = [];
  if ((c.fire ?? 0) > 0.015) result.push("Fire / " + percent(c.fire));
  if ((c.weeds ?? 0) > 0.03) result.push("Growth / " + percent(c.weeds));
  if ((c.contamination ?? 0) > 0.03)
    result.push("Pollution / " + percent(c.contamination));
  if ((c.stormDamage ?? 0) > 0.02)
    result.push("Storm damage / " + percent(c.stormDamage));
  return result;
}
let pointer = null;
function identify(e) {
  if (e.target === statusBox) {
    return [
      "Colony / AI " + level(),
      liveBots().length + " active / " + S.placed + " built",
      S.land.filter((c) => c.road && !c.site).length + " road plates",
      ...(S.weather ? ["Weather / " + S.weather.phase] : []),
    ];
  }
  let x = (e.x * w) / innerWidth - X,
    y = (e.y * h) / innerHeight - Y;
  for (const item of sceneSprites().reverse()) {
    if (!spriteHit(item, x, y)) continue;
    if (item.kind === 2) {
      const { b, i } = item;
      let state =
        b.phase === "sort"
          ? "Processing junk"
          : b.phase === "return"
            ? "Transporting"
            : {
                dump: "Dumping rejected load",
                clear: "Clearing a heap",
                haul:
                  b.phase === "work"
                    ? "Recovering salvage"
                    : "Heading to shore",
                build: "Constructing",
                fabricate: "Building new unit",
                repair: "Repairing equipment",
                refine: "Recycling",
                extend: "Building a deck plate",
                pave: "Paving a road",
                retreat: "Returning",
                powerline: "Installing power cables",
                pipeline: "Laying supply pipe",
                utilityRepair: "Repairing utilities",
                extinguish: "Extinguishing fire",
                clearGrowth: "Clearing overgrowth",
                decontaminate: "Cleaning contamination",
              }[b.job?.kind] || "Surveying shoreline";
      return [
        "Unit " +
          String(b.unitId ?? i + 1).padStart(2, "0") +
          " / " +
          b.look.name,
        !alive(b) ? "Disabled" : S.ended ? "Stranded" : state,
        "Condition / " + percent(b.health),
      ];
    }
    if (item.kind === 1) {
      const d = item.d;
      return [
        d.shoreX !== undefined ? "Shore salvage" : "Drifting junk",
        d.hooked ? "Recovering" : d.claimed ? "Recovery planned" : "Unclaimed",
        "Contents unknown",
        ...hazardInfo(d),
      ];
    }
    const c = item.c;
    if (c.pile)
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
        ...hazardInfo(c),
      ];
    if (c.site)
      return [
        "Work site",
        c.t < 0 ? "Deck extension" : plans[c.t]?.[0] + " / " + c.look?.name,
        "Under construction",
        ...(c.t >= 0 ? buildRecipe(c.t) : ["Build / 1 reclaimed plate"]),
        ...hazardInfo(c),
      ];
    if (c.t < 0)
      return [
        (c.road ? "Road" : "Deck") + " / " + c.x + " / " + c.y,
        "Integrity / " + percent(c.integrity),
        ...utilityInfo(c),
        ...hazardInfo(c),
      ];
    return [
      (plans[c.t]?.[0] ?? "Machine") + " / " + (c.look?.name ?? "Industrial"),
      descriptions[c.t] ?? "Processes salvage",
      (operational(c) && route(depot, c) ? "Online" : "Offline") +
        " / " +
        percent(c.health),
      ...utilityInfo(c),
      ...hazardInfo(c),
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
  let sorted = S.land.slice().sort((a, b) => b.x + b.y - a.x - a.y);
  // Deck surface physically overlays uncollectable wreckage below the water.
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
      ...utilityInfo(c),
      ...hazardInfo(c),
    ];
  if (wrecks.some(([u, v]) => Math.abs(x - u) < 20 && Math.abs(y - v) < 7))
    return ["Sunken wreckage", "Below the waterline", "Out of reach"];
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
    Math.max(
      4,
      Math.min(
        innerHeight - info.offsetHeight - 4,
        pointer.y < info.offsetHeight + 25
          ? pointer.y + 23
          : pointer.y - info.offsetHeight - 18,
      ),
    ) + "px";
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
