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
  const colors = [
    ["#2a3235", "#484d48", "#73736a", "#1c282c", "#925938"],
    ["#26353a", "#465558", "#6f7b76", "#1e2a30", "#865638"],
    ["#342c2c", "#5a4b43", "#7d6f60", "#282126", "#975333"],
    ["#29323f", "#484e53", "#787a74", "#202933", "#8c6143"],
    ["#2b342b", "#4f5447", "#747969", "#202b24", "#80653a"],
    ["#352b28", "#55463b", "#7e6c54", "#292424", "#8e4e31"],
  ][rng(4) === 0 ? (theme + 1 + rng(5)) % 6 : theme];
  const [shade, face, top, seam, rust] = colors;
  const smokestacks = [];
  let turbineHub = null;
  let serviceLamp = null;
  const edge = "#151d23",
    warm = "#dca367",
    teal = "#528c95",
    neon = "#c17aab";
  const px = (x, y) => [
    Math.round(x * artScale) / artScale,
    Math.round(y * artScale) / artScale,
  ];
  function poly(points, fill, border = edge, width = 0.42) {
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
    const sideColors = ["#766655", "#685747", "#554a42", "#4b423c"];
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
    for (const { v0, v1, i } of facets)
      poly(
        [
          [...v0, z],
          [...v1, z],
          [...v1, z + h],
          [...v0, z + h],
        ],
        sideColors[i % 4],
        edge,
        0.28,
      );
    for (let j = 3; j < h - 1; j += 4)
      wire(
        vertices.map((p) => [...p, z + j]),
        "#282e30",
        0.37,
      );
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
  const w = 10 + rng(4) + Math.min(2, Math.floor(profile.width / 18)),
    d = 9 + rng(4) + Math.min(2, Math.floor(profile.mass / 500)),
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
  prism(u - 1, v - 1, 0, w + 2, d + 2, 1.6, [shade, seam, top]);
  if (type >= 14 && type <= 17) {
    crown = prism(u, v, 1.6, w, d, type === 17 ? 4.7 : 2.4);
    roof(u, v, crown, w, d);
    rail(u, v, crown, w, d);
    serviceLamp = project([u + w * 0.5, v + d + 0.15, 2.4]);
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
    crown = prism(u, v, 1.6, w, d, 4.5);
    roof(u, v, crown, w, d);
    const h = type === 2 ? 18 + rng(7) : 11 + rng(4),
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
    prism(U - 4, V - 1, z + h - 2, 4, 2, 3, [face, shade, top]);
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
      type === 9 ? "#8e9c4e" : "#393f3e",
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
        "#c0c88a",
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
  } else {
    crown = prism(u, v, 1.6, w, d, height);
    // Stepped, vertically differentiated concrete facades.
    windows(u, v, 2, w, d, floors);
    for (let j of [1, w - 2]) {
      panel(u + j, v + d + 0.08, 2, 0.65, height - 1, shade);
      wire(
        [
          [u + j, v + d + 0.12, 2],
          [u + j, v + d + 0.12, crown],
        ],
        "#a29b8b",
        0.32,
      );
    }
    for (let z = 8; z < crown; z += 7) {
      prism(u - 0.35, v + d - 0.2, z, w + 0.7, 0.7, 0.65, [shade, seam, top]);
      prism(u + w - 0.2, v - 0.35, z, 0.7, d + 0.7, 0.65, [shade, seam, top]);
    }
    // Localized corrosion follows a joint rather than covering the entire wall.
    for (let j = 0; j < 5; j++) {
      let uu = u + 1 + rng(Math.max(1, w - 3)),
        zz = 3 + rng(Math.max(1, height - 3));
      wire(
        [
          [uu, v + d + 0.12, zz],
          [uu + 0.15, v + d + 0.12, Math.max(2, zz - 1 - rng(3))],
        ],
        "#855d4c99",
        0.4,
      );
    }
    // Entrance, lintel and utility cabinet beside loading path.
    panel(u + w * 0.43, v + d + 0.16, 1.9, 3, 4.8, "#303d40");
    wire(
      [
        [u + w * 0.43, v + d + 0.25, 6.5],
        [u + w * 0.43 + 3, v + d + 0.25, 6.5],
      ],
      warm,
      0.65,
    );
    serviceLamp = project([u + w * 0.43 + 1.5, v + d + 0.25, 6.5]);
    prism(u + 0.3, v + d - 0.2, 1.7, 2, 1.5, 3, [shade, seam, top]);
    roof(u, v, crown, w, d);
    rail(u, v, crown, w, d);
    if ([1, 4, 11].includes(type)) {
      stack(u + 2, v + 2, crown, 11 + rng(7), 1.7);
      stack(u + w - 2, v + 3, crown, 7 + rng(5), 1.15);
      pipe([
        [u + w + 0.5, v + 2, 3],
        [u + w + 0.5, v + 2, crown - 1],
        [u + w + 0.5, v + 5, crown - 1],
        [u + w - 2, v + 5, crown - 1],
        [u + w - 2, v + 5, crown],
      ]);
      vents(u + 1, v + d + 0.2, 4, 3.5, 3.5);
    } else if (type === 10) {
      const U = u + 1,
        V = v + 1,
        A = w - 2,
        B = d - 2;
      prism(U, V, crown, A, B, 1.2, ["#427077", "#314b50", "#71918e"]);
      poly(
        [
          [U, V, crown + 1.4],
          [U + A, V, crown + 1.4],
          [U + A, V + B * 0.5, crown + 4],
          [U, V + B * 0.5, crown + 4],
        ],
        "#526f72",
      );
      poly(
        [
          [U, V + B * 0.5, crown + 4],
          [U + A, V + B * 0.5, crown + 4],
          [U + A, V + B, crown + 1.4],
          [U, V + B, crown + 1.4],
        ],
        "#618d92",
      );
      for (let i = 0; i <= A; i += 2)
        wire(
          [
            [U + i, V, crown + 1.4],
            [U + i, V + B * 0.5, crown + 4],
            [U + i, V + B, crown + 1.4],
          ],
          "#b0bcb3",
          0.38,
        );
      wire(
        [
          [U, V + B * 0.5, crown + 4],
          [U + A, V + B * 0.5, crown + 4],
        ],
        "#b6c3bc",
        0.48,
      );
    } else if (type === 12) {
      prism(u + 1, v + 1, crown, w - 2, d - 2, 3, [shade, seam, top]);
      roof(u + 1, v + 1, crown + 3, w - 2, d - 2);
      for (let j = 0; j < 3; j++)
        prism(u + 2 + j * 2, v + 2, crown + 3, 1.3, 4, 0.8, [
          shade,
          seam,
          "#505d5b",
        ]);
      for (let j = 2; j < w - 2; j += 2)
        panel(u + j, v + d - 1 + 0.1, crown + 0.6, 1.25, 1.4, teal);
      vents(u + 1, v + d + 0.18, 4, w - 2, 2);
    } else {
      if (type === 7 || type === 13) {
        const z = prism(u + 1, v + 1, crown, w - 2, d - 2, 3, [
          face,
          shade,
          top,
        ]);
        for (let j = 2; j < w - 2; j += 2.5)
          panel(
            u + j,
            v + d - 1 + 0.05,
            crown + 0.7,
            1.7,
            1.5,
            type === 7 ? "#bb9d77" : teal,
          );
        roof(u + 1, v + 1, z, w - 2, d - 2);
        rail(u + 1, v + 1, z, w - 2, d - 2);
        crown = z;
      }
      const a = 4 + rng(3),
        b = 3 + rng(3);
      const z = prism(u + 1, v + 1, crown, a, b, 3 + rng(3));
      vents(u + 1.4, v + 1 + b + 0.1, crown + 0.5, a - 0.8, 2);
      if (type === 0 || type === 7 || type === 13) {
        mast(u + w - 2, v + 2, crown, 8 + rng(5));
        dish(u + w - 3, v + d - 3, crown);
      } else if (type === 5) dish(u + w - 3, v + d - 3, crown);
      solar(u + 0.6, v + d - 4, z + 3, Math.min(a + 1, w - 1), 3.1);
      // Sparse legible luminous signage, distinct from ordinary lights.
      if ([5, 7, 12, 13].includes(type)) {
        const signZ = crown - 8,
          tint = type === 7 ? neon : teal;
        panel(u + w - 3, v + d + 0.22, signZ, 2, 5, "#2c3741");
        wire(
          [
            [u + w - 2.7, v + d + 0.3, signZ + 0.6],
            [u + w - 1.3, v + d + 0.3, signZ + 0.6],
            [u + w - 1.3, v + d + 0.3, signZ + 4.3],
          ],
          tint,
          0.45,
        );
      }
    }
  }
  // Raster tint over the fine geometry preserves sharp pixel-sized details.
  const raw = q.getImageData(0, 0, canvas.width, canvas.height);
  const data = raw.data;
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] > 220) {
      const pixel = i / 4,
        X = pixel % canvas.width,
        Y = Math.floor(pixel / canvas.width);
      const n = ((Math.imul(i + 1, 0x45d9f3b) ^ seed) >>> 0) % 101;
      // Quiet edge grain and streaking, leaving windows and equipment readable.
      const patch =
        Math.sin((X + (seed % 19)) * 0.21 + Math.sin(Y * 0.34)) *
        Math.sin(Y * 0.18 + (seed % 13));
      if (n < 8)
        for (let channel = 0; channel < 3; channel++)
          data[i + channel] = Math.max(0, data[i + channel] - 9);
      const value = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (patch > 0.3 && n < 31 && value > 35 && value < 125) {
        data[i] = Math.min(255, data[i] + 7);
        data[i + 1] = Math.max(0, data[i + 1] - 8);
        data[i + 2] = Math.max(0, data[i + 2] - 10);
      } else if (patch < -0.55 && n < 25 && value > 45 && value < 135) {
        data[i] = Math.min(255, data[i] + 6);
        data[i + 1] = Math.min(255, data[i + 1] + 5);
        data[i + 2] = Math.min(255, data[i + 2] + 2);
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
  };
}
