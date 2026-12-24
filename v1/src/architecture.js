// High-density isometric industrial architecture. Coordinates are logical game
// pixels; raster detail is independent of simulation scale and camera zoom.
const artScale = 3;
function oceanArchitecture(type, seed, theme, form, profile) {
  const rng = stream(seed ^ 0xb1d036ad);
  const canvas = document.createElement("canvas");
  canvas.width = 64 * artScale;
  canvas.height = 80 * artScale;
  const q = canvas.getContext("2d", { willReadFrequently: true });
  q.scale(artScale, artScale);
  const ox = 32,
    oy = 65;
  const project = ([u, v, z]) => [ox + u - v, oy + (u + v) * 0.5 - z];
  const mesh3d = [];
  const colors = [
    ["#19282d", "#484c47", "#737870", "#111d24", "#85543a"],
    ["#1a2a30", "#465553", "#78817a", "#122026", "#7d4d34"],
    ["#272529", "#5b4840", "#827369", "#191e24", "#905435"],
    ["#202c35", "#4a5557", "#78827f", "#141f29", "#81563e"],
    ["#242f2f", "#4c5348", "#747c70", "#15231f", "#775b39"],
    ["#29272a", "#56463b", "#7d6d5b", "#1b2026", "#805032"],
  ][rng(4) === 0 ? (theme + 1 + rng(5)) % 6 : theme];
  const [shade, face, top, seam, rust] = colors;
  const smokestacks = [];
  let turbineHub = null;
  let serviceLamp = null,
    lampFoot = null;
  const glassLights = [];
  let searchLight = null;
  const edge = "#151d23",
    warm = "#dca367",
    teal = "#528c95",
    neon = "#c17aab";
  const px = (x, y) => [
    Math.round(x * artScale) / artScale,
    Math.round(y * artScale) / artScale,
  ];
  function poly(points, fill, border = edge, width = 0.42) {
    mesh3d.push({ points: points.map(p=>p.slice()), fill, border, width, wire:false });
    q.beginPath();
    points.forEach((a, i) => {
      const [x, y] = px(...project(a));
      i ? q.lineTo(x, y) : q.moveTo(x, y);
    });
    q.closePath();
    q.fillStyle = fill;
    q.fill();
    if (border) {
      q.strokeStyle = border;
      q.lineWidth = width;
      q.stroke();
    }
  }
  function wire(points, color, width = 0.5) {
    mesh3d.push({points:points.map(p=>p.slice()), fill:color, width, wire:true});
    q.beginPath();
    points.forEach((a, i) => {
      const [x, y] = px(...project(a));
      i ? q.lineTo(x, y) : q.moveTo(x, y);
    });
    q.strokeStyle = color;
    q.lineWidth = width;
    q.lineJoin = "round";
    q.stroke();
  }
  // Weathering is attached to real seams, drainage edges and steel plate
  // surfaces. Wide corrosion blooms taper into runoff; not a noise overlay.
  const patina = (u, v, z) =>
    (((Math.sin(seed * 0.000017 + u * 73.9 + v * 31.1 + z * 8.3) * 5217.83) %
      1) +
      1) %
    1;
  function rustRoof(u, v, z, a, b, slope = 0) {
    if (a < 2.5 || b < 2) return;
    const phase = patina(u, v, z),
      start = a * (0.18 + phase * 0.4),
      width = Math.min(a - start - 0.15, Math.max(1, a * 0.28));
    const r = (x, y) => [u + x, v + y, z + slope * y + 0.09];
    for (const [factor, color] of [
      [1, "#463228aa"],
      [0.68, "#846047af"],
      [0.26, "#ad7956a6"],
    ]) {
      const span = width * factor,
        depth = b * (0.37 + 0.3 * phase) * factor;
      poly(
        [
          r(start, b - 0.1),
          r(start - span * 0.2, b - depth * 0.42),
          r(start + span * 0.2, b - depth),
          r(start + span * 0.62, b - depth * 0.67),
          r(start + span, b - 0.2),
        ],
        color,
        null,
      );
    }
    const x = a * (0.18 + 0.3 * (1 - phase)),
      y = b * (0.21 + 0.14 * phase);
    poly(
      [
        r(x, y),
        r(x + Math.min(a * 0.29, 3), y + 0.15),
        r(x + Math.min(a * 0.36, 4), y + 0.8),
        r(x + 0.45, y + Math.min(b * 0.16, 1.4)),
        r(x - 0.2, y + 0.6),
      ],
      "#1f2928a0",
      null,
    );
    wire(
      [r(start, b - 0.12), r(start + width * 0.6, b - 0.12)],
      "#c1976b99",
      0.44,
    );
  }
  function rustWall(u, v, z, a, h) {
    if (a < 3 || h < 1.8) return;
    const phase = patina(u, v, z),
      x = u + a * (0.15 + 0.48 * phase),
      span = Math.min(a * 0.28, 2.7),
      high = z + h;
    let p = (dx, dz) => [x + dx, v + 0.055, high - dz];
    poly(
      [
        p(-span * 0.25, 0.1),
        p(span, 0.1),
        p(span * 0.82, h * 0.25),
        p(span * 0.45, h * 0.72),
        p(span * 0.12, h * 0.92),
        p(-span * 0.03, h * 0.42),
      ],
      "#503429a8",
      null,
    );
    poly(
      [
        p(span * 0.14, 0.18),
        p(span * 0.58, 0.18),
        p(span * 0.48, h * 0.35),
        p(span * 0.18, h * 0.7),
      ],
      "#9b6745b0",
      null,
    );
    if (h > 3)
      wire(
        [
          p(span * 0.72, 0.18),
          p(span * 0.72, h * 0.31),
          p(span * 0.59, h * 0.51),
        ],
        "#c18b5b83",
        0.42,
      );
  }
  function prism(u, v, z, a, b, h, palette = [face, shade, top]) {
    const U = u + a,
      V = v + b,
      Z = z + h;
    poly(
      [
        [u, V, z],
        [U, V, z],
        [U, V, Z],
        [u, V, Z],
      ],
      palette[0],
    );
    poly(
      [
        [U, v, z],
        [U, V, z],
        [U, V, Z],
        [U, v, Z],
      ],
      palette[1],
    );
    poly(
      [
        [u, v, Z],
        [U, v, Z],
        [U, V, Z],
        [u, V, Z],
      ],
      palette[2],
    );
    rustRoof(u, v, Z, a, b);
    rustWall(u, V, z, a, h);
    wire(
      [
        [u, v, Z],
        [u, V, Z],
        [U, V, Z],
      ],
      "#89897a",
      0.35,
    );
    return Z;
  }
  const pla = (u, v, z, a, h, c, board = edge) =>
    poly(
      [
        [u, v, z],
        [u + a, v, z],
        [u + a, v, z + h],
        [u, v, z + h],
      ],
      c,
      board,
      0.35,
    );
  const sidePla = (u, v, z, b, h, c, board = edge) =>
    poly(
      [
        [u, v, z],
        [u, v + b, z],
        [u, v + b, z + h],
        [u, v, z + h],
      ],
      c,
      board,
      0.35,
    );
  const panel = (u, v, z, a, h, c) => {
    pla(u, v, z, a, h, c);
    wire(
      [
        [u, v, z + h],
        [u + a, v, z + h],
      ],
      "#8d8b79",
      0.35,
    );
  };
  function windows(u, v, z, a, b, floors) {
    for (let row = 0; row < floors; row++) {
      const fz = z + row * 7;
      for (let j = 1; j < a - 2; j += 3.5) {
        panel(
          u + j,
          v + b + 0.05,
          fz + 2,
          2.3,
          2.7,
          rng(5) < 3 ? warm : "#26363a",
        );
        wire(
          [
            [u + j + 1.15, v + b + 0.08, fz + 2],
            [u + j + 1.15, v + b + 0.08, fz + 4.7],
          ],
          "#4b4941",
          0.32,
        );
      }
      for (let j = 1; j < b - 2; j += 3.8)
        sidePla(
          u + a + 0.05,
          v + j,
          fz + 2,
          2.3,
          2.5,
          rng(4) === 0 ? "#a79972" : "#273337",
        );
      wire(
        [
          [u, v + b + 0.1, fz],
          [u + a, v + b + 0.1, fz],
        ],
        edge,
        0.7,
      );
      wire(
        [
          [u + a + 0.1, v, fz],
          [u + a + 0.1, v + b, fz],
        ],
        edge,
        0.65,
      );
    }
  }
  function vents(u, v, z, a, h) {
    panel(u, v, z, a, h, "#293438");
    for (let i = 0.7; i < h - 0.4; i += 0.8)
      wire(
        [
          [u + 0.4, v + 0.05, z + i],
          [u + a - 0.4, v + 0.05, z + i],
        ],
        "#88908a",
        0.28,
      );
  }
  function roof(u, v, z, a, b) {
    // Large old roofs retain one service hatch, welded repair patches and
    // an overlapping soot-dark corrugated replacement sheet.
    if (a > 5 && b > 5) {
      const phase = patina(u, v, z),
        x = u + a * (0.19 + 0.12 * phase),
        y = v + b * (0.18 + 0.1 * phase);
      const A = Math.min(a * 0.47, 4.5),
        B = Math.min(b * 0.45, 4.6);
      poly(
        [
          [x, y, z + 0.08],
          [x + A, y + 0.1, z + 0.08],
          [x + A - 0.22, y + B, z + 0.08],
          [x + 0.08, y + B - 0.22, z + 0.08],
        ],
        "#2c3434",
        "#1d2627",
        0.55,
      );
      for (let j = 0.35; j < A - 0.18; j += 0.72)
        wire(
          [
            [x + j, y + 0.25, z + 0.1],
            [x + j, y + B - 0.32, z + 0.1],
          ],
          j % 2 ? "#485251" : "#242e2e",
          0.34,
        );
      poly(
        [
          [u + a * 0.68, v + b * 0.62, z + 0.12],
          [u + a * 0.86, v + b * 0.62, z + 0.12],
          [u + a * 0.86, v + b * 0.85, z + 0.12],
          [u + a * 0.68, v + b * 0.85, z + 0.12],
        ],
        "#494a40",
        "#273230",
        0.42,
      );
      wire(
        [
          [u + a * 0.68, v + b * 0.62, z + 0.2],
          [u + a * 0.86, v + b * 0.62, z + 0.2],
        ],
        "#80755e",
        0.36,
      );
    }
    // Seams, bolt heads, slotted drainway; not decorative random pixels.
    for (let i = 2; i < a; i += 3.7)
      wire(
        [
          [u + i, v + 0.4, z + 0.05],
          [u + i, v + b - 0.4, z + 0.05],
        ],
        "#3c4344",
        0.35,
      );
    for (let i = 2; i < b; i += 4.5)
      wire(
        [
          [u + 0.4, v + i, z + 0.07],
          [u + a - 0.4, v + i, z + 0.07],
        ],
        "#626761",
        0.3,
      );
    for (let j of [1, a - 1])
      for (let k of [1, b - 1]) {
        poly(
          [
            [u + j - 0.25, v + k - 0.25, z + 0.1],
            [u + j + 0.25, v + k - 0.25, z + 0.1],
            [u + j + 0.25, v + k + 0.25, z + 0.1],
            [u + j - 0.25, v + k + 0.25, z + 0.1],
          ],
          "#c6b89a",
          null,
        );
      }
  }
  function rail(u, v, z, a, b) {
    for (let j = 0; j <= a; j += 3)
      wire(
        [
          [u + j, v + b, z],
          [u + j, v + b, z + 2.25],
        ],
        "#292e2c",
        0.52,
      );
    for (let j = 0; j <= b; j += 3)
      wire(
        [
          [u + a, v + j, z],
          [u + a, v + j, z + 2.25],
        ],
        "#292e2c",
        0.52,
      );
    for (let j of [0.65, 2.2]) {
      wire(
        [
          [u, v + b, z + j],
          [u + a, v + b, z + j],
          [u + a, v, z + j],
        ],
        "#827c68",
        0.4,
      );
    }
  }
  function pipe(points, r = 1.3) {
    wire(points, edge, r + 0.7);
    wire(points, rust, r);
    wire(points, "#bb9471", 0.35);
  }
  function stack(u, v, z, h, r = 1.5) {
    const sides = 10,
      vertices = Array.from({ length: sides }, (_, j) => [
        u + r * Math.cos((j * Math.PI * 2) / sides),
        v + r * Math.sin((j * Math.PI * 2) / sides),
      ]);
    const sideColors = ["#6d5948", "#534235", "#40352e", "#2c2928"];
    const facets = vertices
      .map((v0, i) => ({ v0, v1: vertices[(i + 1) % sides], i }))
      .sort(
        (a, b) =>
          a.v0[0] +
          a.v0[1] +
          a.v1[0] +
          a.v1[1] -
          (b.v0[0] + b.v0[1] + b.v1[0] + b.v1[1]),
      );
    for (const { v0, v1, i } of facets) {
      const shadeIndex = Math.max(
        0,
        Math.min(
          3,
          Math.floor((1 + Math.cos((i * Math.PI * 2) / sides + 0.5)) * 1.85),
        ),
      );
      poly(
        [
          [...v0, z],
          [...v1, z],
          [...v1, z + h],
          [...v0, z + h],
        ],
        sideColors[shadeIndex],
        edge,
        0.27,
      );
      if (i === 1 || i === 2 || i === 3) {
        const x = (v0[0] + v1[0]) * 0.5,
          y = (v0[1] + v1[1]) * 0.5;
        poly(
          [
            [x, y, z + h * 0.85],
            [v1[0], v1[1], z + h * 0.78],
            [v1[0], v1[1], z + h * 0.11],
            [x, y, z + h * 0.28],
          ],
          "#876044aa",
          null,
        );
      }
    }
    // External rolled bands wrap only around visible half of the vessel.
    for (let j = 2.3; j < h - 1; j += 4.5) {
      const vis = facets.filter(
        ({ v0, v1 }) => (v0[0] + v1[0]) / 2 + (v0[1] + v1[1]) / 2 > u + v - 0.3,
      );
      for (const { v0, v1 } of vis) {
        wire(
          [
            [...v0, z + j],
            [...v1, z + j],
          ],
          "#1a2626",
          1.05,
        );
        wire(
          [
            [...v0, z + j + 0.35],
            [...v1, z + j + 0.35],
          ],
          "#84755c",
          0.42,
        );
      }
    }
    poly(
      vertices.map((p) => [...p, z + h]),
      "#a7957d",
      edge,
      0.5,
    );
    poly(
      vertices.map(([a, b]) => [
        u + (a - u) * 0.66,
        v + (b - v) * 0.66,
        z + h + 0.05,
      ]),
      "#202a2e",
      null,
    );
    smokestacks.push(project([u, v, z + h + 0.25]));
  }
  function solar(u, v, z, a, b) {
    poly(
      [
        [u, v, z],
        [u + a, v, z],
        [u + a, v + b, z - 2.5],
        [u, v + b, z - 2.5],
      ],
      "#274052",
      "#9a9d98",
      0.45,
    );
    for (let j = 1; j < a; j += 1.5)
      wire(
        [
          [u + j, v, z + 0.04],
          [u + j, v + b, z - 2.46],
        ],
        "#5c7889",
        0.3,
      );
    for (let j = 1; j < b; j += 1.4)
      wire(
        [
          [u, v + j, z - (j / b) * 2.5],
          [u + a, v + j, z - (j / b) * 2.5],
        ],
        "#52717e",
        0.24,
      );
    wire(
      [
        [u, v, z],
        [u, v, z - 3.2],
        [u + a, v, z - 3.2],
        [u + a, v, z],
      ],
      edge,
      0.5,
    );
  }
  function dish(u, v, z) {
    wire(
      [
        [u, v, z],
        [u, v, z + 4],
      ],
      edge,
      1.4,
    );
    let [x, y] = project([u, v, z + 5]);
    q.save();
    q.translate(x, y);
    q.rotate(-0.65);
    q.beginPath();
    q.ellipse(0, 0, 3, 1.65, 0, 0, Math.PI * 2);
    q.fillStyle = "#92a2a0";
    q.fill();
    q.strokeStyle = edge;
    q.lineWidth = 0.55;
    q.stroke();
    q.beginPath();
    q.moveTo(0, 0);
    q.lineTo(1.2, -2.9);
    q.strokeStyle = "#545e59";
    q.stroke();
    q.restore();
  }
  function mast(u, v, z, h) {
    wire(
      [
        [u - 1, v, z],
        [u, v, z + h],
        [u + 1, v, z],
      ],
      "#4a4440",
      0.7,
    );
    for (let j = 2; j < h - 1; j += 2)
      wire(
        [
          [u - 0.7, v, z + j],
          [u + 0.6, v, z + j + 0.8],
        ],
        "#b38868",
        0.4,
      );
    wire(
      [
        [u, v, z + h - 2],
        [u, v, z + h + 1],
      ],
      "#a6ada7",
      0.5,
    );
    const [x, y] = project([u, v, z + h + 1]);
    q.fillStyle = "#e4795b";
    q.fillRect(x - 0.45, y - 0.45, 0.9, 0.9);
  }
  // Salvage-built structures: patches of mismatched corrugated roofing, open
  // braces, and riveted pressure vessels. The shapes are not office towers.
  function shed(U, V, Z, A, B, H, kind = 0) {
    const ridge = Z + H + 2.5 + rng(3),
      eave = Z + H;
    prism(U, V, Z, A, B, H, [face, shade, top]);
    const mid = V + B * 0.45;
    poly(
      [
        [U, V, eave],
        [U + A, V, eave],
        [U + A, mid, ridge],
        [U, mid, ridge],
      ],
      "#3b4037",
      edge,
      0.5,
    );
    poly(
      [
        [U, mid, ridge],
        [U + A, mid, ridge],
        [U + A, V + B, eave],
        [U, V + B, eave],
      ],
      "#51463b",
      edge,
      0.5,
    );
    rustRoof(U, mid, ridge, A, V + B - mid, (eave - ridge) / (V + B - mid));
    // Ribs track roof slope and stop at an overlapping patch seam.
    for (let j = 0.8; j < A; j += 1.15) {
      wire(
        [
          [U + j, V, eave + 0.05],
          [U + j, mid, ridge + 0.05],
          [U + j, V + B, eave + 0.05],
        ],
        j % 2 < 1 ? "#252c2b" : "#82715c",
        0.34,
      );
    }
    const a = 1 + rng(Math.max(1, Math.floor(A - 3))),
      pw = 2 + rng(3);
    poly(
      [
        [U + a, mid, ridge + 0.12],
        [U + a + pw, mid, ridge + 0.12],
        [U + a + pw, V + B, eave + 0.12],
        [U + a, V + B, eave + 0.12],
      ],
      "#485650",
      "#303632",
      0.3,
    );
    // Dark service bay and old ventilation louvers, not repeating lit windows.
    const door = Math.min(A - 2, Math.max(1, A * (0.2 + (0.45 * rng(3)) / 2)));
    pla(
      U + door,
      V + B + 0.12,
      Z + 0.1,
      Math.min(A - door - 0.3, 3.5),
      H - 0.3,
      "#191f22",
    );
    for (let j = 1; j < H - 1; j += 0.9)
      wire(
        [
          [U + door, V + B + 0.16, Z + j],
          [U + Math.min(A - 0.3, door + 3.5), V + B + 0.16, Z + j],
        ],
        "#413a31",
        0.35,
      );
    for (let j = 0.6; j < A - 0.1; j += 1.25)
      if (Math.abs(j - door) > 2)
        wire(
          [
            [U + j, V + B + 0.13, Z + 0.4],
            [U + j, V + B + 0.13, eave - 0.25],
          ],
          "#303833",
          0.4,
        );
    for (let j = 1; j < B; j += 1.35)
      wire(
        [
          [U + A + 0.1, V + j, Z + 0.5],
          [U + A + 0.1, V + j, eave - 0.5],
        ],
        "#242c2d",
        0.35,
      );
    wire(
      [
        [U, V + B + 0.3, eave - 0.2],
        [U + A, V + B + 0.3, eave - 0.2],
      ],
      "#8b7051",
      0.65,
    );
    if (kind === 1) {
      // Sealed high windows with missing panes.
      for (let j = 1; j < A - 2; j += 2.7)
        panel(
          U + j,
          V + B + 0.18,
          eave - 2,
          1.65,
          1.25,
          rng(4) === 0 ? "#80613e" : "#253b3e",
        );
    }
    serviceLamp = project([U + door + 0.7, V + B + 0.25, eave - 0.15]);
    lampFoot = project([U + door + 0.7, V + B + 1.9, 0]);
    return ridge;
  }
  function frame(U, V, Z, A, B, H, decking = true) {
    // Load-bearing angle iron and diagonal bracing, with an optional grating deck.
    for (const a of [0, A])
      for (const b of [0, B]) {
        wire(
          [
            [U + a, V + b, Z],
            [U + a, V + b, Z + H],
          ],
          "#252c2f",
          1.4,
        );
        wire(
          [
            [U + a - 0.35, V + b, Z],
            [U + a - 0.35, V + b, Z + H],
          ],
          "#8b6950",
          0.45,
        );
      }
    // Rust blooms and black runoff originate at bolted anchor shoes.
    for (const a of [0, A]) {
      const v = V + B;
      poly(
        [
          [U + a - 0.8, v - 0.45, Z + 0.03],
          [U + a + 0.85, v - 0.45, Z + 0.03],
          [U + a + 0.8, v + 0.85, Z + 0.03],
          [U + a - 0.8, v + 0.63, Z + 0.03],
        ],
        "#653f2d",
        edge,
        0.33,
      );
      wire(
        [
          [U + a + 0.23, v, Z + 0.15],
          [U + a + 0.23, v, Z + Math.min(H * 0.36, 3.8)],
        ],
        "#b68252",
        0.72,
      );
      wire(
        [
          [U + a - 0.42, v, Z],
          [U + a - 0.42, v, Z + Math.min(H * 0.21, 2.6)],
        ],
        "#302b25",
        0.67,
      );
    }
    for (let z = Z; z < Z + H - 1; z += 5.8) {
      const zz = Math.min(Z + H, z + 5.8);
      wire(
        [
          [U, V + B, z],
          [U + A, V + B, zz],
          [U + A, V, z],
        ],
        "#80553b",
        0.8,
      );
      wire(
        [
          [U + A, V + B, z],
          [U, V + B, zz],
        ],
        "#4c3b32",
        0.7,
      );
      wire(
        [
          [U + A, V, z],
          [U + A, V + B, zz],
        ],
        "#625646",
        0.62,
      );
      wire(
        [
          [U, V + B, zz],
          [U + A, V + B, zz],
          [U + A, V, zz],
        ],
        "#414b4b",
        0.75,
      );
    }
    if (decking) {
      prism(U - 0.45, V - 0.45, Z + H, A + 0.9, B + 0.9, 1.1, [
        shade,
        seam,
        "#5e5547",
      ]);
      roof(U, V, Z + H + 1.1, A, B);
    }
    return Z + H + (decking ? 1.1 : 0);
  }
  // Compact exterior access flight zig-zags inside the machine's footprint.
  // Each open tread, stringer, rails and landing are separately modeled.
  function stair(U, V, Z, A, H) {
    const N = Math.max(4, Math.ceil(H / 0.8)),
      width = 1.35;
    for (let j = 0; j < N; j++) {
      const u = U + (A * j) / N,
        z = Z + (H * j) / N;
      poly(
        [
          [u, V, z],
          [u + A / N + 0.09, V, z],
          [u + A / N + 0.09, V + width, z],
          [u, V + width, z],
        ],
        "#51544a",
        "#28332e",
        0.28,
      );
      wire(
        [
          [u, V + width, z + 0.12],
          [u + A / N, V + width, z + 0.12],
        ],
        "#958568",
        0.3,
      );
    }
    wire(
      [
        [U, V + width, Z],
        [U + A, V + width, Z + H],
      ],
      "#45392c",
      0.65,
    );
    wire(
      [
        [U, V, Z],
        [U + A, V, Z + H],
      ],
      "#53605a",
      0.55,
    );
    for (let j = 0; j <= N; j += 3)
      wire(
        [
          [U + (A * j) / N, V + width, Z + (H * j) / N],
          [U + (A * j) / N, V + width, Z + (H * j) / N + 1.4],
        ],
        "#585749",
        0.38,
      );
    wire(
      [
        [U, V + width, Z + 1.4],
        [U + A, V + width, Z + H + 1.4],
      ],
      "#8d775d",
      0.48,
    );
  }
  function catwalk(U, V, Z, A, B) {
    prism(U, V, Z, A, B, 0.45, ["#353f3b", "#202b2b", "#57594c"]);
    for (let j = 0.25; j < A - 0.2; j += 0.47)
      wire(
        [
          [U + j, V + 0.15, Z + 0.5],
          [U + j, V + B - 0.12, Z + 0.5],
        ],
        "#28332f",
        0.32,
      );
    rail(U, V, Z + 0.5, A, B);
  }
  function tank(U, V, Z, H, R) {
    stack(U, V, Z, H, R);
    smokestacks.pop();
    // Convex riveted end cover over the cylinder; the stack helper supplies ribs.
    const sides = 10;
    const ring = Array.from({ length: sides }, (_, j) => [
      U + R * Math.cos((j * 2 * Math.PI) / sides),
      V + R * Math.sin((j * 2 * Math.PI) / sides),
      Z + H,
    ]);
    const crown = Z + H + 0.7;
    for (let j = 0; j < sides; j++)
      poly(
        [ring[j], ring[(j + 1) % sides], [U, V, crown]],
        j < 4 ? "#79715f" : "#514d42",
        edge,
        0.3,
      );
    // Access hatch and a short overflow pipe.
    prism(U - 0.55, V - 0.55, crown, 1.1, 1.1, 0.45, [shade, seam, "#6d6555"]);
    for (let z = Z + 1; z < Z + H; z += 2)
      wire(
        [
          [U + R + 0.1, V, z],
          [U + R + 0.8, V, z],
        ],
        "#98795a",
        0.47,
      );
    wire(
      [
        [U + R + 0.1, V, Z],
        [U + R + 0.1, V, Z + H],
      ],
      "#393334",
      0.65,
    );
    wire(
      [
        [U + R + 0.85, V, Z],
        [U + R + 0.85, V, Z + H],
      ],
      "#9a785a",
      0.35,
    );
    return crown + 0.7;
  }
  // A shipyard-style frontage: visible loading door, deeply recessed
  // factory windows and an actual overhanging steel awning. No texture-only
  // trickery; the same projected shapes also supply the pick silhouette.
  function clerestory(U, V, Z, A, B, count = 3) {
    for (let j = 0; j < count; j++) {
      const x = U + 0.5 + (j * (A - 1)) / count,
        w = (A - 1) / count - 0.35;
      if (w < 0.7) continue;
      pla(x, V + B + 0.12, Z, w, 2.25, "#121f25");
      pla(x + 0.22, V + B + 0.17, Z + 0.23, w - 0.44, 1.7, "#487575", null);
      wire(
        [
          [x + 0.3, V + B + 0.2, Z + 1.95],
          [x + w - 0.2, V + B + 0.2, Z + 1.95],
        ],
        "#8a9a88",
        0.31,
      );
      const lit = (j + form) % 3 !== 1;
      if (lit)
        glassLights.push({
          at: project([x + w * 0.3, V + B + 0.21, Z + 1.04]),
          width: Math.max(0.6, w * 0.47),
          warm: (j + type) % 3 === 0,
        });
    }
  }
  function loadingBay(U, V, Z, A, H, kind = 0) {
    // Wide jambs and a recessed, partially open shutter. Its mouth meets
    // the same slab as the rest of the building, without a black void.
    pla(U, V, Z, A, H, "#151f24");
    pla(U + 0.6, V + 0.06, Z + 0.5, A - 1.2, H - 0.8, "#28363a", null);
    pla(U + 0.65, V + 0.11, Z + H * 0.49, A - 1.3, H * 0.37, "#59635e", null);
    for (let j = H * 0.51; j < H * 0.84; j += 0.9)
      wire(
        [
          [U + 0.65, V + 0.13, Z + j],
          [U + A - 0.65, V + 0.13, Z + j],
        ],
        "#273237",
        0.55,
      );
    wire(
      [
        [U + 0.55, V + 0.14, Z + 0.2],
        [U + 0.55, V + 0.14, Z + H - 0.42],
        [U + A - 0.55, V + 0.14, Z + H - 0.42],
        [U + A - 0.55, V + 0.14, Z + 0.2],
      ],
      "#8c8270",
      0.65,
    );
    const ht = Z + H + 0.3;
    poly(
      [
        [U - 0.4, V, ht],
        [U + A + 0.4, V, ht],
        [U + A + 0.4, V + 1.9, ht - 0.65],
        [U - 0.4, V + 1.9, ht - 0.65],
      ],
      "#485650",
      edge,
      0.55,
    );
    for (let j = 0; j < A - 0.5; j += 1.3)
      wire(
        [
          [U + j, V + 0.05, ht],
          [U + j, V + 1.9, ht - 0.65],
        ],
        "#8e8573",
        0.38,
      );
    wire(
      [
        [U - 0.5, V + 1.93, ht - 0.62],
        [U + A + 0.5, V + 1.93, ht - 0.62],
      ],
      "#243138",
      0.75,
    );
    // A faded alternating hazard stripe on the very real jamb.
    for (let j = 0; j < 3; j++)
      pla(U + 0.15, V + 0.18, Z + 0.5 + j * 0.85, 0.38, 0.5, "#aa8855", null);
    serviceLamp = project([U + A * 0.56, V + 1.8, ht - 0.73]);
    lampFoot = project([U + A * 0.56, V + 3.6, 0]);
  }
  function industryHall(U, V, Z, A, B, H, kind = 0) {
    // Distinct broad mass, asymmetric roofline, iron bracing and
    // corrugated panels. Corrugations cluster under the sill instead of
    // competing with the structure's largest forms.
    const T = prism(U, V, Z, A, B, H, [
      kind === 1 ? "#4e524b" : "#525a55",
      "#27363b",
      "#6b746a",
    ]);
    for (let x = 0.8; x < A; x += 3.8) {
      pla(U + x, V + B + 0.05, Z + 0.4, 0.55, H - 0.6, "#674f3e", null);
      wire(
        [
          [U + x + 0.22, V + B + 0.09, Z + 0.55],
          [U + x + 0.22, V + B + 0.09, T - 0.28],
        ],
        "#a38b69",
        0.3,
      );
      for (let j = x + 0.85; j < Math.min(A, x + 3.5); j += 0.95)
        wire(
          [
            [U + j, V + B + 0.04, Z + 0.8],
            [U + j, V + B + 0.04, Z + H * 0.41],
          ],
          "#384743",
          0.39,
        );
    }
    for (let y = 0.8; y < B; y += 2.15)
      wire(
        [
          [U + A + 0.06, V + y, Z + 1],
          [U + A + 0.06, V + y, T - 0.2],
        ],
        "#182c32",
        0.6,
      );
    clerestory(U, V, T - 3.4, A, B, Math.max(2, Math.floor(A / 3.4)));
    if (kind === 0) {
      // The sorter is a stepped steel warehouse, not a pitched boiler
      // shelter. A row of sawtooth glazed daylight monitors faces forward.
      const roofZ = prism(U - 0.3, V - 0.4, T, A + 0.6, B + 0.75, 0.75, [
        "#43524f",
        "#26373c",
        "#62675e",
      ]);
      roof(U, V, roofZ, A, B);
      const r = V + B * 0.28,
        rise = 4.1 + (form % 3) * 0.45;
      prism(U + 0.55, r, roofZ, A - 0.95, B * 0.36, rise, [
        "#3a5357",
        "#25353c",
        "#68736c",
      ]);
      clerestory(
        U + 0.55,
        r,
        roofZ + 0.52,
        A - 0.95,
        B * 0.36,
        Math.max(2, Math.floor(A / 2.8)),
      );
      poly(
        [
          [U + 0.3, r - 0.3, roofZ + rise + 0.65],
          [U + A - 0.15, r - 0.3, roofZ + rise + 0.65],
          [U + A - 0.15, r + B * 0.36 + 0.25, roofZ + rise - 0.2],
          [U + 0.3, r + B * 0.36 + 0.25, roofZ + rise - 0.2],
        ],
        "#45514d",
        edge,
        0.5,
      );
      for (let j = 1; j < A - 1; j += 1.85)
        wire(
          [
            [U + j, r - 0.15, roofZ + rise + 0.62],
            [U + j, r + B * 0.36 + 0.2, roofZ + rise - 0.15],
          ],
          "#7e887a",
          0.38,
        );
      return { top: T, ridge: roofZ + rise + 0.7 };
    }
    const ridge = T + 3.1 + (form % 3) * 0.8,
      mid = V + B * 0.41;
    poly(
      [
        [U - 0.25, V - 0.34, T],
        [U + A + 0.25, V - 0.34, T],
        [U + A + 0.25, mid, ridge],
        [U - 0.25, mid, ridge],
      ],
      "#334347",
    );
    poly(
      [
        [U - 0.25, mid, ridge],
        [U + A + 0.25, mid, ridge],
        [U + A + 0.25, V + B + 0.36, T],
        [U - 0.25, V + B + 0.36, T],
      ],
      kind === 1 ? "#766048" : "#666b5c",
    );
    for (let i = 0.4; i < A; i += 1.15)
      wire(
        [
          [U + i, mid, ridge + 0.03],
          [U + i, V + B + 0.36, T + 0.04],
        ],
        i % 3 < 1.2 ? "#384141" : "#9a9276",
        0.41,
      );
    const patch = U + (form % 3) * A * 0.17;
    poly(
      [
        [patch, mid, ridge + 0.08],
        [patch + A * 0.25, mid, ridge + 0.08],
        [patch + A * 0.25, V + B + 0.38, T + 0.08],
        [patch, V + B + 0.38, T + 0.08],
      ],
      "#435759",
      edge,
      0.35,
    );
    wire(
      [
        [U - 0.3, mid, ridge + 0.09],
        [U + A + 0.3, mid, ridge + 0.09],
      ],
      "#a09a83",
      0.54,
    );
    wire(
      [
        [U - 0.27, V + B + 0.49, T],
        [U + A + 0.27, V + B + 0.49, T],
      ],
      "#182b31",
      0.78,
    );
    return { top: T, ridge };
  }
  const w = Math.min(
      14.1,
      12.1 + rng(4) * 0.75 + Math.min(2, Math.floor(profile.width / 18)) * 0.45,
    ),
    d = Math.min(
      14.1,
      11.7 + rng(4) * 0.8 + Math.min(2, Math.floor(profile.mass / 500)) * 0.5,
    ),
    u = -w / 2,
    v = -d / 2;
  const floors = [2, 1, 1, 1, 1, 2, 3, 5, 1, 1, 2, 2, 2, 4][type] ?? 1;
  let height =
      floors * 7 +
      1 +
      (form % 3) +
      Math.min(2, Math.floor(profile.height / 14)),
    crown;
  // A concrete/metal foundation with a raised loading threshold.
  // Broken, wet loading apron; darker than the machinery and no raised
  // high-contrast display plinth. Main structure height stays the same.
  prism(u - 0.68, v - 0.68, 0, w + 1.36, d + 1.36, 1.6, [
    "#33413f",
    "#202f33",
    "#48534d",
  ]);
  // Embed anchor plates, little corroded toe strips, and grime at the edge.
  for (const f of [0.22, 0.76]) {
    poly(
      [
        [u + w * f - 0.55, v + d + 0.1, 1.65],
        [u + w * f + 0.55, v + d + 0.1, 1.65],
        [u + w * f + 0.55, v + d + 0.55, 1.65],
        [u + w * f - 0.55, v + d + 0.55, 1.65],
      ],
      "#594f44",
      null,
    );
  }
  wire(
    [
      [u + 0.5, v + d + 0.64, 1.53],
      [u + w - 0.5, v + d + 0.64, 1.53],
    ],
    "#758078",
    0.26,
  );
  if (type === 0) {
    // Sorter: an irregular two-storey salvage works, large collecting
    // hall and tiered sorting loft. The iconic starter silhouette.
    const A = w * 0.91,
      B = d * 0.8,
      U = u + 0.3,
      V = v + 0.4,
      Z = 1.6,
      H = 15 + (form % 3) * 2;
    const tower = prism(
      U + A * 0.56,
      V + 0.15,
      Z,
      A * 0.42,
      B * 0.64,
      H + 8 + (form % 2) * 4,
      ["#4a5551", "#27383e", "#7b8172"],
    );
    clerestory(U + A * 0.56, V + 0.15, tower - 3.2, A * 0.42, B * 0.64, 2);
    roof(U + A * 0.56, V + 0.15, tower, A * 0.42, B * 0.64);
    mast(U + A * 0.82, V + B * 0.35, tower, 6 + (form % 4));
    const hall = industryHall(U, V + B * 0.25, Z, A, B * 0.75, H, 0);
    loadingBay(U + A * 0.15, V + B, Z, A * 0.61, H * 0.6);
    // Metal screening hopper and distinctive ribbed bent chute.
    const sx = U + A * 0.83,
      sy = V + B * 0.83;
    const hopper = prism(sx - 1.8, sy - 1.45, Z, 3.2, 2.8, 5.4, [
      "#4e665e",
      "#2b3538",
      "#68796d",
    ]);
    prism(sx - 2.2, sy - 1.75, hopper, 4, 3.5, 1.2, [
      "#3d4c49",
      "#2b3a3f",
      "#293536",
    ]);
    pipe(
      [
        [sx, sy, hopper + 1],
        [sx, sy, tower - 5],
        [sx - 2.7, sy, tower - 5],
        [sx - 2.7, V + B * 0.37, tower - 5],
      ],
      1.4,
    );
    // A small facade access ladder, not arbitrary fence lines.
    for (let j = Z + 0.7; j < hall.top - 1; j += 1.6)
      wire(
        [
          [U + A + 0.12, V + B * 0.24, j],
          [U + A + 0.12, V + B * 0.45, j],
        ],
        "#8b7861",
        0.49,
      );
    wire(
      [
        [U + A + 0.12, V + B * 0.24, Z],
        [U + A + 0.12, V + B * 0.24, hall.top],
      ],
      "#4b5148",
      0.68,
    );
    wire(
      [
        [U + A + 0.12, V + B * 0.45, Z],
        [U + A + 0.12, V + B * 0.45, hall.top],
      ],
      "#88785f",
      0.49,
    );
  } else if (type === 1 || type === 4 || type === 11) {
    // Boiler and smelter: weighty corrosion-stained brick/steel body,
    // huge distinct flue, asymmetrical pressure vessel and process deck.
    const Z = 1.6,
      U = u + 0.25,
      V = v + 0.25,
      A = w * 0.85,
      B = d * 0.83;
    const H = 18 + (form % 4) * 2 + (type === 11 ? 5 : 0);
    const rear = prism(U + 0.4, V, Z, A * 0.73, B * 0.52, H, [
      "#564f43",
      "#343b3a",
      "#7a7465",
    ]);
    roof(U + 0.4, V, rear, A * 0.73, B * 0.52);
    const ex = U + A * 0.17,
      ey = V + B * 0.23;
    stack(
      ex,
      ey,
      rear,
      18 + (form % 3) * 3 + (type === 11 ? 2 : 0),
      2.0 + (form % 3) * 0.15,
    );
    if (form % 2 === 0) stack(ex + 4.5, ey + 1.6, rear, 12 + (form % 4), 1.45);
    const tx = U + A * 0.82,
      ty = V + B * 0.26;
    tank(tx, ty, Z, 18 + (form % 3) * 3, 2.65);
    pipe(
      [
        [tx, ty + 2, Z + 15],
        [tx, ty + 2, Z + 19],
        [U + A * 0.47, ty + 2, Z + 19],
        [U + A * 0.47, V + B * 0.53, Z + 19],
      ],
      1.75,
    );
    const hall = industryHall(
      U,
      V + B * 0.48,
      Z,
      A,
      B * 0.53,
      10 + (form % 3),
      1,
    );
    loadingBay(U + A * 0.1, V + B * 1.01, Z, A * 0.48, 6.6);
    const plate = Z + 5.6;
    catwalk(U + A * 0.67, V + B * 0.62, plate, A * 0.3, B * 0.2);
    stair(U + A * 0.45, V + B * 0.82, Z, A * 0.46, plate - Z);
    // Heavy vertical manifold on front-right side, shadows and aged metal.
    pipe(
      [
        [tx, ty + 2, Z + 3],
        [tx, V + B * 0.79, Z + 3],
        [U + A * 0.83, V + B * 0.79, Z + 3],
        [U + A * 0.83, V + B * 0.79, hall.top - 1],
      ],
      1.5,
    );
    for (let j = 0; j < 3; j++)
      wire(
        [
          [U + A * 0.8, V + B * 0.79, Z + 4 + j * 1.7],
          [U + A * 0.87, V + B * 0.79, Z + 4 + j * 1.7],
        ],
        "#b18c62",
        0.55,
      );
  } else if (type >= 14 && type <= 17) {
    crown = prism(u, v, 1.6, w, d, type === 17 ? 4.7 : 2.4);
    roof(u, v, crown, w, d);
    rail(u, v, crown, w, d);
    serviceLamp = project([u + w * 0.5, v + d + 0.15, 2.4]);
    lampFoot = project([u + w * 0.5, v + d + 1.8, 0]);
    if (type === 14) {
      // A narrow tower with a maintenance ladder and nacelle. The rotor is
      // animated separately against its fixed hub, using the actual output.
      const H = 19 + rng(8),
        U = u + w * 0.52,
        V = v + d * 0.45;
      prism(U - 1.65, V - 1.5, crown, 3.3, 3, 2, [shade, seam, top]);
      poly(
        [
          [U - 1.45, V, crown + 2],
          [U + 1.45, V, crown + 2],
          [U + 0.65, V, crown + H],
          [U - 0.65, V, crown + H],
        ],
        face,
        edge,
        0.42,
      );
      wire(
        [
          [U - 0.7, V, crown + 3],
          [U - 0.35, V, crown + H],
        ],
        "#969183",
        0.52,
      );
      for (let j = 4; j < H - 2; j += 3)
        wire(
          [
            [U + 0.6, V, crown + j],
            [U + 1.25, V, crown + j],
          ],
          "#82745d",
          0.4,
        );
      prism(U - 1, V - 1.2, crown + H - 1, 4.1, 2.5, 2.5, [face, shade, top]);
      turbineHub = project([U + 3.5, V + 0.28, crown + H + 0.2]);
      // A static rotor makes the real silhouette unique even before animation.
      for (let k = 0; k < 3; k++) {
        const a = (k * 2 * Math.PI) / 3 + rng(12) * 0.06;
        const x = turbineHub[0],
          y = turbineHub[1],
          r = 5.8 + H * 0.19;
        q.fillStyle = "#9b9b8a";
        q.fillRect(
          x + Math.cos(a) * r - 0.3,
          y + Math.sin(a) * r - 0.3,
          0.7,
          0.7,
        );
      }
    } else if (type === 15) {
      const A = (w - 1) * 0.47,
        B = d - 1.6;
      for (let j = 0; j < 2; j++) {
        const U = u + 0.5 + j * (A + 0.5),
          V = v + 0.5;
        prism(U, V, crown, A, B, 0.8, [shade, seam, face]);
        solar(U, V, crown + 4.2, A, B);
        wire(
          [
            [U, V, crown],
            [U, V, crown + 3.6],
          ],
          rust,
          0.8,
        );
        wire(
          [
            [U + A, V, crown],
            [U + A, V, crown + 3.6],
          ],
          rust,
          0.8,
        );
      }
      prism(u + w * 0.55, v + d - 2.5, crown, 2.5, 2.1, 1.8, [
        face,
        shade,
        top,
      ]);
    } else if (type === 16) {
      // Hydraulic ram and floating chamber on the edge of the module.
      const U = u + w * 0.52,
        V = v + d * 0.4;
      prism(U - 3, V - 2, crown, 6, 6, 2.7, [shade, seam, top]);
      stack(U - 1.7, V - 1, crown + 2.7, 6 + rng(3), 1.15);
      pipe(
        [
          [U, V - 1, crown + 1],
          [U, V - 1, crown + 7],
          [U + 3, V - 1, crown + 7],
          [U + 3, V + 2, crown + 7],
        ],
        1.4,
      );
      for (let j of [-2.8, 2.8])
        wire(
          [
            [U + j, V + 2, crown + 2],
            [U + j, V + d * 0.6, crown - 2],
          ],
          "#8b7156",
          1.05,
        );
      prism(U - 2.6, V + d * 0.6, crown - 2.5, 5.1, 2, 2.2, [
        "#605e50",
        "#303e42",
        "#6f7e72",
      ]);
      wire(
        [
          [U - 2.6, V + d * 0.6, crown - 0.5],
          [U + 2.5, V + d * 0.6, crown - 0.5],
        ],
        "#df9c4c",
        0.7,
      );
    } else {
      // Industrial intake hub: twin tanks, valves and feed manifold.
      const U = u + w * 0.35,
        V = v + d * 0.45;
      stack(U, V, crown, 5 + rng(3), 2.1);
      stack(U + 4.6, V + 2.2, crown, 4 + rng(4), 1.8);
      smokestacks.length = 0;
      pipe(
        [
          [U, V, crown + 2],
          [U, V + 4.3, crown + 2],
          [U + 4.8, V + 4.3, crown + 2],
          [U + 4.8, V + 2.2, crown + 2],
        ],
        1.3,
      );
      prism(u + w - 3, v + d - 3, crown, 2.7, 2.5, 2.3, [face, shade, top]);
      pipe(
        [
          [U + 2, V + 4.3, crown + 2],
          [U + 2, V + d * 0.65, crown + 2],
          [U + 2, V + d * 0.65, crown],
        ],
        1.3,
      );
    }
  } else if (type === 2 || type === 3) {
    crown = prism(u + 0.3, v + 0.2, 1.6, w * 0.62, d * 0.68, 4.0, [
      "#45544e",
      "#27373c",
      "#6c7365",
    ]);
    roof(u + 0.3, v + 0.2, crown, w * 0.62, d * 0.68);
    // Low crane loading office with flat metal roof and real machine-yard
    // canopy. Distinct from the boiler's pitched siding/roof.
    const su = u + w * 0.23,
      sv = v + d * 0.58,
      sw = w * 0.73,
      sd = d * 0.37;
    const shedDoor = prism(su, sv, 1.6, sw, sd, 6.1 + (form % 2), [
      "#525149",
      "#303d3b",
      "#6e7365",
    ]);
    prism(su - 0.3, sv - 0.35, shedDoor, sw + 0.6, sd + 0.75, 0.72, [
      "#474943",
      "#29373b",
      "#59645d",
    ]);
    roof(su, sv, shedDoor + 0.72, sw, sd);
    for (let j = 0; j < 4; j++)
      wire(
        [
          [su + sw * 0.12 + j * sw * 0.24, sv + sd + 0.08, 2],
          [su + sw * 0.12 + j * sw * 0.24, sv + sd + 0.08, shedDoor - 0.3],
        ],
        "#87745a",
        0.55,
      );
    clerestory(su, sv, shedDoor - 2.6, sw, sd, 3);
    loadingBay(u + w * 0.32, v + d * 0.95, 1.6, w * 0.46, 5);
    const h = type === 2 ? 29 + rng(7) : 17 + rng(4),
      z = crown + 2;
    // Lattice tower and horizontal boom, not a rectangle.
    const U = u + 3,
      V = v + 3;
    for (let j of [-1, 1])
      wire(
        [
          [U + j, V, z],
          [U + j, V, z + h],
        ],
        rust,
        1.05,
      );
    for (let j = 1; j < h - 2; j += 3) {
      wire(
        [
          [U - 1, V, z + j],
          [U + 1, V, z + j + 2],
        ],
        "#bd8b5e",
        0.6,
      );
      wire(
        [
          [U + 1, V, z + j],
          [U - 1, V, z + j + 2],
        ],
        "#75503b",
        0.6,
      );
    }
    const reach = 12 + rng(5);
    wire(
      [
        [U - 4, V, z + h],
        [U + reach, V, z + h],
      ],
      rust,
      1.1,
    );
    wire(
      [
        [U - 4, V, z + h - 2],
        [U + reach, V, z + h - 2],
      ],
      edge,
      0.7,
    );
    for (let i = -3; i < reach - 1; i += 3)
      wire(
        [
          [U + i, V, z + h - 2],
          [U + i + 2, V, z + h],
        ],
        "#af895d",
        0.55,
      );
    wire(
      [
        [U - 2, V, z + h],
        [U, V, z + h + 3],
        [U + reach, V, z + h],
      ],
      "#96948b",
      0.45,
    );
    prism(U - 4.2, V - 1.4, z + h - 3.2, 5.1, 3.4, 4.8, [
      "#7c6346",
      "#433e34",
      "#9a8560",
    ]);
    pla(U - 3.9, V + 2.12, z + h - 1.4, 4.4, 2.2, "#203c41");
    wire(
      [
        [U - 3.7, V + 2.18, z + h + 0.55],
        [U + 0.3, V + 2.18, z + h + 0.55],
      ],
      "#9ca99a",
      0.55,
    );
    // Weatherproof crane floodlight under the operator cab.
    const fx = U - 1.1,
      fy = V + 2.22,
      fz = z + h - 2.9;
    pla(fx - 0.62, fy, fz, 1.45, 0.8, "#5e6b63", null);
    wire(
      [
        [fx - 0.72, fy + 0.06, fz + 0.82],
        [fx + 0.92, fy + 0.06, fz + 0.82],
      ],
      "#273a3c",
      0.5,
    );
    searchLight = project([fx, fy + 0.08, fz + 0.36]);
    glassLights.push({
      at: project([U - 3, V + 2.19, z + h - 0.42]),
      width: 2.2,
      warm: false,
    });
    for (let j = 0; j < 3; j++)
      wire(
        [
          [U - 3.85 + j * 1.4, V + 2.2, z + h - 1.4],
          [U - 3.85 + j * 1.4, V + 2.2, z + h + 0.78],
        ],
        "#594d39",
        0.4,
      );
    wire(
      [
        [U + reach, V, z + h - 2],
        [U + reach, V, z + 2],
      ],
      "#8d8d83",
      0.45,
    );
    wire(
      [
        [U + reach, V, z + 2],
        [U + reach - 0.8, V, z + 1],
        [U + reach - 1.3, V, z + 2],
      ],
      "#cbb295",
      0.8,
    );
    rail(u, v, crown, w, d);
  } else if (type === 8 || type === 9) {
    crown = prism(u, v, 1.6, w, d, 4.3);
    roof(u, v, crown, w, d);
    // Framed open processing tank; visible liquid vs mechanical crushing rollers.
    const a = w - 2,
      b = d - 2,
      U = u + 1,
      V = v + 1;
    prism(U, V, crown, a, b, 1, [
      shade,
      seam,
      type === 9 ? "#606c42" : "#393f3e",
    ]);
    for (let j of [0, b - 1]) prism(U, V + j, crown + 1, a, 1, 1.2);
    for (let j of [0, a - 1]) prism(U + j, V, crown + 1, 1, b, 1.2);
    if (type === 8)
      for (let i = 2; i < a - 1; i += 2)
        prism(U + i, V + 1, crown + 1, 1.2, b - 2, 1, [shade, edge, "#8c8978"]);
    else {
      wire(
        [
          [U + 2, V + 2, crown + 1.2],
          [U + 5, V + 4, crown + 1.2],
          [U + 8, V + 3, crown + 1.2],
        ],
        "#98ad7a",
        0.55,
      );
      pipe([
        [U - 1, V + 1, crown],
        [U - 1, V + 1, crown + 6],
        [U + 3, V + 1, crown + 6],
        [U + 3, V + 1, crown + 2],
      ]);
    }
    vents(u + 1, v + d + 0.1, 2, w - 2, 2.7);
    // Real hooded maintenance lamp outside the processor's tank.
    const lx = u + w * 0.67,
      ly = v + d + 0.14;
    pla(lx - 0.65, ly, 5.3, 1.3, 0.7, "#617168");
    wire(
      [
        [lx - 0.74, ly + 0.07, 6.04],
        [lx + 0.78, ly + 0.07, 6.04],
      ],
      "#263436",
      0.55,
    );
    serviceLamp = project([lx, ly + 0.08, 5.62]);
    lampFoot = project([lx, ly + 1.65, 0]);
  } else {
    const H = 8 + rng(6),
      z = 1.6;
    // Vary actual assembly by role, width, roof height and orientation.
    if ([1, 4, 11].includes(type)) {
      const A = w * 0.48,
        B = d * 0.55;
      const H2 = shed(u + 1, v + d * 0.42, z, A, B, H, 0);
      const R = 2.9 + rng(3) * 0.35,
        H3 = 15 + rng(7) + (type === 11 ? 5 : 0);
      const U = u + w * 0.7,
        V = v + d * 0.3;
      tank(U, V, z, H3, R);
      tank(u + w * 0.76, v + d * 0.75, z, H3 * 0.7, 2.2 + rng(2) * 0.25);
      stack(
        u + 1.6,
        v + 0.8,
        z,
        26 + rng(10) + (type === 11 ? 3 : 0),
        1.45 + rng(2) * 0.35,
      );
      pipe(
        [
          [U + R * 0.7, V, z + H3 * 0.7],
          [U + R * 0.7, V - 2, z + H3 * 0.7],
          [u + w * 0.3, V - 2, H2 - 1],
          [u + w * 0.3, V + d * 0.5, H2 - 1],
        ],
        1.25,
      );
      pipe(
        [
          [U, V + d * 0.25, z + 3],
          [U, V + d * 0.8, z + 3],
          [u + w * 0.35, V + d * 0.8, z + 3],
        ],
        1.1,
      );
      prism(u + w * 0.54, v + d * 0.62, z, 2.8, 2.5, 2.6, [face, seam, top]);
      const walkZ = z + H * 0.45;
      catwalk(u + 1.4, v + d * 0.62, walkZ, w * 0.66, 1.6);
      stair(u + 0.9, v + d * 0.78, z, w * 0.48, walkZ - z);
      // End of feed pipe and flanged shutoff valve near maintenance access.
      pipe(
        [
          [U - 2.2, V + d * 0.4, z + 3],
          [U - 2.2, V + d * 0.54, z + 3],
          [U - 2.2, V + d * 0.54, z + 5.1],
        ],
        0.8,
      );
      wire(
        [
          [U - 2.8, V + d * 0.54, z + 5.2],
          [U - 1.6, V + d * 0.54, z + 5.2],
        ],
        "#9b7050",
        0.65,
      );
    } else if (type === 7 || type === 13 || type === 5 || type === 0) {
      const tall = type === 7 || type === 13;
      const A = 4.5 + rng(3),
        B = 4.4 + rng(3),
        U = u + w * 0.4,
        V = v + d * 0.22;
      const level = frame(U, V, z, A, B, tall ? 27 + rng(11) : 15 + rng(9));
      const block = prism(
        U - 0.3,
        V - 0.45,
        z,
        A + 0.6,
        B + 0.6,
        tall ? 9 : 6,
        [face, shade, top],
      );
      vents(U + 0.45, V + B + 0.18, z + 1.1, A - 0.9, 3.1);
      for (let j = 1; j < A - 1; j += 1.6)
        wire(
          [
            [U + j, V + B + 0.19, z + 4],
            [U + j, V + B + 0.19, block - 0.3],
          ],
          "#283536",
          0.58,
        );
      // An offset equipment room leaves negative space beneath the tower.
      const cabin = prism(
        U - 0.6,
        V - 0.5,
        level,
        A + 1.2,
        B + 1,
        5.3 + rng(4),
        [face, seam, top],
      );
      for (let j = 0.5; j < A; j += 1.85) {
        panel(U + j, V + B + 0.55, level + 0.85, 1.1, 1.3, "#293c42");
      }
      mast(U + A * 0.75, V + B * 0.35, cabin, tall ? 7 + rng(7) : 5 + rng(5));
      if (form % 2 === 0 || type === 13) dish(U + A * 0.3, V + B * 0.6, cabin);
      const H2 = shed(u, v + d * 0.46, z, w * 0.53, d * 0.48, H, 1);
      if (form % 3 === 0) tank(u + w * 0.83, v + d * 0.78, z, 4 + rng(4), 1.6);
      pipe(
        [
          [U + A, V + B, z],
          [U + A, V + B, z + 4],
          [u + w * 0.43, V + B, z + 4],
          [u + w * 0.43, V + B, H2 - 1],
        ],
        0.85,
      );
      wire(
        [
          [U, V + B, level],
          [U, V + B, z],
          [u + w * 0.2, v + d * 0.88, z],
        ],
        "#5e6560",
        0.43,
      );
      const ledge = z + 3.4;
      catwalk(U - 0.5, V + B + 0.05, ledge, A + 0.85, 1.35);
      stair(U - A * 0.35, V + B + 0.05, z, A * 0.75, ledge - z);
      if (tall) rail(U, V, level, A, B);
    } else if (type === 10) {
      const A = w * 0.78,
        B = d * 0.8;
      const H2 = shed(u + 0.5, v + 0.5, z, A, B, H + 1, 1);
      // Conveyor, broken glazed roof panels and small separator hopper.
      const U = u + w * 0.85,
        V = v + d * 0.26;
      const h = frame(U - 2, V - 1.3, z, 3.6, 3.5, 3 + rng(4));
      prism(U - 2, V - 1, h, 3.8, 3.8, 2.7, ["#465451", "#24393b", "#65817c"]);
      pipe(
        [
          [U, V + 1, h + 1],
          [U, V + 1, z + 2],
          [U - 4, V + 1, z + 2],
        ],
        0.9,
      );
      poly(
        [
          [u + 1, v + B * 0.45, H2 - 0.1],
          [u + 4, v + B * 0.45, H2 - 0.1],
          [u + 4, v + B * 0.8, H2 - 1.1],
          [u + 1, v + B * 0.8, H2 - 1.1],
        ],
        "#456665",
        "#323d3d",
        0.45,
      );
    } else if (type === 12) {
      const A = w * 0.81,
        B = d * 0.56;
      const H2 = shed(u + 0.4, v + d * 0.35, z, A, B, 5 + rng(4), 1);
      // A pair of cooling vats and open compression equipment.
      for (let j = 0; j < 2; j++) {
        const U = u + w * 0.28 + j * w * 0.48,
          V = v + 1.5;
        const h = prism(U - 1.7, V - 1, z, 3.4, 2.6, 2.8 + rng(2), [
          shade,
          seam,
          "#536961",
        ]);
        vents(U - 1.4, V + 1.7, z + 0.4, 2.6, 1.6);
        pipe(
          [
            [U, V + 1.8, h],
            [U, V + 1.8, h + 1.3],
            [U, V + d * 0.35, h + 1.3],
            [U, V + d * 0.35, H2 - 1],
          ],
          0.82,
        );
      }
      const U = u + w * 0.84,
        V = v + d * 0.76;
      tank(U, V, z, 4 + rng(3), 1.5);
    } else {
      // Cramped habitation: two offset lean-tos, raised sleeping unit, vents.
      const A = w * 0.55,
        B = d * 0.78;
      const H2 = shed(u, v + 0.5, z, A, B, H + 2, 1);
      const U = u + A * 0.82,
        V = v + d * 0.35;
      const Z = frame(U, V, z, 3.5 + rng(2), 3.1, 3 + rng(4));
      shed(U - 0.25, V - 0.3, Z, 4.5, 4.1, 4.1, 1);
      prism(u + w * 0.68, v + d * 0.74, z, 3.1, 2.3, 2.5, [shade, seam, top]);
      pipe(
        [
          [u + w * 0.83, v + d * 0.74, z + 1],
          [u + w * 0.83, v + d * 0.74, H2 - 1],
          [u + A * 0.6, v + d * 0.74, H2 - 1],
        ],
        0.8,
      );
    }
  }
  // Role-specific lower-facade assemblies enrich the generated architecture
  // with artistically designed corroded service hardware. They follow the
  // same seeded footprint and cannot change alpha, the building's shape
  // signature, contact geometry, collision or functional lamp anchors.
  if (typeof industryProp === "function" && industrialKitEnabled) {
    const parts = [
      [0, 7],
      [2, 5],
      [1, 10],
      [6, 10],
      [2, 12],
      [15, 6],
      [13, 7],
      [3, 13],
      [6, 15],
      [12, 2],
      [1, 6],
      [2, 5],
      [7, 3],
      [13, 3],
      [3, 7],
      [7, 1],
      [12, 6],
      [12, 1],
    ];
    const choices = parts[type] ?? [1, 7];
    const part = choices[(seed >>> 4) % choices.length];
    let where = seed & 1 ? 0.28 : 0.73;
    let [px, py] = project([u + w * where, v + d * 0.91, 1.6]);
    if (serviceLamp && Math.hypot(px - serviceLamp[0], py - serviceLamp[1]) < 4)
      [px, py] = project([u + w * (1 - where), v + d * 0.91, 1.6]);
    const size = (type === 0 ? 12.2 : 10.6) + (((seed >>> 8) % 3) - 1) * 0.7;
    q.save();
    q.globalCompositeOperation = "source-atop";
    q.globalAlpha = 0.94;
    q.imageSmoothingEnabled = false;
    industryProp(q, part, px, py, size);
    q.restore();
  }
  // Raster tint over the fine geometry preserves sharp pixel-sized details.
  const raw = q.getImageData(0, 0, canvas.width, canvas.height);
  const data = raw.data;
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] > 220) {
      const pixel = i / 4,
        X = pixel % canvas.width,
        Y = Math.floor(pixel / canvas.width);
      // Contiguous dry/wet material patches, not independent colored dots.
      const u = Math.floor(X / 4),
        v = Math.floor(Y / 7);
      const patch =
        Math.sin((u + (seed % 19)) * 0.58 + Math.sin(v * 0.74)) *
        Math.sin(v * 0.39 + (seed % 13));
      const value = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (
        value > 38 &&
        value < 126 &&
        patch > 0.57 &&
        data[i] > data[i + 2] + 9
      ) {
        data[i] = Math.min(255, data[i] + 7);
        data[i + 1] = Math.max(0, data[i + 1] - 2);
        data[i + 2] = Math.max(0, data[i + 2] - 5);
      } else if (
        value > 43 &&
        value < 142 &&
        patch < -0.68 &&
        Math.abs(data[i] - data[i + 2]) < 16
      ) {
        data[i] = Math.max(0, data[i] - 4);
        data[i + 1] = Math.min(255, data[i + 1] + 3);
        data[i + 2] = Math.min(255, data[i + 2] + 7);
      }
    }
  q.putImageData(raw, 0, 0);
  // Coarse alpha supports the established hit-testing and wear renderer;
  // actual art is drawn at triple density.
  const hit = document.createElement("canvas");
  hit.width = 64;
  hit.height = 80;
  const hc = hit.getContext("2d", { willReadFrequently: true });
  hc.drawImage(canvas, 0, 0, 64, 80);
  const pix = hc.getImageData(0, 0, 64, 80).data;
  let shape = 2166136261,
    ink = 2166136261,
    topY = 67;
  for (let i = 0; i < pix.length; i++) {
    ink = Math.imul(ink ^ pix[i], 16777619);
    if (i % 4 === 3) {
      shape = Math.imul(shape ^ (pix[i] > 64 ? 255 : 0), 16777619);
      if (pix[i] > 64) topY = Math.min(topY, Math.floor(i / 256));
    }
  }
  return {
    mesh3d,
    canvas,
    form,
    shape: "s" + (shape >>> 0),
    ink: "i" + (ink >>> 0),
    pix,
    top: topY,
    x: 32,
    smokestacks,
    turbineHub,
    serviceLamp,
    lampFoot,
    searchLight,
    glassLights: glassLights.filter(({ at: [x, y] }) => {
      const u = Math.floor(x * artScale),
        v = Math.floor(y * artScale);
      if (u < 0 || u >= canvas.width || v < 0 || v >= canvas.height)
        return false;
      const i = (v * canvas.width + u) * 4;
      // Window must still be glass after all occluding geometry paints.
      return (
        data[i + 3] > 180 &&
        data[i + 1] > data[i] + 5 &&
        data[i + 2] > data[i] + 5
      );
    }),
  };
}
