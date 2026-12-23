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
    version: 2,
    styleRevision: 4,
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
function migrateArchitecture() {
  if (S.art.version === 2 && S.art.styleRevision === 4) return;
  // Earlier saves retain their design identities and retired signatures.
  for (const c of S.land)
    if (c.t >= 0 && c.look?.seed !== undefined) {
      const art = artwork(c);
      S.art.seen[art.shape] = true;
      S.art.seen[art.ink] = true;
    }
  S.art.version = 2;
  S.art.styleRevision = 4;
}
function renderDesign(type, seed, theme) {
  const pick = stream(seed);
  const form = pick(8);
  // Retain the learned shell as a source of proportion and silhouette.
  const shell = tile(form, pick(8192) / 1024);
  const pixels = shell.getContext("2d").getImageData(0, 38, 64, 36).data;
  let occupied = 0,
    left = 63,
    right = 0,
    upper = 35;
  for (let i = 3; i < pixels.length; i += 4)
    if (pixels[i] > 127) {
      const k = (i - 3) / 4,
        x = k % 64,
        y = Math.floor(k / 64);
      occupied++;
      left = Math.min(left, x);
      right = Math.max(right, x);
      upper = Math.min(upper, y);
    }
  const profile = {
    width: Math.max(0, right - left),
    height: 35 - upper,
    mass: occupied,
  };
  return oceanArchitecture(type, seed, theme, form, profile);
}
