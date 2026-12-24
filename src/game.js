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
const waterSize = 96,
  waterDensity = 1;
// Each swatch is a water face, not a blurred sample of a noise texture.
// Little cold shards sit on near-black troughs as in the first island.
const tideInk = [
  [2, 7, 10],
  [4, 11, 16],
  [6, 16, 21],
  [10, 22, 28],
  [16, 30, 35],
  [23, 41, 43],
  [35, 54, 56],
  [53, 72, 70],
];
function waterTile(tx, ty) {
  const id = tx + "," + ty;
  if (waterChunks.has(id)) {
    const value = waterChunks.get(id);
    waterChunks.delete(id);
    waterChunks.set(id, value);
    return value;
  }
  const canvas = document.createElement("canvas");
  const pixels = waterSize * waterDensity;
  canvas.width = canvas.height = pixels;
  const q = canvas.getContext("2d"),
    im = q.createImageData(pixels, pixels);
  for (let y = 0; y < pixels; y++)
    for (let x = 0; x < pixels; x++) {
      const u = x / waterDensity + tx * waterSize,
        v = y / waterDensity + ty * waterSize,
        i = (y * pixels + x) * 4;
      // A wind-swept heightfield with angular plate-like tops, narrow
      // darker troughs and small broken windward glints. Draw intentional
      // world-sized pixels from a fixed cold palette, not blurred noise.
      const seed = (S.art.seed % 8191) * 0.017;
      const along = v + 0.16 * u + Math.sin(u * 0.034 + seed) * 2.3;
      const across = u - 0.1 * v;
      const train =
        along * 0.23 +
        Math.sin(across * 0.061 - seed) * 1.5 +
        Math.sin(across * 0.02 + along * 0.055) * 0.9;
      const crosswind =
        along * 0.59 +
        Math.sin(across * 0.105 + seed) * 1.38 +
        Math.cos(across * 0.049) * 0.67;
      const phase = train / (Math.PI * 2) - Math.floor(train / (Math.PI * 2));
      const crest = Math.sin(train),
        chop = Math.sin(crosswind);
      const fold = Math.cos(
        along * 0.94 + Math.sin(across * 0.23 + along * 0.03) * 1.43,
      );
      const shelter = Math.sin(
        along * 0.041 + Math.sin(across * 0.026) * 1.5 - seed,
      );
      // A streak is a wind-shaped shard, not a random independent point.
      const brush = rand(
        Math.floor((across + Math.floor(along / 3) * 1.7) / 3) * 61 +
          Math.floor(along) * 311 +
          seed,
      );
      let band =
        2.28 + crest * 0.82 + chop * 0.66 + fold * 0.42 + shelter * 0.43;
      if (phase > 0.47 && phase < 0.65) band -= 0.9;
      if (crest > 0.6 && chop > 0.25 && brush > 0.36) band += 1.15;
      if (chop > 0.78 && fold > 0.6 && brush > 0.61) band += 1.2;
      band = Math.floor(Math.min(7, Math.max(0, band)));
      const color = tideInk[band];
      im.data[i] = color[0];
      im.data[i + 1] = color[1];
      im.data[i + 2] = color[2];
      im.data[i + 3] = 255;
    }
  q.putImageData(im, 0, 0);
  waterChunks.set(id, canvas);
  if (waterChunks.size > 144)
    waterChunks.delete(waterChunks.keys().next().value);
  return canvas;
}
// The fog belongs to the island, not to the display: surveying the open
// sea doesn't move a bright circle with the camera. Distances are cached on
// a small anisotropic raster and grow with the actual reclaimed land.
let offshoreInk,
  skyScatter,
  seaInkAlpha,
  mistAtlas,
  mistSeed,
  mistShreds,
  windEdges = [];
