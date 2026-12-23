"use strict";
const $ = (id) => document.getElementById(id),
  screenMap = $("ocean"),
  p = screenMap.getContext("2d"),
  panel = $("panel"),
  tip = $("tip");
const iron = ["#ebae68", "#73e1f6", "#cff840"];
let w,
  h,
  X,
  Y,
  ocean,
  zoom = 1,
  t = 0,
  mouse,
  selection,
  held = 0,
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
  if (c.t === 4) halo(x - 4, y - 4, 14, "#ff87267a");
}
function floatPos(d) {
  let x = d.x + Math.sin(d.uid + t * 0.23) * 3,
    y = d.y + Math.sin(t * 1.6 + d.uid) * 1.1;
  let b = S.bots.find((b) => b.job?.uid === d.uid && b.phase === "work");
  if (b) {
    let [u, v] = grid(b.x, b.y);
    x += (u - x) * b.time;
    y += (v - y) * b.time;
    line(u, v - 4, x, y, "#81b7b5");
  }
  return [Math.round(x), Math.round(y)];
}
function scrap(d) {
  let [x, y] = floatPos(d),
    k = iron[d.m],
    on = mouse?.item === d;
  ring(x, y + 1, 8, "#467282");
  box(x - 6, y, 12, 2, "#0b1e28");
  halo(x, y - 1, 10, k + "34");
  if (d.m === 0) {
    box(x - 5, y - 4, 11, 5, "#34262b");
    box(x - 4, y - 5, 9, 3, "#965538");
    box(x - 5, y - 5, 10, 1, "#d89c67");
    for (let i = -3; i <= 3; i += 6) box(x + i, y - 5, 1, 6, "#192131");
    box(x - 1, y - 3, 3, 2, k);
  } else if (d.m === 1) {
    box(x - 5, y - 3, 10, 4, "#235579");
    box(x - 4, y - 5, 8, 4, "#3593b7");
    box(x - 3, y - 5, 6, 1, "#c0edfb");
    box(x + 4, y - 4, 2, 2, "#c15b34");
    box(x - 1, y - 4, 2, 5, k);
  } else {
    box(x - 3, y - 8, 7, 9, "#355026");
    for (let j = -8; j <= 0; j += 4) box(x - 4, y + j, 9, 1, "#9faa58");
    box(x - 2, y - 7, 2, 6, "#9bc349");
    box(x, y - 6, 2, 4, k);
  }
  box(x - 2, y + 4, 5, 1, k + "99");
  box(x + 1, y + 6, 3, 1, k + "44");
  if (on || d.claimed) ring(x, y, 11, d.claimed ? "#7ebacf" : "#fce8b0");
  if (!d.claimed && (S.picked === 0 || on)) {
    let v = y - 13 + Math.round(Math.sin(t * 3));
    line(x - 2, v, x, v + 2, k);
    line(x, v + 2, x + 2, v, k);
  }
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
  if (b.phase === "work") {
    box(x - 6, y - 17, 12, 2, "#090f1b");
    box(x - 6, y - 17, Math.floor(12 * b.time), 1, "#ffbc55");
    if (b.job.kind !== "haul")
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
  land.forEach(foundation);
  land.forEach(ground);
  land.forEach(structure);
  S.debris.forEach(scrap);
  S.bots.forEach(robot);
  if (selection) {
    for (let c of shore()) {
      let [x, y] = grid(c.x, c.y),
        on = c.x === mouse?.slot?.x && c.y === mouse?.slot?.y;
      diamond(x, y, on ? "#f5a64da6" : "#679caa5c");
      box(x - 2, y, 5, 1, "#dedabc");
      box(x, y - 2, 1, 5, "#dedabc");
      if (on) {
        p.globalAlpha = 0.82;
        p.drawImage(tile(selection, variant(selection)), x - 32, y - 67);
        p.globalAlpha = 1;
      }
    }
  }
  for (let i = 0; i < (w * h) / 700; i++) {
    let x = ((rand(i) * w + w - ((t * 22) % w)) % w) - X,
      y = ((rand(i * 17 + 37) * h + t * 87) % h) - Y;
    line(x, y, x - 1, y + 3, "#9bced41c");
  }
}
function loop(ms) {
  if (ms - frame < 32) {
    requestAnimationFrame(loop);
    return;
  }
  frame = ms;
  let dt = Math.min(0.12, (ms - last) / 1000);
  t += dt;
  last = ms;
  if (!panel.open && !selection) update(dt);
  if (mouse && !held) pointer(mouse.event);
  draw();
  requestAnimationFrame(loop);
}
function label(text, x, y) {
  tip.textContent = text;
  tip.hidden = false;
  tip.style.left =
    Math.max(
      4,
      Math.min(innerWidth - tip.offsetWidth - 4, x - tip.offsetWidth / 2),
    ) + "px";
  tip.style.top = Math.max(5, y - tip.offsetHeight - 18) + "px";
}
function notify(s) {
  clearTimeout(held);
  label(s, innerWidth / 2, innerHeight * 0.89);
  held = setTimeout(() => {
    held = 0;
    tip.hidden = true;
  }, 3200);
}
function inspect(e) {
  let x = (e.clientX * w) / innerWidth - X,
    y = (e.clientY * h) / innerHeight - Y;
  let tolerance = Math.max(9, (15 * w) / innerWidth);
  let item = S.debris.find((d) => {
    let [u, v] = floatPos(d);
    return Math.hypot(u - x, v - y - 3) < tolerance;
  });
  let near = (c) => {
    let [u, v] = grid(c.x, c.y);
    return Math.abs(x - u) + 2 * Math.abs(y - v) <= 17;
  };
  let slot = selection && shore().find(near);
  let land =
    S.land.find(near) ||
    S.land.find((c) => {
      let [u, v] = grid(c.x, c.y);
      return (
        c.t >= 0 &&
        Math.abs(x - u) < 13 &&
        y < v &&
        y > v - [50, 40, 42, 20, 44, 50, 50, 64][c.t]
      );
    });
  return { event: e, item, slot, land };
}
function pointer(e) {
  mouse = inspect(e);
  let { item, slot, land } = mouse;
  screenMap.style.cursor =
    slot || (!selection && (item || land)) ? "pointer" : "default";
  if (held) return;
  if (selection) {
    if (slot)
      label("Install " + plans[selection][0], e.clientX, e.clientY - 28);
    else
      label(
        "Choose a shoreline site · Tap open sea to cancel",
        innerWidth / 2,
        innerHeight * 0.93,
      );
  } else if (item)
    label(
      mats[item.m] + (item.claimed ? " · Assigned" : " · Retrieve"),
      e.clientX,
      e.clientY - 14,
    );
  else if (land)
    label(
      (land.t < 0 ? "Deck" : plans[land.t][0]) + " · Build / inventory",
      e.clientX,
      e.clientY - 10,
    );
  else tip.hidden = true;
}
function closePanel() {
  panel.close();
  mouse = null;
  tip.hidden = true;
}
function cancel() {
  selection = null;
  mouse = null;
  tip.hidden = true;
  clearTimeout(held);
  held = 0;
}
function openPanel() {
  cancel();
  let next = plans.findIndex((_, i) => i >= 3 && !online(i));
  let types = [3, ...(next > 3 && !built(next) ? [next] : [])];
  panel.innerHTML =
    '<button id="close" aria-label="Close">×</button><h2>Afterbloom / AI 0' +
    level() +
    '</h2><div id="stock">' +
    mats
      .map(
        (m, i) =>
          '<b style="color:' + iron[i] + '">' + m + " " + S.stock[i] + "</b>",
      )
      .join("") +
    "</div><small>" +
    S.bots.length +
    " unit(s) · " +
    (S.jobs.length + S.bots.filter((b) => b.job).length) +
    " orders · " +
    (online(7)
      ? "Sector assimilated"
      : "Salvage floating debris. Build on the coast.") +
    '</small><div id="plans"></div><div id="refine"></div><button id="render">Cycle design</button> <p><small>Each new structure teaches the AI another design. Intricate machinery needs acid from drifting drums. Choose the site yourself.</small></p><button id="resume">Resume</button> <button id="new">New sector</button>';
  for (let i of types) {
    let [name, cost, desc] = plans[i],
      btn = document.createElement("button");
    btn.className = "row";
    btn.disabled = !afford(i);
    btn.dataset.type = i;
    btn.innerHTML =
      '<canvas width="64" height="80"></canvas><div><strong>' +
      name +
      "</strong><small>" +
      desc +
      "</small><span>" +
      cost
        .map((n, j) => (n ? n + " " + mats[j].toLowerCase() : ""))
        .filter(Boolean)
        .join(" · ") +
      "</span></div>";
    btn
      .querySelector("canvas")
      .getContext("2d")
      .drawImage(tile(i, variant(i)), 0, 0);
    btn.onclick = () => {
      closePanel();
      selection = i;
      label(
        "Choose a shoreline site · Tap open sea to cancel",
        innerWidth / 2,
        innerHeight * 0.93,
      );
    };
    $("plans").append(btn);
  }
  $("render").onclick = () => {
    S.style = (S.style + 1) % 8;
    save();
    openPanel();
  };
  if (online(5)) {
    let toggle = document.createElement("button");
    toggle.textContent = "Auto haul " + (S.auto ? "on" : "off");
    toggle.onclick = () => {
      S.auto = !S.auto;
      save();
      openPanel();
    };
    $("refine").append(toggle);
  }
  for (let i of [4, 6])
    if (online(i)) {
      let btn = document.createElement("button");
      btn.textContent = i === 4 ? "2 plastic → 1 metal" : "2 metal → 1 plastic";
      btn.disabled = S.stock[i === 4 ? 1 : 0] < 2;
      btn.onclick = () => {
        refine(i);
        closePanel();
        notify("Processing order queued");
      };
      $("refine").append(btn);
    }
  $("close").onclick = $("resume").onclick = closePanel;
  $("new").onclick = () => {
    panel.innerHTML =
      '<h2>Abandon sector?</h2><p>This replaces your current industrial island and all queued work.</p><button id="resume">Cancel</button> <button id="reset">Replace island</button>';
    $("resume").onclick = closePanel;
    $("reset").onclick = () => {
      start();
      save();
      closePanel();
      fit();
    };
  };
  if (!panel.open) panel.showModal();
}
screenMap.onpointermove = (e) => {
  if (e.pointerType === "mouse") pointer(e);
};
screenMap.onpointerleave = () => {
  mouse = null;
  if (!held && !selection) tip.hidden = true;
};
screenMap.onclick = (e) => {
  let { item, slot, land } = inspect(e);
  if (selection) {
    if (slot && build(slot.x, slot.y, selection)) {
      cancel();
      fit();
      notify("Construction queued");
    } else cancel();
  } else if (item) {
    salvage(item);
    notify(mats[item.m] + " · Retrieval assigned");
  } else if (land) openPanel();
  else if (!S.picked) notify("Tap floating debris to send the robot");
};
onkeydown = (e) => {
  if (panel.open) return;
  if (e.key === "Escape") cancel();
  if (e.key === "?" || e.key.toLowerCase() === "b") openPanel();
};
onresize = fit;
onpagehide = () => {
  if (S) save();
};
atlas.onload = () => {
  decoder();
  try {
    S = JSON.parse(localStorage.getItem(key));
  } catch {}
  if (!S) {
    start();
    save();
  }
  fit();
  requestAnimationFrame(loop);
};
atlas.src = weights;
