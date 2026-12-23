// Independent art stream: changing a design never changes the tide or the AI.
function stream(seed) {
  let n = seed >>> 0;
  return (limit) => {
    n = (n + 0x9e3779b9) >>> 0;
    let a = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
    a = Math.imul(a ^ (a >>> 15), 0x735a2d97);
    return ((a ^ (a >>> 15)) >>> 0) % limit;
  };
}
const styles = [
  ["#151920", "#303239", "#58544e", "#96816a", "#ce6934", "#ffbf73"],
  ["#121a1d", "#253336", "#425656", "#76877a", "#b79a53", "#f3cf85"],
  ["#1c1518", "#392729", "#67413a", "#9d6b4e", "#c14022", "#ff9b4e"],
  ["#131823", "#2b303c", "#494d56", "#7e8384", "#be5b32", "#ffb971"],
  ["#181b1a", "#303329", "#50533c", "#828361", "#ad7729", "#e6c165"],
  ["#1b1716", "#3e3027", "#6e472c", "#996a40", "#cc7033", "#ffc36c"],
];
const callSigns = [
  "Pip",
  "Kite",
  "Ox",
  "Nix",
  "Ash",
  "Ivy",
  "Rook",
  "Dot",
  "Lynx",
  "Tug",
  "Moth",
  "Sol",
  "Puck",
  "Bolt",
  "Hex",
  "Mica",
];
let prints = new WeakMap();
function beginDesigns(seed) {
  let pick = stream(seed);
  S.art = {
    seed,
    theme: pick(styles.length),
    serial: 0,
    seen: {},
    forms: {},
    hulls: [],
    decks: [],
  };
  prints = new WeakMap();
  for (let c of S.land) designTile(c);
  for (let b of S.bots) designBot(b);
}
function unused(pick, count, used) {
  if (used.length >= count) throw new Error("No unused designs remain");
  let i = pick(count);
  while (used.includes(i)) i = (i + 1) % count;
  used.push(i);
  return i;
}
function designBot(b) {
  const a = S.art,
    used = S.bots
      .filter((other) => other !== b && other.look)
      .map((other) => other.look.hull),
    pick = stream(a.seed ^ Math.imul(181 + (b.unitId ?? S.bots.length), 84749));
  const hull = unused(pick, 6, used);
  a.hulls = used;
  let n = pick(callSigns.length);
  while (S.bots.some((other) => other.look?.name === callSigns[n]))
    n = (n + 1) % callSigns.length;
  b.look = {
    hull,
    name: callSigns[n],
    tone: (a.theme + hull + 1) % 6,
    eye: pick(3),
    leg: pick(2),
    ear: pick(2) ? 1 : -1,
  };
}
function designTile(c) {
  const a = S.art,
    serial = ++a.serial,
    pick = stream(a.seed ^ Math.imul(serial, 0x85ebca6b));
  if (c.t < 0) {
    if (a.decks.length < 16) {
      c.look = { deck: unused(pick, 16, a.decks), tone: pick(3) };
    } else {
      // Coordinates and a persistent serial make new plates distinctive without a finite deck pool.
      c.look = { deck: 16 + serial, tone: pick(3) };
    }
    return;
  }
  // Check the rendered outline, not merely the recipe. Keep retired outlines too.
  for (let attempt = 0; attempt < 256; attempt++) {
    let seed = pick(0xffffffff);
    const image = renderDesign(c.t, seed, a.theme);
    const { shape, ink, form } = image;
    if (
      a.seen[shape] ||
      a.seen[ink] ||
      (attempt < 12 && a.forms[c.t]?.includes(form))
    )
      continue;
    let forms = (a.forms[c.t] ??= []);
    forms.push(form);
    if (forms.length > 5) forms.shift();
    const name = callSigns[pick(16)] + " " + serial;
    a.seen[shape] = true;
    a.seen[ink] = true;
    c.look = { seed, name };
    prints.set(c.look, image);
    return true;
  }
  return false;
}
function artwork(c) {
  if (!prints.has(c.look))
    prints.set(c.look, renderDesign(c.t, c.look.seed, S.art.theme));
  return prints.get(c.look);
}
function renderDesign(type, seed, theme) {
  const pick = stream(seed);
  const form = pick(8),
    tone = styles[theme],
    metal = styles[pick(3) ? theme : pick(6)];
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 80;
  const q = canvas.getContext("2d", { willReadFrequently: true });
  q.imageSmoothingEnabled = false;
  const width = 30 + pick(15),
    height =
      ([17, 9, 13, 7, 11, 12, 17, 25, 8, 7, 13, 18, 15, 28][type] ?? 13) +
      pick(8);
  const shell = tile(form, pick(8192) / 1024);
  q.drawImage(
    shell,
    0,
    38,
    64,
    36,
    32 - Math.floor(width / 2),
    67 - height,
    width,
    height + 4,
  );
  // Remap the locally decoded shell to four flat material shades.
  const base = q.getImageData(0, 0, 64, 80),
    d = base.data;
  const rgb = metal
    .slice(0, 4)
    .map((k) => [1, 3, 5].map((i) => parseInt(k.slice(i, i + 2), 16)));
  let top = 67;
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3]) {
      top = Math.min(top, Math.floor(i / 256));
      const value = d[i];
      d.set(rgb[value < 51 ? 0 : value < 108 ? 1 : value < 183 ? 2 : 3], i);
    }
  q.putImageData(base, 0, 0);
  const dark = "#0a1520",
    lit = tone[4],
    bright = tone[5],
    side = pick(2) ? 1 : -1;
  const rect = (x, y, w, h, k) => {
    q.fillStyle = k;
    q.fillRect(x, y, w, h);
  };
  function stroke(x, y, u, v, k) {
    let len = Math.max(1, Math.abs(u - x), Math.abs(v - y));
    for (let i = 0; i <= len; i++)
      rect(
        Math.round(x + ((u - x) * i) / len),
        Math.round(y + ((v - y) * i) / len),
        1,
        1,
        k,
      );
  }
  const x = 32 + side * pick(4);
  // Anchor equipment to the actual roof after interpolation and scaling.
  let y = top;
  while (y < 66 && !d[(y * 64 + x) * 4 + 3]) y++;
  y += 2;
  const crown = pick(3);
  const pole = (u, h, w) => {
    rect(u, y - h, w, h + 1, metal[1]);
    rect(u, y - h, 1, h + 1, metal[3]);
    rect(u, y - h, w, 2, lit);
    if (w >= 3) {
      rect(u + w - 1, y - h + 2, 1, h - 1, metal[0]);
      rect(u + 1, y - h + 4, w - 2, 1, metal[2]);
      if ([1, 4, 11].includes(type)) {
        rect(u - 1, y - h - 1, w + 2, 2, metal[0]);
        rect(u, y - h - 1, w, 1, metal[3]);
        rect(u, y - 5, w, 1, metal[3]);
      }
    }
  };
  // One strong roof feature per function. Avoid tiled windows and greeble noise.
  switch (type) {
    case 0:
    case 7: {
      const h = (type === 7 ? 14 : 8) + pick(11);
      pole(x - 1, h, 3);
      if (crown === 0) stroke(x, y - h + 3, x - side * 7, y, metal[2]);
      if (crown === 1) {
        pole(x + side * 5, h - 3, 2);
        rect(x - 5, y - h + 4, 11, 1, metal[2]);
      }
      if (crown === 2) rect(x - 4, y - h + 5, 9, 2, metal[2]);
      rect(x, y - h - 1, 1, 2, bright);
      break;
    }
    case 1:
    case 4: {
      const count = 1 + pick(3);
      for (let j = 0; j < count; j++)
        pole(
          x - 2 + 5 * j - 2 * (count - 1),
          7 + pick(12),
          count === 1 ? 6 : 4,
        );
      break;
    }
    case 2: {
      const h = 10 + pick(7),
        len = 15 + pick(8),
        z = y - h;
      pole(x - 1, h, 4);
      stroke(x, z - 6, x + len - 2, z, metal[3]);
      stroke(x, z - 6, x - 7, z, metal[2]);
      // Steel truss boom, counterweight, trolley and suspended hook.
      rect(x - 8, z, len + 9, 1, metal[3]);
      rect(x - 8, z + 3, len + 9, 1, metal[2]);
      for (let j = -6; j < len - 1; j += 4)
        stroke(x + j, z, x + j + 3, z + 3, j % 8 === 2 ? metal[3] : lit);
      rect(x - 8, z, 6, 5, metal[1]);
      rect(x - 7, z + 1, 4, 1, metal[3]);
      rect(x + len - 2, z + 3, 4, 2, metal[1]);
      rect(x + len, z + 5, 1, h - 3, metal[3]);
      rect(x + len - 1, y + 1, 3, 3, metal[2]);
      rect(x + len - 1, y + 2, 1, 1, bright);
      break;
    }
    case 3: {
      let r = 4 + pick(4);
      if (crown === 1) {
        pole(x - 2, 7, 5);
        rect(x - 5, y - 6, 11, 2, metal[3]);
        break;
      }
      if (crown === 2) {
        pole(x - 4, 5, 3);
        pole(x + 2, 5, 3);
        break;
      }
      rect(x - r, y - 4, r * 2, 6, dark);
      rect(x - r, y - 3, 2 * r, 2, lit);
      for (let i of [-r, r - 1]) rect(x + i, y - 6, 2, 8, metal[2]);
      break;
    }
    case 5: {
      let span = 6 + pick(5);
      pole(x, 8, 2);
      if (crown === 1) {
        pole(x - 1, 13, 3);
        rect(x - 5, y - 11, 11, 2, lit);
        break;
      }
      if (crown === 2) {
        stroke(x - 6, y - 13, x, y - 6, metal[3]);
        stroke(x + 6, y - 13, x, y - 6, metal[3]);
        break;
      }
      for (let j = 0; j < 5; j++)
        rect(x - span + j, y - 10 + j, 2 * span - 2 * j, 1, metal[3]);
      stroke(x, y - 7, x + side * 5, y - 14, lit);
      break;
    }
    case 6: {
      if (crown === 1) {
        pole(x + side * 3, 8, 3);
        break;
      }
      if (crown === 2) {
        rect(x - 6, y - 2, 13, 3, metal[1]);
        rect(x - 5, y - 2, 10, 1, bright);
        break;
      }
      let r = 3 + pick(3);
      rect(x - r, y - 5, r * 2, 6, metal[1]);
      rect(x - r, y - 5, r * 2, 2, metal[3]);
      rect(x - r + 1, y - 2, r, 1, bright);
      break;
    }
    case 8:
    case 9: {
      const acid = type === 9;
      rect(x - 7, y - 4, 14, 6, dark);
      rect(x - 6, y - 3, 12, 4, acid ? "#bac84c" : metal[2]);
      if (acid) pole(x + 5, 8, 2);
      else for (let j = -5; j < 6; j += 3) rect(x + j, y - 3, 1, 4, dark);
    }
  }
  // Distinct material-processing silhouettes, not color swaps of old buildings.
  if (type === 10) {
    // Gridded sorting glass under sloped canopy.
    rect(x - 9, y - 7, 18, 9, dark);
    for (let i = -8; i < 9; i += 4) {
      rect(x + i, y - 6, 3, 7, "#49767c");
      rect(x + i, y - 6, 2, 1, "#94c7bc");
    }
    stroke(x - 11, y - 9, x + 10, y - 9, metal[3]);
    pole(x + 10, 11, 2);
  } else if (type === 11) {
    // Alloy works: refractory pressure vessels linked by feedstock piping.
    for (let i of [-7, 4]) {
      const h = 9 + pick(8);
      rect(x + i, y - h, 6, h + 2, dark);
      rect(x + i + 1, y - h + 1, 4, h, metal[2]);
      rect(x + i + 1, y - h, 4, 2, metal[3]);
      rect(x + i + 2, y - h + 4, 2, 4, "#d8793b");
    }
    stroke(x - 5, y - 2, x + 6, y - 2, metal[3]);
    pole(x + 9, 14 + pick(4), 3);
  } else if (type === 12) {
    // Circuit press: clean-room fabrication conduit and rastered indicator wall.
    rect(x - 9, y - 8, 18, 9, metal[1]);
    rect(x - 8, y - 7, 16, 2, "#91a99f");
    for (let i = -7; i <= 6; i += 3) {
      rect(x + i, y - 4, 2, 3, dark);
      rect(x + i, y - 4, 1, 1, i % 2 ? "#64aaa2" : "#bd925b");
    }
    pole(x - 9, 10, 3);
    stroke(x - 7, y - 10, x + 9, y - 10, metal[2]);
  } else if (type === 13) {
    // A tide-gauge tower has a tall instrument column and two angled sensor heads.
    pole(x - 2, 13 + pick(11), 5);
    stroke(x - 14, y - 10, x + 13, y - 17, metal[3]);
    rect(x - 14, y - 11, 5, 2, "#6cb6b0");
    rect(x + 10, y - 18, 5, 2, "#bba075");
    rect(x - 4, y - 7, 9, 3, metal[1]);
  }
  // Secondary process hardware is physically attached to the primary roof.
  // A few recognizable silhouettes matter more than repeated detail.
  if (type === 0 || type === 7) {
    // Servo-driven dish on a small raised bracket.
    const u = x - 10 * side,
      z = y - 5;
    rect(u - 1, z, 3, 5, metal[1]);
    stroke(u - 6, z - 5, u + 4, z - 2, metal[3]);
    stroke(u - 5, z - 4, u, z, metal[2]);
    stroke(u + 4, z - 2, u, z, metal[2]);
    rect(u - 1, z - 5, 2, 2, metal[3]);
    stroke(u, z - 4, u + 3, z - 8, metal[2]);
  } else if ([1, 4, 11].includes(type)) {
    // Flue manifold with access hatch and a stepped exhaust duct.
    rect(x - 7, y - 3, 14, 4, metal[0]);
    rect(x - 6, y - 3, 12, 1, metal[3]);
    rect(x + 5, y - 7, 4, 5, metal[2]);
    rect(x + 6, y - 8, 2, 1, metal[3]);
  } else if (type === 6) {
    // Bolted roof-mounted air handler and two distinct cabin stacks.
    rect(x - 10, y - 5, 8, 6, metal[0]);
    rect(x - 9, y - 6, 6, 2, metal[3]);
    for (let j = 0; j < 3; j++) rect(x - 8 + j * 2, y - 3, 1, 3, metal[2]);
    rect(x + 4, y - 7, 5, 7, metal[1]);
    rect(x + 5, y - 8, 3, 1, metal[3]);
  } else if (type === 8 || type === 9) {
    // Feed lines frame the actual processing trough; acid remains visible.
    stroke(x - 8, y - 3, x - 8, y - 9, metal[3]);
    stroke(x - 8, y - 9, x - 3, y - 9, metal[2]);
    stroke(x - 3, y - 9, x - 3, y - 5, metal[2]);
    rect(x - 10, y - 4, 3, 5, metal[0]);
    rect(x + 7, y - 1, 3, 5, metal[1]);
    if (type === 9) rect(x - 4, y - 2, 7, 1, "#8d9d50");
  }
  // Model the shell as a used industrial module: roof parapets, recessed
  // service hatches, mounting flanges and role-specific external equipment.
  // The decoded shell clips the facade work, so nothing floats outside it.
  const solid = (u, v) =>
    u >= 0 && u < 64 && v >= 0 && v < 80 && d[(v * 64 + u) * 4 + 3] > 0;
  const panelPixel = (u, v, k) => {
    if (solid(u, v)) rect(u, v, 1, 1, k);
  };
  // Read the sloping shell profile and add its shadow line & rim highlights.
  for (let u = 11; u < 53; u++) {
    let first = top;
    while (first < 67 && !solid(u, first)) first++;
    if (first < 66) {
      panelPixel(u, first, metal[3]);
      panelPixel(u, first + 1, metal[2]);
      if (first + 3 < 63) panelPixel(u, first + 3, metal[1]);
    }
  }
  // Readable access modules with a lip and darker interior. Different roles
  // expose different service hardware; no decorative checkerboard of lights.
  const aperture = (u, v, w, h, insert) => {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        panelPixel(
          u + i,
          v + j,
          j === 0
            ? metal[3]
            : i === 0 || j === h - 1 || i === w - 1
              ? dark
              : insert,
        );
  };
  for (let u = 14; u <= 49; u += 8) {
    if (!solid(u, 55) || !solid(u + 5, 63)) continue;
    if ([0, 5, 7, 12, 13].includes(type)) {
      aperture(u, 55, 7, 7, metal[1]);
      panelPixel(u + 2, 57, "#617b7a");
      panelPixel(u + 3, 57, "#617b7a");
      panelPixel(u + 4, 60, metal[3]);
    } else if ([1, 4, 8, 11].includes(type)) {
      aperture(u, 54, 7, 9, dark);
      for (let j = 56; j < 62; j += 2)
        for (let i = 1; i < 6; i++) panelPixel(u + i, j, metal[2]);
    } else if (type === 6) {
      aperture(u, 55, 7, 7, metal[1]);
      for (let i = 1; i < 6; i++)
        panelPixel(u + i, 57, i === 3 ? dark : "#b4ac89");
      panelPixel(u + 5, 60, metal[3]);
    } else {
      aperture(u, 55, 7, 7, metal[2]);
      panelPixel(u + 1, 57, metal[3]);
      panelPixel(u + 5, 60, dark);
      panelPixel(u + 4, 60, dark);
    }
    panelPixel(u, 64, metal[3]);
    panelPixel(u + 6, 64, metal[0]);
  }
  // Structural service plinth, diagonal side of access platform and bolts.
  let left = 20,
    right = 43;
  for (let i = 8; i < 56; i++)
    if (solid(i, 64)) {
      left = Math.min(left, i);
      right = Math.max(right, i);
    }
  rect(left, 64, right - left + 1, 3, metal[0]);
  rect(left + 1, 64, Math.max(1, right - left - 1), 1, metal[3]);
  for (let i = left + 3; i < right; i += 6) rect(i, 65, 1, 1, metal[2]);
  // Side-mounted utilities: low-profile steel equipment enclosed at the base.
  const sideX = side > 0 ? right - 6 : left;
  if ([1, 4, 9, 11].includes(type)) {
    // Cylindrical pressure receiver, pipe elbow, horizontal safety band.
    rect(sideX, 56, 7, 8, dark);
    rect(sideX + 1, 55, 5, 8, metal[2]);
    rect(sideX + 2, 54, 3, 1, metal[3]);
    rect(sideX + 1, 58, 5, 1, metal[3]);
    rect(sideX + 3, 51, 2, 4, metal[1]);
    rect(sideX + 3 + (side < 0 ? -3 : 0), 51, 4, 1, metal[3]);
  } else if ([2, 3, 8, 10].includes(type)) {
    // Power pack with cable cover and ladder on loading machinery.
    rect(sideX, 57, 7, 7, metal[0]);
    rect(sideX + 1, 57, 5, 1, metal[3]);
    for (let j = 59; j <= 62; j++)
      rect(sideX + 2, j, 3, 1, j % 2 ? metal[1] : metal[2]);
  } else {
    rect(sideX + 1, 56, 5, 8, dark);
    rect(sideX + 2, 57, 3, 5, metal[2]);
    rect(sideX + 2, 57, 3, 1, metal[3]);
    rect(sideX + 3, 61, 1, 1, metal[0]);
  }
  // Central hatch and one task light, kept at a believable height.
  const slit = 2 + pick(4);
  rect(29, 60, slit + 2, 4, dark);
  rect(30, 60, slit, 1, type === 4 ? "#ffa143" : bright);
  rect(30, 62, 1, 2, metal[2]);
  const pix = q.getImageData(0, 0, 64, 80).data;
  let shape = 2166136261,
    ink = 2166136261;
  for (let i = 0; i < pix.length; i++) {
    ink = Math.imul(ink ^ pix[i], 16777619);
    if (i % 4 === 3) shape = Math.imul(shape ^ pix[i], 16777619);
  }
  return {
    canvas,
    form,
    shape: "s" + (shape >>> 0),
    ink: "i" + (ink >>> 0),
    pix,
    top,
    x,
  };
}