function makeSeaFalloff(coords) {
  const step = 3,
    nx = Math.ceil(w / step) + 1,
    ny = Math.ceil(h / step) + 1;
  offshoreInk ??= document.createElement("canvas");
  offshoreInk.width = nx;
  offshoreInk.height = ny;
  const q = offshoreInk.getContext("2d"),
    im = q.createImageData(nx, ny);
  skyScatter ??= document.createElement("canvas");
  skyScatter.width=nx;
  skyScatter.height=ny;
  const sky=skyScatter.getContext("2d"), light=sky.createImageData(nx,ny);
  // Include off-camera land. Cropping the distance field to the viewport
  // would cause the coast to jump to black when panned just off screen.
  const reach = 110,
    padX = Math.ceil(reach / step),
    padY = Math.ceil(reach / (step * 1.55));
  const nw = nx + 2 * padX,
    nh = ny + 2 * padY,
    field = new Float32Array(nw * nh);
  field.fill(reach);
  for (const [x, y] of coords) {
    const a = Math.round((x + X) / step) + padX,
      b = Math.round((y + waterLevel + Y) / step) + padY;
    if (a >= 0 && a < nw && b >= 0 && b < nh) field[b * nw + a] = 0;
  }
  // Linear-time chamfer transform; cost does not multiply by island size.
  const dx = step,
    dy = step * 1.55,
    diag = Math.hypot(dx, dy);
  for (const dir of [1, -1]) {
    for (let b = dir === 1 ? 1 : nh - 2; b >= 1 && b < nh - 1; b += dir)
      for (let a = dir === 1 ? 1 : nw - 2; a >= 1 && a < nw - 1; a += dir) {
        const i = b * nw + a,
          j = i - dir * nw;
        field[i] = Math.min(
          field[i],
          field[i - dir] + dx,
          field[j] + dy,
          field[j - 1] + diag,
          field[j + 1] + diag,
        );
      }
  }
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const u = x * step - X,
        v = y * step - Y,
        i = 4 * (y * nx + x);
      const d = field[(y + padY) * nw + x + padX],
        irregular =
          4 * Math.sin(u * 0.054 + v * 0.062) +
          3 * Math.cos(v * 0.13 - u * 0.021);
      const z = Math.min(1, Math.max(0, (d - 12 + irregular) / 88));
      const darkness = z * z * (3 - 2 * z);
      im.data[i] = 1;
      im.data[i + 1] = 2;
      im.data[i + 2] = 4;
      im.data[i + 3] = Math.round(222 * darkness);
      // Diffuse amber from the polluted sky reflects on wet local
      // surfaces; the distance field leaves offshore darkness intact.
      const near=Math.max(0,1-darkness);
      light.data[i]=151;light.data[i+1]=85;light.data[i+2]=38;
      light.data[i+3]=Math.round(near*near*140);
    }
  q.putImageData(im, 0, 0);
  sky.putImageData(light,0,0);
  seaInkAlpha = im.data;
  // These low shreds form at the exposed outer edges of the actual map.
  // The land and units are drawn in front; they cannot obscure a salvage pick.
  windEdges = [
    [-1, -0.6],
    [1, -0.4],
    [-0.55, 1],
  ].map(([dx, dy]) =>
    coords.reduce((best, point) =>
      point[0] * dx + point[1] * dy > best[0] * dx + best[1] * dy
        ? point
        : best,
    ),
  );
}
// Final visibility is an opaque, world-aligned black mask, not a screen
// vignette or another sea-only tint. It runs after all light, weather and
// sprites. The field includes the tallest projected roof above every tile,
// so it never clips an industry as the view pans, zooms or the island grows.
const visibilityStep = 3, visibilityReach = 96;
let worldVisibility, visibilityPixels, visibilityOriginX, visibilityOriginY;
function buildWorldVisibility(coords) {
  const step = visibilityStep, reach = visibilityReach,
    ox = Math.floor(-X / step) * step,
    oy = Math.floor(-Y / step) * step,
    nx = Math.ceil((w-X-ox)/step)+1,
    ny = Math.ceil((h-Y-oy)/step)+1,
    padx = Math.ceil(reach/step)+2,
    pady = Math.ceil(reach/(step*1.55))+2,
    nw = nx+2*padx, nh = ny+2*pady,
    field = new Float32Array(nw*nh);
  field.fill(reach);
  // Projected deck, roof and coastline occupy one continuous column.
  // This is map information, never inferred from individual visible pixels.
  for (const [x,y] of coords) {
    const a = Math.floor((x-ox)/step)+padx;
    if(a<0 || a>=nw) continue;
    for(let b=Math.max(0,Math.floor((y-50-oy)/step)+pady);
        b<=Math.min(nh-1,Math.floor((y+waterLevel-oy)/step)+pady); b++)
      field[b*nw+a]=0;
  }
  const dy=step*1.55,diag=Math.hypot(step,dy);
  for(const direction of [1,-1])
    for(let b=direction===1?1:nh-2;b>=1&&b<nh-1;b+=direction)
      for(let a=direction===1?1:nw-2;a>=1&&a<nw-1;a+=direction){
        const i=b*nw+a,j=i-direction*nw;
        field[i]=Math.min(field[i],field[i-direction]+step,field[j]+dy,
          field[j-1]+diag,field[j+1]+diag);
      }
  worldVisibility ??= document.createElement("canvas");
  worldVisibility.width=nx;worldVisibility.height=ny;
  const context=worldVisibility.getContext("2d"),image=context.createImageData(nx,ny);
  visibilityOriginX=ox;visibilityOriginY=oy;
  for(let b=0;b<ny;b++)for(let a=0;a<nx;a++){
    const u=ox+(a+0.5)*step,v=oy+(b+0.5)*step;
    const d=field[(b+pady)*nw+a+padx],
      edge=3*Math.sin(u*0.054+v*0.062)+2*Math.cos(v*0.13-u*0.021),
      z=Math.min(1,Math.max(0,(d+edge-29)/61));
    image.data[4*(b*nx+a)+3]=Math.round(255*z*z*(3-2*z));
  }
  context.putImageData(image,0,0);
  visibilityPixels=image.data;
}
function worldFogAlpha(x,y){
  if(!worldVisibility || !visibilityPixels)return 255;
  const a=Math.floor((x-visibilityOriginX)/visibilityStep),
    b=Math.floor((y-visibilityOriginY)/visibilityStep);
  if(a<0 || b<0 || a>=worldVisibility.width || b>=worldVisibility.height)return 255;
  return visibilityPixels[4*(b*worldVisibility.width+a)+3];
}
function paintWorldVisibility(){
  if(p===pickCtx || !worldVisibility)return;
  p.save();
  p.globalCompositeOperation="source-over";
  p.globalAlpha=1;
  p.imageSmoothingEnabled=false;
  p.drawImage(worldVisibility,visibilityOriginX,visibilityOriginY,
    worldVisibility.width*visibilityStep,worldVisibility.height*visibilityStep);
  p.restore();
}
function fogAtlas() {
  if (mistAtlas && mistSeed === S.art.seed) return mistAtlas;
  mistSeed = S.art.seed;
  mistAtlas = document.createElement("canvas");
  const mw = 192,
    mh = 96;
  mistAtlas.width = mw;
  mistAtlas.height = mh;
  const q = mistAtlas.getContext("2d"),
    im = q.createImageData(mw, mh);
  // Periodic seeded value noise, sampled in long wind-sheared cells. The
  // upper lip catches cold light; the body is sooty. No fullscreen blur.
  function octave(x, y, n, m, salt) {
    x = ((((x % mw) + mw) % mw) * n) / mw;
    y = ((((y % mh) + mh) % mh) * m) / mh;
    const a = Math.floor(x),
      b = Math.floor(y);
    let fx = x - a,
      fy = y - b;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const v = (i, j) =>
      rand((i % n) * 389 + (j % m) * 83 + salt + (mistSeed % 999983));
    const c = v(a, b) * (1 - fx) + v(a + 1, b) * fx,
      d = v(a, b + 1) * (1 - fx) + v(a + 1, b + 1) * fx;
    return c + (d - c) * fy;
  }
  for (let y = 0; y < mh; y++)
    for (let x = 0; x < mw; x++) {
      const i = 4 * (y * mw + x),
        k =
          octave(x, y, 3, 7, 17) * 0.6 +
          octave(x, y, 8, 18, 37) * 0.28 +
          octave(x, y, 19, 29, 113) * 0.12;
      const edge = Math.max(0, 1 - Math.abs(k - 0.49) / 0.095),
        body = Math.max(0, Math.min(1, (k - 0.39) * 3.8));
      const warm = k > 0.58 ? 0 : 1;
      im.data[i] = 3 + Math.round(edge * 10) * warm;
      im.data[i + 1] = 7 + Math.round(edge * 19) * warm;
      im.data[i + 2] = 10 + Math.round(edge * 21) * warm;
      im.data[i + 3] =
        Math.round(((body * 0.64 + edge * 0.23) * 255) / 12) * 12;
    }
  q.putImageData(im, 0, 0);
  // Paint salt spray as a few drifting, torn shelves of pixels. The template
  // is small and seed-specific; no filter, readback or noise loop per frame.
  mistShreds = Array.from({ length: 3 }, (_, j) => {
    const tile = document.createElement("canvas");
    tile.width = 82;
    tile.height = 14;
    const g = tile.getContext("2d"),
      a = g.createImageData(82, 14);
    for (let y = 0; y < 14; y++)
      for (let x = 0; x < 82; x++) {
        const d = (y * 82 + x) * 4,
          v = x / 81,
          envelope = Math.sin(v * Math.PI) ** 0.8;
        const n =
          octave(x * 2 + j * 29, y * 2, 7, 15, 209) * 0.65 +
          octave(x * 3, y * 3 + j * 97, 19, 29, 21) * 0.35;
        const arc = 7 - 2 * Math.sin(v * 5 + j) + 1.1 * Math.cos(v * 13);
        const span = (1.4 + 3 * envelope) * (0.5 + n);
        const den =
          Math.max(0, 1 - Math.abs(y - arc) / span) *
          envelope *
          Math.max(0, n - 0.25);
        a.data[d] = 59;
        a.data[d + 1] = 79;
        a.data[d + 2] = 84;
        a.data[d + 3] = Math.round((den * 158) / 9) * 9;
      }
    g.putImageData(a, 0, 0);
    return tile;
  });
  return mistAtlas;
}
function driftMist() {
  const atlas = fogAtlas(),
    ww = atlas.width,
    hh = atlas.height;
  const adv = Math.floor(t * (1 + weatherSeverity() * 2.5));
  const ox = -(adv % ww),
    oy = Math.floor(adv * 0.09) % hh;
  p.save();
  p.globalAlpha = 0.65 + weatherSeverity() * 0.27;
  for (let y = Math.floor((-Y - oy) / hh) * hh + oy; y < h - Y; y += hh)
    for (let x = Math.floor((-X - ox) / ww) * ww + ox; x < w - X; x += ww)
      p.drawImage(atlas, x, y, ww, hh);
  p.restore();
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
        innerWidth / (right - left + (innerWidth < 600 ? 32 : 150)),
        innerHeight / (bottom - top + (innerWidth < 600 ? 100 : 160)),
        5.2,
      ) * zoom,
    Math.sqrt((innerWidth * innerHeight) / 1700000),
  );
  w = Math.round(innerWidth / scale);
  h = Math.round(innerHeight / scale);
  renderDensity = Math.max(
    1,
    Math.min(2, Math.floor(Math.sqrt(2000000 / (w * h)))),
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
  const od = Math.min(renderDensity, waterDensity);
  if (ocean.width !== w * od) ocean.width = w * od;
  if (ocean.height !== h * od) ocean.height = h * od;
  const q = ocean.getContext("2d");
  q.setTransform(od, 0, 0, od, 0, 0);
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
      q.drawImage(
        waterTile(tx, ty),
        X + tx * waterSize,
        Y + ty * waterSize,
        waterSize,
        waterSize,
      );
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
  makeSeaFalloff(coords);
  buildWorldVisibility(coords);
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
// An overcast four-minute day, synchronized to the persisted simulation,
// not the animation timer, viewport, or the real world's clock.
const dayLength = 240;
function daylight(at = S.age) {
  const sun = 0.5 + 0.5 * Math.sin((at / dayLength) * Math.PI * 2);
  const q = Math.max(0, Math.min(1, (sun - 0.13) / 0.74));
  return q * q * (3 - 2 * q);
}
function twilight(at = S.age) {
  return Math.pow(Math.max(0, 1 - Math.abs(daylight(at) - 0.5) * 2), 2);
}
// Workers keep only a handful of navigational/operating bulbs alive.
// Location determines the installed fixture shortlist; failure never
// automatically switches on another building. The same selection governs
// visible bulbs, pools, the night mask and their reflected light.
let fixtureWorld, fixtureAt = -1, fixtureList = new Set();
function refreshFixtures() {
  if (fixtureWorld === S && fixtureAt === S.age) return;
  fixtureWorld = S;
  fixtureAt = S.age;
  const equipped = S.land.filter(c=>c.t >= 0 && !c.site && !c.pile);
  equipped.sort((a,b)=>fixtureRank(a)-fixtureRank(b) || a.x-b.x || a.y-b.y);
  fixtureList = new Set(equipped.slice(0, Math.max(1, Math.floor(equipped.length/5))));
}
function fixtureRank(c) {
  return rand((S.art.seed % 41977) + c.x * 1187 + c.y * 4139 + c.t * 337);
}
function buildingFixtureOn(c) {
  refreshFixtures();
  return fixtureList.has(c);
}
function quayFixtureOn(c, a, b) {
  return condition(c.integrity)>0.22 && typeof c.powerLine === "number" &&
    c.powerLine > 0.4 &&
    rand((S.art.seed % 41977) + c.x*997 + c.y*631 + (b<a?73:19)) < 0.14;
}
function lampDuty() {
  return 0.24 + 0.76 * (1 - daylight());
}
let seaSurface = null,
  seaFrameKey = "",
  seaFrameAt = -Infinity;
function sea() {
  refreshFixtures();
  p.drawImage(ocean, -X, -Y, w, h);
  // Copper-coloured cloud light reaches only the sea surrounding the
  // island, revealing the hostile swell rather than flooding the view.
  p.save();
  p.globalCompositeOperation="screen";
  p.globalAlpha=daylight()*(0.78-weatherSeverity()*0.32);
  p.drawImage(skyScatter,-X,-Y,skyScatter.width*3,skyScatter.height*3);
  p.restore();
  const density = Math.min(2, renderDensity);
  if (!seaSurface) seaSurface = document.createElement("canvas");
  const key = [
    w,
    h,
    X,
    Y,
    density,
    S.art.seed,
    S.land.length,
    Math.round(weatherSeverity() * 20),
    Math.round(daylight() * 20),
    [...fixtureList].map(c=>c.x+":"+c.y).join(","),
  ].join("/");
  if (seaSurface.width !== w * density || seaSurface.height !== h * density) {
    seaSurface.width = w * density;
    seaSurface.height = h * density;
    seaFrameKey = "";
  }
  // Sea is a secondary atmospheric layer. Eight coherent frames a second
  // suffice while robots, sprites and their picks remain at full game fps.
  if (key !== seaFrameKey || t < seaFrameAt || t - seaFrameAt > 0.125) {
    seaFrameKey = key;
    seaFrameAt = t;
    const main = p;
    p = seaSurface.getContext("2d");
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.clearRect(0, 0, seaSurface.width, seaSurface.height);
    p.imageSmoothingEnabled = false;
    p.setTransform(density, 0, 0, density, X * density, Y * density);
    try {
      paintSeaMotion();
    } finally {
      p = main;
    }
  }
  p.drawImage(seaSurface, -X, -Y, w, h);
}
// World-space stepped crests with a defined upwind trough and downwind
// lit shoulder. Fast pixel rectangles preserve the crisp sprite style.
function paintWindSwell() {
  const severity = weatherSeverity(),
    seed = S.art.seed % 104729;
  // Wind pushes the wave front diagonally down the view. Rows are anchored
  // in world space with offsets from the sector seed and wave number.
  const pitch = 12 + Math.round(severity * 5),
    step = 27,
    travel = t * (1.45 + severity * 2.65);
  const left = -X - 24,
    right = w - X + 24,
    min = -Y - 30 - Math.abs(left * 0.14),
    max = h - Y + 30 + Math.abs(right * 0.14);
  for (
    let row = Math.floor((min - travel) / pitch);
    row < Math.ceil((max - travel) / pitch);
    row++
  ) {
    const base = row * pitch + travel + Math.sin(row * 0.63 + seed) * 2.4;
    for (let ix = Math.floor(left / step); ix < Math.ceil(right / step); ix++) {
      const key = seed + row * 1231 + ix * 397;
      if (rand(key + 11) < 0.28) continue;
      const start = ix * step + Math.floor(rand(key + 61) * 10),
        len = 7 + Math.floor(rand(key + 25) * 16);
      const alpha = 0.24 + severity * 0.3,
        swell = rand(key + 17);
      for (let j = 0; j < len; j += 2) {
        const u = start + j,
          fr = j / Math.max(1, len - 1),
          env = Math.sin(fr * Math.PI);
        const v = Math.floor(
          base -
            0.14 * u +
            Math.sin(u * 0.067 + row * 0.73) * 2.0 +
            Math.sin(u * 0.18 + seed) * 0.7,
        );
        if (v < -Y - 3 || v > h - Y + 3) continue;
        const n = rand(key + j * 71);
        // A dark trailing face under a fragmented wind-lit lip.
        if (n > 0.18)
          box(u, v - 1, 2.4, 1.0, "rgba(1,7,11," + (0.19 + 0.17 * env) + ")");
        if (n > 0.25 && env > 0.14)
          box(
            u,
            v,
            2.0,
            1.0,
            "rgba(54,79,78," + alpha * (0.35 + 0.65 * env) + ")",
          );
        if (n > 0.56 && env > 0.23)
          box(u + 1, v + 1, 2.0, 1.0, "rgba(45,68,70," + alpha * 0.72 + ")");
        // Sea spray is transient at the same face, never a separate neon line.
        if (swell > 0.62 && n > 0.75 - severity * 0.18 && env > 0.35)
          box(
            u,
            v,
            1.0,
            1.0,
            "rgba(117,145,134," + (0.16 + severity * 0.3) + ")",
          );
      }
    }
  }
}
function paintSeaReflections() {
  const severity = weatherSeverity(),
    seen = new Set();
  for (const profile of coastProfiles()) {
    if (!profile.wet || !profile.front) continue;
    const c = profile.c;
    if (c.site || c.pile || condition(c.integrity) <= 0) continue;
    const id = c.x + "," + c.y,
      [x, y] = grid(c.x, c.y);
    let lm = null,
      rgb = "196,145,82";
    if (c.t >= 0 && buildingFixtureOn(c) && condition(c.health) > 0.15 && !seen.has(id)) {
      const n = typeof networkStatus === "function" ? networkStatus(c) : null;
      if (!n || ((!n.needsPower || n.powered) && (!n.needsPipe || n.piped))) {
        const art = artwork(c);
        if (art.serviceLamp && art.lampFoot) {
          lm = [x - 32 + art.lampFoot[0], y - 67 + art.lampFoot[1]];
          rgb =
            n?.needsPipe && n.piped
              ? "156,164,98"
              : (n?.needsPower && n.powered) || (n?.generation ?? 0) > 0
                ? "112,170,170"
                : "196,145,82";
          seen.add(id);
        }
      }
    }
    const a = profile.top[0],
      b = profile.top.at(-1);
    // The existing actual quay lamp is mounted on this exact exposed
    // face. Use the same integrity and geometry predicate as foundation().
    if (
      !lm &&
      !profile.natural &&
      quayFixtureOn(c, a[0], b[0])
    ) {
      lm = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 3];
      rgb = (c.x + c.y) % 2 === 0 ? "174,105,57" : "146,137,91";
    }
    if (!lm) continue;
    const i = profile.foot.reduce(
      (best, pt, i) =>
        Math.hypot(pt[0] - lm[0], pt[1] - lm[1]) <
        Math.hypot(profile.foot[best][0] - lm[0], profile.foot[best][1] - lm[1])
          ? i
          : best,
      0,
    );
    const [u, v] = profile.foot[i],
      dx = profile.out[0],
      dy = profile.out[1];
    for (let j = 0; j < 9; j++) {
      const f = 1 - j / 10,
        phase = 0.5 + 0.5 * Math.sin(t * 1.1 + profile.code + j * 0.64);
      const d = 2.8 + j * 1.3,
        offset = (rand(profile.code + j * 31) - 0.5) * (1 + j * 0.48);
      const rx = u + dx * d + offset,
        ry = v + dy * d + j * 0.4;
      const len = 1 + Math.floor((1.1 + phase * 2.4) * f);
      if (rand(profile.code + j * 71) < 0.15) continue;
      box(
        rx,
        ry,
        len,
        1,
        "rgba(" +
          rgb +
          "," +
          lampDuty() * f * (0.23 + 0.13 * phase) * (1 - severity * 0.26) +
          ")",
      );
    }
  }
}
// Reusable world-space fog banks. Long torn skeins are synthesized once
// per sector (not per frame). Tapered alpha is exactly zero on every edge;
// they cannot leave rectangular boundaries under pan, zoom or compositing.
let windFogSeed, windFogSheets, amberFogSheets = new Map();
function fogBankSheets() {
  if (windFogSheets && windFogSeed === S.art.seed) return windFogSheets;
  windFogSeed = S.art.seed;
  amberFogSheets.clear();
  const width=160, height=40, seed=windFogSeed%104729;
  function noise(x,y,sx,sy,k) {
    const u=x/sx,v=y/sy,a=Math.floor(u),b=Math.floor(v);
    const f=u-a,g=v-b,fx=f*f*(3-2*f),fy=g*g*(3-2*g);
    const v0=(i,j)=>rand(seed+i*733+j*1351+k);
    return (v0(a,b)*(1-fx)+v0(a+1,b)*fx)*(1-fy) +
      (v0(a,b+1)*(1-fx)+v0(a+1,b+1)*fx)*fy;
  }
  windFogSheets=Array.from({length:5},(_,j)=>{
    const canvas=document.createElement("canvas");
    canvas.width=width;canvas.height=height;
    const q=canvas.getContext("2d"),im=q.createImageData(width,height);
    for(let y=1;y<height-1;y++) for(let x=1;x<width-1;x++){
      const u=x/(width-1),v=y/(height-1),i=4*(y*width+x),
        n=noise(x,y,28,5,j*817)*0.56+noise(x,y,10,2.6,j*613+37)*0.31+
          noise(x,y,3,1.5,j*419+67)*0.13,
        // A broad advected ribbon around an irregular centerline.
        center=0.5+0.11*Math.sin(u*6+j)+0.09*Math.cos(u*13+j*1.8),
        sheer=Math.max(0,1-Math.abs(v-center)/(0.20+0.19*n)),
        envelope=Math.sin(Math.PI*u)**1.5 * Math.sin(Math.PI*v)**1.2,
        density=Math.max(0,Math.min(1,(n-0.22)*1.75))*sheer*envelope;
      const cloud=0.55+0.45*n;
      im.data[i]=Math.round(132*cloud);
      im.data[i+1]=Math.round(154*cloud);
      im.data[i+2]=Math.round(163*cloud);
      im.data[i+3]=Math.min(255,Math.round(density*395/6)*6);
    }
    q.putImageData(im,0,0);
    return canvas;
  });
  return windFogSheets;
}
// Quantized day palettes preserve the exact original night atlas,
// including its zero-alpha borders. Each warm layer inherits the same
// noise and ragged envelope; no opaque rectangle overlays the objects.
function daylightFogSheets(day) {
  const cold = fogBankSheets();
  const level = Math.round(Math.max(0, Math.min(1, day)) * 12);
  if (!level) return cold;
  if (!amberFogSheets.has(level)) {
    const warm = level / 12;
    amberFogSheets.set(level, cold.map(sheet => {
      const tile = document.createElement("canvas");
      tile.width = sheet.width;
      tile.height = sheet.height;
      const q = tile.getContext("2d"), im = sheet.getContext("2d")
        .getImageData(0, 0, sheet.width, sheet.height);
      for (let i=0; i<im.data.length; i+=4) {
        if (!im.data[i+3]) continue;
        const shade = im.data[i] / 132;
        im.data[i] = Math.round(im.data[i]*(1-warm) + 201*shade*warm);
        im.data[i+1] = Math.round(im.data[i+1]*(1-warm) + 131*shade*warm);
        im.data[i+2] = Math.round(im.data[i+2]*(1-warm) + 73*shade*warm);
      }
      q.putImageData(im,0,0);
      return tile;
    }));
  }
  return amberFogSheets.get(level);
}
function fogIntensity(at=S.age) {
  const morning=twilight(at), severity=weatherSeverity();
  // Banks move through the area rather than every phase being a fixed
  // opacity. Damp dawn/dusk and rain generate the thickest local fog.
  const swell=0.5+0.5*Math.sin(at*0.043+(S.art.seed%271)*0.036);
  return Math.min(1,0.42+0.25*morning+0.30*severity+0.17*swell+daylight(at)*0.13);
}
function paintFogBanks(land, front=false) {
  if (!land.length || p===pickCtx) return;
  const day=daylight(), sheets=daylightFogSheets(day), strength=fogIntensity();
  // Follow the physical coast as it expands, never the viewport. Let
  // nearby ground fog and distant sea mist have different parallax scales
  // but the same prevailing wind; a bank fades before its loop restarts.
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const c of land){
    const [x,y]=grid(c.x,c.y);
    minX=Math.min(x,minX);maxX=Math.max(x,maxX);
    minY=Math.min(y,minY);maxY=Math.max(y,maxY);
  }
  const width=maxX-minX+36, height=maxY-minY+25,
    center=(minY+maxY)/2,
    speed=front?0.25:0.42, seed=S.art.seed%14339,
    count=front?6:4;
  p.save();
  p.imageSmoothingEnabled=false;
  for (let j=0;j<count;j++) {
    const span=width+140, offset=rand(seed+j*997+91+(front?811:0)),
      phase=((t*speed*(0.8+offset*0.4)/span+rand(seed+j*41+971))%1+1)%1,
      bw=(front?90:180)+rand(seed+j*157+61)*(front?94:95),
      bh=(front?24:44)+rand(seed+j*121)*(front?16:24);
    // Daylight warms the smoky upper lip; at night, the cold baseline
    // geometry and the original fog density remain exactly intact.
    const lane=front? (j/(count-1))*height+minY-4 :
      (j<2?minY-27-j*18:maxY+14+(j-2)*19);
    const bx=minX-90+phase*span-bw*0.4,
      by=lane+Math.sin(t*0.12+j*2)*3+Math.sin(t*0.025+j)*6;
    const fade=Math.min(1,phase*7,(1-phase)*7);
    p.globalAlpha=fade*strength*(front?0.87:0.96)*(0.83+day*0.17);
    p.drawImage(sheets[(j+(front?2:0))%sheets.length],Math.round(bx),Math.round(by),Math.round(bw),Math.round(bh));
  }
  p.restore();
}
function paintStormLight() {
  if (S.weather?.phase !== "storm" || weatherSeverity() < 0.68) return;
  // A deterministic infrequent distant sheet flash, confined to wet air
  // over the sea, with no sudden white full-screen flash.
  const period = 18,
    cycle = Math.floor(t / period),
    key = S.art.seed + cycle * 817;
  const f = t - cycle * period - (4 + rand(key) * 8);
  const flash =
    f >= 0 && f < 0.7
      ? Math.max(0, 1 - f / 0.7) * (0.3 + 0.7 * Math.sin(f * 19) ** 2)
      : 0;
  if (flash < 0.05) return;
  const edge = windEdges[rand(key + 9) > 0.5 ? 0 : 1];
  if (!edge) return;
  const x =
      edge[0] + (rand(key + 55) > 0.5 ? 1 : -1) * (43 + rand(key + 27) * 15),
    y = edge[1] - 34;
  p.save();
  p.translate(x, y);
  p.scale(1, 0.62);
  halo(0, 0, 42, "rgba(102,155,165," + 0.14 * flash + ")");
  p.restore();
}
function paintSeaMotion() {
  const severity = weatherSeverity();
  driftMist();
  paintWindSwell();
  for (let i = 0; i < windEdges.length; i++) {
    const [x, y] = windEdges[i],
      phase = t * 0.13 + i * 2.9;
    const off = (i === 1 ? 26 : -23) + 9 * Math.sin(phase * 0.63);
    p.save();
    p.globalAlpha = (0.29 + 0.58 * severity) * (0.83 + 0.17 * Math.sin(phase));
    p.drawImage(
      mistShreds[i],
      Math.round(x + off - 41),
      Math.round(y + waterLevel - 5 + 2 * Math.cos(phase)),
    );
    p.restore();
  }
  paintStormLight();
  p.drawImage(
    offshoreInk,
    -X,
    -Y,
    offshoreInk.width * 3,
    offshoreInk.height * 3,
  );
  // Pools of dirty water sit at leaking shore and are swept downcurrent.
  // Draw translucent irregular patches only from real coastal pollution.
  for (const c of S.land) {
    const dirty = Number(c.contamination) || 0;
    if (dirty < 0.09) continue;
    const [cx, cy] = grid(c.x, c.y);
    edges(c, (a, b, u, v, front) => {
      if (!front) return;
      const x = (a + u) * 0.5,
        y = (b + v) * 0.5 + shoreDepth((a + u) * 0.5, (b + v) * 0.5);
      const k = 1 + dirty * 2;
      p.save();
      p.translate(x + 8 * k, y + 4 * k);
      p.rotate(0.29);
      p.scale(1, 0.44);
      halo(0, 0, 10 * k, "rgba(76,87,43," + (0.17 + dirty * 0.15) + ")");
      halo(-5, 0, 7 * k, "rgba(43,63,39," + (0.12 + dirty * 0.14) + ")");
      p.restore();
    });
  }
  paintSeaReflections();
  paintShoreSurf();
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
// All tiles have a shared water plane. Natural shores flare into a talus
// slope; reclaimed platforms have vertical legs terminating at that plane.
const waterLevel = 14;
function shoreDepth() {
  return waterLevel;
}
let coastCacheKey = "",
  coastCache = [],
  naturalShoreSurface = null,
  naturalShoreKey = "";
function coastProfiles() {
  const key =
    S.art.seed +
    "/" +
    S.land
      .map((c) =>
        [c.x, c.y, c.born === undefined ? "r" : "p", !!c.site].join(","),
      )
      .join(";");
  if (key === coastCacheKey) return coastCache;
  coastCacheKey = key;
  const original = new Set(
    S.land
      .filter((c) => c.born === undefined && !c.site)
      .map((c) => c.x + "," + c.y),
  );
  const result = [],
    corners = new Map();
  function corner(x, y, normal) {
    const id = x + "," + y;
    if (corners.has(id)) return corners.get(id);
    const a = x / 32 + y / 16,
      b = -x / 32 + y / 16;
    const adjacent = [];
    for (const u of [Math.floor(a), Math.ceil(a)])
      for (const v of [Math.floor(b), Math.ceil(b)])
        if (original.has(u + "," + v)) adjacent.push([u, v]);
    // Adjacent natural faces agree at the same projected corner. No gaps
    // between decorative shoreline islands or overlapping independent bases.
    let du =
      a -
      adjacent.reduce((acc, c) => acc + c[0], 0) / Math.max(1, adjacent.length);
    let dv =
      b -
      adjacent.reduce((acc, c) => acc + c[1], 0) / Math.max(1, adjacent.length);
    let length = Math.hypot(du, dv);
    if (length < 0.001) {
      [du, dv] = normal;
      length = Math.hypot(du, dv) || 1;
    }
    const [sx, sy] = grid(du / length, dv / length);
    const spread = 0.49 + rand(x * 71 + y * 113 + S.art.seed) * 0.18;
    const p = [x + sx * spread, y + waterLevel + sy * spread];
    corners.set(id, p);
    return p;
  }
  for (const c of S.land) {
    if (c.site) continue;
    const natural = c.born === undefined,
      [cx, cy] = grid(c.x, c.y);
    edges(
      c,
      (a, b, u, v, front) => {
        const mx = (a + u) / 2 - cx,
          my = (b + v) / 2 - cy;
        const normal = [
          Math.round(mx / 16 + my / 8),
          Math.round(-mx / 16 + my / 8),
        ];
        const wet = !deck(c.x + normal[0], c.y + normal[1]);
        const code = S.art.seed + c.x * 127 + c.y * 241 + a * 61 + v * 83;
        const [nx, ny] = grid(...normal),
          m = Math.hypot(nx, ny) || 1,
          out = [nx / m, ny / m];
        const top = [],
          mid = [],
          foot = [];
        const start = natural ? corner(a, b, normal) : [a, b + waterLevel];
        const end = natural ? corner(u, v, normal) : [u, v + waterLevel];
        const count = 7;
        for (let j = 0; j <= count; j++) {
          const f = j / count,
            x = a + (u - a) * f,
            y = b + (v - b) * f;
          const variation =
            !natural || j === 0 || j === count
              ? 0
              : (rand(code + j * 59) - 0.45) * 3.7;
          top.push([x, y]);
          const tx = start[0] + (end[0] - start[0]) * f + out[0] * variation;
          const ty = start[1] + (end[1] - start[1]) * f + out[1] * variation;
          foot.push(j === 0 ? start : j === count ? end : [tx, ty]);
          const r =
            0.49 +
            (j === 0 || j === count ? 0 : (rand(code + j * 37) - 0.5) * 0.2);
          mid.push([x + (tx - x) * r, y + (ty - y) * r]);
        }
        const rocks = [];
        if (natural && wet) {
          for (let i = 0; i < foot.length - 1; i++) {
            if (rand(code + i * 77) < 0.12) continue;
            const a = foot[i],
              b = foot[i + 1],
              f = 0.2 + rand(code + i * 67) * 0.6;
            const x = a[0] + (b[0] - a[0]) * f + out[0] * 0.15,
              y = a[1] + (b[1] - a[1]) * f + out[1] * 0.15;
            const r = 1.4 + rand(code + i * 109) * 1.9;
            rocks.push([
              [x - r, y - 0.4],
              [x - r * 0.58, y - r * 0.86],
              [x + r * 0.35, y - r * 0.72],
              [x + r, y + 0.08],
              [x + r * 0.62, y + r * 0.68],
              [x - r * 0.3, y + r * 0.55],
            ]);
          }
        }
        result.push({
          c,
          code,
          rocks,
          normal,
          out,
          natural,
          wet,
          front,
          top,
          mid,
          foot,
        });
      },
      natural,
    );
  }
  coastCache = result.sort(
    (a, b) =>
      Number(a.front) - Number(b.front) ||
      a.top[0][1] + a.top.at(-1)[1] - (b.top[0][1] + b.top.at(-1)[1]),
  );
  return coastCache;
}
function drawCoastRock(profile) {
  const { top, mid, foot, code, front, out } = profile;
  if (!profile.natural) return;
  const contour = [...top, ...foot.slice().reverse()];
  // Bedrock is a single dark mass. Large basalt boulders overlap in
  // stepped strata above it; their steep shaded faces and cracked tops
  // are separate surfaces, not broad repeated olive retaining panels.
  worldPoly(contour, "#182327");
  function boulder(x, y, rx, ry, n, wet) {
    const tilt = (rand(n + 3) - 0.5) * 1.45;
    const points = [
      [x - rx, y + 0.2],
      [x - rx * 0.62, y - ry * 0.78 + tilt],
      [x + rx * 0.05, y - ry],
      [x + rx * 0.74, y - ry * 0.55 - tilt],
      [x + rx, y + 0.12],
      [x + rx * 0.48, y + ry * 0.49],
      [x - rx * 0.4, y + ry * 0.43],
    ];
    const p0 = points[0],
      p1 = points[1],
      p2 = points[2],
      p3 = points[3],
      p4 = points[4];
    const split = [x + rx * 0.14, y - ry * 0.22],
      ridge = [x - rx * 0.44, y - ry * 0.12 + tilt * 0.38];
    worldPoly(points, wet ? "#16252a" : "#1a2428");
    const lit = rand(n + 53);
    worldPoly(
      [p0, p1, p2, split, ridge],
      lit > 0.78 ? "#44534f" : lit > 0.32 ? "#304345" : "#26363a",
    );
    worldPoly([p2, p3, p4, split], lit > 0.54 ? "#26383b" : "#1d3034");
    worldPoly(
      [ridge, split, p4, points[5], points[6], p0],
      wet ? "#1b2a2d" : "#243235",
    );
    if (lit > 0.55) worldStroke([p1, p2, split], "#65777586", 0.4);
    if (lit > 0.68)
      worldStroke(
        [ridge, split, [split[0] + rx * 0.23, split[1] + ry * 0.27]],
        "#111d21",
        0.64,
      );
  }
  p.save();
  p.beginPath();
  contour.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  p.clip();
  // Three staggered rows of larger rock masses, varying size, angle,
  // offset and shading. This reads as rubble talus even close up.
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < top.length - 1; i++) {
      const n = code + row * 193 + i * 71,
        f = 0.12 + rand(n + 17) * 0.75;
      const along =
        (row === 0 ? 0.17 : row === 1 ? 0.49 : 0.82) +
        (rand(n + 51) - 0.5) * 0.22;
      const a = top[i],
        b = top[i + 1],
        m = foot[i],
        k = foot[i + 1];
      const ux = a[0] + (b[0] - a[0]) * f,
        uy = a[1] + (b[1] - a[1]) * f;
      const vx = m[0] + (k[0] - m[0]) * f,
        vy = m[1] + (k[1] - m[1]) * f;
      const x = ux + (vx - ux) * along,
        y = uy + (vy - uy) * along;
      const slab = rand(n + 79) > 0.64,
        rx = 2.65 + rand(n + 2) * (slab ? 4.4 : 2.4),
        ry = 2.05 + rand(n + 41) * (slab ? 1.1 : 2.9);
      boulder(x, y, rx, ry, n, row === 2);
    }
  }
  p.restore();
  // Interlocked toe boulders protrude into water, casting a dark submerged
  // shadow below their sheer wet side. They're not isolated ovals.
  for (let i = 0; i < profile.rocks.length; i++) {
    const rock = profile.rocks[i],
      x = rock.reduce((acc, c) => acc + c[0], 0) / rock.length,
      y = rock.reduce((acc, c) => acc + c[1], 0) / rock.length;
    worldPoly(rock, "#17282b");
    worldPoly([rock[0], rock[1], rock[2], rock[3], [x, y - 0.35]], "#3b5051");
    worldPoly([rock[0], [x, y - 0.35], rock[3], rock[4], rock[5]], "#223437");
    if (rand(code + i * 49) > 0.27)
      worldStroke([rock[1], rock[2]], "#6b7f78a0", 0.54);
  }
  if (front && profile.wet && rand(code + 137) > 0.67) {
    // One lodged bent piece of rebar in a crevice, not fleck noise.
    const i = foot.length - 3,
      [x0, y0] = foot[i],
      [u, v] = mid[i],
      x = x0 + (u - x0) * 0.48,
      y = y0 + (v - y0) * 0.48;
    worldStroke(
      [
        [x - 1.6, y + 0.5],
        [x, y - 1.2],
        [x + 1.3, y - 2.4],
        [x + 2.2, y - 0.7],
      ],
      "#6b5340",
      0.65,
    );
  }
}
function naturalShore() {
  const profiles = coastProfiles(),
    d = Math.min(renderDensity, 2),
    key = [coastCacheKey, w, h, X, Y, d].join("/");
  if (!naturalShoreSurface)
    naturalShoreSurface = document.createElement("canvas");
  if (
    naturalShoreSurface.width !== w * d ||
    naturalShoreSurface.height !== h * d
  ) {
    naturalShoreSurface.width = w * d;
    naturalShoreSurface.height = h * d;
    naturalShoreKey = "";
  }
  if (key !== naturalShoreKey) {
    naturalShoreKey = key;
    const original = p;
    p = naturalShoreSurface.getContext("2d");
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.clearRect(0, 0, naturalShoreSurface.width, naturalShoreSurface.height);
    p.setTransform(d, 0, 0, d, X * d, Y * d);
    p.imageSmoothingEnabled = false;
    try {
      profiles.forEach(drawCoastRock);
    } finally {
      p = original;
    }
  }
  p.drawImage(naturalShoreSurface, -X, -Y, w, h);
}
function paintShoreSurf() {
  const severity = weatherSeverity();
  for (const profile of coastProfiles()) {
    const { foot, natural, wet, code, out, front } = profile;
    if (!wet) continue;
    if (!natural) {
      // Each pillar interrupts the water surface with a local eddy,
      // rather than a long wave following an imaginary solid vertical wall.
      if (!front) continue;
      for (const f of [0.16, 0.84]) {
        const a = foot[0],
          b = foot.at(-1),
          x = a[0] + (b[0] - a[0]) * f,
          y = a[1] + (b[1] - a[1]) * f;
        const phase =
          0.5 + 0.5 * Math.sin(t * (0.94 + severity * 0.5) + code + f * 9);
        worldStroke(
          [
            [x - 2.7, y + 0.1],
            [x - 1.5, y + 1.3],
            [x + 0.7, y + 1.65],
            [x + 2.8, y + 0.8],
          ],
          "rgba(102,135,123," + (0.32 + phase * 0.19) + ")",
          0.82 + severity * 0.45,
        );
        worldStroke(
          [
            [x - 3.3, y + 2.1],
            [x - 0.3, y + 2.8],
            [x + 2.5, y + 1.7],
          ],
          "rgba(125,147,135," + (0.17 + severity * 0.17) + ")",
          0.5,
        );
      }
      continue;
    }
    worldStroke(foot, "#0b202383", 3.1);
    // Broken translucent wash skirts individual rocks and expands outward
    // over the adjacent dark water. The underlying geometry still occludes
    // its inland half.
    for (let i = 0; i < profile.rocks.length; i++) {
      const r = profile.rocks[i],
        pulse = 0.5 + 0.5 * Math.sin(t * 0.97 + code + i * 0.83);
      // Select the seaward-facing vertex/edge of the exact boulder
      // polygon, not its inland side (which would be hidden by rock).
      const dot = (point) => point[0] * out[0] + point[1] * out[1];
      let at = 0;
      for (let j = 1; j < r.length; j++) if (dot(r[j]) > dot(r[at])) at = j;
      const p0 = r[at],
        next = r[(at + 1) % r.length],
        prev = r[(at + r.length - 1) % r.length],
        q = dot(next) > dot(prev) ? next : prev;
      const surge = 0.65 + pulse * (0.75 + severity * 1.35),
        ox = out[0] * surge,
        oy = out[1] * surge;
      const a = [p0[0] + ox, p0[1] + oy],
        b = [
          p0[0] + (q[0] - p0[0]) * 0.67 + ox,
          p0[1] + (q[1] - p0[1]) * 0.67 + oy,
        ];
      worldStroke(
        [a, b],
        "rgba(172,193,182," + (0.4 + 0.2 * pulse + severity * 0.11) + ")",
        0.84 + severity * 0.4,
      );
      if (pulse > 0.26) {
        // Torn edge of foam travels away from the impact point. These
        // pixels are located by the exact rock's seaward vector.
        for (let j = 1; j <= 2 + (severity > 0.55 ? 2 : 0); j++) {
          const u = 1.7 + j * (0.55 + severity * 0.3),
            g = rand(code + i * 79 + j * 61);
          box(
            a[0] + out[0] * u + (g - 0.5) * 1.25,
            a[1] + out[1] * u + (g - 0.5) * 0.7,
            g > 0.52 ? 1 : 0.55,
            0.55,
            "rgba(141,166,157," + 0.36 * (1 - j / 6) * pulse + ")",
          );
        }
        box(a[0] + ox * 0.88, a[1] + oy * 0.88, 0.65, 0.48, "#95aaa06a");
        worldStroke(
          [
            [b[0] + ox * 0.8, b[1] + oy * 0.8],
            [b[0] + ox * 0.8 - 0.8, b[1] + oy * 0.8 + 0.35],
          ],
          "rgba(142,169,157," + (0.17 + pulse * 0.14) + ")",
          0.46,
        );
      }
    }
    // Wash begins at the actual contiguous rock toe. Short filaments of
    // foam turn round the broken edge and dissipate after each breaker.
    for (let i = 0; i < foot.length - 1; i++) {
      const a = foot[i],
        b = foot[i + 1],
        p0 = rand(code + i * 41),
        pulse =
          0.5 +
          0.5 * Math.sin(t * (0.82 + severity * 0.81) + code * 0.048 + i * 0.7);
      const off = 1.1 + pulse * (1.65 + severity * 1.6),
        x = a[0] + out[0] * off,
        y = a[1] + out[1] * off;
      const u = b[0] + out[0] * off,
        v = b[1] + out[1] * off;
      const end = 0.25 + p0 * 0.46;
      if (p0 > 0.07) {
        worldStroke(
          [
            [x, y],
            [
              x + (u - x) * end * 0.57 + out[0] * 0.29,
              y + (v - y) * end * 0.57 + out[1] * 0.29,
            ],
            [x + (u - x) * end, y + (v - y) * end],
          ],
          "rgba(157,184,175," + (0.34 + pulse * 0.28 + severity * 0.11) + ")",
          0.85 + severity * 0.42,
        );
      }
      // Small irregular wash on approach. Zero line around the whole shore.
      if (i % 2 === 0 && p0 > 0.24) {
        const d = 2 + (1 - pulse) * (3.4 + severity * 3.8);
        worldStroke(
          [
            [x + out[0] * d, y + out[1] * d],
            [
              x + (u - x) * 0.45 + out[0] * (d + 0.4),
              y + (v - y) * 0.45 + out[1] * (d + 0.4),
            ],
            [x + (u - x) * end + out[0] * d, y + (v - y) * end + out[1] * d],
          ],
          "rgba(110,134,124," + (0.1 + severity * 0.16) * pulse + ")",
          0.46 + severity * 0.36,
        );
      }
    }
  }
}
function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = polygon[i],
      [u, v] = polygon[j];
    if (b > y !== v > y && x < ((u - a) * (y - b)) / (v - b) + a)
      inside = !inside;
  }
  return inside;
}
function coastOccludes(x, y, piersOnly = false) {
  for (const p of coastProfiles()) {
    if (
      !piersOnly &&
      p.natural &&
      (pointInPolygon(x, y, [...p.top, ...p.foot.slice().reverse()]) ||
        p.rocks.some((poly) => pointInPolygon(x, y, poly)))
    )
      return true;
    if (!p.natural && p.front) {
      // Quay face and individual vertical supports are opaque; open gaps
      // under the reclaimed structure remain water and may be inspected.
      const a = p.top[0],
        b = p.top.at(-1);
      if (pointInPolygon(x, y, [a, b, [b[0], b[1] + 8], [a[0], a[1] + 8]]))
        return true;
      for (const f of [0.16, 0.84]) {
        const xx = a[0] + (b[0] - a[0]) * f,
          yy = a[1] + (b[1] - a[1]) * f;
        if (Math.abs(x - xx) < 1.65 && y > yy + 7 && y < yy + waterLevel)
          return true;
      }
    }
  }
  return false;
}
function foundation(c) {
  let [x, y] = grid(c.x, c.y);
  edges(c, (a, b, u, v, front) => {
    if (front) {
      if (
        c.born === undefined &&
        !c.site &&
        !c.pile &&
        (c.t === 17 || (typeof c.pipeLine === "number" && c.pipeLine > 0)) &&
        (c.x * 19 + c.y * 11 + (u < a ? 2 : 0)) % 3 === 0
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
        worldStroke(path, "#63513f", 2.4);
        worldStroke(
          path.map(([x, y]) => [x - 0.48, y]),
          "#a18465",
          0.48,
        );
        for (const [x, y] of [
          [xx - 2, yy + 5],
          [xx + 0.8, yy + dep - 6],
        ]) {
          worldStroke(
            [
              [x - 1.8, y],
              [x + 1.8, y],
            ],
            "#233338",
            1.0,
          );
          worldStroke(
            [
              [x - 1.6, y - 0.47],
              [x + 1.5, y - 0.47],
            ],
            "#776a55",
            0.55,
          );
        }
        box(xx + 1.8, yy + dep - 4.8, 1.4, 1.6, "#26383a");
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
            [xx - 1.5, yy + 7],
            [xx + 1.5, yy + 7],
            [xx + 1.5, yy + waterLevel],
            [xx - 1.5, yy + waterLevel],
          ],
          "#333e3d",
          "#17221f",
        );
        worldStroke(
          [
            [xx - 1, yy + 8],
            [xx - 1, yy + waterLevel - 2],
          ],
          "#69756a",
          0.45,
        );
        worldPoly(
          [
            [xx - 1.5, yy + waterLevel - 3],
            [xx + 1.5, yy + waterLevel - 3],
            [xx + 1.5, yy + waterLevel],
            [xx - 1.5, yy + waterLevel],
          ],
          "#172a2588",
        );
      }
      worldStroke(
        [
          [a + (u - a) * 0.16, b + (v - b) * 0.16 + 8],
          [a + (u - a) * 0.84, b + (v - b) * 0.84 + waterLevel - 1],
        ],
        "#4b5552",
        0.7,
      );
    }
    if (
      front &&
      c.born === undefined &&
      !c.site &&
      rand(c.x * 77 + c.y * 137 + a * 19 + S.art.seed) > 0.82
    ) {
      // A broken remnant of the former seawall. Only a short section of
      // failed concrete survives above the dark stone slope.
      const n = c.x * 77 + c.y * 137 + a * 19 + S.art.seed,
        f = 0.21 + rand(n + 8) * 0.31,
        g = Math.min(0.91, f + 0.24 + rand(n + 3) * 0.1);
      const x0 = a + (u - a) * f,
        y0 = b + (v - b) * f,
        x1 = a + (u - a) * g,
        y1 = b + (v - b) * g;
      worldPoly(
        [
          [x0, y0],
          [x1, y1],
          [x1 - 0.3, y1 + 2.5],
          [x0 + (x1 - x0) * 0.57, y0 + (y1 - y0) * 0.57 + 4.2],
          [x0, y0 + 2.1],
        ],
        "#394246",
        "#202b2e",
        0.5,
      );
      worldStroke(
        [
          [x0, y0 + 0.4],
          [x1, y1 + 0.4],
        ],
        "#6c77726e",
        0.45,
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
    if (front && c.born !== undefined) {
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
      // Recessed foundation vent follows the isometric face, rather
      // than a flat screen-space black rectangle floating over its slope.
      const face = (f, h) => [a + (u - a) * f, b + (v - b) * f + h];
      const grille = [face(0.36, 2.0), face(0.64, 2.0),
        face(0.64, 4.5), face(0.36, 4.5)];
      worldPoly(grille, "#263333", "#52605a", 0.38);
      for (let j = 1; j <= 4; j++) {
        const f = 0.36 + j * 0.056;
        worldStroke([face(f, 2.25), face(f, 4.2)], "#111e22", 0.36);
      }
      worldStroke([face(0.39, 4.2), face(0.61, 4.2)], "#657067", 0.35);
      if (
        quayFixtureOn(c, a, u)
      )
        {
          p.save();
          p.globalAlpha=lampDuty();
          lamp(...face(0.5, 3.2), k, 4);
          p.restore();
        }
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
// A seeded curved dirt path remains exactly connected to each real neighbor.
// All arms meet at the same shared-edge center and width, while their
// interiors meander independently. The render never changes route topology.
function pathInfo(a, b, mask, variant) {
  const r = Math.hypot(a, b);
  let best = {
    dist: r,
    width: 0.15 + 0.023 * (variant % 3),
    along: 0,
    turn: -1,
  };
  for (let i = 0; i < 4; i++) {
    if (!(mask & (1 << i))) continue;
    const along = i === 0 ? a : i === 1 ? b : i === 2 ? -a : -b;
    if (along < 0) continue;
    const cross = i % 2 === 0 ? b : a;
    const phase = Math.min(1, along * 2);
    const shift =
      Math.sin(Math.PI * phase) * (0.15 * (rand(variant * 251 + i * 47) - 0.5));
    const width =
      0.165 +
      Math.sin(Math.PI * phase) * (0.06 * (rand(variant * 41 + i * 19) - 0.38));
    const dist = Math.abs(cross - shift);
    if (dist - width < best.dist - best.width)
      best = { dist, width, along, turn: i };
  }
  return best;
}
// Actual traversed edges are the only source of organic trails. Quantize
// *visual* strength to ten stages so the cached terrain is not rebuilt
// every simulation tick. The simulation retains full precision.
function trailVisual(c) {
  if (c.t !== -1 || c.site || c.pile || condition(c.integrity) <= 0)
    return [0, 0, 0, 0];
  return dirs.map(([dx, dy], i) => {
    const q = deck(c.x + dx, c.y + dy);
    if (!q || q.t !== -1 || q.site || q.pile || condition(q.integrity) <= 0)
      return 0;
    const a = Math.max(0, Math.min(1, Number(c.trail?.[i]) || 0)),
      b = Math.max(0, Math.min(1, Number(q.trail?.[(i + 2) % 4]) || 0));
    return Math.floor(Math.min(a, b) * 10 + 0.00001) / 10;
  });
}
function wornAt(trails, a, b, variant) {
  let best = 0;
  const center = Math.max(...trails);
  if (center > 0 && Math.hypot(a, b) < 0.085 + center * 0.093) best = center;
  for (let i = 0; i < 4; i++) {
    const v = trails[i];
    if (!v) continue;
    const along = i === 0 ? a : i === 1 ? b : i === 2 ? -a : -b;
    if (along < 0) continue;
    const cross = i % 2 === 0 ? b : a,
      f = Math.min(1, along * 2);
    const bend =
      Math.sin(f * Math.PI) * (0.22 * (rand(variant * 57 + i * 31) - 0.5));
    const width =
      0.066 +
      v * 0.107 +
      Math.sin(f * Math.PI) * 0.058 * (rand(variant * 19 + i * 27) - 0.35);
    const d = Math.abs(cross - bend),
      ragged = 0.012 * Math.sin(along * 69 + variant * 1.7) * Math.sin(f * Math.PI);
    if (d < width + ragged + 0.045)
      best = Math.max(
        best,
        v * (d < width ? 1 : Math.max(0, (width + 0.045 - d) / 0.045) * 0.53),
      );
  }
  return best;
}
function wornScreen(c, dx, dy, trail = trailVisual(c)) {
  // Local points on the same projected diamond as surfacePrint.
  return wornAt(
    trail,
    dx / 32 + dy / 16,
    -dx / 32 + dy / 16,
    ((Math.imul(c.x + 79, 91771) ^ Math.imul(c.y + 193, 8179) ^ S.art.seed) >>>
      0) %
      24,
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
  const traffic = trailVisual(c),
    trafficKey = traffic.join(","),
    localTrail = traffic.map((v, i) => (road && mask & (1 << i) ? 0 : v));
  const tone = c.look?.tone ?? 0;
  const natural = c.born === undefined;
  const key = [
    S.art.seed,
    c.x,
    c.y,
    tone,
    variant,
    road,
    paved,
    mask,
    c.t === -1,
    natural,
    trafficKey,
  ].join("/");
  if (surfacePrints.has(key)) return surfacePrints.get(key);
  const sheet = document.createElement("canvas");
  sheet.width = 33 * artScale;
  sheet.height = 17 * artScale;
  const q = sheet.getContext("2d");
  const field = ["#202d2b", "#233031", "#27332e"][tone];
  for (let yy = 0; yy < sheet.height; yy++)
    for (let xx = 0; xx < sheet.width; xx++) {
      const x = xx / artScale - 16,
        y = yy / artScale - 8;
      if (Math.abs(x) + 2 * Math.abs(y) > 16.33) continue;
      const a = x / 32 + y / 16,
        b = -x / 32 + y / 16,
        u = Math.abs(a),
        v = Math.abs(b);
      const A = c.x + a,
        B = c.y + b,
        phase = (S.art.seed % 1307) * 0.037;
      // Soil strata continue across tile borders: a reclaimed island, not a
      // checkerboard of individually textured stones.
      const mud =
        Math.sin(A * 3.8 + B * 1.2 + phase + Math.sin(B * 2.1) * 0.8) *
        Math.cos(B * 2.8 - A * 0.7 - phase);
      const fleck =
        Math.sin(A * 28 + B * 13 + phase) * Math.cos(B * 24 - A * 8);
      const wet =
        Math.sin(A * 7.8 + Math.sin(B * 5.2 + phase)) *
        Math.cos(B * 5.1 + phase);
      let k = natural
        ? mud > 0.43
          ? "#343e33"
          : mud < -0.46
            ? "#1e2c2c"
            : field
        : "#35413d";
      // Moss grows in continuous sheltered bands, and exposed shale
      // peeks through. This is a coherent world field rather than dots.
      const moss =
        Math.sin(A * 2.8 + phase + Math.sin(B * 2.2)) *
        Math.cos(B * 2.4 - phase * 0.34);
      if (natural && moss > 0.34 && wet > 0.1)
        k = moss > 0.67 ? "#364532" : "#2a3a30";
      if (natural && moss > 0.63 && fleck > 0.45) k = "#43503a";
      if (natural && mud < -0.19 && wet < -0.15 && fleck < -0.63) k = "#29383a";
      if (natural && mud > 0.6 && fleck > 0.55) k = "#42463b";
      if (natural && mud > -0.12 && wet > 0.18) {
        const grit = rand(
          Math.floor(A * 19) * 389 + Math.floor(B * 19) * 97 + phase,
        );
        if (fleck > 0.42 && grit > 0.4) k = mud > 0.25 ? "#41463a" : "#303d37";
        else if (fleck < -0.66 && grit < 0.4) k = "#293934";
        if (mud > 0.51 && wet > 0.29 && grit > 0.83) k = "#635a47";
      }
      if (natural && wet < -0.74) k = "#192d31";
      else if (natural && wet < -0.67 && mud < 0.12) k = "#3a504c";
      if (!natural) {
        if (u >= 0.491 || v >= 0.491) k = "#19282c";
        else if (a < -0.44 || b < -0.44) k = "#5d6357";
        else if ((variant % 2 === 0 ? u : v) < 0.028) k = "#26373b";
        else if (variant % 3 === 1 && u < 0.22 && v < 0.22)
          k = u > 0.14 || v > 0.14 ? "#28383a" : "#48534c";
      }
      if (
        !paved &&
        c.t === -1 &&
        variant % 4 === 1 &&
        a > -0.18 &&
        a < 0.18 &&
        v < 0.28
      ) {
        k = Math.floor((b + 0.5) * 15) % 3 === 0 ? "#535d57" : "#253438";
      }
      if (natural && !paved && mud > 0.36 && wet > 0.3 && fleck > 0.68)
        k = "#675747";
      if (paved) {
        const path = pathInfo(a, b, mask, variant),
          dist = path.dist,
          width = path.width;
        const taper = Math.max(0, 1 - path.along * 2),
          rough = Math.sin(path.along * 31 + variant * 2.11) * 0.014 * taper;
        if (dist < width + rough + 0.032) {
          k =
            dist > width + rough
              ? "#343e39"
              : mud > 0.2
                ? "#43483b"
                : "#39473f";
          if (dist < width * 0.4 && wet > 0.5) k = "#334849";
          if (Math.abs(dist - width * 0.6) < 0.018 && path.along > 0.1)
            k = "#3a4540";
          if (dist < width && wet > 0.3 && fleck > 0.76) k = "#6b6957";
          if (
            !natural &&
            variant % 4 === 1 &&
            path.along > 0.13 &&
            path.along < 0.33 &&
            dist < width * 0.9
          )
            k = Math.floor(path.along * 38) % 3 === 0 ? "#27383a" : "#60695e";
        }
        if (path.along >= 0.48 && dist <= 0.17) k = "#39473f";
      }
      if (!landing && c.t === -1 && !(road && roadShape(a, b, mask, 0.145))) {
        const wear = wornAt(localTrail, a, b, variant);
        if (wear > 0) {
          // Thin routes first strip moss; repeated passages uncover wet
          // concrete and wheel ruts. The worn edge never turns into a
          // painted highway or extends into a blocked neighboring tile.
          const skid = Math.sin(A * 37 + B * 15 + phase) * Math.cos(B * 22);
          // Gravel remains in the ruts; compacted mud is warm-grey and
          // the puddles keep their colder highlights. Seeded erosion
          // fragments the edges rather than painting continuous stripes.
          const grit = rand(Math.floor(A * 25) * 613 + Math.floor(B * 25) * 73);
          if (wear > 0.7)
            k = skid > 0.62 && grit > 0.38 ? "#817765" :
              wet < -0.43 ? "#344345" : grit < 0.14 ? "#323b33" : "#575548";
          else if (wear > 0.43)
            k = skid > 0.54 && grit > 0.42 ? "#6b6352" :
              wet < -0.52 ? "#2e4140" : grit < 0.15 ? "#394139" : "#4a4e40";
          else if (wear > 0.08)
            k = skid > 0.71 ? "#55594a" : wear > 0.18 ? "#41483a" : "#304039";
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
// Long, torn puddles of standing brackish water follow the seeded
// terrain. The same profiles feed the lighting renderer, so reflection
// pixels only appear where standing water actually exists.
const wetProfileCache = new WeakMap();
function wetProfiles(c) {
  if (c.site || c.pile || c.t >= 0 || condition(c.integrity) <= 0) return [];
  const n = c.x * 193 + c.y * 137 + S.art.seed,
    seed = (S.art.seed % 793) * 0.026;
  const basin =
    Math.sin(c.x * 0.91 + c.y * 0.39 + seed) *
    Math.cos(c.y * 0.67 - c.x * 0.42);
  const count = basin > 0.16 ? 2 : rand(n + 19) > 0.68 ? 1 : 0;
  const trail = trailVisual(c),
    profileKey = [S.art.seed, c.road, trail.join(",")].join("/");
  const old = wetProfileCache.get(c);
  if (old?.key === profileKey) return old.out;
  const [x, y] = grid(c.x, c.y),
    out = [];
  for (let j = 0; j < count; j++) {
    const k = n + j * 57;
    const dx = (rand(k + 7) - 0.5) * 12,
      dy = (rand(k + 12) - 0.5) * 4.4;
    // Small wheel-rut puddles persist after traffic; larger pools remain
    // at the edge of the path instead of disappearing from an entire tile.
    const wear = c.road ? 0.78 : wornScreen(c, dx, dy, trail);
    const rx = (3.6 + rand(k + 42) * 7.1) * (1 - wear * 0.4),
      ry = (0.9 + rand(k + 67) * 2.3) * (1 - wear * 0.34);
    const pts = [];
    for (let m = 0; m < 10; m++) {
      const a = (m * Math.PI) / 5,
        rr =
          0.58 +
          rand(k + 101 + m * 37) * 0.46 +
          (m === 2 && j === 0 ? 0.18 : 0);
      const u = Math.cos(a) * rx * rr,
        v = Math.sin(a) * ry * rr;
      pts.push([x + dx + u, y + dy + v + u * (rand(k + 27) - 0.5) * 0.22]);
    }
    out.push({ x: x + dx, y: y + dy, rx, ry, pts, key: k });
  }
  wetProfileCache.set(c, { key: profileKey, out });
  return out;
}
function paintWetGround(c) {
  const [x, y] = grid(c.x, c.y);
  for (const q of wetProfiles(c)) {
    p.save();
    p.beginPath();
    p.moveTo(x - 16, y);
    p.lineTo(x, y - 8);
    p.lineTo(x + 16, y);
    p.lineTo(x, y + 8);
    p.closePath();
    p.clip();
    worldPoly(q.pts, "#102429", "#30413e", 0.56);
    // Thin oily lip, old submerged grit and broken shallow edge,
    // leaving a broad dark reflective center.
    const rim = q.pts.slice(1 + (q.key % 2), 4 + (q.key % 2));
    worldStroke(rim, "#526a649b", 0.47);
    worldStroke(q.pts.slice(5, 9), "#0e1b20", 0.55);
    for (let j = 0; j < 3; j++) {
      const u = (rand(q.key + j * 23) - 0.5) * q.rx * 1.1,
        v = (rand(q.key + j * 31) - 0.5) * q.ry * 0.85;
      box(q.x + u, q.y + v, 0.65 + rand(q.key + j * 17) * 1.5, 0.43, "#294245");
    }
    // Discrete expanding ripples on actual puddles, never on dry soil.
    const a = (t * (0.31 + weatherSeverity() * 0.54) + rand(q.key + 134)) % 1;
    if (a < 0.63 && weatherSeverity() > 0.08) {
      const d = 0.42 + a * 2.2,
        xx = q.x + (rand(q.key + 22) - 0.5) * q.rx * 0.56,
        yy = q.y + (rand(q.key + 23) - 0.5) * q.ry * 0.45;
      const ink =
        "rgba(111,151,145," + 0.36 * (1 - a) * (weatherSeverity() + 0.3) + ")";
      box(xx - d, yy, 0.6, 0.48, ink);
      box(xx + d, yy, 0.6, 0.48, ink);
      box(xx - 1, yy + d * 0.32, 1.6, 0.42, ink);
    }
    p.restore();
  }
}
function plantTuft(x, y, z, k, type) {
  // Salt-stunted ferns, bent reeds, dead straw and broad-leaf weeds. Each
  // root lies in real ground and leaves point in a unified storm direction.
  box(x - 1.1, y - 0.1, 2.6, 0.62, "#132c26");
  if (
    type === 0 &&
    rand(k + 291) > 0.55 &&
    kitProp(p, 12, x, y + 0.4, 6.2 + z * 0.65)
  ) {
    return;
  }
  if (type === 0) {
    // Moss cushion with tiny detached runner and leathery fern fronds.
    worldPoly(
      [
        [x - 2.2, y],
        [x - 1.2, y - 1.2],
        [x + 0.8, y - 1.5],
        [x + 2.4, y - 0.3],
        [x + 1.1, y + 0.7],
      ],
      "#283b2d",
      null,
    );
    for (let j = 0; j < 3; j++)
      box(
        x - 1.25 + j * 0.81,
        y - 0.8 + Math.sin(j * 2 + k) * 0.5,
        0.84,
        0.52,
        j === 0 ? "#46593b" : "#354a34",
      );
    worldStroke(
      [
        [x, y],
        [x - 0.2, y - z * 0.72],
        [x - 1.1, y - z],
      ],
      "#58704a",
      0.52,
    );
    for (let j = 0; j < 3; j++) {
      const h = z * (0.32 + j * 0.19),
        f = 0.85 + j * 0.18;
      worldStroke(
        [
          [x - h * 0.08, y - h],
          [x - f, y - h - 0.55],
          [x - f - 1, y - h - 0.11],
        ],
        "#4b6645",
        0.48,
      );
      worldStroke(
        [
          [x - h * 0.08, y - h],
          [x + f * 0.7, y - h - 0.7],
          [x + f * 1.4, y - h - 0.38],
        ],
        "#354d36",
        0.47,
      );
    }
  } else if (type === 1) {
    // Long wind-bent reeds with a dark stem and faded seed head.
    for (let j = 0; j < 3; j++) {
      const u = (j - 1) * 0.62,
        h = z * (0.7 + rand(k + j * 73) * 0.35),
        bend = (rand(k + j * 31) - 0.7) * 1.1;
      worldStroke(
        [
          [x + u, y],
          [x + u + bend * 0.35, y - h * 0.55],
          [x + u + bend - 1, y - h],
        ],
        j === 1 ? "#667448" : "#40533a",
        0.52,
      );
      if (j !== 1) box(x + u + bend - 1.2, y - h - 0.43, 0.57, 0.94, "#78684c");
    }
  } else if (type === 2) {
    // Torn broad leaves; a little jagged foliage breaks the deck silhouette.
    for (let j = 0; j < 4; j++) {
      const a = (j - 1.5) * 0.9,
        h = z * (0.5 + rand(k + j * 67) * 0.49);
      worldPoly(
        [
          [x, y],
          [x + a * 0.19 - 0.42, y - h * 0.6],
          [x + a - 0.72, y - h],
          [x + a + 0.3, y - h - 0.33],
          [x + a * 0.46 + 0.36, y - h * 0.47],
        ],
        j % 2 ? "#40593a" : "#314c3a",
        null,
      );
      if (j === 2)
        worldStroke(
          [
            [x, y],
            [x + a, y - h],
          ],
          "#719060",
          0.42,
        );
    }
  } else {
    // Dead weed litter and flattened stems among corroded rubble.
    worldStroke(
      [
        [x - 2, y + 0.1],
        [x - 0.55, y - z * 0.24],
        [x + 0.26, y - z * 0.55],
        [x + 1.4, y - z * 0.66],
      ],
      "#665b3e",
      0.58,
    );
    worldStroke(
      [
        [x + 2, y + 0.4],
        [x + 0.7, y - 0.5],
        [x - 1.1, y - 0.72],
      ],
      "#483f30",
      0.57,
    );
    box(x - 0.3, y - 0.7, 0.6, 0.51, "#8a7953");
  }
}
function paintYardGrowth(c) {
  if (c.site || c.pile || c.t >= 0 || condition(c.integrity) <= 0) return;
  const [x, y] = grid(c.x, c.y),
    n = c.x * 317 + c.y * 137 + S.art.seed,
    seed = (S.art.seed % 971) * 0.037,
    traffic = trailVisual(c);
  const growth = Math.max(0, Math.min(1, c.weeds ?? 0)),
    sheltered =
      Math.sin(c.x * 0.56 + c.y * 0.71 + seed) *
      Math.cos(c.y * 0.78 - c.x * 0.37 + seed);
  // Wind deposits biological matter at sheltered unvisited edges; real
  // hazard growth adds more foliage. Built roads have only verge growth.
  const count = 1 + Math.floor(Math.max(0, sheltered + 0.1) * 8 + growth * 17);
  const mask = c.road ? roadLinks(c) : 0;
  for (let j = 0; j < count; j++) {
    const k = n + j * 131,
      cluster = Math.floor(j / 3),
      ck = n + cluster * 479,
      cy = (rand(ck + 21) - 0.5) * 8.6,
      cx = (rand(ck + 37) - 0.5) * (23 - 3.6 * Math.abs(cy)),
      dy = cy + (rand(k + 58) - 0.5) * 2,
      dx = cx + (rand(k + 83) - 0.5) * 3.6;
    const a = dx / 32 + dy / 16,
      b = -dx / 32 + dy / 16,
      wear = wornScreen(c, dx, dy, traffic);
    if ((c.road && roadShape(a, b, mask, 0.19)) || wear > 0.31) continue;
    const z = (0.95 + rand(k + 51) * 2.55 + growth * 2.1) * (1 - wear * 0.8);
    const type = rand(k + 11) < 0.45 ? 0 : Math.floor(rand(k + 91) * 4);
    plantTuft(x + dx, y + dy, z, k, type);
  }
}
function paintGroundWrecks(c) {
  if (c.site || c.pile || c.t >= 0 || condition(c.integrity) <= 0) return;
  const [x, y] = grid(c.x, c.y),
    k = c.x * 179 + c.y * 91 + S.art.seed,
    traffic = trailVisual(c),
    outside = dirs.some(([dx, dy]) => !deck(c.x + dx, c.y + dy));
  const deposit =
    Math.sin(c.x * 0.63 + c.y * 0.38 + (S.art.seed % 97) * 0.07) *
    Math.cos(c.y * 0.66 - c.x * 0.33);
  if (deposit < -0.07 && !outside) return;
  const count = outside && deposit > 0.17 ? 4 : deposit > 0.42 ? 3 : 1;
  for (let j = 0; j < count; j++) {
    const dx = (rand(k + j * 39) - 0.5) * 17,
      dy = (rand(k + 87 + j * 51) - 0.5) * 6;
    const a = dx / 32 + dy / 16,
      b = -dx / 32 + dy / 16,
      wear = wornScreen(c, dx, dy, traffic);
    if ((c.road && roadShape(a, b, roadLinks(c), 0.19)) || wear > 0.29)
      continue;
    const f = rand(k + j * 111 + 8),
      size = 0.3 + 0.33 * f;
    // Noncollectible decayed refuse lies flat, with recognizable
    // bent iron, broken panels and occasional embedded CRT. Never
    // duplicate simulation-owned cargo/piles.
    p.save();
    p.translate(x + dx, y + dy);
    p.scale(size, size * 0.74);
    p.globalAlpha = 0.68;
    paintSalvage(
      0,
      0,
      k + j * 287,
      j === 0 && deposit > 0.4 ? "beached" : "husk",
      1,
      j === 0 ? "" : "building",
    );
    // Broken metal edges, small rust streaks and flattened grass litter
    // paint beside each embedded fragment, on the actual ground plane.
    box(-1.7, 1.7, 1.4, 0.45, "#786347");
    box(2.6, 0.6, 0.68, 0.53, "#79786a");
    p.restore();
  }
}
function ground(c) {
  let [x, y] = grid(c.x, c.y),
    n = c.x * 97 + 21 * c.y + S.art.seed;
  p.drawImage(surfacePrint(c), x - 16, y - 8, 33, 17);
  paintWetGround(c);
  paintYardGrowth(c);
  paintGroundWrecks(c);
  const wear = 1 - condition(c.integrity);
  for (let j = 0; j < Math.floor(wear * 11); j++) {
    const v = Math.floor(rand(n + j * 13) * 13 - 6);
    const u = Math.floor((rand(n + j * 19) - 0.5) * (26 - 3.6 * Math.abs(v)));
    box(x + u, y + v, 2, 1, j % 3 ? "#544839" : "#212d30");
  }
  if (wear > 0.4) {
    line(x - 10, y - 2, x - 4, y + 2, "#202d30");
    line(x - 4, y + 2, x + 4, y - 1, "#202d30");
    if (wear > 0.65) line(x + 4, y - 1, x + 9, y + 3, "#0b1014");
  }
  if (wear >= 1) {
    diamond(x, y, "#111b23");
    line(x - 9, y - 3, x + 9, y + 3, "#504034");
    line(x - 9, y + 3, x + 9, y - 3, "#504034");
  }
  edges(c, (a, b, u, v, front) => {
    if (c.born === undefined) {
      const m = (a + u) * 0.5,
        n = (b + v) * 0.5;
      worldStroke(
        [
          [a, b],
          [a + (m - a) * 0.7, b + (n - b) * 0.7 - 0.3],
          [m, n + rand(c.x * 97 + c.y * 61 + a) * 1.2],
          [u, v],
        ],
        "#242e29",
        0.7,
      );
    } else {
      line(a, b, u, v, "#111418");
      line(a, b - 1, u, v - 1, "#494e48");
    }
    for (let j = 4; j < 16; j += 8) {
      if (c.born === undefined && rand(n + j * 73 + a) < 0.79) continue;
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
  if (c.fire > 0.015) {
    // Soot and broken incombustible scrap are the fire's local
    // ground dressing. These are not invented extra collectible loads.
    p.save();
    p.beginPath();
    p.moveTo(x - 16, y);
    p.lineTo(x, y - 8);
    p.lineTo(x + 16, y);
    p.lineTo(x, y + 8);
    p.closePath();
    p.clip();
    const f = Math.min(1, c.fire);
    for (let j = 0; j < 13; j++) {
      const k = n + j * 107,
        u = x + (rand(k + 2) - 0.5) * (8 + f * 15),
        v = y + (rand(k + 19) - 0.5) * (3 + f * 6),
        z = 0.8 + rand(k + 41) * 2.2;
      worldPoly([[u-z,v], [u-0.7,v-z*0.6], [u+z,v-0.4],
        [u+0.7,v+z*0.36]], j % 3 ? "#211e1bce" : "#3b2a22e0");
      if (j % 3 === 0) {
        worldStroke([[u-z*0.6,v-0.15], [u+0.1,v-z*0.38], [u+z*0.44,v-0.1]],
          "#795036", 0.58);
        box(u-z*0.44, v-0.48, 0.52, 0.48, "#ad6c38");
      }
    }
    p.restore();
  }
  if (storm > 0.13 || condition(c.integrity) < 0.65) {
    const f = Math.max(storm, 1 - condition(c.integrity)),
      dx = (rand(n + 25) - 0.5) * 9,
      offset = (rand(n + 57) - 0.5) * 3,
      reach = 0.56 + f * 0.44;
    worldStroke(
      [
        [x - 12 * reach, y - 2 + offset],
        [x + dx - 2, y - 2.4 + offset],
        [x + dx - 1, y + 1 + offset],
        [x + dx + 3, y + 1.7 + offset],
        [x + 10 * reach, y + 3 + offset],
      ],
      f > 0.65 ? "#17282a" : "#243638",
      0.38 + f * 0.48,
    );
    worldStroke(
      [
        [x + dx - 1, y + 1.4],
        [x + dx - 3, y + 3.5],
        [x + dx - 1, y + 5],
      ],
      "#2c3a3a",
      0.42,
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
  if (p === pickCtx) return;
  halo(x, y - 1, 5 + fire * 5, "rgba(231,94,29," + 0.22 * fire + ")");
  // Smoke is a continuous wind-torn, expanding pixel plume above the
  // actual fire. No uniform round blobs and no pickable smoke.
  p.save();
  for (let j = 0; j < 18; j++) {
    const f = (t * (0.17 + severity * 0.13) + rand(key + j * 113)) % 1,
      sid = (rand(key + 27 + j * 19) - 0.5),
      xx = x - f * (10 + 14 * severity) + Math.sin(f * 8 + j) * f * 2.5,
      yy = y - 5 - f * (16 + fire * 15),
      radius = 1.8 + f * (4.6 + fire * 2);
    p.globalAlpha = Math.min(1, (0.24 + fire * 0.21) * (1 - f) * Math.min(1, f * 6));
    const smoke = f < 0.22 ? "#51362c" : f < 0.55 ? "#171e21" : "#263034";
    for (let q = 0; q < 5; q++) {
      const dx = (rand(key + j * 191 + q * 29) - 0.5) * radius * 1.4,
        dy = (rand(key + j * 31 + q * 7) - 0.5) * radius * 0.8,
        ww = Math.ceil((0.6 + rand(key + q * 19 + j * 77) * 0.7) * radius);
      box(xx + dx + sid * radius, yy + dy, ww, Math.max(1, Math.floor(radius * 0.6)), smoke);
    }
  }
  p.restore();
  // Bright embers separate physically from the fuel, lifting into the
  // same wind and cooling from white-orange to red.
  for (let j = 0; j < 11; j++) {
    const f = (t * (0.62 + severity * 0.27) + rand(key + j * 59)) % 1;
    if (f > 0.76) continue;
    const vx = (rand(key + j * 37) - 0.52) * 5 - gale * 2,
      vy = -(4 + rand(key + j * 47) * 12);
    const xx = x + vx * f, yy = y - 3 + vy * f + f * f * 2;
    box(xx, yy, f < 0.15 ? 0.8 : 0.52, 0.56,
      f < 0.21 ? "#ffe5a1" : f < 0.48 ? "#ec9b49" : "#ad4d31");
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
  if (c.wrecked && condition(c.health) <= 0) {
    const seed = c.look?.seed ?? c.x * 179 + c.y * 431 + S.art.seed;
    const burned = Number.isFinite(c.fireCollapsedAt);
    // Even after salvage there is an obstructing dark foundation and
    // fractured wall frame, until the simulation clears/rebuilds it.
    worldPoly(
      [
        [x - 13, y],
        [x, y - 7],
        [x + 13, y],
        [x, y + 6],
      ],
      burned ? "#292724" : "#253436",
      "#182527",
      0.65,
    );
    worldPoly(
      [
        [x - 11, y - 0.4],
        [x - 11, y - 7],
        [x - 6, y - 9],
        [x - 3, y - 5],
        [x - 3, y],
      ],
      burned ? "#38312c" : "#3d4946",
      "#202b2b",
      0.62,
    );
    worldPoly(
      [
        [x + 3, y - 1],
        [x + 3, y - 8],
        [x + 8, y - 5],
        [x + 10, y - 5],
        [x + 10, y + 2],
      ],
      burned ? "#302925" : "#3e4845",
      "#202829",
      0.65,
    );
    worldStroke(
      [
        [x - 11, y - 7],
        [x - 6, y - 11],
        [x - 6, y - 4],
        [x + 6, y - 8],
      ],
      "#705b48",
      0.72,
    );
    if (burned) {
      // Broken truss, buckled cladding and ash are grounded inside the
      // same ruin footprint, not a new intact machine or a resource pile.
      worldPoly([[x-8,y-1],[x-2,y-5],[x+4,y-2],[x-1,y+2]],
        "#514333","#231f1c",0.62);
      for (let j=0;j<5;j++) {
        const a=x-7+j*1.7;
        worldStroke([[a,y-1.3-j*0.64],[a+3.5,y+0.4-j*0.5]],"#77604a",0.44);
      }
      worldStroke([[x-9,y-5],[x-6,y-2],[x+5,y+3]],"#1a201f",1.6);
      worldStroke([[x-9,y-5],[x-6,y-2],[x+5,y+3]],"#6f5844",0.57);
      worldStroke([[x-1,y-4],[x+4,y-6],[x+8,y-2]],"#241f1b",1.1);
      worldStroke([[x+3,y-5],[x+2,y-1],[x+7,y+1]],"#7b6751",0.48);
      // Char and collapsed fragments sit inside the existing foundation.
      for (let j=0;j<12;j++) {
        const q=seed+j*71, dy=(rand(q+17)-0.5)*7,
          dx=(rand(q+31)-0.5)*(19-Math.abs(dy)*2.4);
        box(x+dx,y+dy,1+rand(q)*1.5,0.55+rand(q+9)*0.65,
          j%3 ? "#191e1c" : "#665347");
      }
    }
    p.save();
    p.globalAlpha = c.salvaged ? 0.68 : 0.92;
    paintSalvage(x, y, seed, "husk", 1, "building");
    p.restore();
    if (burned && p !== pickCtx && c.fire <= 0.015 && S.age - c.fireCollapsedAt < 30) {
      const life = Math.max(0,1-(S.age-c.fireCollapsedAt)/30);
      p.save();
      for (let j=0;j<7;j++) {
        const f=(t*0.24+rand(seed+j*47))%1;
        p.globalAlpha=life*(1-f)*0.28;
        box(x+1-f*(8+weatherSeverity()*9)+(rand(seed+j*31)-0.5)*f*6,
          y-4-f*15,1+f*3,1+f*2,"#39403c");
      }
      p.restore();
    }
    return;
  }
  const art = artwork(c);
  const health = Math.min(condition(c.health), condition(c.integrity));
  const network = typeof networkStatus === "function" ? networkStatus(c) : null;
  const running =
    (!network ||
      ((!network.needsPower || network.powered) &&
        (!network.needsPipe || network.piped))) &&
    health > 0;
  for (let j = 0; j < 3; j++)
    box(x + 1 + j, y + 1 + j * 0.7, 6 - j, 1, "#1728289b");
  p.save();
  p.filter =
    "brightness(" +
    ((running ? 0.56 : 0.26) + (running ? 0.37 : 0.28) * health) +
    ") saturate(" +
    (0.35 + 0.65 * health) +
    ")";
  p.drawImage(art.canvas, x - 32, y - 67, 64, 80);
  p.restore();
  // The base windows are reflective dusty glass, not emissive skylights.
  // Cover only the existing glass interior's known image pixels.
  if (!buildingFixtureOn(c) && art.glassLights)
    for (const win of art.glassLights) {
      const sx = x - 32 + win.at[0], sy = y - 67 + win.at[1];
      box(sx,sy,win.width,0.72,"#172529b5");
    }
  // Emissive accents are reserved for real operating facilities. The lamp is
  // registered to the same facade coordinate as the drawn fixture.
  const lit = running && health > 0.15 && buildingFixtureOn(c);
  p.save();
  p.globalAlpha *= lampDuty();
  if (lit && art.serviceLamp) {
    const [lx, ly] = art.serviceLamp;
    const sx = x - 32 + lx,
      sy = y - 67 + ly;
    const powerActive =
      (network?.needsPower && network.powered) ||
      (network?.generation ?? 0) > 0;
    const wet = network?.needsPipe && network.piped;
    const color = wet ? "#c6c782" : powerActive ? "#8ed9dc" : "#ffc07b";
    halo(sx, sy, 4.6, color + "57");
    box(sx - 0.75, sy - 0.1, 1.7, 0.78, color);
    box(sx, sy, 0.65, 0.65, "#fff0cf");
  }

  if (lit && art.glassLights)
    for (const win of art.glassLights.slice(0,1)) {
      const sx = x - 32 + win.at[0],
        sy = y - 67 + win.at[1];
      const color = win.warm ? "#efc388" : "#90caca";
      halo(sx, sy, 2.8, color + "29");
      box(sx, sy, win.width, 0.72, color + "de");
      box(sx, sy, Math.min(win.width, 0.74), 0.62, "#e6e7bd");
    }
  if (lit && art.searchLight) {
    const sx = x - 32 + art.searchLight[0],
      sy = y - 67 + art.searchLight[1];
    halo(sx, sy, 4.5, "#bce7df62");
    box(sx - 0.42, sy - 0.22, 1.35, 0.83, "#9bc9c6");
    box(sx, sy, 0.65, 0.65, "#e4eee2");
  }
  p.restore();
  // Corrosion is seeded and accumulates on the actual silhouette, never the air.
  for (let j = 0; j < Math.floor((1 - health) * 29); j++) {
    const u = Math.floor(rand(c.x * 13 + c.y * 37 + j * 17) * 64);
    const v = Math.floor(rand(c.x * 31 + c.y * 11 + j * 29) * 80);
    if (art.pix[(v * 64 + u) * 4 + 3])
      box(x + u - 32, y + v - 67, 1, 1, j % 3 ? "#655044" : "#20292b");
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
        const ink = "rgba(27,39,41," + 0.43 * (1 - f) * health + ")";
        box(xx - r * 0.65, yy - r * 0.24, r * 1.25, r * 0.48, ink);
        box(xx - r * 0.43, yy - r * 0.51, r * 0.89, r * 0.89, ink);
        if (j % 4 === 0)
          box(
            xx - r * 0.34,
            yy - r * 0.57,
            r * 0.55,
            0.55,
            "rgba(58,70,67," + 0.17 * (1 - f) * health + ")",
          );
      }
    }
  }
}
function shoreFloatAnchor(d) {
  let x = d.x,
    y = d.y + waterLevel;
  if (d.shoreX !== undefined) {
    const normal = dirs[d.shoreSide] ?? [1, 0];
    const edge = coastProfiles().find(
      (p) =>
        p.c.x === d.shoreX &&
        p.c.y === d.shoreY &&
        p.normal[0] === normal[0] &&
        p.normal[1] === normal[1],
    );
    if (edge) {
      const a = edge.top[0],
        b = edge.top.at(-1),
        dx = b[0] - a[0],
        dy = b[1] - a[1];
      const f = Math.max(
        0.07,
        Math.min(
          0.93,
          ((d.x - a[0]) * dx + (d.y - a[1]) * dy) / (dx * dx + dy * dy),
        ),
      );
      const j = Math.min(
          edge.foot.length - 2,
          Math.floor(f * (edge.foot.length - 1)),
        ),
        g = f * (edge.foot.length - 1) - j;
      const u = edge.foot[j],
        v = edge.foot[j + 1],
        outside = edge.natural ? 2.4 : 1.1;
      x = u[0] + (v[0] - u[0]) * g + edge.out[0] * outside;
      y = u[1] + (v[1] - u[1]) * g + edge.out[1] * outside;
    }
  }
  return [x,y];
}
const smoothHaul=f=>{const z=Math.max(0,Math.min(1,f));return z*z*(3-2*z)};
function haulPose(d) {
  const anchor=shoreFloatAnchor(d);
  if(!d.hooked)return {anchor,position:anchor,size:1};
  const b=S.bots.find(b=>b.job?.kind==="haul"&&b.job.uid===d.uid&&
    b.phase==="work"&&alive(b));
  if(!b)return {anchor,position:anchor,size:1};
  const [u,v]=grid(b.x,b.y),
    facing=anchor[0]<u?-1:1,
    // Same articulated gripper position as the actual robot work pose.
    W=b.look.hull===2||b.look.hull===4?2.65:2.15,
    reach=1.15,
    sideLean=(1-condition(b.health))*0.9,
    grip=[u+facing*(W+0.35+0.45+reach*0.4+0.41+reach*0.58-0.1),
          v-2.35+reach*0.38+sideLean+0.25],
    casting=Math.max(0,Math.min(1,b.time/0.18)),
    pull=smoothHaul((b.time-0.18)/0.82),
    // Land at the very same carried bundle attachment used by robot().
    carry=[u+3.9*facing,v-2.8],
    position=[anchor[0]+(carry[0]-anchor[0])*pull,
      anchor[1]+(carry[1]-anchor[1])*pull],
    size=1-0.53*smoothHaul((pull-0.68)/0.32);
  return {anchor,position,grip,casting,pull,size,facing,b};
}
function floatPos(d) {
  return haulPose(d).position.map(Math.round);
}
function scrap(d) {
  p.save();
  p.globalAlpha = 1;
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
    // A discarded steel compressor casing, partly ripped open. Flat
    // heavy machinery at water contact, not a monitor riding a little boat.
    poly(
      [
        [-6, -4],
        [-2, -6],
        [5, -3.8],
        [4, 0.2],
        [-3, 1],
      ],
      "#3c4541",
    );
    poly(
      [
        [-6, -4],
        [-2, -6],
        [5, -3.8],
        [1, -1.8],
      ],
      "#71634f",
    );
    poly(
      [
        [-6, -4],
        [1, -1.8],
        [1, 1],
        [-6, -0.9],
      ],
      "#4c4940",
    );
    poly(
      [
        [1, -1.8],
        [5, -3.8],
        [4, 0.2],
        [1, 1],
      ],
      "#293735",
    );
    poly(
      [
        [-4.8, -3.3],
        [-1.5, -2.1],
        [-1.5, 0.1],
        [-4.8, -1.1],
      ],
      "#202a29",
    );
    for (let j = 0; j < 3; j++)
      stroke(
        [
          [-4.4 + j * 0.88, -3.0 + j * 0.31],
          [-4.4 + j * 0.88, -1.2 + j * 0.31],
        ],
        "#706e5d",
        0.4,
      );
    stroke(
      [
        [1.4, -0.45],
        [3.4, -1.45],
        [5.9, -1],
      ],
      "#6f4934",
      1.05,
    );
    stroke(
      [
        [-2.5, -5.7],
        [-0.7, -5.2],
        [1.8, -4.9],
      ],
      "#89755d",
      0.45,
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
    // One tall rusted industrial barrel and a dented horizontal drum,
    // riveted seams and visibly rounded ends give a convincing silhouette.
    poly(
      [
        [-5, -5],
        [-4.8, -7],
        [-1.1, -7.3],
        [0.3, -5.9],
        [0.4, 0],
        [-4.8, -0.35],
      ],
      "#694535",
    );
    p.fillStyle = "#302725";
    p.beginPath();
    p.ellipse(x - 2.4, y - 6.5, 2.48, 1.08, 0, 0, Math.PI * 2);
    p.fill();
    p.strokeStyle = "#a27a56";
    p.lineWidth = 0.42;
    p.stroke();
    poly(
      [
        [-4.4, -5.8],
        [-3.8, -5.45],
        [-3.9, -1.3],
        [-4.45, -0.65],
      ],
      "#966d48",
    );
    stroke(
      [
        [-4.75, -4.7],
        [-2.4, -4.32],
        [0.25, -4.76],
      ],
      "#2e2a24",
      0.82,
    );
    stroke(
      [
        [-4.65, -1.1],
        [-2.3, -0.7],
        [0.2, -1.0],
      ],
      "#9c7251",
      0.56,
    );
    poly(
      [
        [0.3, -2.2],
        [3.8, -4.5],
        [6.3, -3.1],
        [6.0, -0.6],
        [2.2, 1],
      ],
      "#5d4031",
    );
    p.beginPath();
    p.ellipse(x + 4.9, y - 2.44, 1.63, 1.65, -0.3, 0, Math.PI * 2);
    p.fillStyle = "#2b2722";
    p.fill();
    p.strokeStyle = "#a07a56";
    p.lineWidth = 0.49;
    p.stroke();
    stroke(
      [
        [0.9, -2.1],
        [1.6, -0.72],
        [3.2, 0.3],
      ],
      "#ad7952",
      0.65,
    );
  }
  // A few fine torn pieces near each object.
  for (let j = 0; j < 1; j++) {
    const dx = (rand(n + j * 17) - 0.5) * 11,
      dy = rand(n + j * 31) * 1.5;
    p.fillStyle = j === 1 ? light : steel;
    p.fillRect(x + dx, y + dy - 0.5, 1.2, 0.55);
  }
  p.restore();
}
// A workshop's worth of broken parts, drawn in local pixel units. A
// fragment has its own geometry rather than one of eight equal-size boxes.
// Cached composite canvases keep the renderer and alpha hit test identical.
const salvageCache = new Map();
// Original generated prop artwork is used as a modular kit, never a
// fixed scene. Load once before starting, keep deterministic procedural
// fallback if unavailable, and do not swap artwork during a game.
const salvageKitImage = new Image();
let salvageKitEnabled = false;
const salvageKitReady = new Promise((resolve) => {
  let resolved = false;
  const finish = (ok) => {
    if (resolved) return;
    resolved = true;
    salvageKitEnabled =
      ok &&
      salvageKitImage.naturalWidth === 192 &&
      salvageKitImage.naturalHeight === 192;
    resolve();
  };
  salvageKitImage.onload = () => finish(true);
  salvageKitImage.onerror = () => finish(false);
  setTimeout(() => finish(false), 2500);
  if (typeof salvageKitData === "string") salvageKitImage.src = salvageKitData;
  else finish(false);
});
const industrialKitImage = new Image();
let industrialKitEnabled = false;
const industrialKitReady = new Promise((resolve) => {
  let resolved = false;
  const finish = (ok) => {
    if (resolved) return;
    resolved = true;
    industrialKitEnabled =
      ok &&
      industrialKitImage.naturalWidth === 192 &&
      industrialKitImage.naturalHeight === 192;
    resolve();
  };
  industrialKitImage.onload = () => finish(true);
  industrialKitImage.onerror = () => finish(false);
  setTimeout(() => finish(false), 2500);
  if (typeof industrialKitData === "string")
    industrialKitImage.src = industrialKitData;
  else finish(false);
});
function industryProp(context, index, x, y, size) {
  if (!industrialKitEnabled) return false;
  context.drawImage(
    industrialKitImage,
    (index % 4) * 48,
    Math.floor(index / 4) * 48,
    48,
    48,
    x - size / 2,
    y - size * 0.92,
    size,
    size,
  );
  return true;
}
function kitProp(context, index, x, y, size) {
  if (!salvageKitEnabled) return false;
  context.drawImage(
    salvageKitImage,
    (index % 4) * 48,
    Math.floor(index / 4) * 48,
    48,
    48,
    x - size / 2,
    y - size * 0.92,
    size,
    size,
  );
  return true;
}

function salvageArt(seed, mode = "float", bundles = 1, source = "") {
  seed = (Number(seed) || 0) >>> 0;
  const key = [seed, mode, bundles, source].join("/");
  if (salvageCache.has(key)) return salvageCache.get(key);
  const q = document.createElement("canvas");
  const density = 2,
    W = 36,
    H = 26,
    ax = 18,
    ay = 21;
  q.width = W * density;
  q.height = H * density;
  const z = q.getContext("2d");
  z.scale(density, density);
  z.translate(ax, ay);
  z.imageSmoothingEnabled = false;
  z.lineJoin = "bevel";
  z.lineCap = "butt";
  const rng = stream(seed ^ 0x81abd54b),
    ri = (n) => rng(n) / n;
  const edge = "#142023",
    iron = "#384b4e",
    metal = "#69736d",
    rust = "#765844",
    warm = "#a08460";
  function poly(points, color, stroke = edge, b = 0.5) {
    z.beginPath();
    points.forEach(([x, y], i) => (i ? z.lineTo(x, y) : z.moveTo(x, y)));
    z.closePath();
    z.fillStyle = color;
    z.fill();
    if (stroke) {
      z.strokeStyle = stroke;
      z.lineWidth = b;
      z.stroke();
    }
  }
  function line(points, color, b = 0.55) {
    z.beginPath();
    points.forEach(([x, y], i) => (i ? z.lineTo(x, y) : z.moveTo(x, y)));
    z.strokeStyle = color;
    z.lineWidth = b;
    z.stroke();
  }
  function rect(x, y, w, h, color) {
    z.fillStyle = color;
    z.fillRect(x, y, w, h);
  }
  function ring(x, y, a, b, color, w = 0.65) {
    z.beginPath();
    z.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
    z.strokeStyle = color;
    z.lineWidth = w;
    z.stroke();
  }
  function piece(type, x, y, scale, flip, tilt) {
    z.save();
    z.translate(x, y);
    z.rotate(tilt);
    z.scale(scale * flip, scale);
    // Mix actual artistically designed raster components with the original
    // procedural fragments; seeded placement, tilt and size remain free.
    // Old stripped frames deliberately stay as damaged geometric outlines.
    const choice = rand(seed + type * 211 + x * 53 + y * 97 + scale * 17);
    if (mode !== "husk" && salvageKitEnabled && choice < 0.86) {
      const byType = [
        [0, 6, 14],
        [1, 13],
        [4, 11, 8],
        [3, 7, 10],
        [14, 9],
        [2, 3],
        [8, 9, 4],
        source === "robot" ? [15, 5] : [5, 6],
      ];
      const options = byType[type] ?? [4, 14];
      const index =
        options[
          Math.floor(rand(seed + type * 31 + x * 29 + y * 113) * options.length)
        ];
      kitProp(z, index, 0, 1.1, 13.6);
      z.restore();
      return;
    }
    if (type === 0) {
      // Broken CRT housing, recessed green-black glass, torn metal chassis.
      const crack = rng(5);
      poly(
        [
          [-3.8, -5.8],
          [-0.4, -7.5],
          [3.6, -6.3],
          [4.6, -3.4],
          [0.1, -1.8],
          [-3.8, -2.2],
        ],
        "#746f60",
      );
      poly(
        [
          [0.1, -5],
          [3.7, -6.3],
          [4.6, -3.4],
          [4.2, 0.4],
          [0.5, 1.3],
        ],
        "#344344",
      );
      poly(
        [
          [-3.8, -5.8],
          [0.25, -4.5],
          [0.5, 1.3],
          [-3.6, 0.05],
        ],
        "#676e61",
      );
      poly(
        [
          [-3.22, -4.85],
          [-0.48, -4],
          [-0.2, 0.2],
          [-3.05, -0.62],
        ],
        "#192d30",
        "#253839",
        0.38,
      );
      line(
        [
          [-2.9, -4.45],
          [-0.75, -3.78],
        ],
        "#81948a",
        0.45,
      );
      line(
        [
          [-2.6, -3.9],
          [-1.85, -2.5],
          [-2 + crack * 0.18, -1.6],
          [-0.6, -0.15],
        ],
        "#668982",
        0.38,
      );
      for (let j = 0; j < 4; j++)
        line(
          [
            [1 + j * 0.5, -3.35 - j * 0.2],
            [1 + j * 0.5, -1.38 - j * 0.2],
          ],
          "#213236",
          0.4,
        );
      poly(
        [
          [0.5, 0.9],
          [2.75, -0.1],
          [3.1, 0.7],
          [1.2, 1.5],
        ],
        "#8a6c4c",
      );
      line(
        [
          [2.7, 0.5],
          [5.3, 1.3],
          [6.1, 0.7],
          [7.4, 1.5],
        ],
        "#72583f",
        0.6,
      );
    } else if (type === 1) {
      // Ruptured drum, rolling on its side: open dark rim, dented ribs,
      // flaking rust and the shell's flattened jagged lower edge.
      poly(
        [
          [-4.8, -3.8],
          [-3.5, -5.8],
          [2.9, -5.1],
          [5, -2.8],
          [3.9, -0.1],
          [-3.9, 1.1],
        ],
        "#664b3a",
      );
      poly(
        [
          [-4.2, -3.5],
          [-2.6, -5],
          [2.5, -4.43],
          [3.7, -3.1],
          [2.4, -1.8],
          [-3.3, -1.1],
        ],
        "#806149",
        null,
      );
      for (const j of [-3, 1.2]) {
        line(
          [
            [j, -4.9],
            [j + 0.62, -2.1],
            [j + 0.25, 0.05],
          ],
          "#303b3b",
          1,
        );
        line(
          [
            [j - 0.38, -4.6],
            [j + 0.25, -2.1],
            [j - 0.12, 0.1],
          ],
          "#ab8964",
          0.43,
        );
      }
      z.beginPath();
      z.ellipse(3.55, -2.35, 1.6, 2.45, -0.15, 0, Math.PI * 2);
      z.fillStyle = "#283031";
      z.fill();
      z.lineWidth = 0.75;
      z.strokeStyle = "#9b7354";
      z.stroke();
      line(
        [
          [3, -4.35],
          [4.25, -3.5],
          [3.7, -0.5],
          [2.6, -0.6],
        ],
        "#624734",
        0.58,
      );
      poly(
        [
          [-2.3, -0.6],
          [-0.75, -1.5],
          [1.6, -0.3],
          [1.3, 0.55],
          [-2.2, 1.1],
        ],
        "#252f30",
        null,
      );
    } else if (type === 2) {
      // Folded torn roof steel, irregular edges, bent corners, rivets.
      const zig = rng(4) * 0.38;
      poly(
        [
          [-6.3, 0.3],
          [-5.35, -3.8],
          [-3.4, -3.2],
          [-0.2, -6.2],
          [1.1, -5.6],
          [2.4, -2.3],
          [4.1, -3.7],
          [6.9, -1.6],
          [4.2, 1.05],
          [0.3, 0.45],
          [-2.5, 1.2],
        ],
        "#6c6150",
      );
      poly(
        [
          [-5.35, -3.8],
          [-3.4, -3.2],
          [-0.2, -6.2],
          [1.1, -5.6],
          [2.1, -2.35],
          [-2.6, 0.4],
          [-6.3, 0.3],
        ],
        "#53625c",
        null,
      );
      poly(
        [
          [2.1, -2.35],
          [4.1, -3.7],
          [6.9, -1.6],
          [4.2, 1.05],
          [0.3, 0.45],
        ],
        "#886448",
        null,
      );
      for (let j = 0; j < 4; j++) {
        const a = -4.5 + j * 1.25,
          b = -3.1 - j * 0.61 + zig;
        line(
          [
            [a, b],
            [a + 0.8, b + 1.75],
            [a - 0.5, b + 3.1],
          ],
          "#2e4142",
          0.65,
        );
        line(
          [
            [a + 0.41, b],
            [a + 1.2, b + 1.72],
          ],
          "#889083",
          0.4,
        );
      }
      line(
        [
          [2.15, -2.2],
          [0.3, 0.45],
          [4.2, 1.05],
        ],
        "#2a3435",
        0.6,
      );
      rect(-5.1, -0.4, 0.55, 0.55, "#ae9b78");
    } else if (type === 3) {
      // Tangled lengths of bent conduit. The gaps are actually transparent.
      const y = rng(3) * 0.25;
      const path = [
        [-5.5, -0.3],
        [-4.3, -2.4],
        [-1.6, -3.7],
        [1.4, -2.6],
        [2.1, -0.8],
        [0.3, 0.8],
        [-0.7, -0.6],
        [0.1, -3.8],
        [3.1, -5],
        [6.2, -4.2],
      ];
      line(path, "#18282b", 2.0);
      line(path, "#805b43", 1.36);
      line(path.slice(0, 4), "#bd9770", 0.44);
      line(
        [
          [1.1, -2.5],
          [1.7, -3.1],
        ],
        "#2e3b3b",
        1.9,
      );
      line(
        [
          [-3.4, -3],
          [-3.5, -1.6],
        ],
        "#263739",
        1.5,
      );
      line(
        [
          [-5.5, -0.3],
          [-4.7, -0.1],
          [-4.15, 1.1],
          [1, 1.1],
          [3.5, 0.3],
          [6, 1 + y],
        ],
        "#4d5450",
        0.46,
      );
      ring(6.1, -4.21, 0.48, 0.75, "#151e21", 0.56);
    } else if (type === 4) {
      // Discarded PCB with missing chips, traces and snapped copper edge.
      poly(
        [
          [-4.7, -1.2],
          [-4.2, -4.3],
          [0.3, -5.65],
          [4.1, -3.9],
          [3.5, -1.4],
          [0.5, 0.3],
          [-2.1, -0.15],
        ],
        "#3d5147",
      );
      poly(
        [
          [-2.85, -3.3],
          [-0.45, -3.9],
          [0.35, -2.3],
          [-1.8, -1.65],
        ],
        "#192b2b",
      );
      for (let j = 0; j < 4; j++) {
        line(
          [
            [-2.8 + j * 0.35, -3.15 - j * 0.08],
            [-3.75 + j * 0.4, -2.4],
          ],
          "#a09060",
          0.35,
        );
        line(
          [
            [-1.5 + j * 0.43, -1.78 - j * 0.13],
            [-0.7 + j * 0.45, -0.9 - j * 0.12],
          ],
          "#a39462",
          0.34,
        );
      }
      poly(
        [
          [1.05, -4.3],
          [2.6, -3.98],
          [2.5, -2.65],
          [1.15, -3],
        ],
        "#b3a080",
      );
      rect(-3.9, -3.8, 0.6, 0.6, "#b3a283");
      rect(2.2, -1.8, 1, 0.64, "#765d42");
      line(
        [
          [0.3, 0.4],
          [0.6, 1.3],
          [2.5, 1.5],
          [3.5, 0.7],
        ],
        "#7d654e",
        0.62,
      );
    } else if (type === 5) {
      // Ruined tire carcass, sidewalls and wound electrical cable.
      ring(-2, -0.9, 3.3, 1.9, "#142124", 1.95);
      ring(-2, -1.35, 3.25, 1.65, "#3c4643", 0.68);
      ring(-2, -1.1, 1.75, 0.95, "#54615a", 0.38);
      line(
        [
          [-4.9, -0.2],
          [-3.7, 0.7],
          [-0.9, 0.85],
          [1.1, -0.2],
        ],
        "#263337",
        0.75,
      );
      ring(3, -1.6, 2.6, 1.22, "#6d5742", 1.0);
      ring(3, -1.6, 1.4, 0.6, "#283638", 0.45);
      line(
        [
          [4.3, -2.5],
          [5.2, -1.3],
          [5.8, 0.7],
          [2.2, 1.5],
        ],
        "#887157",
        0.51,
      );
    } else if (type === 6) {
      // Cracked concrete slab with visibly embedded protruding rebar.
      poly(
        [
          [-5.5, -1.5],
          [-3.8, -4.8],
          [-0.4, -4.4],
          [1.8, -2.9],
          [4.6, -3.4],
          [5.3, -0.9],
          [2.6, 1.3],
          [-0.75, 0.9],
          [-2.8, 0.1],
        ],
        "#66675c",
      );
      poly(
        [
          [-5.5, -1.5],
          [-3.8, -4.8],
          [-0.4, -4.4],
          [-0.75, 0.9],
          [-2.8, 0.1],
        ],
        "#626c63",
        null,
      );
      line(
        [
          [-0.4, -4.4],
          [-1.6, -2.3],
          [0.1, -1.9],
          [-0.75, 0.9],
        ],
        "#273637",
        0.58,
      );
      for (let j = 0; j < 3; j++) {
        const x = -2 + j * 2.1;
        line(
          [
            [x, -2],
            [x - 0.6, -4.2],
            [x + 1.1, -5.55],
          ],
          "#392f27",
          0.86,
        );
        line(
          [
            [x, -4.1],
            [x + 1, -5.6],
          ],
          "#957457",
          0.42,
        );
      }
      rect(-3.4, -2.8, 0.75, 0.45, "#929181");
      rect(2.4, -0.7, 0.55, 0.44, "#878375");
    } else {
      // Robot gearbox or torn motor shell: axle/gear exposed under dented lid.
      poly(
        [
          [-4.7, -4.3],
          [-1.65, -6.1],
          [3.4, -4.5],
          [4.7, -2.1],
          [3.1, 0.65],
          [-3.9, 0.9],
        ],
        "#515d55",
      );
      poly(
        [
          [-3.8, -3.45],
          [-1.33, -4.6],
          [1.6, -3.5],
          [1.1, 0.1],
          [-3, 0.14],
        ],
        "#273739",
      );
      ring(-1.15, -2.22, 1.7, 1.65, "#9c8563", 0.7);
      ring(-1.15, -2.22, 0.82, 0.77, "#6d7770", 0.55);
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4;
        rect(
          -1.15 + Math.cos(a) * 1.65 - 0.32,
          -2.22 + Math.sin(a) * 1.65 - 0.32,
          0.65,
          0.59,
          "#8c795d",
        );
      }
      line(
        [
          [1.2, -1.3],
          [3.6, -1.25],
          [5.6, -0.6],
        ],
        "#a49a7e",
        1.15,
      );
      poly(
        [
          [1.8, -4.3],
          [3.4, -4.5],
          [4.7, -2.1],
          [3.3, -1.3],
        ],
        "#8a6343",
      );
    }
    z.restore();
  }
  // Material family is deliberately NOT derived from the simulation cargo:
  // unknown contents stay unknown. Shape only influences the art seed.
  const primary = source === "robot" ? 7 : source === "building" ? 6 : rng(8);
  if (mode === "float" || mode === "beached") {
    const flat = mode === "float",
      side = rng(2) ? -1 : 1;
    // A spread of two or three different salvage families; very uneven
    // composition, outline, scale and orientation, with some long narrow
    // flotsam and some squat dense fragments. No common enclosing shape.
    const forms = [
      {
        type: primary,
        x: -side * (0.5 + ri(100) * 2.1),
        y: -ri(100) * 0.6,
        s: (flat ? 0.6 : 0.76) + ri(100) * 0.56,
        sign: side,
        tilt: (rng(17) - 8) * 0.086,
      },
      {
        type: (primary + 1 + rng(7)) % 8,
        x: side * (2.3 + ri(100) * 4.4),
        y: -1.6 + ri(100) * 2.9,
        s: (flat ? 0.42 : 0.57) + ri(100) * 0.3,
        sign: rng(2) ? 1 : -1,
        tilt: (rng(15) - 7) * 0.13,
      },
    ];
    if (rng(5) < 3)
      forms.push({
        type: rng(2) ? 2 : 3,
        x: -side * (3.7 + ri(100) * 2.4),
        y: 0.4 + ri(100) * 1.2,
        s: 0.28 + ri(100) * 0.36,
        sign: side,
        tilt: (rng(13) - 6) * 0.14,
      });
    // Randomly flaked and broken-off appendage, never a tidy raft.
    forms.sort((a, b) => a.y - b.y);
    for (const f of forms) piece(f.type, f.x, f.y, f.s, f.sign, f.tilt);
  } else if (mode === "husk") {
    // Stripped stationary wreck: broad chassis plate, broken side
    // bracket and an empty outline where the recovered mechanism sat.
    z.globalAlpha = 0.85;
    piece(source === "robot" ? 6 : 2, -0.6, 0.5, 0.76, -1, -0.03);
    piece(3, 1, 1.2, 0.49, 1, 0.2);
    z.globalAlpha = 1;
  } else {
    // A real wreck/heap reads as a compact asymmetric mound of heavy
    // objects, fragments below and loose bent steel spilling at its foot.
    const n = Math.min(11, 4 + Math.ceil(Math.sqrt(Math.max(1, bundles)) * 2));
    const bits = [];
    for (let j = 0; j < n; j++) {
      const a = (rng(100) * Math.PI) / 50,
        r = Math.sqrt(ri(100));
      bits.push({
        type: j === 0 ? primary : rng(8),
        x: Math.cos(a) * r * (mode === "pile" ? 8.1 : 5.7),
        y: Math.sin(a) * r * 3.2 - (j % 3) * 1.7,
        s: 0.47 + ri(100) * 0.42,
        sign: rng(2) ? 1 : -1,
        tilt: (rng(11) - 5) * 0.09,
      });
    }
    bits.sort((a, b) => a.y - b.y);
    for (const f of bits) piece(f.type, f.x, f.y, f.s, f.sign, f.tilt);
    if (mode === "pile") piece(3, 0, 2.4, 0.9, 1, 0.03);
  }
  // In-water objects lose their lower rim to the same wet dark sea;
  // no repeated white contour or opaque arrow-shaped artificial wake.
  if (mode === "float") {
    z.globalCompositeOperation = "source-atop";
    z.fillStyle = "#0c262a96";
    z.fillRect(-18, -0.48, 36, 6);
    z.globalCompositeOperation = "source-over";
  }
  // Weathered matte metal is not self-emissive: compress the brighter
  // oxidized orange ramp and cool the soaked steel below its edges. Keep
  // tiny hard reflection pixels rather than uniformly luminous piles.
  const pixels = z.getImageData(0, 0, q.width, q.height),
    data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const y = Math.floor(i / 4 / q.width) / density - ay;
    const light = Math.max(data[i], data[i + 1], data[i + 2]);
    const warm = data[i] > data[i + 2] + 18;
    const grade = light > 105 ? (warm ? 0.76 : 0.86) : 0.92;
    const lower = Math.max(0.71, Math.min(1, 1 - y * 0.075));
    data[i] = Math.round(data[i] * grade * lower);
    data[i + 1] = Math.round(data[i + 1] * grade * lower);
    data[i + 2] = Math.round(
      data[i + 2] * (warm ? grade + 0.07 : grade) * lower,
    );
  }
  z.putImageData(pixels, 0, 0);
  const result = { canvas: q, w: W, h: H, ax, ay, pixels: data, density };
  salvageCache.set(key, result);
  if (salvageCache.size > 256)
    salvageCache.delete(salvageCache.keys().next().value);
  return result;
}
function paintSalvage(x, y, seed, mode, bundles = 1, source = "") {
  const art = salvageArt(seed, mode, bundles, source);
  p.drawImage(art.canvas, x - art.ax, y - art.ay, art.w, art.h);
}

function dump(c, x, y) {
  const seed = c.pile.shape,
    bundles = 1 + (c.pile.more?.length ?? 0);
  if (p !== pickCtx) {
    worldPoly(
      [
        [x - 12, y],
        [x - 5, y - 5],
        [x + 7, y - 4],
        [x + 12, y + 1],
        [x + 3, y + 5],
        [x - 8, y + 3],
      ],
      "#12232799",
    );
  }
  paintSalvage(x, y, seed, "pile", Math.max(1, bundles), c.pile.source);
}
function debrisBob(d) {
  return !d.hooked && d.shoreX === undefined
    ? Math.round(Math.sin(t * 0.32 + d.uid) * 0.35 * renderDensity) / renderDensity
    : 0;
}
function drawScrap(d) {
  const pose=haulPose(d), [x,y]=pose.position.map(Math.round),
    beached = d.shoreX !== undefined && !d.hooked;
  const bob = debrisBob(d);
  const xx = x,
    yy = y + bob;
  // Leave only actual silhouette in alpha pick pass. Moving wake never
  // becomes loot merely because its opacity happens to exceed a threshold.
  if (p !== pickCtx && !d.hooked) {
    const velocity = d.drift
      ? grid(d.drift.du ?? 0, d.drift.dv ?? 0)
      : [1, 0.15];
    const len = Math.hypot(...velocity) || 1,
      dx = velocity[0] / len,
      dy = velocity[1] / len;
    const pt = (u, v) => [xx + dx * u - dy * v, yy + dy * u + dx * v * 0.49];
    worldPoly(
      [pt(-7, -1.3), pt(-1, -2.2), pt(4, -0.8), pt(3, 2), pt(-4, 2.4)],
      "#0f2328a3",
    );
    const k = beached ? 0 : 1 + Math.sin(t * 0.24 + d.uid) * 0.35;
    for (let i = 0; i < 3; i++) {
      const f = rand(d.uid * 19 + i * 53),
        u = -k - i * 1.35 - f * 1.3,
        v = (i % 2 ? -1 : 1) * (1.3 + f);
      const a = pt(u, v),
        b = pt(u - 1.8 - f * 2.8, v + 0.15);
      worldStroke([a, b], "#6e8a8640", 0.35);
    }
  }
  p.save();
  p.translate(xx,yy);
  p.scale(pose.size,pose.size);
  paintSalvage(0,0,d.shape,beached||d.hooked?"beached":"float");
  p.restore();
  if(p!==pickCtx && pose.b) paintHaulTackle(d,pose,xx,yy);
  if (p !== pickCtx && !d.hooked && d.fire > 0.015)
    flame(x, y - 2, d.fire, d.uid);
}
// Find a real opaque component pixel for the hook to catch. Cache the
// anchor per rendered shape/approach quadrant, so neither the rope nor
// the little hook is a pickable synthetic extension of the junk sprite.
const hookAnchors=new WeakMap();
function salvageHookOffset(art,dx,dy){
  const xsign=dx<0?-1:1,ysign=dy<0?-1:1,key=xsign+":"+ysign;
  let offsets=hookAnchors.get(art);
  if(!offsets){offsets=new Map();hookAnchors.set(art,offsets)}
  if(offsets.has(key))return offsets.get(key);
  const {pixels,density,canvas,ax,ay}=art;
  let best=Infinity,point=[0,0];
  for(let iy=0;iy<canvas.height;iy++)for(let ix=0;ix<canvas.width;ix++){
    if(pixels[4*(iy*canvas.width+ix)+3]<190)continue;
    const u=(ix+0.5)/density-ax,v=(iy+0.5)/density-ay;
    const score=(u-3.8*xsign)**2+(v-2*ysign+0.6)**2;
    if(score<best){best=score;point=[u,v]}
  }
  offsets.set(key,point);
  return point;
}
function paintHaulTackle(d,pose,x,y){
  if(p===pickCtx || !pose.b)return;
  const art=salvageArt(d.shape,"beached"),
    [gx,gy]=pose.grip,
    [ox,oy]=salvageHookOffset(art,gx-pose.anchor[0],gy-pose.anchor[1]),
    tx=x+ox*pose.size,ty=y+oy*pose.size,
    c=pose.casting,
    hx=gx+(tx-gx)*c,hy=gy+(ty-gy)*c-Math.sin(Math.PI*c)*3,
    dx=hx-gx,dy=hy-gy,
    length=Math.hypot(dx,dy);
  if(length<0.3)return;
  // The rope pays out on a shallow cast, becomes taut as the hook
  // catches, then shortens continuously as the actual bundle arrives.
  const sag=Math.min(2.2,length*0.12)*(c<1?0.8:0.18*(1-pose.pull));
  const points=Array.from({length:7},(_,i)=>{
    const f=i/6;
    return [gx+dx*f,gy+dy*f+sag*Math.sin(Math.PI*f)];
  });
  p.save();
  worldStroke(points,"#18201ddd",1.45);
  worldStroke(points,"#b4aa87",0.72);
  const ux=dx/length,uy=dy/length,nx=-uy,ny=ux;
  const k=pose.size*0.72+0.35;
  // Steel shank and bent hook close around the actual component pixel.
  const hook=[
    [hx-ux*1.6*k,hy-uy*1.6*k],
    [hx,hy],
    [hx+nx*1.05*k-ux*0.15*k,hy+ny*1.05*k-uy*0.15*k],
    [hx+nx*0.95*k-ux*0.9*k,hy+ny*0.95*k-uy*0.9*k]
  ];
  worldStroke(hook,"#262925",1.15);
  worldStroke(hook,"#ccd0b0",0.66);
  p.restore();
}
function robot(b, i) {
  const [u, v] = grid(b.x, b.y);
  const health = condition(b.health),
    wear = 1 - health,
    { hull, eye, ear, tone, leg } = b.look;
  const seed = S.art.seed + (b.unitId ?? i + 1) * 137;
  if (b.wrecked && !alive(b)) {
    p.save();
    p.globalAlpha = b.salvaged ? 0.66 : 0.85;
    paintSalvage(u, v, seed, "husk", 1, "robot");
    p.restore();
    return;
  }
  // A tracked recovery chassis or a two-legged loader. Facing and stride
  // are driven by the next actual movement step, not by an independent
  // wandering animation. Each visible robot has its own roof/visor hull.
  const next = b.path?.length
    ? b.path[0]
    : b.job?.x !== undefined
      ? b.job
      : null;
  const haul = b.job?.kind==="haul" && b.phase==="work"
    ? S.debris.find(d=>d.uid===b.job.uid&&d.hooked) : null;
  const shore = haul ? shoreFloatAnchor(haul) : null;
  const way = shore ? [shore[0]-u,shore[1]-v] :
    next ? grid(next.x - b.x, next.y - b.y) : [ear ?? 1, 0.2];
  const facing = way[0] < -0.05 ? -1 : 1,
    away = way[1] < -0.1;
  const travel = alive(b) && b.path?.length > 0;
  const gait = travel
    ? Math.sin(t * (8 + efficiency(b) * 9) + (b.unitId ?? i) * 0.7)
    : 0;
  const sideLean = wear * 0.9;
  const armor =
      health > 0.6 ? styles[tone][3] : health > 0.25 ? "#7b6b55" : "#504d44",
    side = health > 0.45 ? "#4c5651" : "#384744",
    rim = health > 0.5 ? "#b1a58a" : "#746e5b",
    dark = "#142128",
    shadow = "#25353a",
    rust = "#75523d",
    accent = styles[tone][4];
  const operating =
    alive(b) && b.job && (b.phase === "work" || b.phase === "sort");
  const welding =
    operating &&
    [
      "build",
      "repair",
      "fabricate",
      "extend",
      "utilityRepair",
      "powerline",
      "pipeline",
    ].includes(b.job.kind);
  const push = b.job?.kind === "stash" && b.load;
  p.save();
  p.translate(u, v);
  p.scale(facing, 1);
  function part(points, k, border = dark, width = 0.45) {
    worldPoly(points, k, border, width);
  }
  function rect(x, y, w, h, k) {
    box(x, y, w, h, k);
  }
  // Ground contact and articulated lower frame. Track treads loop only
  // while moving, while the walker uses alternating planted mechanical feet.
  if (p !== pickCtx) {
    part(
      [
        [-4.0, 0.25],
        [-1.1, -1.08],
        [2.8, -0.75],
        [4.0, 0.23],
        [1.8, 1.02],
        [-2.8, 1.0],
      ],
      "#08191f90",
      null,
    );
  }
  if (leg) {
    part(
      [
        [-3.2, -2.55],
        [1.8, -2.8],
        [3.1, -1.9],
        [2.9, 0.05],
        [-2.75, 0.4],
        [-3.35, -0.44],
      ],
      "#18272b",
    );
    part(
      [
        [-3.2, -2.55],
        [-2.65, -3.07],
        [2, -3.28],
        [3.1, -1.9],
        [2.2, -1.45],
        [-2.95, -1.1],
      ],
      side,
    );
    for (let j = 0; j < 5; j++) {
      const z = -2.5 + j * 1.12 + (travel ? ((t * 7) % 1) * 0.55 : 0);
      rect(z, -0.78, 0.65, 0.68, j % 2 ? "#495653" : "#627069");
    }
    rect(-2.85, -1.33, 1.62, 0.45, "#897b61");
    rect(1.5, -1.38, 1.0, 0.5, accent);
  } else {
    for (const s of [-1, 1]) {
      const stride = s * gait * 0.48;
      worldStroke(
        [
          [s * 1.35, -3.4],
          [s * 1.9, -1.96 + stride],
          [s * 1.8, -0.46 + stride],
        ],
        dark,
        1.7,
      );
      part(
        [
          [s * 1.35 - 0.58, -3.4],
          [s * 1.35 + 0.55, -3.4],
          [s * 1.9 + 0.62, -1.96 + stride],
          [s * 1.9 - 0.58, -1.96 + stride],
        ],
        s === 1 ? side : armor,
      );
      rect(s * 1.8 - 0.45, -1.99 + stride, 0.95, 0.67, rust);
      worldStroke(
        [
          [s * 1.85, -1.8 + stride],
          [s * 1.74, -0.45 + stride],
        ],
        "#8e907a",
        0.61,
      );
      part(
        [
          [s * 1.8 - 0.8, -0.58 + stride],
          [s * 1.8 + 0.64, -0.7 + stride],
          [s * 1.8 + 1.06, 0.19 + stride],
          [s * 1.8 - 0.7, 0.56 + stride],
        ],
        shadow,
      );
      rect(s * 1.8 - 0.62, 0.0 + stride, 0.84, 0.38, rim);
    }
  }
  // The battery rack and shoulder packs sit behind the actual chest.
  const wide = hull === 2 || hull === 4,
    W = wide ? 2.65 : 2.15,
    top = -7.15 + sideLean;
  part(
    [
      [-W - 0.9, top + 0.4],
      [-W - 0.28, top - 0.38],
      [-W + 0.3, top + 0.2],
      [-W + 0.2, -3.28],
      [-W - 1, -3.8],
    ],
    side,
  );
  for (let j = 0; j < 3; j++)
    rect(-W - 0.65, top + 1.0 + j * 0.65, 0.65, 0.32, "#202f34");
  part(
    [
      [-W, top],
      [0.3, top - 0.44],
      [W, top + 0.72],
      [W, -4.12 + sideLean],
      [1.0, -2.9 + sideLean],
      [-W + 0.35, -3.24],
    ],
    armor,
  );
  part(
    [
      [0.3, top - 0.44],
      [W, top + 0.72],
      [W, -4.12 + sideLean],
      [1.0, -2.9 + sideLean],
      [1.06, top + 1.0],
    ],
    side,
  );
  part(
    [
      [-W, top],
      [0.3, top - 0.44],
      [W, top + 0.72],
      [0.95, top + 1.17],
      [-W + 0.3, top + 0.78],
    ],
    rim,
  );
  // Chest work-access hatch, horizontal slotted vents, weld spots and
  // missing panels expose the real inner chassis as wear increases.
  part(
    [
      [-W + 0.42, top + 1.32],
      [0.65, top + 1.24],
      [0.58, -4.12 + sideLean],
      [-W + 0.48, -4.18 + sideLean],
    ],
    shadow,
  );
  rect(-W + 0.72, top + 1.69, 0.85, 0.52, accent);
  // Chips of familiar faded safety-orange enamel identify working
  // machinery without a floating label or bright surround.
  if (health > 0.25) {
    rect(-W + 0.47, top + 0.64, Math.min(1.12, W * 0.46), 0.55, accent);
    rect(0.63, top + 1.03, 0.81, 0.48, accent);
    rect(-W + 0.53, -3.68 + sideLean, 1.08, 0.38, rim);
  }
  for (let j = 0; j < 3; j++)
    rect(-0.76 + j * 0.42, top + 1.6, 0.25, 1.0, "#8b9281");
  if (wear > 0.28) {
    part(
      [
        [-W + 0.37, top + 2.47],
        [-W + 1.3, top + 1.87],
        [-0.49, top + 2.61],
        [-1.11, top + 3.1],
      ],
      "#16282e",
    );
    worldStroke(
      [
        [-W + 0.49, top + 2.48],
        [-W + 1.3, top + 2.2],
      ],
      rust,
      0.58,
    );
  }
  if (wear > 0.6) {
    rect(0.98, top + 0.85, 0.7, 0.76, "#482f29");
    rect(-W - 0.14, -4.03, 0.65, 0.62, "#4d3930");
  }
  // Arms have shoulder pivots, elbows and a low gripper, reaching when
  // actually working or pushing. No spinning abstract activity symbol.
  const arms = [-1, 1];
  for (const s of arms) {
    const shoulder = s * (W + 0.35),
      armSwing = s * gait * 0.38,
      reach = s === 1 && (operating || push) ? 1.15 : 0,
      elbow = shoulder + s * (0.45 + reach * 0.4),
      ey = top + 2.27 + armSwing + sideLean * 0.25,
      tip = elbow + s * (0.41 + reach * 0.58),
      ty = -2.35 + armSwing + reach * 0.38 + sideLean;
    part(
      [
        [shoulder - 0.6, top + 0.17],
        [shoulder + 0.64, top + 0.17],
        [elbow + 0.58, ey],
        [elbow - 0.52, ey],
      ],
      s === 1 ? side : armor,
    );
    rect(elbow - 0.47, ey - 0.42, 1.02, 0.93, shadow);
    rect(elbow - 0.18, ey - 0.15, 0.41, 0.4, rim);
    worldStroke(
      [
        [elbow, ey + 0.14],
        [tip, ty - 0.35],
      ],
      dark,
      1.44,
    );
    worldStroke(
      [
        [elbow - 0.24, ey + 0.1],
        [tip - 0.21, ty - 0.37],
      ],
      rim,
      0.67,
    );
    worldStroke(
      [
        [tip - 0.44, ty - 0.35],
        [tip - 0.55, ty + 0.27],
        [tip + 0.38, ty + 0.25],
      ],
      rust,
      0.63,
    );
  }
  // Sensor head proportions differ by serial. Two visible planes make
  // it a battered metal housing rather than a luminous cartoon rectangle.
  const hw = [2.8, 2.36, 3.2, 2.55, 3.05, 2.45][hull],
    hh = [2.8, 3.35, 2.45, 3.1, 2.55, 3.35][hull],
    hy = top - hh + 0.22;
  part(
    [
      [-hw * 0.62, hy + 0.42],
      [-hw * 0.3, hy - 0.1],
      [hw * 0.56, hy + 0.22],
      [hw * 0.74, hy + hh * 0.61],
      [hw * 0.43, hy + hh],
      [-hw * 0.56, hy + hh],
    ],
    armor,
  );
  part(
    [
      [hw * 0.56, hy + 0.22],
      [hw * 0.74, hy + hh * 0.61],
      [hw * 0.43, hy + hh],
      [hw * 0.15, hy + hh - 0.04],
      [hw * 0.3, hy + 0.7],
    ],
    side,
  );
  part(
    [
      [-hw * 0.62, hy + 0.42],
      [-hw * 0.3, hy - 0.1],
      [hw * 0.56, hy + 0.22],
      [hw * 0.3, hy + 0.7],
      [-hw * 0.49, hy + 0.88],
    ],
    rim,
  );
  part(
    [
      [-hw * 0.54, hy + 0.87],
      [hw * 0.22, hy + 0.73],
      [hw * 0.3, hy + 1.96],
      [-hw * 0.48, hy + 2.02],
    ],
    dark,
    null,
  );
  const visor =
    health > 0.55
      ? "#8fe4d7"
      : health > 0.25
        ? "#d3ad68"
        : Math.floor(t * 4 + (b.unitId ?? i)) % 3
          ? "#a95c43"
          : "#243035";
  if (!away || hull === 2) {
    if (eye === 0) rect(-0.65, hy + 1.14, 1.02, 0.55, visor);
    else if (eye === 1) {
      rect(-0.88, hy + 1.13, 0.48, 0.49, visor);
      rect(0.13, hy + 1.08, 0.49, 0.5, visor);
    } else rect(-hw * 0.43, hy + 1.11, hw * 0.6, 0.38, visor);
  } else {
    rect(-hw * 0.45, hy + 1.28, 0.5, 0.4, visor);
    rect(0.27, hy + 1.44, 0.45, 0.36, "#807356");
  }
  if (health > 0.38) rect(-hw * 0.4, hy + 0.43, hw * 0.43, 0.34, rim);
  if (hull % 2 === 0) {
    worldStroke(
      [
        [ear * 0.8, hy + 0.01],
        [ear * 1.13, hy - 1.42],
      ],
      "#858d7d",
      0.51,
    );
    rect(ear * 1.13 - 0.22, hy - 1.59, 0.43, 0.42, accent);
  }
  if (wear > 0.27) rect(-1.05, hy + 0.45, 0.59, 0.37, rust);
  if (wear > 0.6)
    worldStroke(
      [
        [0.3, hy + 0.11],
        [0.08, hy + 1.58],
      ],
      "#403632",
      0.56,
    );
  if (p !== pickCtx && health > 0.6 && !away) {
    halo(-0.29, hy + 1.31, 2.05, "#76e4d22f");
  }
  // A single physical load: recovered mixed debris is pushed ahead by
  // the gripper, ordinary carried cargo remains a small tool crate.
  if (b.load) {
    p.save();
    p.translate(push ? 5.05 : 3.9, push ? 0.76 : -2.8);
    p.scale(push ? 0.63 : 0.47, push ? 0.59 : 0.47);
    paintSalvage(0, 0, b.load.shape, "beached", 1, b.load.source);
    p.restore();
  } else if (b.carry >= 0) {
    const k = cargoPaint[b.carry] ?? armor;
    part(
      [
        [2.9, -4.65],
        [4.55, -5.15],
        [5.78, -4.28],
        [5.68, -2.06],
        [3.55, -1.42],
        [2.9, -2.36],
      ],
      "#4d5045",
    );
    part(
      [
        [2.9, -4.65],
        [4.55, -5.15],
        [5.78, -4.28],
        [4.1, -3.63],
      ],
      k,
    );
    rect(4.15, -3.35, 0.95, 0.65, k);
    rect(3.41, -4.0, 0.42, 2.2, dark);
  }
  if (welding && p !== pickCtx) {
    const jid = b.job.x !== undefined ? grid(b.job.x, b.job.y) : [u + 4, v];
    const direction = (jid[0] < u ? -1 : 1) * facing;
    const contactX = direction * 4.7,
      contactY = -0.85;
    worldStroke(
      [
        [direction * 2.8, -3.38],
        [contactX - direction * 0.64, -1.57],
        [contactX, contactY],
      ],
      "#8f9080",
      0.85,
    );
    if (Math.floor(t * 7 + (b.unitId ?? i) * 0.37) % 5 !== 4) {
      rect(contactX - 0.32, contactY - 0.32, 0.69, 0.6, "#ffdb8d");
      halo(contactX, contactY, 2.4, "#e8a5544b");
      for (let j = 0; j < 8; j++) {
        const age = (t * 5 + rand(seed + j * 53)) % 1;
        if (age > 0.71) continue;
        const vx = direction * (1.3 + rand(seed + j * 53 + 3) * 4.25),
          vy = -0.7 - rand(seed + j * 53 + 6) * 4.6;
        const x = contactX + vx * age,
          y = contactY + vy * age + 2.6 * age * age;
        worldStroke(
          [
            [x, y],
            [x - vx * 0.08, y - vy * 0.06],
          ],
          age < 0.23 ? "#fff1b6" : age < 0.48 ? "#eeb75e" : "#a76339",
          0.44,
        );
      }
    }
  }
  p.restore();
  if (p !== pickCtx && operating && b.job.kind === "extinguish")
    paintSuppression(b, u, v, facing);
}
// Actual response work, not a permanent decorative emitter. Spray is
// anchored to the robot's gripper and the real burning tile or stranded
// junk, with a short arcing spread and steam where the water lands.
// It never changes the simulation or the sprite's hit mask.
function paintSuppression(b, u, v, facing) {
  const c = deck(b.job.x, b.job.y);
  if (!c) return;
  let fire = c.fire ?? 0, target = grid(c.x, c.y);
  target[0] += 2;
  if (c.t >= 0 && !c.site)
    target[1] -= Math.min(7, Math.max(2, 67 - artwork(c).top) * 0.28);
  for (const d of S.debris) {
    if (d.shoreX !== c.x || d.shoreY !== c.y || !(d.fire > fire)) continue;
    fire = d.fire;
    target = floatPos(d, false);
    target[1] -= 2;
  }
  if (!(fire > 0.015)) return;
  const sx = u + facing * 4.0, sy = v - 3.1;
  const [tx, ty] = target, dx = tx - sx, dy = ty - sy;
  const seed = (b.unitId ?? 0) * 397 + S.art.seed;
  const span = Math.max(1, Math.hypot(dx, dy));
  const supplied = !!b.job.supplied;
  // Only tiny fragments of the stream are drawn, not a bright opaque
  // laser across the scene. The existing depth pipeline can occlude it.
  const curve = f => [sx + dx * f, sy + dy * f - Math.min(5, span * 0.19) * Math.sin(Math.PI * f)];
  p.save();
  // A short coherent spray core at the nozzle gives the scattered
  // droplets a readable origin, even at ordinary mobile pixel scale.
  const nozzle = curve(Math.min(0.21, 4.5/span));
  const tail = curve(Math.min(0.1, 2.1/span));
  worldStroke([[sx,sy],tail,nozzle],"#9eb8adbf",0.82);
  worldStroke([[sx,sy],tail],"#d1ddd1d4",0.58);
  for (let j = 0; j < (supplied ? 22 : 16); j++) {
    const f = (t * 2.1 + rand(seed + j * 41)) % 1;
    const [x, y] = curve(f);
    const [a, z] = curve(Math.max(0, f - 0.045));
    const spread = (rand(seed + j * 83) - 0.5) * (0.4 + f * 1.9);
    const ink = j % 6 === 0 ? "#c6d0bf" : j % 2 ? "#71978f" : "#8eafa6";
    p.globalAlpha = (supplied ? 0.83 : 0.65) * (0.9 - f * 0.32);
    worldStroke([[a - spread * f, z + spread], [x - spread * f, y + spread]], ink, 0.59 + f * 0.21);
  }
  // The impact vapor expands and blows downwind only while the active
  // nozzle is aimed at the fire. Its colored edges pick up the hot fuel.
  for (let j = 0; j < 9; j++) {
    const f = (t * 0.78 + rand(seed + j * 67)) % 1;
    const x = tx - f * (3 + 3 * weatherSeverity()) + (rand(seed + j * 91) - 0.5) * f * 5;
    const y = ty - 1 - f * (3 + fire * 5);
    p.globalAlpha = (1 - f) * 0.35;
    box(x, y, 0.7 + f * 2.5, 0.65 + f * 1.45, j % 3 ? "#8caaa0" : "#c0a581");
  }
  p.restore();
}
function castShadow(c) {
  if (c.site || c.t < 0 || c.pile) return;
  const [x, y] = grid(c.x, c.y),
    art = artwork(c);
  const height =
    c.wrecked && condition(c.health) <= 0
      ? 7
      : Math.max(4, Math.min(55, 67 - art.top));
  const dx = height * 0.46,
    dy = height * 0.2;
  // A consistent weak sky direction. The long shadow is visible across
  // neighbouring wet paths only; the shoreline clips away a ground
  // shadow that would otherwise look like a solid object on the sea.
  p.save();
  p.beginPath();
  for (const tile of S.land) {
    if (tile.site || condition(tile.integrity) <= 0) continue;
    const [u, v] = grid(tile.x, tile.y);
    if (Math.abs(u - x) > dx + 35 || Math.abs(v - y) > dy + 19) continue;
    p.moveTo(u - 16, v);
    p.lineTo(u, v - 8);
    p.lineTo(u + 16, v);
    p.lineTo(u, v + 8);
    p.closePath();
  }
  p.clip();
  worldPoly(
    [
      [x - 8, y - 2],
      [x + 3, y - 5],
      [x + dx + 8, y + dy],
      [x + dx - 1, y + dy + 4],
      [x + 2, y + 3],
    ],
    "#0c1a2265",
  );
  // A taper at the ground-contact point is darker than the distant
  // penumbra. Ground lights paint afterward and can illuminate it.
  worldPoly(
    [
      [x - 8, y - 2],
      [x + 5, y - 2.8],
      [x + dx * 0.58 + 5, y + dy * 0.58 + 2],
      [x + dx * 0.48 - 1, y + dy * 0.48 + 4],
    ],
    "#0d1a2261",
  );
  p.restore();
}
function groundLighting(c) {
  if (c.site || c.pile || condition(c.integrity) <= 0) return;
  const [x, y] = grid(c.x, c.y);
  const n =
    typeof networkStatus === "function" && c.t >= 0 ? networkStatus(c) : null;
  if (
    c.t >= 0 &&
    buildingFixtureOn(c) &&
    condition(c.health) > 0.15 &&
    (!n || ((!n.needsPower || n.powered) && (!n.needsPipe || n.piped)))
  ) {
    const art = artwork(c);
    p.save();
    p.globalAlpha *= lampDuty();
    if (art.searchLight) {
      const sx = x - 32 + art.searchLight[0],
        sy = y - 67 + art.searchLight[1];
      const candidates = dirs
        .map(([a, b]) => deck(c.x + a, c.y + b))
        .filter(
          (q) =>
            q && !q.site && q.t < 0 && !q.pile && condition(q.integrity) > 0,
        );
      if (candidates.length) {
        const target = candidates.sort((a, b) => b.x + b.y - (a.x + a.y))[0],
          [u, v] = grid(target.x, target.y);
        const dx = u - sx,
          dy = v - sy,
          mag = Math.hypot(dx, dy) || 1,
          nx = -dy / mag,
          ny = dx / mag;
        // Scatter through wet air: short stepped layers converge at the
        // real cab. Front sprites subsequently mask the atmosphere.
        for (let j = 0; j < 3; j++) {
          const span = 3.8 + j * 2.1;
          worldPoly(
            [
              [sx - 0.6, sy],
              [sx + 0.6, sy],
              [u + nx * span, v + ny * span],
              [u - nx * span, v - ny * span],
            ],
            "rgba(100,154,158," + (0.058 - j * 0.012) + ")",
          );
        }
        p.save();
        p.translate(u, v);
        p.scale(1, 0.47);
        halo(0, 0, 9, "#8fb6b567");
        halo(0, 0, 3.2, "#9dcacb49");
        p.restore();
        for (let j = 0; j < 3; j++)
          box(u - 2 + j * 1.7, v + j * 0.58, 2, 0.52, "#9caeac80");
      }
    }
    if (!art.serviceLamp || !art.lampFoot) { p.restore(); return; }
    const [u, v] = art.lampFoot,
      px = x - 32 + u,
      py = y - 67 + v;
    const wet = n?.needsPipe && n.piped,
      powered = (n?.needsPower && n.powered) || (n?.generation ?? 0) > 0;
    const k = wet ? "#b6c07c" : powered ? "#82c1c6" : "#e3ad73";
    // Only light the nearby real land. Building sprites and robots paint
    // afterward, correctly occluding these grounded reflections.
    p.save();
    p.beginPath();
    for (const tile of S.land) {
      if (tile.site || condition(tile.integrity) <= 0) continue;
      const [a, b] = grid(tile.x, tile.y);
      if (Math.hypot(a - px, b - py) > 28) continue;
      p.moveTo(a - 16, b);
      p.lineTo(a, b - 8);
      p.lineTo(a + 16, b);
      p.lineTo(a, b + 8);
      p.closePath();
    }
    p.clip();
    // For higher wall fixtures the wet-air scatter is a directional
    // cone ending at the grounded foot, not an extra radial halo.
    const [lx, ly] = art.serviceLamp,
      sx = x - 32 + lx,
      sy = y - 67 + ly;
    if (py - sy > 5) {
      worldPoly(
        [
          [sx - 0.5, sy],
          [sx + 0.75, sy],
          [px + 4.1, py + 1.8],
          [px - 3.6, py + 1.2],
        ],
        k + "16",
      );
      worldPoly(
        [
          [sx - 0.29, sy],
          [sx + 0.39, sy],
          [px + 2.2, py + 0.6],
          [px - 1.7, py + 0.6],
        ],
        k + "1b",
      );
    }
    p.save();
    p.translate(px, py);
    p.scale(1, 0.53);
    halo(0, 0, 12, k + "ba");
    halo(0, 0, 3.3, k + "98");
    p.restore();
    for (let j = 0; j < 6; j++) {
      const xx = px + (rand(c.x * 193 + c.y * 131 + j * 29) - 0.5) * (2 + j),
        yy = py + 0.7 + j * 0.92;
      box(xx, yy, 2 + (j % 2), 0.5, k + (j < 2 ? "96" : "53"));
    }
    for (const tile of S.land) {
      const [tx, ty] = grid(tile.x, tile.y);
      if (Math.hypot(tx - px, ty - py) > 23) continue;
      for (const wet of wetProfiles(tile)) {
        const d = Math.hypot(wet.x - px, (wet.y - py) * 1.5);
        if (d > 15) continue;
        p.save();
        p.beginPath();
        wet.pts.forEach(([a, b], i) => (i ? p.lineTo(a, b) : p.moveTo(a, b)));
        p.closePath();
        p.clip();
        for (let j = 0; j < 5; j++) {
          const off =
            (rand(wet.key + j * 93) - 0.5) * wet.rx * 0.62 +
            Math.sin(t * 0.71 + j + wet.key) * weatherSeverity() * 0.36;
          p.globalAlpha = (1 - d / 15) * (0.42 - j * 0.047);
          box(wet.x + off, wet.y + (j - 2) * 0.51, 1.2 + j * 0.83, 0.49, k);
        }
        p.restore();
      }
    }
    p.restore();
    p.restore();
  } else if (c.road && (c.x * 17 + c.y * 11) % 7 === 0) {
    // Dead lamp post: a remnant, not an automatically powered pool.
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
    p.fillStyle = "#57584d";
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
function waterSprites(beached) {
  return S.debris
    .filter((d) => !d.hooked && (d.shoreX !== undefined) === beached)
    .map((d) => {
      const [x, y] = floatPos(d, false);
      return { x, y, depth: y, kind: 1, d, paint: () => scrap(d) };
    })
    .sort((a, b) => a.depth - b.depth || a.x - b.x);
}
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
    if (!d.hooked) continue;
    const [x, y] = floatPos(d, false);
    result.push({ x, y, depth: y + 1, kind: 1, d, paint: () => scrap(d) });
  }
  for (const scrap of S.scrap ?? []) {
    const [x, y] = grid(scrap.x, scrap.y);
    result.push({
      x,
      y,
      depth: y + 2.3,
      kind: 3,
      scrap,
      paint: () => paintSalvage(x, y, scrap.shape, "wreck", 1, scrap.source),
    });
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
// Cached alpha permits a conservative rejection without synchronous Canvas
// GPU readback. Whenever near any opaque edge, defer to the exact 7x7
// painter. No accepted hit or borderline antialiasing behavior changes.
function quickRejectSalvage(item, x, y) {
  let art,
    cx = item.x,
    cy = item.y;
  if (item.kind === 1 && !item.d.hooked) {
    const d = item.d,
      beached = d.shoreX !== undefined;
    if (!beached) cy += debrisBob(d);
    art = salvageArt(d.shape, beached ? "beached" : "float");
  } else if (item.kind === 3) {
    const q = item.scrap;
    art = salvageArt(q.shape, "wreck", 1, q.source);
  } else if (item.kind === 0 && item.c.pile && !(item.c.fire > 0.015)) {
    const q = item.c.pile;
    art = salvageArt(q.shape, "pile", 1 + (q.more?.length ?? 0), q.source);
  } else return false;
  const u = Math.floor((x - cx + art.ax) * art.density),
    v = Math.floor((y - cy + art.ay) * art.density),
    W = art.canvas.width,
    H = art.canvas.height;
  // Include a generous margin covering nearest-neighbor sampling and
  // fractional logical pixel alignment across supported zoom densities.
  for (let j = v - 2; j <= v + 2; j++)
    for (let i = u - 2; i <= u + 2; i++) {
      if (
        i >= 0 &&
        i < W &&
        j >= 0 &&
        j < H &&
        art.pixels[(j * W + i) * 4 + 3] >= 150
      )
        return false;
    }
  return true;
}
function spriteHit(item, x, y) {
  const dx = x - item.x,
    dy = y - item.y;
  if (item.kind === 0 && (Math.abs(dx) > 34 || dy < -68 || dy > 10))
    return false;
  if (item.kind === 1 && (Math.abs(dx) > 17 || dy < -15 || dy > 9))
    return false;
  if (item.kind === 3 && (Math.abs(dx) > 17 || dy < -20 || dy > 8))
    return false;
  if (item.kind === 2 && (Math.abs(dx) > 14 || dy < -15 || dy > 8))
    return false;
  if (quickRejectSalvage(item, x, y)) return false;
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
// These animation painters consume persistent simulated individuals. No
// timer can spawn, hide or reposition them: the same animal follows its
// world-space trajectory at every camera angle and on reload.
function animalPose(a) {
  const [x, y] = grid(a.x, a.y);
  const height = Math.max(0, Number(a.z) || 0);
  const [hx, hy] = grid(Number(a.dx) || 0, Number(a.dy) || 0);
  const heading = Math.hypot(hx, hy) > 0.0001 ? Math.atan2(hy, hx) : 0;
  return { x, y, z: height, heading };
}
function paintAnimalShadow(a) {
  const { x, y, z } = animalPose(a);
  if (a.kind === "insect") return;
  // Same ground projection as the animal itself. Higher birds have a
  // smaller, softer shadow; perched birds and rodents make contact.
  const bird = a.kind === "bird",
    ground = deck(Math.round(a.x), Math.round(a.y));
  const r = bird ? Math.max(0.65, 2.25 - z * 0.035) : 1.38;
  const yy = y + (!ground ? waterLevel : 0) + 0.6,
    alpha = bird ? Math.max(0.055, 0.44 - z * 0.011) : 0.58;
  const ink = "rgba(6,16,19," + alpha + ")";
  worldPoly(
    [
      [x - r, yy],
      [x - 0.7, yy - r * 0.29],
      [x + r, yy - 0.16],
      [x + r * 0.3, yy + r * 0.48],
      [x - r * 0.5, yy + r * 0.32],
    ],
    ink,
  );
}
function paintAnimal(a) {
  const { x, y, z, heading } = animalPose(a);
  if (a.state === "dead") {
    // A carcass remains anchored to its last location; it doesn't
    // continue its living gait, tail movement or wing cycle.
    const scale = a.kind === "bird" ? 1.1 : a.kind === "rat" ? 0.9 : 0.36;
    const remaining = (Number.isFinite(a.consumedAt) ? 8 : 35) - (S.age - a.deathAt);
    const remains = Math.max(0.08, Math.min(1, remaining / 6));
    p.save();
    p.translate(x, y - z);
    p.rotate(heading);
    p.scale(scale * (0.6 + 0.4 * remains), scale * (0.6 + 0.4 * remains));
    p.globalAlpha *= remains;
    worldPoly([[-1.8, 0.15], [-0.8, -0.8], [0.5, -0.6],
      [1.45, -0.05], [0.9, 0.45], [-1.3, 0.48]], "#403b32", "#202823", 0.35);
    box(-0.7, -0.5, 1.25, 0.47, "#746352");
    box(0.85, -0.25, 0.55, 0.45, "#837564");
    if (a.kind === "rat") worldStroke([[-1.5, 0.28], [-2.5, 0.7], [-3.2, 0.35]], "#695446", 0.37);
    p.restore();
    return;
  }
  const maturity = Number.isFinite(a.bornAt) ? Math.max(0, Math.min(1, (S.age - a.bornAt) / 45)) : 1;
  const size = 0.45 + 0.55 * maturity;
  p.save();
  p.translate(x, y - z);
  p.scale(size, size);
  p.translate(-x, -y + z);
  paintLiveAnimal(a);
  p.restore();
}
function paintLiveAnimal(a) {
  const { x, y, z, heading } = animalPose(a);
  const identity = Number(String(a.id ?? "0").match(/\d+$/)?.[0]) || 0;
  const pulse = t + identity * 1.17;
  const weather = weatherSeverity();
  if (a.kind === "rat") {
    // Short body and pointed snout; the head always points along the
    // actual movement vector. The animal keeps its location while it
    // rummages, crouches, grooms or shelters, rather than blinking out.
    const moving = a.state === "travel" || a.state === "flee" || a.state === "hunt",
      feeding = a.state === "forage" || a.state === "feed",
      crouch = feeding || a.state === "shelter";
    p.save();
    p.translate(x, y - z - 0.2);
    p.rotate(heading);
    const gait = moving ? Math.sin((a.phase ?? pulse * 0.42) * 38) * 0.22 : 0;
    const h = crouch ? 0.72 : 0.93,
      step = feeding ? Math.sin(pulse * 9) * 0.23 : 0;
    const fur = identity % 3 === 0 ? "#5d5748" : "#4d5046";
    worldPoly(
      [
        [-1.85, -0.28],
        [-1.2, -h],
        [0.18, -h - 0.18],
        [0.85, -0.63],
        [0.73, 0.29],
        [-0.95, 0.5],
      ],
      "#293b34",
    );
    worldPoly(
      [
        [-1.5, -0.32],
        [-0.9, -h],
        [0.4, -h + 0.06],
        [0.7, -0.28],
        [-0.28, 0.13],
        [-1.1, 0.23],
      ],
      fur,
      null,
    );
    worldPoly(
      [
        [0.3, -0.58],
        [1.0 + step, -0.58],
        [1.62 + step, -0.12],
        [1.03 + step, 0.23],
        [0.38, 0.17],
      ],
      "#706657",
      null,
    );
    box(0.36, -h - 0.13, 0.51, 0.43, "#806f5d");
    box(1 + step, -0.45, 0.36, 0.29, "#131b1b");
    box(1.55 + step, -0.06, 0.36, 0.36, "#332d29");
    // Two tiny paw positions alternate; tail follows body motion, not
    // fixed screen direction. Never imply an invented idle translation.
    box(-1.06 + gait, 0.29, 0.48, 0.35, "#776650");
    box(0.32 - gait, 0.25, 0.46, 0.37, "#746651");
    const wiggle = Math.sin(pulse * 4.9) * 0.35;
    worldStroke(
      [
        [-1.7, 0.14],
        [-2.42, 0.15 + wiggle * 0.42],
        [-3.1, 0.52 + wiggle],
        [-3.9, 0.24 + wiggle * 0.5],
      ],
      "#73604e",
      0.42,
    );
    p.restore();
  } else if (a.kind === "bird") {
    // Wings fold continuously as height drops on approach, then remain
    // tucked into the perched body. Flight uses heading + altitude,
    // position is neither camera- nor animation-phase-dependent.
    const perched = a.state === "perch",
      f = perched ? 0 : Math.min(1, z / 5 + 0.2);
    const flap =
      Math.sin(pulse * (a.state === "depart" ? 6.2 : 4.8)) * 0.5 + 0.5;
    p.save();
    p.translate(x, y - z);
    p.rotate(heading * 0.82);
    const feather = "#50616a",
      wet = "#24363e",
      rim = "#80908b";
    if (f > 0.01) {
      const rise = (0.36 + flap * 1.66) * f,
        span = 2.15 + f * 1.38;
      worldPoly(
        [
          [-0.9, -0.15],
          [span * 0.27, -0.55],
          [span, -rise],
          [span * 0.82, -rise * 0.38],
          [span * 0.29, 0.5],
          [0.2, 0.55],
        ],
        wet,
        null,
      );
      worldStroke(
        [
          [span * 0.15, -0.23],
          [span * 0.52, -rise * 0.68],
          [span, -rise],
        ],
        feather,
        0.56,
      );
      worldPoly(
        [
          [-0.9, -0.15],
          [-span * 0.34, -0.55],
          [-span, -rise],
          [-span * 0.8, -rise * 0.28],
          [-span * 0.25, 0.56],
          [-0.2, 0.55],
        ],
        wet,
        null,
      );
      worldStroke(
        [
          [-span * 0.13, -0.23],
          [-span * 0.52, -rise * 0.65],
          [-span, -rise],
        ],
        feather,
        0.56,
      );
      if (flap > 0.56)
        worldStroke(
          [
            [span * 0.66, -rise * 0.8],
            [span, -rise],
          ],
          rim,
          0.32,
        );
      worldPoly(
        [
          [-0.5, 0.1],
          [-0.74, 0.85],
          [0.08, 1.5],
          [0.48, 0.73],
          [0.47, 0.09],
        ],
        "#32454d",
        null,
      );
    } else {
      const peck = Math.sin(pulse * 1.2) > 0.88 ? 0.4 : 0;
      // Real folded wing and little feet, not a floating V glyph.
      box(-0.7, 0.45, 0.35, 0.53, "#8c7252");
      box(0.22, 0.45, 0.35, 0.54, "#8c7252");
      worldPoly(
        [
          [-1.36, -0.45],
          [-0.72, -1.12],
          [0.37, -0.89],
          [0.9, -0.24],
          [0.33, 0.43],
          [-0.94, 0.28],
        ],
        wet,
      );
      worldPoly(
        [
          [-1.38, -0.2],
          [-0.66, -0.85],
          [0.1, -0.68],
          [0.5, -0.1],
          [-0.5, 0.24],
        ],
        feather,
        null,
      );
      box(0.54, -0.9 + peck, 0.81, 0.72, "#83918b");
      box(1.2, -0.6 + peck, 0.7, 0.29, "#99845f");
      box(0.93, -0.74 + peck, 0.29, 0.29, "#101c21");
    }
    if (f > 0.01) {
      box(-0.45, -0.24, 0.92, 0.93, "#80908b");
      box(0.26, -0.24, 0.54, 0.42, "#53666b");
    }
    p.restore();
  } else if (a.kind === "insect") {
    // A pinhead silhouette catches warm light when next to an actual
    // fixture. Its body stays visible through every wing-beat; rain
    // and shelter influence the movement state, not disappearance.
    const shy = a.state === "shelter",
      kind = identity % 2,
      wing = 0.4 + Math.abs(Math.sin(pulse * 19)) * 0.33;
    const k = shy ? "#746a51" : kind ? "#a09272" : "#8b8061";
    box(x - 0.22, y - z - 0.19, 0.48, 0.46, k);
    if (!shy) {
      box(x - wing * 0.68, y - z - 0.43, wing * 0.7, 0.35, "#b7a4838a");
      box(x + 0.2, y - z - 0.31, wing * 0.7, 0.32, "#9ea9997f");
    }
  }
}
function paintNest(n) {
  const [x, y] = grid(n.x, n.y);
  const z = Math.max(0, Number(n.z) || 0);
  const size = n.kind === "bird" ? 1.25 : n.kind === "rat" ? 1.05 : 0.62;
  p.save();
  p.translate(x, y - z);
  p.scale(size, size);
  // Twigs, torn cloth and a dark recess, all seated against the
  // supporting terrain rather than a HUD landmark.
  worldPoly([[-2.6, 0.25], [-1.9, -0.6], [-0.75, -1.05], [1.25, -0.95],
    [2.45, -0.1], [1.35, 0.55], [-1.1, 0.68]], "#514638", "#26302a", 0.35);
  worldPoly([[-1.45, 0.05], [-0.8, -0.46], [0.75, -0.5], [1.35, 0.04],
    [0.2, 0.38]], "#242922", null);
  for (let j = 0; j < 7; j++) {
    const k = n.x * 73 + n.y * 119 + j * 29 + S.art.seed;
    const a = rand(k) * 2 - 1;
    const u = Math.sign(a) * (1.1 + rand(k + 2) * 1.3);
    worldStroke([[u, 0.42], [u * 0.56, -0.16 - rand(k + 3) * 0.72]],
      j % 2 ? "#76654c" : "#969071", 0.3);
  }
  p.restore();
}
function wildlifeItems() {
  const nests = Array.isArray(S.wildlifeNests) ? S.wildlifeNests : [];
  const shelters = nests.filter(n => Number.isFinite(n.x) && Number.isFinite(n.y))
    .map(n => {
      const [x, y] = grid(n.x, n.y);
      return { kind: 4, x, y: y - (n.z || 0), depth: y - 0.15, paint: () => paintNest(n) };
    });
  const animals = (S.wildlife ?? [])
    .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
    .map((a) => {
      const { x, y, z } = animalPose(a);
      // The ground anchor drives depth even while the bird climbs. A
      // foreground machine actually hides a bird/rat behind it.
      return {
        kind: 4,
        a,
        x,
        y: y - z,
        depth: y + (a.kind === "rat" ? 0.35 : 0),
        paint: () => paintAnimal(a),
      };
    });
  return [...shelters, ...animals];
}
function paintRain(land) {
  const severity = weatherSeverity(),
    seed = S.art.seed % 104729;
  // Two world-locked particle depths: distant wet gauze and larger
  // foreground drops. Wind changes with severity instead of independent
  // random offsets on every viewport or frame. The animation is t-based.
  const storm = S.weather?.phase === "storm",
    rainy = storm || S.weather?.phase === "rain";
  // Calm means mist/salt spray rather than conspicuous perpetual rain.
  // Gusts pulse across storm bands: concentrated squalls and lulls.
  const gust = storm ? 0.5 + 0.5*Math.sin(t*0.39) : 0.1;
  const layers = [
    {
      step: 14,
      speed: 40 + severity * 23,
      thick: 0.52,
      reach: 3,
      rate: rainy ? 0.31 + severity*0.36 + gust*0.14 : 0.018,
    },
    { step: 27, speed: 66 + severity*24, thick: 0.6, reach: 5, rate: rainy ? 0.15 + severity*0.36+gust*0.1 : 0 },
  ];
  for (let layer = 0; layer < layers.length; layer++) {
    const { step, speed, thick, reach, rate } = layers[layer],
      travel = t * speed,
      slant = 0.24 + severity * 0.53,
      dx = travel * slant;
    const minX = -X - 14 + dx,
      maxX = w - X + 14 + dx,
      minY = -Y - 18 - travel,
      maxY = h - Y + 18 - travel;
    for (let gy = Math.floor(minY / step); gy < Math.ceil(maxY / step); gy++)
      for (
        let gx = Math.floor(minX / step);
        gx < Math.ceil(maxX / step);
        gx++
      ) {
        const k = seed + layer * 2131 + gx * 193 + gy * 997;
        if (rand(k) > rate) continue;
        const x = Math.floor(gx * step + rand(k + 1) * step - dx),
          y = Math.floor(gy * step + rand(k + 97) * step + travel);
        if (x < -X - 5 || x > w - X + 5 || y < -Y - 7 || y > h - Y + 7)
          continue;
        const qx = Math.max(
            0,
            Math.min(offshoreInk.width - 1, Math.floor((x + X) / 3)),
          ),
          qy = Math.max(
            0,
            Math.min(offshoreInk.height - 1, Math.floor((y + Y) / 3)),
          );
        const fade =
          1 - seaInkAlpha[(qy * offshoreInk.width + qx) * 4 + 3] / 510;
        p.globalAlpha =
          fade * (rainy ? 1 : 0.23) *
          (layer === 0 ? 0.48 + 0.16 * severity : 0.49 + 0.17 * severity);
        const ink =
          layer === 0
            ? "#91aeb443"
            : severity > 0.6
              ? "#b5ccc760"
              : "#9bb8b663";
        const len = reach + Math.floor(severity * reach);
        for (let i = 0; i < len; i++)
          box(x - Math.floor(i * slant + 0.2), y + i, thick, 1, ink);
      }
  }
  p.globalAlpha = 1;
  // Short splash crowns appear only on exposed wet deck/road, not through
  // building roofs. Discrete pixels vanish as the drop touches down.
  if (severity > 0.32) {
    for (const c of land) {
      if (c.site || c.pile || c.t >= 0 || condition(c.integrity) <= 0) continue;
      const key = c.x * 181 + c.y * 131 + seed,
        f = (t * 1.9 + rand(key)) % 1;
      if (f > 0.38 || rand(key + 25) > 0.46 + severity * 0.3) continue;
      const [x, y] = grid(c.x, c.y),
        u = x + (rand(key + 27) - 0.5) * 14,
        v = y + (rand(key + 31) - 0.5) * 5;
      const k = "rgba(173,195,182," + 0.47 * (1 - f / 0.38) * severity + ")";
      box(u - 0.55 - f * 1.2, v - 0.15 - f * 0.8, 0.55, 0.55, k);
      box(u + 0.55 + f * 1.2, v - 0.15 - f * 0.8, 0.55, 0.55, k);
      box(u - 0.6, v + 0.35, 1.2, 0.45, "#8fa6a15a");
    }
  }
}
// Night lighting is a world-space transmission field, sampled at the
// scene's logical pixel resolution. Only live sources remove the dark
// blue-black ambient veil; overlapping lights cannot restore global daylight.
// Separate masks keep real alpha silhouettes, picks and simulation intact.
let nightMask, nightTint;
function activeNightLights(land) {
  const sources = [];
  function add(x, y, rx, ry, strength, rgb, tint = 0.13, kind = "lamp") {
    if (strength <= 0 || x + rx < -X || x - rx > w - X ||
        y + ry < -Y || y - ry > h - Y) return;
    sources.push({ x, y, rx, ry, strength: Math.min(0.99, strength), rgb, tint, kind });
  }
  for (const c of land) {
    const [x,y] = grid(c.x,c.y);
    const fire = Math.min(1, c.fire ?? 0);
    if (fire > 0.015) {
      const sy = y - (c.t >= 0 && !c.site ? 4 : 0);
      const flicker = 0.9 + Math.sin(t * 4.4 + c.x * 13 + c.y * 31) * 0.1;
      add(x + 2, sy - 2, 15 + fire*20, 10 + fire*16,
        (0.67 + fire*0.32) * flicker, "232,100,37", 0.4 * fire, "fire");
    }
    if (c.site || c.pile || c.t < 0 || !buildingFixtureOn(c) || condition(c.integrity) <= 0 ||
        condition(c.health) <= 0.15) continue;
    const n = typeof networkStatus === "function" ? networkStatus(c) : null;
    if (n && ((n.needsPower && !n.powered) || (n.needsPipe && !n.piped))) continue;
    const art = artwork(c);
    const wet = n?.needsPipe && n.piped;
    const cold = (n?.needsPower && n.powered) || (n?.generation ?? 0) > 0;
    const rgb = wet ? "166,172,100" : cold ? "123,185,186" : "238,178,102";
    const h = Math.min(condition(c.health), condition(c.integrity));
    const duty=lampDuty();
    if (art.serviceLamp && art.lampFoot) {
      const sx = x-32+art.serviceLamp[0], sy = y-67+art.serviceLamp[1],
        px = x-32+art.lampFoot[0], py = y-67+art.lampFoot[1];
      add(sx, sy, 10, 9, 0.95*duty, rgb, 0.19*duty, "lamp");
      add(px,py, 22, 12.5, (0.68 + h * 0.28)*duty, rgb, 0.17*duty, "ground");
    }
    if (art.glassLights) {
      // Small windows illuminate their facade, not the whole block.
      for (const win of art.glassLights.slice(0,1))
        add(x-32+win.at[0] + win.width*0.5,y-67+win.at[1],
          6.4, 4.5, 0.72*duty, win.warm ? "229,179,109" : "129,181,183", 0.065*duty, "window");
    }
    if (art.searchLight) {
      const sx=x-32+art.searchLight[0], sy=y-67+art.searchLight[1];
      add(sx,sy,9,9,0.94*duty,"159,206,199",0.13*duty,"search");
      const next=dirs.map(([a,b])=>deck(c.x+a,c.y+b))
        .filter(q=>q && !q.site && q.t<0 && !q.pile && condition(q.integrity)>0)
        .sort((a,b)=>b.x+b.y-(a.x+a.y))[0];
      if (next) {
        const [u,v]=grid(next.x,next.y);
        add(u,v,18,11,0.88*duty,"159,206,199",0.13*duty,"search");
        add((u+sx)*0.5,(v+sy)*0.5,8,9,0.56*duty,"159,206,199",0.075*duty,"search");
      }
    }
  }
  for (const b of S.bots) {
    if (!alive(b) || condition(b.health) <= 0.14) continue;
    const [x,y]=grid(b.x,b.y);
    let next=b.path?.length ? b.path[0] : b.job?.x !== undefined ? b.job : null;
    let [dx,dy]=next ? grid(next.x-b.x,next.y-b.y) : [b.look?.ear ?? 1,0.2];
    let mag=Math.hypot(dx,dy);
    if (mag<0.04) {dx=b.look?.ear??1;dy=0.2;mag=Math.hypot(dx,dy)||1;}
    const health=condition(b.health),
      strength=0.6+health*0.35,
      rgb=health>0.55 ? "140,221,214" : "226,171,90";
    add(x,y-7,9,10,strength,rgb,0.1,"robot");
    // The visor beam reaches the actual direction of work or travel.
    add(x+dx/mag*8,y+dy/mag*6,15,8.4,strength*0.9,rgb,0.17,"robot-ground");
  }
  for (const d of S.debris) {
    if (d.hooked || !(d.fire>0.015)) continue;
    const [x,y]=floatPos(d,false), f=Math.min(1,d.fire);
    add(x,y-4,14+17*f,10+12*f,0.76+f*0.2,"235,100,40",0.39*f,"fire");
  }
  return sources;
}
function paintNightLighting(land) {
  if (p === pickCtx) return;
  nightMask ??= document.createElement("canvas");
  nightTint ??= document.createElement("canvas");
  // Integer pixel resolution and nearest-neighbour display create no
  // interpolated edges at a camera boundary, even during pan/zoom.
  for (const c of [nightMask,nightTint]) {
    if (c.width !== w) c.width=w;
    if (c.height !== h) c.height=h;
  }
  const mask=nightMask.getContext("2d"), tint=nightTint.getContext("2d");
  mask.setTransform(1,0,0,1,0,0);
  tint.setTransform(1,0,0,1,0,0);
  mask.globalCompositeOperation="source-over";
  tint.globalCompositeOperation="source-over";
  mask.clearRect(0,0,w,h);
  tint.clearRect(0,0,w,h);
  // No lamp: this is clotted storm-dark air, with a faint cyan-grey
  // floor for silhouette and navigational context.
  const day=daylight(), storm=weatherSeverity();
  // Day is harsh diffuse cloud-filtered light, not a sunny island.
  // Full night is deeper and bluer than the previous single time of day.
  mask.fillStyle="rgba("+Math.round(3+44*day+7*twilight())+","+Math.round(7+24*day)+","+Math.round(12+8*day)+","+(0.69-0.58*day+0.11*storm)+")";
  mask.fillRect(0,0,w,h);
  mask.globalCompositeOperation="destination-out";
  for (const l of activeNightLights(land)) {
    for (const [q,ink,alpha] of [[mask,"0,0,0",l.strength],[tint,l.rgb,l.tint]]) {
      q.save();
      q.translate(Math.round(l.x+X),Math.round(l.y+Y));
      q.scale(l.rx,l.ry);
      const gradient=q.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,"rgba("+ink+","+alpha+")");
      gradient.addColorStop(0.30,"rgba("+ink+","+alpha*0.78+")");
      gradient.addColorStop(0.63,"rgba("+ink+","+alpha*0.26+")");
      gradient.addColorStop(1,"rgba("+ink+",0)");
      q.fillStyle=gradient;
      q.fillRect(-1,-1,2,2);
      q.restore();
    }
  }
  mask.globalCompositeOperation="source-over";
  p.save();
  p.imageSmoothingEnabled=false;
  p.drawImage(nightMask,-X,-Y,w,h);
  // Wet surfaces and smoky air catch a restrained colored bounce. The
  // color field has bounded support, and doesn't light a distant ocean.
  p.globalCompositeOperation="screen";
  p.drawImage(nightTint,-X,-Y,w,h);
  p.restore();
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
  paintFogBanks(land,false);
  waterSprites(false).forEach((item) => item.paint());
  naturalShore();
  waterSprites(true).forEach((item) => item.paint());
  land.forEach(foundation);
  land.forEach(ground);
  land.forEach(hazardGround);
  land.forEach(castShadow);
  land.forEach(groundLighting);
  utilitySpans(land);
  for (const a of S.wildlife ?? []) paintAnimalShadow(a);
  [...sceneSprites(), ...wildlifeItems()]
    .sort((a, b) => a.depth - b.depth || a.kind - b.kind || a.x - b.x)
    .forEach((item) => {
      item.paint();
      if (item.kind === 0) hazardFire(item.c);
    });
  // The same coastal distance field illuminates damp metal and ground
  // through the orange smog. Low opacity leaves dark silhouette detail
  // readable; it is strictly absent at night.
  p.save();
  p.globalCompositeOperation="screen";
  p.globalAlpha=daylight()*(0.47-weatherSeverity()*0.14);
  p.drawImage(skyScatter,-X,-Y,skyScatter.width*3,skyScatter.height*3);
  p.restore();
  paintFogBanks(land,true);
  paintRain(land);
  paintNightLighting(land);
  paintWorldVisibility();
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
  deadline,
  restartUntil = 0;
function revealRestart() {
  restartUntil = performance.now() + 8000;
  restart.hidden = false;
}
function refreshRestart() {
  restart.hidden = !(S?.ended || performance.now() < restartUntil);
}
function resetFace() {
  const q = restart.querySelector("canvas").getContext("2d");
  q.clearRect(0, 0, 13, 13);
  q.fillStyle = armed ? "#ff995d" : "#b2c3c9";
  [
    "0000111110000",
    "0001000001000",
    "0010000000100",
    "0100000000010",
    "0100000000010",
    "0100000000010",
    "1111100000010",
    "0000000000010",
    "0000000000100",
    "0001000001000",
    "0000111110000",
  ].forEach((row, y) =>
    [...row].forEach((pixel, x) => {
      if (pixel === "1") q.fillRect(x, y + 1, 1, 1);
    }),
  );

  restart.setAttribute("aria-label", armed ? "Confirm restart" : "Restart");
}
restart.onclick = () => {
  if (!S || restart.hidden) return;
  clearTimeout(deadline);
  if (!armed) {
    armed = true;
    revealRestart();
    deadline = setTimeout(() => {
      armed = false;
      resetFace();
    }, 3500);
  } else {
    armed = false;
    restartUntil = 0;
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
  refreshRestart();
};
function readout() {
  const active = liveBots().length;
  const roads = S.land.filter((c) => c.road && !c.site).length;
  const label =
    "Colony: " +
    active +
    " active units · " +
    S.land.length +
    " deck plates · " +
    roads +
    " roads";
  if (statusBox.getAttribute("aria-label") !== label)
    statusBox.setAttribute("aria-label", label);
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
atlas.onload = async () => {
  await Promise.all([salvageKitReady, industrialKitReady]);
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
  let x = (e.x * w) / innerWidth - X,
    y = (e.y * h) / innerHeight - Y;
  // The fog is part of what is known about the world, not just paint.
  // Never expose a tooltip for an object entirely hidden by the mask.
  if (worldFogAlpha(x,y) >= 250) return;
  for (const item of sceneSprites().reverse()) {
    if (!spriteHit(item, x, y)) continue;
    if (item.kind === 3) {
      const s = item.scrap;
      return [
        "Recoverable wreckage",
        s.source === "robot"
          ? "Disabled unit components"
          : "Collapsed equipment",
        "" + (s.claimed ? "Recovery planned" : "Unclaimed"),
        "Contents unknown",
      ];
    }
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
                salvage: "Collecting wreckage",
                stash: "Pushing salvage to heap",
                haul:
                  b.phase === "work"
                    ? "Recovering salvage"
                    : "Heading to shore",
                build: "Constructing",
                fabricate: "Building new unit",
                repair: "Repairing equipment",
                refine: "Recycling",
                extend: "Building a deck plate",
                pave: "Clearing a path",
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
        !alive(b)
          ? b.salvaged
            ? "Disabled / stripped"
            : "Disabled"
          : S.ended
            ? "Stranded"
            : state,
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
        1 +
          (c.pile.more?.length ?? 0) +
          " salvage " +
          ((c.pile.more?.length ?? 0) ? "bundles" : "bundle"),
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
        (c.road ? "Path" : "Deck") + " / " + c.x + " / " + c.y,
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
      (c.road ? "Path" : "Deck") + " / " + c.x + " / " + c.y,
      route(depot, c)
        ? c.road
          ? "Fast transit"
          : "Path open"
        : "Path blocked",
      "Integrity / " + percent(c.integrity),
      ...utilityInfo(c),
      ...hazardInfo(c),
    ];
  if (!coastOccludes(x, y, true))
    for (const item of waterSprites(true).reverse()) {
      if (spriteHit(item, x, y))
        return [
          "Shore salvage",
          item.d.claimed ? "Recovery planned" : "Unclaimed",
          "Contents unknown",
          ...hazardInfo(item.d),
        ];
    }
  if (!coastOccludes(x, y))
    for (const item of waterSprites(false).reverse())
      if (spriteHit(item, x, y))
        return [
          "Drifting junk",
          "Offshore / moving with current",
          "Contents unknown",
          ...hazardInfo(item.d),
        ];
  if (wrecks.some(([u, v]) => Math.abs(x - u) < 20 && Math.abs(y - v) < 7))
    return ["Sunken wreckage", "Below the waterline", "Out of reach"];
}
function inspect() {
  ending.hidden = !S.ended;
  refreshRestart();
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
const minZoom = 0.65,
  maxZoom = 3.2;
function queueCamera() {
  if (cameraFrame) return;
  cameraFrame = requestAnimationFrame(() => {
    cameraFrame = 0;
    if (S?.art) {
      fit();
      draw();
    }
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
  if (e.key === "r" || e.key === "R") {
    e.preventDefault();
    revealRestart();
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
  holdTimer,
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
  clearTimeout(holdTimer);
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
  } else {
    pointer = e;
    if (e.pointerType === "touch" && !identify(e)) {
      holdTimer = setTimeout(() => {
        if (touches.size === 1 && !moved) {
          pointer = null;
          moved = true;
          revealRestart();
        }
      }, 700);
    }
  }
};
screenMap.addEventListener("contextmenu", (e) => {
  if (identify(e)) return;
  e.preventDefault();
  revealRestart();
});
screenMap.onpointermove = (e) => {
  const prev = touches.get(e.pointerId);
  if (!prev) {
    if (e.pointerType === "mouse") pointer = e;
    return;
  }
  touches.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });
  if (touches.size > 1) {
    clearTimeout(holdTimer);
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
    if (Math.hypot(e.clientX - prev.sx, e.clientY - prev.sy) > 5) {
      moved = true;
      clearTimeout(holdTimer);
    }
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
  clearTimeout(holdTimer);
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
window.addEventListener("blur", () => {
  clearTimeout(holdTimer);
  pointer = null;
  touches.clear();
  priorSpan = 0;
  priorMid = null;
  screenMap.classList.remove("dragging");
});
