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
      im.data.set([3 + f * 9, 8 + f * 38, 16 + f * 48, 255], i);
    }
  q.putImageData(im, 0, 0);
  for (let i = 1; i < w * h * 0.031; i++) {
    let x = rand(i) * w,
      y = rand(i * 17 + 37) * h,
      n = rand(i * 11) * 9;
    q.fillStyle = i % 3 ? "#00061236" : "#4c97ae14";
    q.fillRect(x | 0, y | 0, 1 + (n | 0), 1);
    q.fillRect((x + n) | 0, (y - 1) | 0, 1 + ((n * 0.6) | 0), 1);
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
        f > 0.92 ? "#5e9aa62a" : "#49819318",
      );
      box(x - 2, y + 1, 3, 1, "#5b9dae15");
    }
    if (i % 37 === 0 && f < -0.88)
      ring(x, y, Math.round(1 + (0.12 - Math.abs(f + 1)) * 39), "#4b9caf3d");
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
      box(u, a, (j % 6) + 1, 1, glow ? "#ec772b" : "#48b4cb");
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
      box(i, z + 12, 1, 1, "#346273");
      if (front) {
        box(
          i,
          z,
          1,
          10,
          j % 4 === 0 ? "#08111b" : u < a ? "#283441" : "#1b2330",
        );
        box(i, z + 6, 1, 1, "#0c151f");
        if (j % 7 === 0) box(i, z + 2, 1, 7, "#3f4145");
      }
    }
    if (front) {
      let k = (c.x + c.y) % 2 === 0 ? "#fa8535" : "#52cad8";
      box((a + u) / 2 - 2, (v + b) / 2 + 3, 5, 2, "#080f19");
      lamp((a + u) / 2, (v + b) / 2 + 3, k, 6);
    }
  });
}
function ground(c) {
  let [x, y] = grid(c.x, c.y),
    n = c.x * 97 + 21 * c.y;
  diamond(x, y, ["#45535a", "#394953", "#3f5057"][Math.floor(rand(n) * 3)]);
  for (let j = 0; j < 64; j++) {
    let v = Math.round(rand(n + j * 3) * 12 - 6),
      u = Math.round((rand(n + j * 4) - 0.5) * (28 - 4 * Math.abs(v)));
    box(
      x + u,
      y + v,
      2,
      1,
      ["#52636a", "#273844", "#344752", "#5a5956"][j % 4],
    );
  }
  for (let [a, b] of dirs)
    if (deck(c.x + a, c.y + b)) {
      let u = x + (a - b) * 9,
        v = y + (a + b) * 4.5;
      for (let z = -1; z <= 1; z++)
        line(x, y + z, u, v + z, z === 0 ? "#485562" : "#28333d");
      if ((c.x - c.y) % 2 === 0) line(x, y, u, v, "#aa7747");
    }
  edges(c, (a, b, u, v) => {
    line(a, b, u, v, "#101922");
    line(a, b - 1, u, v - 1, "#71828b");
    for (let j = 1; j < 16; j += 4)
      box(a + ((u - a) * j) / 16, b + ((v - b) * j) / 16 - 1, 2, 1, "#ee9f43");
  });
  if (c.t === -1 && n % 3 === 0) {
    box(x - 7, y - 4, 8, 5, "#2b2327");
    box(x - 7, y - 5, 8, 2, "#956043");
    box(x - 6, y - 3, 2, 3, "#704132");
  }
}
function structure(c) {
  let [x, y] = grid(c.x, c.y);
  if (c.site) {
    box(x - 5, y - 5, 11, 6, "#101c28");
    for (let j = -4; j <= 4; j += 4) box(x + j, y - 6, 2, 6, "#de883e");
    return;
  }
  if (c.pile) return dump(c, x, y);
  if (c.t >= 8) return machine(c, x, y);
  if (c.t < 0) return;
  p.drawImage(tile(c.t, c.s), x - 32, y - 67);
  if (c.t === 0 || c.t === 7) {
    if (Math.sin(3 * t) > -0.3) lamp(x - 2, y - (c.t ? 63 : 49), "#ff3116", 9);
    if (!c.t) halo(x, y - 22, 13, "#34d0f47a");
  }
  if (c.t === 2) lamp(x + 26, y - 31, "#f9532a", 7);
  if (c.t === 1 || c.t === 4) {
    for (let j = 0; j < 42; j++) {
      let a = (t * 0.22 + j * 0.057) % 1,
        f = j % 2;
      let xx = x + (f ? 2 : -6) - a * 20 + Math.sin(a * 7 + j) * a * 5,
        yy = y - (c.t === 1 ? (f ? 31 : 39) : 37) - a * 32;
      box(
        xx,
        yy,
        2 + Math.floor(6 * a),
        2 + Math.floor(4 * a),
        "rgba(98,127,141," + 0.17 * (1 - a) + ")",
      );
    }
  }
  if (c.t === 3) {
    let a = t * 3 + c.s;
    box(x - 2 + Math.cos(a) * 4, y - 13 + Math.sin(a) * 2, 2, 1, "#ffb06d");
  }
  if (c.t === 4) halo(x - 4, y - 4, 14, "#ff87267a");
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
function machine(c, x, y) {
  let acid = c.t === 9,
    glow = acid ? "#bdde61" : "#ff8642";
  box(x - 11, y - 14, 22, 15, "#111823");
  for (let i = -10; i <= 10; i++) {
    let z = y - Math.floor(Math.abs(i) / 2);
    box(
      x + i,
      z - 10,
      1,
      13,
      i % 4 === 0 ? "#1a2732" : i < 0 ? "#665249" : "#403942",
    );
  }
  diamond(x, y - 12, "#414854");
  box(x - 9, y - 15, 18, 8, "#161c24");
  if (acid) {
    box(x - 8, y - 14, 16, 6, "#586e34");
    for (let i = 0; i < 7; i++)
      box(x - 7 + 2 * i, y - 12 + Math.sin(t * 3 + i), 2, 2, glow);
    for (let i of [-9, 7]) {
      box(x + i, y - 22, 3, 12, "#728086");
      box(x + i, y - 20, 3, 2, "#34383f");
    }
    for (let j = 0; j < 5; j++)
      box(x - 6 + j * 3, y - 14 - ((t * 5 + j * 3) % 10), 1, 1, glow);
  } else {
    for (let i = 0; i < 6; i++) {
      box(x - 8 + i * 3, y - 14, 2, 6, "#777474");
      box(x - 8 + i * 3, y - 14 + ((t * 5 + i) % 5), 2, 1, "#bbbab3");
    }
    for (let i = -8; i <= 8; i += 4)
      line(x + i, y - 7, x + i + 2, y - 9, "#eba642");
  }
  lamp(x, y - 2, glow, 7);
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
  let step = b.path.length ? Math.round(Math.sin(t * 19)) : 0;
  box(x - 5, y, 10, 2, "#101623");
  box(x - 3, y - 2, 2, 3 + step, "#88949c");
  box(x + 1, y - 2, 2, 3 - step, "#88949c");
  box(x - 4, y - 7, 8, 6, "#0b1620");
  box(x - 3, y - 6, 6, 4, "#cf7434");
  box(x - 5, y - 5, 2, 3, "#cbdada");
  box(x + 3, y - 5, 2, 3, "#cbdada");
  box(x - 5, y - 12, 10, 6, "#0c1a27");
  box(x - 4, y - 12, 8, 5, "#deebdf");
  box(x - 3, y - 13, 6, 1, "#94aeb4");
  box(x - 3, y - 10, 6, 3, "#102332");
  box(x - 2, y - 9, 4, 1, "#6cffff");
  halo(x, y - 9, 6, "#53f7ff55");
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
    line(x, y, x - 1, y + 3, "#9bced41c");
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
        S.bots.length +
        (S.bots.length === 1 ? " UNIT" : " UNITS");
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
  "Improves intercepts",
  "Improves crew speed",
  "Speeds construction",
  "Breaks compacted junk",
  "Dissolves fused junk",
];
const heights = [49, 39, 32, 17, 42, 49, 54, 64, 20, 22];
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
      S.bots.length + " units / " + S.placed + " built",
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
                refine: "Recycling",
                retreat: "Returning",
              }[b.job?.kind] || "Scanning currents";
      return [
        "Unit 0" + (i + 1),
        S.ended ? "Stranded" : state,
        b.load
          ? "Unsorted cargo"
          : b.job?.kind === "build"
            ? plans[b.job.t][0]
            : "Next / " + plans[S.next][0],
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
  let sorted = S.land.slice().sort((a, b) => b.x + b.y - a.x - a.y);
  for (let c of sorted) {
    let [u, v] = grid(c.x, c.y),
      dx = Math.round(x - u),
      dy = Math.round(y - v);
    if (Math.abs(dx) > 15 || dy > 6) continue;
    if (c.pile && dy >= -18)
      return [
        c.pile.need === 8 ? "Compacted heap" : "Fused heap",
        "Path blocked",
        "Needs / " + plans[c.pile.need][0],
      ];
    if (c.site && dy >= -9)
      return ["Work site", plans[c.t][0], "Under construction"];
    if (c.t < 0 || c.site || dy < -heights[c.t] - 2) continue;
    if (
      c.t < 8 &&
      !tile(c.t, c.s)
        .getContext("2d")
        .getImageData(dx + 32, dy + 67, 1, 1).data[3]
    )
      continue;
    return [
      plans[c.t][0],
      descriptions[c.t],
      route(depot, c) ? "Online" : "Access blocked",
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
      S.land.filter((c) => c.pile).length + " heaps on deck",
    ];
}
function inspect() {
  ending.hidden = !S.ended;
  if (S.ended) {
    let q = ending.getContext("2d");
    plate(q, 0, 0, 148, 38);
    letters(q, "COLONY STRANDED", 10, 7, "#ff995d");
    letters(q, "NO ROUTE TO THE WATER", 10, 16, "#d8e6ee");
    letters(
      q,
      S.placed + " BUILT / " + S.picked + " PROCESSED",
      10,
      25,
      "#91b9bc",
    );
    ending.setAttribute(
      "aria-label",
      "Colony stranded. No route to the water.",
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
