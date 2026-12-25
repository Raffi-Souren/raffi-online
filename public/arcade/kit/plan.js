// Working drawings, in metres. The browser and the Cycles exporter run
// exactly the same construction code, including the film UV layout.
globalThis.nightPlan = function (T) {
  const PI = Math.PI,
    H = PI / 2,
    V = T.Vector3;
  const parts = [],
    spaces = {},
    cache = new Map();
  const white = 0xffffff,
    ash = 0x171419,
    dark = 0x0d0e13,
    steel = 0x858488,
    gold = 0xc28952,
    wood = 0x86503a,
    ivory = 0xe7ce9e,
    red = 0x922a22,
    iron = 0x39343b;
  let extra = null,
    section = 'fixed',
    printIndex = 2;
  let root = 'bay',
    matrix = new T.Matrix4();
  function local(x, y, z, ry, f, rx = 0, rz = 0) {
    const keep = matrix;
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    matrix = keep.clone().multiply(m.setPosition(x, y, z));
    f();
    matrix = keep;
  }
  function once(k, build) {
    if (extra && !cache.has(k)) {
      const g = build();
      return g.index ? g.toNonIndexed() : g;
    }
    if (!cache.has(k)) {
      let g = build();
      if (g.index) g = g.toNonIndexed();
      cache.set(k, g);
    }
    return cache.get(k);
  }
  // Each piece has a local frame, material key, sRGB stock colour, scale and light chart.
  function add(kind, key, c, x, y, z, w, h, d, rot = 0, geo = null, lit = true) {
    const m = matrix.clone().multiply(new T.Matrix4().makeRotationX(rot).setPosition(x, y, z));
    const part = { root, kind, key, c, m, w, h, d, geo, lit, patches: [], section };
    if (extra) {
      extra.push(part);
      return part;
    }
    parts.push(part);
    (spaces[root] ??= []).push(part);
    return part;
  }
  const cube = once('b', () => new T.BoxGeometry()),
    flat = once('p', () => new T.PlaneGeometry());
  function box(key, c, x, y, z, w, h, d, r = 0, rx = 0, lit = true) {
    const g =
      r > 0
        ? once([w, h, d, r].join(), () =>
            new T.RoundedBoxGeometry(w, h, d, 1, r).scale(1 / w, 1 / h, 1 / d),
          )
        : cube;
    return add('b', key, c, x, y, z, w, h, d, rx, g, lit);
  }
  const panel = (key, c, x, y, z, w, h, rx = 0, lit = true) =>
    add('p', key, c, x, y, z, w, h, 1, rx, flat, lit);
  const decal = (name, x, y, z, w, h, rx = 0, tone = white) =>
    panel('label:' + name, tone, x, y, z, w, h, rx);
  const litPrint = (name, x, y, z, w, h, rx = 0, c = white) =>
    panel('lamp:' + name, c, x, y, z, w, h, rx, false);
  function drum(key, c, x, y, z, r, h, rot = 0, bottom = r, segments = 20) {
    const taper = bottom / r;
    return add(
      'c',
      key,
      c,
      x,
      y,
      z,
      2 * r,
      h,
      2 * r,
      rot,
      once('c' + segments + ':' + taper, () => new T.CylinderGeometry(0.5, 0.5 * taper, 1, segments)),
    );
  }
  function ball(key, c, x, y, z, w, h = w, d = w) {
    return add(
      's',
      key,
      c,
      x,
      y,
      z,
      w * 2,
      h * 2,
      d * 2,
      0,
      once('s', () => new T.SphereGeometry(0.5, 22, 14)),
    );
  }
  function ring(key, c, x, y, z, r, thick, rx = 0) {
    const q = thick / r;
    return add(
      't',
      key,
      c,
      x,
      y,
      z,
      r,
      r,
      r,
      rx,
      once('r' + q, () => new T.TorusGeometry(1, q, 8, 44)),
      false,
    );
  }
  function bar(key, c, a, b, r, steps = 10) {
    const start = new V(...a),
      delta = new V(...b).sub(start),
      center = start.addScaledVector(delta, 0.5);
    const piece = drum(key, c, center.x, center.y, center.z, r, delta.length(), 0, r, steps);
    piece.m.multiply(
      new T.Matrix4().makeRotationFromQuaternion(
        new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), delta.normalize()),
      ),
    );
  }
  function wire(points, r = 0.009, c = dark) {
    const curve = new T.CatmullRomCurve3(points.map((a) => new V(...a)));
    add(
      'w',
      'paint',
      c,
      0,
      0,
      0,
      1,
      1,
      1,
      0,
      new T.TubeGeometry(curve, 24, r, 8, false).toNonIndexed(),
      false,
    );
  }
  function bolt(x, y, z, scale = 1) {
    drum('metal', 0x161219, x, y, z, 0.009 * scale, 0.003, H, 0.009 * scale, 9);
    drum('metal', 0x988271, x, y, z + 0.002, 0.0063 * scale, 0.0036, H, 0.0063 * scale, 8);
    local(
      x,
      y,
      z + 0.004,
      0,
      () => box('paint', dark, 0, 0, 0, 0.0093 * scale, 0.0016, 0.0005),
      0,
      Math.sin(147 * x + 30 * y) * 2,
    );
  }
  function card(name, x, y, z, w, h, lit = false) {
    box('paint', dark, x, y, z, w + 0.014, h + 0.014, 0.01);
    (lit ? litPrint : decal)(name, x, y, z + 0.006, w, h);
  }
  function artwork(name, x, y, z, w, h) {
    box('oak', 0x513322, x, y, z, w + 0.036, h + 0.036, 0.024, 0.004);
    panel('frame:' + printIndex++, 0xdad1bc, x, y, z + 0.014, w, h);
    for (const s of [-1, 1])
      for (const d of [-1, 1])
        drum('metal', gold, x + s * (w / 2 - 0.012), y + d * (h / 2 - 0.014), z + 0.016, 0.005, 0.003, H);
  }
  const tint = [0xffb64b, 0xa7c4ed, 0x39ddd3, 0xec6a45];
  const shell = [0x9d4024, 0x173459, 0xd9d5b8, 0x2a594c];
  const edging = [0xd7a559, 0xb5b2a5, 0x295b59, 0x973735];
  const angles = [1.003, -1.025, 1.145, -1.12];
  const locations = [
    [-2.06, 0],
    [2.06, 0],
    [-2.078, -1.38],
    [2.078, -1.38],
  ];
  function stool(x, z, tone, h, round) {
    local(x, 0, z, 0, () => {
      for (const side of [-1, 1])
        for (const r of [-1, 1]) {
          bar(
            'metal',
            steel,
            [side * 0.166, 0.031, r * 0.166],
            [side * 0.126, h - 0.06, r * 0.126],
            0.012,
            14,
          );
          drum('rubber', ash, side * 0.166, 0.025, r * 0.166, 0.017, 0.05, 0.0, 0.018);
        }
      ring('metal', 0xb8babe, 0, 0.164, 0, 0.23, 0.0105, H);
      if (round) {
        drum('metal', 0x8d877d, 0, h - 0.078, 0, 0.209, 0.035);
        drum('vinyl', tone, 0, h - 0.028, 0, 0.217, 0.078, 0, 0.217, 48);
        ball('vinyl', tone, 0, h + 0.011, 0, 0.217, 0.021, 0.217);
        ring('paint', 0x27191a, 0, h - 0.054, 0, 0.216, 0.004, H);
      } else {
        box('metal', 0x6c6155, 0, h - 0.068, 0, 0.413, 0.047, 0.399, 0.016);
        box('vinyl', tone, 0, h - 0.017, 0, 0.424, 0.081, 0.416, 0.038);
        box('rubber', 0x56261f, 0, h - 0.043, 0, 0.419, 0.005, 0.405, 0.002);
      }
    });
  }
  function payments(slot) {
    const x = [-0.138, 0.098, -0.22, 0.21][slot];
    local(x, 0.478, 0.355, 0, () => {
      box('metal', 0x302b2a, 0, 0, 0, 0.251, 0.546, 0.034, 0.009);
      box('metal', 0x151417, 0, 0, 0.02, 0.22, 0.508, 0.021, 0.009);
      box('metal', 0x888176, 0, 0.124, 0.037, 0.117, 0.168, 0.023, 0.009);
      box('rubber', ash, 0, 0.137, 0.05, 0.096, 0.13, 0.015, 0.005);
      for (let s of [-1, 1]) {
        box('metal', 0xaca99c, s * 0.024, 0.136, 0.059, 0.018, 0.085, 0.009);
        box('rubber', dark, s * 0.024, 0.139, 0.065, 0.005, 0.063, 0.008);
        for (let a of [-1, 1]) bolt(s * 0.106, a * 0.247, 0.018, 0.88);
      }
      box('paint', 0x64291e, 0, 0.027, 0.056, 0.101, 0.101, 0.061, 0.009);
      box('shine', 0xff5415, 0, 0.027, 0.09, 0.083, 0.081, 0.009, 0.006);
      litPrint('push', 0, 0.027, 0.095, 0.072, 0.072);
      box('metal', steel, 0, -0.165, 0.037, 0.129, 0.096, 0.044, 0.009);
      box('rubber', dark, 0, -0.162, 0.061, 0.11, 0.083, 0.006);
      box('metal', 0x414144, 0, -0.178, 0.067, 0.118, 0.032, 0.042, 0.005);
      drum('metal', steel, 0.067, -0.057, 0.038, 0.018, 0.022, H);
      box('rubber', dark, 0.067, -0.057, 0.05, 0.003, 0.023, 0.002);
    });
    const off = x > 0 ? -0.252 : 0.247;
    card('coin', off, 0.675, 0.355, 0.164, 0.073);
    card('service', off, 0.47, 0.357, 0.193, 0.087);
    card('serial', off, 0.383, 0.355, 0.133, 0.036);
    for (let s of [-1, 1])
      for (let l = 0; l < 6; l++)
        box('rubber', dark, s * 0.374, 0.219 + 0.017 * l, 0.35, 0.121, 0.008, 0.007, 0.002);
    for (let t of [-1, 1]) {
      box('metal', 0x3a3430, t * 0.449, 0.451, 0.35, 0.022, 0.67, 0.021, 0.007);
      for (let k of [0.14, 0.434, 0.759]) bolt(t * 0.449, k, 0.364, 0.82);
    }
  }
  function deck(i) {
    box('metal', 0x281d20, 0, 0.915, 0.394, 1.008, 0.12, 0.424, 0.018);
    box('paint', shell[i], 0, 0.953, 0.396, 1.021, 0.071, 0.434, 0.014, 0.055);
    box('metal', edging[i], 0, 0.922, 0.615, 0.997, 0.012, 0.01);
    box('rubber', dark, 0, 0.883, 0.594, 1.001, 0.019, 0.033, 0.006);
    decal('deck' + i, 0, 0.99, 0.411, 0.972, 0.39, -H + 0.055);
    for (let s of [-1, 1]) {
      bolt(s * 0.477, 0.947, 0.617);
      box('metal', 0x111017, s * 0.481, 1.003, 0.404, 0.023, 0.029, 0.403, 0.006, 0.055);
    }
    card('serial', 0, 0.946, 0.618, 0.143, 0.029);
    function button(x, z, color, r = 0.034) {
      const y = 0.994 - (z - 0.41) * 0.055;
      drum('rubber', dark, x, y, z, r + 0.005, 0.013);
      drum('paint', color, x, y + 0.008, z, r + 0.001, 0.012);
      ball('paint', color, x, y + 0.014, z, r * 0.93, 0.008, r * 0.93);
      ring('rubber', 0x231d1e, x, y + 0.013, z, r * 0.92, 0.0019, H);
    }
    section = 'gear';
    if (i === 0) {
      // Three-spoke racing assembly, with a separate gated shifter.
      box('rubber', 0x130f12, 0.015, 1.016, 0.428, 0.135, 0.11, 0.21, 0.019);
      local(
        0,
        1.118,
        0.549,
        0,
        () => {
          drum('metal', 0x302623, 0, 0, -0.053, 0.058, 0.134, H);
          ring('rubber', 0x281d1c, 0, 0, 0, 0.156, 0.021);
          ring('metal', 0xb19266, 0, 0, -0.008, 0.155, 0.004);
          for (let k = 0; k < 3; k++)
            local(
              0,
              0,
              0,
              0,
              () => {
                box('metal', 0xada8a0, 0, -0.09, 0, 0.039, 0.133, 0.008, 0.003);
                for (let j = 0; j < 3; j++)
                  drum(
                    'rubber',
                    0x171416,
                    0,
                    -0.062 - 0.029 * j,
                    0.005,
                    0.009 - j * 0.001,
                    0.004,
                    H,
                    0.009 - j * 0.001,
                    10,
                  );
              },
              0,
              (k * 2 * PI) / 3,
            );
          drum('metal', gold, 0, 0, 0.011, 0.052, 0.032, H);
          drum('rubber', ash, 0, 0, 0.029, 0.042, 0.009, H);
          decal('mark', 0, 0, 0.035, 0.056, 0.056);
          box('paint', 0xffac15, 0, 0.156, 0, 0.016, 0.048, 0.043, 0.007);
        },
        -0.495,
      );
      box('metal', 0xa6a29b, 0.322, 1.0, 0.46, 0.172, 0.021, 0.164, 0.005);
      for (let k = -1; k <= 1; k++) box('rubber', dark, 0.322 + k * 0.046, 1.015, 0.46, 0.02, 0.01, 0.115);
      box('rubber', dark, 0.322, 1.016, 0.46, 0.12, 0.012, 0.015);
      drum('metal', steel, 0.324, 1.067, 0.453, 0.014, 0.122);
      ball('rubber', ash, 0.324, 1.136, 0.453, 0.039);
      for (let k = -1; k <= 1; k++) button(-0.313 + k * 0.087, 0.456, [0x136484, 0xffd767, 0xb22817][k]);
      drum('metal', gold, -0.32, 1.08, 0.322, 0.076, 0.052, H - 0.27);
      litPrint('dial', -0.32, 1.088, 0.349, 0.107, 0.107, -0.27);
    } else if (i === 2) {
      ball('paint', 0xed5526, 0.309, 1, 0.445, 0.073);
      ring('metal', steel, 0.309, 1.004, 0.445, 0.078, 0.007, H);
      box('metal', 0x4b4540, -0.13, 0.994, 0.444, 0.555, 0.018, 0.191, 0.009);
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 12; k++) {
          const x = -0.376 + k * 0.045,
            z = 0.373 + j * 0.045;
          box(
            'paint',
            k === 11 ? red : j ? ivory : 0x8b9794,
            x,
            1.012,
            z,
            0.039,
            0.027,
            0.039,
            0.004,
            0.084,
          );
          box('paint', k === 11 ? ivory : iron, x, 1.026, z, 0.009, 0.001, 0.003);
        }
    } else {
      for (const s of [-1, 1]) {
        const x = 0.232 * s - 0.104;
        drum('rubber', dark, x, 0.998, 0.44, 0.069, 0.014);
        drum('metal', 0x98959e, x, 1.063, 0.44, 0.009, 0.135);
        ball('paint', s === 1 ? 0x1e64a3 : 0xde2519, x, 1.156, 0.44, 0.043);
        for (let n = 0; n < 6; n++) {
          let col = n % 3;
          button(
            x + 0.123 + col * 0.082,
            0.423 + Math.floor(n / 3) * 0.081 - 0.026 * col,
            [0xb32613, 0xd29f29, 0xd3c6a0][col],
          );
        }
      }
    }
    section = 'fixed';
    for (let k = -1; k <= 1; k += 2) button(k * 0.044, 0.301, 0xe7ddc2, 0.021);
  }

  function cabinet(i) {
    const cab = shell[i],
      rim = edging[i],
      lamp = tint[i],
      body = 'body' + i;
    const depth = [0.422, 0.38, 0.351, 0.404][i];
    const y = [0, 0.051, -0.061, 0.022][i];
    const top = 2.024 + y;
    box('paint', 0x17151a, 0, 0.979, -0.118, 0.971, 1.907, 0.594);
    box(body, cab, 0, 0.481, 0.25, 0.978, 0.791, 0.19, 0.009);
    box('rubber', dark, 0, 0.073, 0.29, 0.984, 0.101, 0.119, 0.01);
    box('metal', steel, 0, 0.129, 0.343, 0.987, 0.017, 0.015);
    box('metal', 0x3e3030, 0, 0.828, 0.348, 0.979, 0.042, 0.03, 0.008);
    box('metal', 0x1b1416, 0, 1.352, 0.208, 0.988, 0.79, 0.102, 0.022);
    box('metal', 0x352622, 0, 1.705 + y * 0.38, 0.218, 0.982, 0.139 + y * 0.74, 0.097, 0.008);
    box(body, cab, 0, 1.88 + y, depth - 0.319, 1.024, 0.285, 0.594, 0.024);
    box('oak', 0x382324, 0, 1.885 + y, depth - 0.075, 1.04, 0.279, 0.176, 0.018);
    box('metal', rim, 0, top + 0.008, 0.035, 1.063, 0.037, 0.84, 0.009);
    const profile = [
      [-0.425, 0.053],
      [0.333, 0.053],
      [0.356, 0.091],
      [0.356, 0.76],
      [0.601, 0.869],
      [0.618, 0.94],
      [0.598, 1],
      [0.349, 1],
      [0.29, 1.069],
      [0.239, 1.61 + y],
      [0.292, 1.688 + y],
      [depth + 0.035, 1.744 + y],
      [depth + 0.035, 1.967 + y],
      [depth - 0.018, top + 0.025],
      [-0.377, top + 0.025],
      [-0.425, 1.97 + y],
    ];
    const shape = once('side' + i, () => {
      const shape = new T.Shape(profile.map(([z, y]) => new T.Vector2(-z, y)));
      const g = new T.ExtrudeGeometry(shape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelSize: 0.004,
        bevelThickness: 0.004,
        bevelSegments: 2,
      });
      const pos = g.attributes.position,
        uv = g.attributes.uv;
      for (let j = 0; j < pos.count; j++) uv.setXY(j, (0.621 + pos.getX(j)) / 1.052, pos.getY(j) / 2.1);
      g.rotateY(H);
      g.translate(-0.013, 0, 0);
      return g;
    });
    for (const s of [-1, 1]) {
      section = 'pattern';
      add('side', 'label:side' + i, white, s * 0.504, 0, 0, 1, 1, 1, 0, shape).outside = s;
      for (let k = 0; k < profile.length; k++) {
        let [z, y] = profile[k],
          [nz, ny] = profile[(k + 1) % profile.length];
        bar('paint', rim, [s * 0.507, y, z], [s * 0.507, ny, nz], 0.015);
        ball('paint', rim, s * 0.507, y, z, 0.015);
      }
      section = 'fixed';
      for (const t of [-1, 1]) {
        box('rubber', 0x131216, s * 0.464, 0.033, t * 0.3, 0.089, 0.06, 0.09, 0.009);
        box('metal', 0xb58a56, 0, 1.87 + y + t * 0.124, depth + 0.023, 1.002, 0.009, 0.011);
        bolt(s * 0.462, 1.87 + y + t * 0.123, depth + 0.033);
      }
      box('metal', 0x1f1b1c, 0, 1.87 + y + s * 0.141, depth + 0.012, 1.06, 0.027, 0.043, 0.007);
      box('paint', rim, s * 0.475, 1.88 + y, depth + 0.032, 0.031, 0.217, 0.045, 0.008);
      box('rubber', dark, s * 0.353, 1.706 + y * 0.52, 0.276, 0.239, 0.091, 0.019, 0.006);
      for (let k = -2; k <= 2; k++)
        box('metal', 0x594c46, s * 0.352, 1.706 + y * 0.52 + k * 0.014, 0.287, 0.221, 0.004, 0.006);
    }
    litPrint('title' + i, 0, 1.87 + y, depth + 0.016, 0.936, 0.218);
    box('shine', lamp, 0, 1.742 + y, depth, 0.84, 0.007, 0.009);
    card('guide' + i, 0, 1.706 + y * 0.52, 0.275, 0.441, 0.077);
    // Convex tube with a recessed surround, metal rails and adjustment trimmers.
    box('rubber', 0x0d0c10, 0, 1.328, 0.246, 0.947, 0.669, 0.098, 0.048, -0.066);
    box('metal', 0x201b1d, 0, 1.328, 0.271, 0.901, 0.636, 0.073, 0.043, -0.066);
    box('rubber', 0x070608, 0, 1.328, 0.289, 0.85, 0.61, 0.055, 0.041, -0.066);
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) bolt(s * 0.443, 1.33 + 0.283 * q, 0.303 - 0.019 * q);
      box(body, cab, s * 0.465, 1.331, 0.274, 0.031, 0.567, 0.033, 0.009, -0.07);
    }
    const tube = once('glass', () => {
      const g = new T.PlaneGeometry(0.777, 0.561, 38, 28),
        a = g.attributes.position;
      for (let n = 0; n < a.count; n++) {
        let x = a.getX(n),
          y = a.getY(n),
          ax = Math.abs(x) - 0.334,
          ay = Math.abs(y) - 0.226;
        if (ax > 0 && ay > 0) {
          let s = Math.max(ax, ay) / Math.hypot(ax, ay);
          x = Math.sign(x) * (0.334 + ax * s);
          y = Math.sign(y) * (0.226 + ay * s);
        }
        a.setXYZ(n, x, y, 0.0415 - 0.159 * x * x - 0.188 * y * y);
      }
      g.computeVertexNormals();
      return g;
    });
    add('w', 'tube' + i, white, 0, 1.334, 0.322, 1, 1, 1, -0.064, tube, false);
    litPrint('monitor', 0, 1.023, 0.326, 0.704, 0.033);
    drum('shine', 0xff2e0a, -0.39, 1.028, 0.329, 0.007, 0.014, H);
    for (let j = 0; j < 3; j++) drum('metal', 0x877766, 0.259 + j * 0.059, 1.025, 0.332, 0.012, 0.019, H);
    payments(i);
    deck(i);
    wire([
      [0.22, 0.12, -0.423],
      [0.33, 0.025, -0.58],
      [0.43, 0.008, -0.86],
      [0.45, 0.147, -0.89],
    ]);
    section = 'pattern';
    if (i === 0) car(top + 0.036);
    if (i === 1) observatory(top + 0.036);
    if (i === 2) retro(top + 0.036);
    section = 'fixed';
  }
  function car(y) {
    local(0, y, 0, 0, () => {
      box('paint', 0x751b13, 0, 0.057, 0, 0.44, 0.089, 0.32, 0.017);
      box('paint', 0xdd371e, 0, 0.107, 0.074, 0.421, 0.067, 0.245, 0.009);
      box('metal', 0x120e11, 0, 0.169, 0, 0.335, 0.124, 0.158, 0.038);
      box('paint', 0xff4425, 0, 0.221, 0, 0.316, 0.025, 0.149, 0.009);
      box('metal', dark, 0, 0.079, 0.202, 0.373, 0.062, 0.019);
      for (const s of [-1, 1]) {
        box('rubber', dark, s * 0.183, 0.046, 0.046, 0.074, 0.092, 0.24, 0.011);
        box('paint', ivory, s * 0.042, 0.141, 0.138, 0.04, 0.003, 0.118);
        box('paint', ivory, s * 0.042, 0.234, 0, 0.04, 0.002, 0.148);
        for (let n = 0; n < 2; n++) {
          const x = s * (0.163 - 0.049 * n);
          drum('metal', steel, x, 0.092, 0.216, 0.026, 0.021, H);
          drum('shine', 0xffcc78, x, 0.092, 0.228, 0.021, 0.006, H);
        }
      }
      for (let i = 0; i < 3; i++) box('metal', steel, 0, 0.064 + 0.012 * i, 0.219, 0.15, 0.003, 0.004);
      decal('plate', 0, 0.038, 0.213, 0.099, 0.032);
    });
  }
  function observatory(y) {
    local(0, y, 0, 0, () => {
      box('oak', 0x3c2b28, 0, 0.027, 0, 0.922, 0.06, 0.352, 0.008);
      for (const s of [-1, 1]) {
        box('oak', wood, s * 0.335, 0.108, 0, 0.133, 0.131, 0.212, 0.014);
        box('metal', gold, s * 0.335, 0.174, 0, 0.154, 0.017, 0.159, 0.006);
        drum('shine', 0xffae4f, s * 0.335, 0.217, 0.0, 0.063, 0.082);
        drum('metal', gold, s * 0.335, 0.259, 0, 0.073, 0.02);
        drum('metal', 0x513c28, s * 0.335, 0.288, 0.0, 0.016, 0.046);
        for (let j = 0; j < 6; j++)
          bar(
            'metal',
            0x50372e,
            [s * 0.335 + 0.063 * Math.cos((j * PI) / 3), 0.185, 0.063 * Math.sin((j * PI) / 3)],
            [s * 0.335 + 0.063 * Math.cos((j * PI) / 3), 0.263, 0.063 * Math.sin((j * PI) / 3)],
            0.004,
          );
      }
      for (let k = -1; k <= 1; k++) {
        ring('metal', gold, 0, 0.196, 0, 0.146, 0.008);
        local(
          0,
          0.197,
          0,
          k * 0.85,
          () => ring('metal', 0xd28b3f, 0, 0, 0, 0.152 + k * 0.012, 0.006),
          0,
          0.31,
        );
      }
      ball('paint', 0x4975b9, 0, 0.198, 0, 0.094);
      ring('shine', 0xffa644, 0, 0.196, 0, 0.122, 0.006, H - 0.26);
    });
  }
  function retro(y) {
    box('metal', 0x262022, 0, y + 0.028, 0, 0.65, 0.059, 0.336, 0.009);
    box('paint', ivory, 0, y + 0.122, 0, 0.611, 0.164, 0.296, 0.019);
    for (let i = -1; i <= 1; i += 2) {
      drum('rubber', dark, i * 0.211, y + 0.127, 0.15, 0.064, 0.021, H);
      ring('metal', steel, i * 0.211, y + 0.127, 0.16, 0.051, 0.004);
    }
    litPrint('dialRadio', 0, y + 0.14, 0.151, 0.231, 0.055);
    for (let j = -3; j <= 3; j++) box('metal', steel, 0.032 * j, y + 0.225, 0, 0.028, 0.026, 0.039, 0.004);
    bar('metal', steel, [-0.25, y + 0.191, 0], [0.12, y + 0.398, 0], 0.004);
  }
  function drink() {
    box('paint', 0xc72d22, 0, 1, -0.07, 1.025, 2, 0.82, 0.032);
    box('metal', red, 0, 1, 0.346, 0.987, 1.96, 0.061, 0.017);
    box('paint', ivory, 0, 1.423, 0.37, 0.923, 0.932, 0.046, 0.018);
    box('metal', 0x302b2a, 0, 1.428, 0.399, 0.876, 0.812, 0.031);
    litPrint('soda', 0, 1.929, 0.383, 0.81, 0.107);
    for (let r = 0; r < 3; r++) {
      let y = 1.077 + r * 0.249;
      box('litEdge', 0x98d8ff, 0, y, 0.456, 0.859, 0.011, 0.141);
      for (let k = 0; k < 9; k++) {
        const x = (k - 4) * 0.091,
          c = [0xcb2518, 0xf6a824, 0x1d6897, 0xf6ddd8, 0x378a6e][(k + r * 2) % 5];
        drum('paint', c, x, y + 0.097, 0.461, 0.034, 0.153);
        drum('metal', 0xdddbcd, x, y + 0.174, 0.461, 0.032, 0.006);
        drum('metal', steel, x, y + 0.024, 0.461, 0.033, 0.006);
        litPrint('can' + ((k + r * 2) % 5), x, y + 0.097, 0.496, 0.048, 0.11);
        box('litEdge', k === 2 ? 0xff4c22 : 0x36d2ba, x, y - 0.019, 0.531, 0.049, 0.014, 0.006, 0.003);
      }
    }
    card('soda2', -0.124, 0.596, 0.384, 0.568, 0.652, true);
    box('metal', 0x272326, 0.315, 0.643, 0.389, 0.192, 0.564, 0.021);
    litPrint('digits', 0.314, 0.826, 0.402, 0.15, 0.059);
    for (let y of [0.68, 0.564, 0.47]) box('metal', steel, 0.314, y, 0.419, 0.127, 0.054, 0.041, 0.006);
    box('rubber', ash, 0, 0.175, 0.386, 0.671, 0.132, 0.04, 0.015);
    box('metal', iron, 0, 0.145, 0.414, 0.618, 0.055, 0.041);
  }
  function ducts(z, d) {
    box('stone', 0x766154, 0, 3.279, z, 5.87, 0.114, d);
    for (let s of [-1, 1]) {
      box('metal', 0x292123, s * 2.736, 3.05, z, 0.19, 0.345, d);
      drum('metal', 0x928478, s * 2.41, 2.978, z, 0.163, d, H, 0.163, 32);
      drum('metal', 0x862317, s * 2.16, 3.045, z, 0.06, d, H);
      for (let k = 0; k < 4; k++) {
        let zz = z - d / 2 + 0.095 + (k * d) / 4;
        drum('metal', k % 2 ? 0x66594d : 0xa29a92, s * 2.41, 2.978, zz, 0.172, 0.046, H, 0.172, 32);
        drum('metal', 0x2e2524, s * 2.16, 3.045, zz, 0.067, 0.039, H);
        box('metal', steel, s * 2.41, 3.164, zz, 0.049, 0.18, 0.035);
      }
      for (let k = 0; k < 15; k++)
        box('rubber', 0x241f24, s * 0.504, 3.118, z - d * 0.5 + ((k + 0.5) * d) / 15, 0.341, 0.014, 0.088);
      for (let k = 0; k < 3; k++)
        drum('metal', k === 0 ? 0x7f291c : iron, s * (0.26 + 0.163 * k), 3.146, z, 0.034, d, H);
      drum('metal', 0x463d3a, s * 0.764, 3.189, z, 0.018, d, H);
    }
    for (let k = -1; k <= 1; k++) {
      box('metal', 0x41363a, 0, 3.203, z + d * 0.48 * k, 5.75, 0.038, 0.055);
      box('metal', 0x111014, 0, 3.102, z + d * 0.44 * k, 1.685, 0.031, 0.056);
    }
  }
  function lamp(s, z) {
    const x = s * 1.358,
      c = s === 1 ? 0xffbc7a : 0x98ebff;
    local(x, 2.842, z, 0, () => {
      box('metal', 0x5e635d, 0, 0.09, 0, 0.342, 0.088, 1.48, 0.013);
      box('paint', 0xc9c4a3, 0, 0.031, 0, 0.309, 0.043, 1.451, 0.012);
      for (let a of [-1, 1]) {
        box('metal', 0x393438, 0, 0.109, a * 0.517, 0.064, 0.425, 0.055);
        for (let j of [-1, 1])
          box('paint', ivory, a * 0.076, -0.004, j * 0.693, 0.061, 0.076, 0.046, 0.009);
        drum('shine', c, a * 0.076, -0.015, 0, 0.024, 1.35, H);
        box('paint', 0xb9a694, a * 0.156, 0.041, 0, 0.037, 0.062, 1.487, 0, 0);
      }
    });
  }
  function wainscot(w) {
    const n = Math.ceil(w / 0.281);
    box('rubber', 0x181418, 0, 0.603, 0.015, w, 1.19, 0.044);
    for (let i = 0; i < n; i++)
      box('oak', 0x744539, ((i + 0.5 - n * 0.5) * w) / n, 0.534, 0.041, w / n - 0.006, 1.035, 0.038, 0.003);
    box('metal', 0x322631, 0, 0.061, 0.07, w, 0.121, 0.029);
    box('metal', 0xbf8859, 0, 0.12, 0.082, w, 0.009, 0.018);
    box('oak', 0x49271f, 0, 1.088, 0.068, w, 0.071, 0.056);
    box('metal', gold, 0, 1.113, 0.099, w, 0.007, 0.007);
    box('paint', 0xa63424, 0, 1.162, 0.044, w, 0.067, 0.01);
    box('paint', 0xc19853, 0, 1.222, 0.009, w, 0.021, 0.011);
  }
  function walls(z, d, side) {
    for (let s of [-1, 1]) {
      local(2.915 * s, 0, z, -s * H, () => {
        panel(s < 0 ? 'plaster' : 'brick', s < 0 ? 0x839590 : 0xd18b76, 0, 1.635, 0, d, 3.27);
        wainscot(d);
        for (let k = -1; k <= 1; k++)
          bar(
            'metal',
            k ? iron : 0x793723,
            [-d / 2, 2.847 + k * 0.046, 0.05],
            [d / 2, 2.847 + k * 0.046, 0.05],
            0.017,
          );
        box('metal', 0x4c4b43, -d * 0.445, 2.499, 0.058, 0.213, 0.288, 0.13, 0.012);
        box('metal', 0x666754, -d * 0.445, 2.498, 0.125, 0.191, 0.262, 0.017);
        decal('warning', -d * 0.445, 2.525, 0.136, 0.098, 0.095);
        bar('metal', 0x86817a, [-d * 0.445, 2.532, 0.076], [-d * 0.445, 2.933, 0.076], 0.014);
        wire([
          [-d * 0.445, 2.512, 0.09],
          [-d * 0.35, 2.171, 0.1],
          [-d * 0.27, 2.203, 0.1],
          [-d * 0.25, 2.826, 0.07],
        ]);
        if (side === 'bank') {
          artwork(s === -1 ? 'kobe' : 'rain', -0.735, 2.029, 0.045, 0.53, 0.808);
          artwork(s === -1 ? 'carp' : 'club', 0.449, 2.083, 0.031, 0.704, 1.063);
          card(s === -1 ? 'house' : 'notice', -0.308, 2.586, 0.051, 0.644, 0.201);
          card('number', 1.053, 2.041, 0.061, 0.309, 0.549);
        } else if (side === 'front') {
          artwork(s < 0 ? 'club' : 'asakusa', 0.04, 1.86, 0.056, 0.708, 1.048);
          artwork(s < 0 ? 'rain' : 'kobe', -0.866, 1.798, 0.062, 0.544, 0.872);
          card('rail', -0.816, 2.512, 0.031, 0.841, 0.223);
          card('notice', 0.028, 2.602, 0.048, 0.811, 0.253);
          card('number', 0.782, 1.851, 0.037, 0.559, 0.804);
        } else {
          artwork(s < 0 ? 'takashimaya' : 'carp', -0.69, 2.08, 0.029, 0.65, 0.98);
          card('notice', 0.022, 2.551, 0.023, 0.601, 0.181);
          artwork(s < 0 ? 'asakusa' : 'rain', 0.682, 1.877, 0.044, 0.604, 0.91);
        }
      });
    }
    panel('floor', white, 0, 0.001, z, 5.83, d, -H);
    ducts(z, d);
  }
  function lantern(x, z) {
    local(x, 2.523, z, 0, () => {
      drum('rubber', dark, 0, 0.441, 0, 0.008, 0.54);
      drum('rubber', ash, 0, 0, 0, 0.095, 0.394);
      ball('glow', 0xff622a, 0, 0, 0, 0.156, 0.208, 0.156);
      for (let j = -7; j <= 7; j++)
        drum('paint', 0x913520, 0, j * 0.023, 0, 0.157 * Math.sqrt(1 - ((j * 0.023) / 0.21) ** 2), 0.004);
      litPrint('redLamp', 0, 0, 0.157, 0.113, 0.171);
      drum('rubber', 0x392025, 0, -0.197, 0, 0.093, 0.029);
    });
  }
  function front() {
    walls(2.605, 3.53, 'front');
    for (let s of [-1, 1]) {
      lamp(s, 1.79);
      local(s * 2.53, 0, 1.599, -s * H, () => {
        box('oak', 0x77412e, 0, 0.529, 0, 1.095, 1.034, 0.516, 0.021);
        box('oak', wood, 0, 1.059, 0.05, 1.15, 0.063, 0.62, 0.016);
        card('hifi', 0, 0.682, 0.266, 0.727, 0.199);
        for (let j = 0; j < 2; j++) {
          const xx = -0.246 + 0.49 * j;
          box('metal', 0x433c3c, xx, 1.21, 0.04, 0.453, 0.193, 0.358, 0.007);
          box('metal', 0xb1a58f, xx, 1.21, 0.229, 0.442, 0.18, 0.025);
          litPrint('dialRadio', xx, 1.249, 0.244, 0.352, 0.051);
          for (let k = -3; k <= 3; k++)
            drum('metal', k === 2 ? gold : iron, xx + 0.055 * k, 1.169, 0.256, 0.017, 0.034, H);
          for (let k = 0; k < 4; k++) {
            const y = 1.334 + k * 0.026;
            box('paint', [ivory, red, 0x225059, 0x58544f][k], xx, y, 0.053, 0.264, 0.025, 0.25);
            decal('spine', xx, y, 0.181, 0.253, 0.022);
          }
        }
      });
    }
    local(0, 0, 4.37, PI, () => {
      panel('city', white, 0, 1.62, 0, 5.83, 3.24, 0, false);
      for (let i = -3; i <= 3; i++) box('metal', iron, i * 0.839, 1.6, 0.044, 0.052, 3.2, 0.093);
      for (let h of [0.17, 0.45, 1.16, 2.43, 2.993]) box('metal', iron, 0, h, 0.058, 5.8, 0.067, 0.099);
      card('exit', 0, 2.68, 0.123, 0.788, 0.206, true);
      for (let s of [-1, 1]) {
        bar('metal', steel, [s * 0.089, 1.02, 0.15], [s * 0.089, 1.51, 0.15], 0.019);
        card(s < 0 ? 'notice' : 'house', s * 1.276, 1.393, 0.088, 0.629, 0.199);
      }
    });
  }
  // Collectible shelf. All the toys, consoles and small print are original.
  function robot(x, y, scale, c) {
    local(x, y, -0.017, 0, () => {
      const s = scale;
      for (const t of [-1, 1]) {
        box('paint', inkBlue, t * 0.057 * s, 0.037 * s, 0.013 * s, 0.083 * s, 0.072 * s, 0.123 * s, 0.01);
        box('paint', c, t * 0.056 * s, 0.074 * s, 0, 0.064 * s, 0.094 * s, 0.065 * s);
        drum('metal', ivory, t * 0.119 * s, 0.172 * s, 0, 0.036 * s, 0.092 * s, 0, 0.029 * s);
        ball('paint', c, t * 0.119 * s, 0.114 * s, 0, 0.039 * s);
      }
      box('paint', c, 0, 0.17 * s, 0, 0.175 * s, 0.153 * s, 0.119 * s, 0.018);
      box('metal', gold, 0, 0.169 * s, 0.063 * s, 0.136 * s, 0.083 * s, 0.022 * s);
      box('rubber', dark, 0, 0.174 * s, 0.081 * s, 0.108 * s, 0.05 * s, 0.019 * s);
      for (let j = -2; j <= 2; j++)
        box(
          'paint',
          j % 2 ? ivory : red,
          j * 0.019 * s,
          0.174 * s,
          0.094 * s,
          0.011 * s,
          0.039 * s,
          0.009 * s,
        );
      box('paint', c, 0, 0.298 * s, 0, 0.186 * s, 0.103 * s, 0.146 * s, 0.014);
      box('rubber', dark, 0, 0.299 * s, 0.076 * s, 0.16 * s, 0.072 * s, 0.039 * s, 0.009);
      for (const t of [-1, 1]) {
        drum('litEdge', 0x93efff, t * 0.048 * s, 0.305 * s, 0.098 * s, 0.018 * s, 0.008 * s, H);
        bar('metal', gold, [t * 0.061 * s, 0.326 * s, 0], [t * 0.087 * s, 0.397 * s, 0], 0.004);
        ball('paint', red, t * 0.087 * s, 0.397 * s, 0, 0.013);
      }
    });
  }
  const inkBlue = 0x244364;
  function portable(x, y, c) {
    local(
      x,
      y,
      0.07,
      0,
      () => {
        box('paint', c, 0, 0, 0, 0.133, 0.216, 0.038, 0.012);
        box('rubber', 0x14141a, 0, 0.044, 0.021, 0.111, 0.093, 0.009, 0.004);
        litPrint('tiny', 0, 0.044, 0.027, 0.084, 0.066);
        for (const r of [-1, 1]) {
          drum('paint', 0x80223a, 0.035 + r * 0.013, -0.043 + r * 0.006, 0.024, 0.01, 0.013, H);
          box('rubber', dark, -0.034, -0.041, 0.025, r > 0 ? 0.014 : 0.042, r < 0 ? 0.014 : 0.042, 0.01);
        }
        for (let i = 0; i < 6; i++)
          box('rubber', dark, 0.019 + i * 0.007, -0.084, 0.019, 0.003, 0.019, 0.003);
      },
      -0.182,
    );
  }
  function showcase() {
    box('paint', inkBlue, 0, 1.035, -0.078, 1.059, 2.07, 0.688, 0.018);
    box('metal', 0x63767a, 0, 1.254, 0.153, 0.979, 1.383, 0.425, 0.017);
    box('paint', 0xc9bead, 0, 1.228, 0.37, 0.948, 1.306, 0.028);
    litPrint('hobby', 0, 1.99, 0.304, 0.957, 0.124);
    for (const s of [-1, 1]) {
      box('metal', s < 0 ? steel : inkBlue, s * 0.498, 1.25, 0.43, 0.049, 1.4, 0.499, 0.009);
      box('metal', 0x8eb2c3, s * 0.501, 1.25, 0.683, 0.021, 1.398, 0.019);
    }
    for (let r = 0; r < 3; r++) {
      const h = 0.509 + r * 0.47;
      box('metal', inkBlue, 0, h, 0.529, 1.008, 0.039, 0.329, 0.007);
      box('litEdge', 0xa2dfff, 0, h + 0.434, 0.604, 0.961, 0.017, 0.057);
      litPrint('price', -0.291 + r * 0.221, h, 0.703, 0.187, 0.033);
      for (let i = 0; i < 3; i++)
        panel(
          'print:' + ['asakusa', 'takashimaya', 'carp', 'rain', 'club', 'kobe'][(i + r * 2) % 6],
          white,
          -0.314 + i * 0.313,
          h + 0.222,
          0.387,
          0.242,
          0.348,
          0,
          false,
        );
    }
    local(0, 1.466, 0.526, 0, () => {
      robot(-0.316, 0, 0.788, 0x296193);
      robot(-0.015, 0, 1, 0xd5311a);
      robot(0.301, 0, 0.934, 0x1b897a);
    });
    local(0, 0.994, 0.494, 0, () => {
      box('paint', 0xcabca1, -0.223, 0.167, 0, 0.419, 0.323, 0.179, 0.024);
      box('rubber', dark, -0.245, 0.168, 0.094, 0.334, 0.256, 0.028, 0.016);
      litPrint('retro', -0.248, 0.168, 0.112, 0.31, 0.224);
      for (const d of [-1, 1]) drum('metal', steel, -0.046, 0.164 + d * 0.061, 0.104, 0.017, 0.025, H);
      for (let j = 0; j < 9; j++) {
        const x = 0.038 + 0.047 * j;
        box('paper', j < 3 ? 0xd63b25 : ivory, x, 0.156, 0, 0.042, 0.314, 0.201);
        decal('manga', x, 0.169, 0.102, 0.032, 0.221);
      }
    });
    local(0, 0.632, 0.52, 0, () => {
      for (let i = 0; i < 5; i++)
        portable(-0.37 + 0.186 * i, 0, [0xe9ded4, 0xdc4132, 0xd6a125, 0x199375, 0x4575b4][i]);
    });
    box('rubber', dark, 0, 0.247, 0.273, 0.924, 0.331, 0.076);
    card('house', 0, 0.27, 0.324, 0.599, 0.124);
    panel('glassPane', white, 0, 1.201, 0.689, 0.954, 1.347, 0, false);
    box('metal', 0x779da1, 0, 1.201, 0.692, 0.008, 1.347, 0.011);
    drum('metal', steel, 0, 1.006, 0.704, 0.031, 0.017, H);
  }
  const prizes = {};
  function capsuleBank() {
    prizes[root] = matrix.clone();
    box('metal', 0x282a30, 0, 0.343, 0.084, 1.012, 0.668, 0.502, 0.02);
    for (let i = 0; i < 2; i++) {
      local(i ? 0.245 : -0.245, 0.651, 0.14, 0, () => {
        const dye = i ? 0xb32a17 : 0x2e508d;
        box('paint', dye, 0, 0.455, -0.149, 0.464, 0.916, 0.134, 0.022);
        box('paint', ivory, 0, 0.178, 0.012, 0.479, 0.352, 0.514, 0.019);
        box('metal', 0x38353a, 0, 0.189, 0.276, 0.425, 0.238, 0.037, 0.005);
        box('rubber', dark, 0.113, 0.171, 0.297, 0.128, 0.134, 0.022);
        box('paint', 0x864131, 0.114, 0.21, 0.313, 0.101, 0.032, 0.012);
        drum('metal', steel, -0.078, 0.202, 0.318, 0.088, 0.057, H);
        box('paint', dye, -0.078, 0.202, 0.357, 0.142, 0.037, 0.046, 0.008);
        litPrint('prize', 0.089, 0.295, 0.305, 0.152, 0.028);
        litPrint(i ? 'ad1' : 'ad2', 0, 0.65, -0.064, 0.408, 0.515);
        for (let t of [-1, 1]) box('metal', steel, t * 0.221, 0.621, 0.232, 0.02, 0.565, 0.029);
        box('paint', dye, 0, 0.909, 0.024, 0.474, 0.054, 0.492, 0.013);
        for (let j = 0; j < 15; j++) {
          const x = ((j % 5) - 2) * 0.084,
            y = 0.401 + Math.floor(j / 5) * 0.082;
          local(
            x + 0.013 * Math.sin(j),
            y,
            0.162 + 0.018 * Math.sin(j * 1.4),
            0,
            () => {
              ball(
                'paint',
                [0xe65919, 0x188789, 0xeec144, 0x335090, 0xc32346][(j * 3 + Math.floor(j / 5)) % 5],
                0,
                0,
                0,
                0.049,
              );
              ring('metal', ivory, 0, 0, 0, 0.049, 0.003, H);
            },
            j * 0.143,
            j,
          );
        }
        panel('glassPane', white, 0, 0.616, 0.246, 0.436, 0.535, 0, false);
        litPrint('gacha', 0, 0.865, 0.248, 0.436, 0.069);
      });
    }
    for (const t of [-1, 1]) {
      bar('metal', steel, [t * 0.43, 0.33, 0], [t * 0.43, 1.948, 0], 0.016);
      if (t === 1) box('paint', red, 0, 1.85, 0, 0.974, 0.268, 0.078, 0.013);
    }
    litPrint('gacha', 0, 1.844, 0.042, 0.913, 0.201);
    for (let r = 0; r < 4; r++) box('metal', 0x555454, 0, 0.172 + r * 0.042, 0.338, 0.789, 0.017, 0.013);
  }
  function scroll(name, x, y, z, w, h, swing) {
    local(
      x,
      y,
      z,
      swing,
      () => {
        for (let s of [-1, 1]) {
          bar('metal', steel, [s * w * 0.372, h * 0.5, 0], [s * w * 0.372, 3.222 - y, 0], 0.004);
          bar('oak', 0x925e37, [-w * 0.544, s * h * 0.5, 0], [w * 0.544, s * h * 0.5, 0], 0.014);
        }
        const print = 'frame:' + (x < 0 ? 0 : 1);
        panel(print, white, 0, 0, 0.001, w, h);
        local(0, 0, -0.005, PI, () => panel(print, ivory, 0, 0, 0, w, h));
      },
      0,
      x * 0.021,
    );
  }
  function clutter() {
    // Folded magazines, a takeaway bag with loop handles, and abandoned coffee.
    local(-1.667, 0, 0.924, -0.344, () => {
      box('paper', 0xd7b486, 0, 0.138, 0, 0.264, 0.276, 0.133, 0.013);
      panel('print:carp', white, 0, 0.144, 0.068, 0.148, 0.226, 0, false);
      box('rubber', 0x452f1b, 0, 0.277, 0, 0.237, 0.004, 0.095);
      for (let s of [-1, 1]) {
        wire(
          [
            [-0.061, 0.241, s * 0.057],
            [-0.065, 0.339, s * 0.053],
            [0.027, 0.361, s * 0.055],
            [0.061, 0.244, s * 0.056],
          ],
          0.005,
          0xd8ae77,
        );
        local(
          0.145 * s,
          0.168,
          0.079,
          0.22 * s,
          () => {
            box('paper', 0xddc197, 0, 0, 0, 0.174, 0.241, 0.018);
            panel('print:' + (s < 0 ? 'club' : 'kobe'), white, 0, 0, 0.01, 0.165, 0.23, 0, false);
          },
          0.174,
          s * 0.151,
        );
      }
    });
    root = 'coffee';
    local(-1.986, 1.002, 0.524, 1.003, () => {
      drum('metal', 0xb45021, 0, 0.061, 0, 0.031, 0.127);
      for (let y of [0.005, 0.121]) ring('metal', steel, 0, y, 0, 0.031, 0.002, H);
      decal('coffee', 0, 0.059, 0.032, 0.046, 0.092);
    });
    // Draped spare shirt, curved along the front edge of a vinyl seat.
    const cloth = once('cotton', () => {
      const g = new T.PlaneGeometry(1, 1, 36, 42),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i),
          t = 0.5 - p.getY(i),
          f = Math.sin(31 * u + t * 1.9) + 0.44 * Math.sin(59 * u - 3 * t);
        const a = (t - 0.44) * 17;
        const low = Math.max(0, a);
        const x = u * (0.37 - 0.052 * t) + 0.024 * Math.sin(t * 6.28) + t * t * 0.019 * f;
        const y =
          0.597 -
          Math.max(0, t - 0.447) * 0.735 -
          0.022 * (1 - Math.cos(Math.min(1.57, low))) +
          0.009 * f -
          0.064 * u * t +
          0.017 * t * Math.sin(u * 19);
        const z =
          0.197 + Math.min(0, t - 0.44) * 0.78 + 0.036 * Math.sin(Math.min(1.57, low)) + 0.021 * f * t;
        p.setXYZ(i, x, y, z);
      }
      g.computeVertexNormals();
      return g;
    });
    root = 'shirt';
    local(1.092, 0, 0.568, -0.087, () => add('w', 'label:cloth', white, 0, 0, 0, 1, 1, 1, 0, cloth, false));
    root = 'front';
  }
  // The old laundromat's soda fountain. Reuse the room's material batches.
  function fountain() {
    // Green, honey and claret glass on two rows of backlit oak shelving.
    const bottles = [0x157765, 0x6f3318, 0xa4691d, 0x244c3f, 0x772639];
    for (let row = 0; row < 2; row++) {
      const y = 1.154 + row * 0.392;
      for (let bay = 0; bay < 4; bay++) {
        const x = (bay - 1.5) * 0.65;
        litPrint('cubby', x, y + 0.175, -4.42, 0.616, 0.351);
        panel('litEdge', 0xffb05e, x, y + 0.015, -4.27, 0.613, 0.019);
        panel('glow', 0xff923a, x, y + 0.346, -4.16, 0.613, 0.007);
        for (let i = 0; i < 5; i++) {
          const n = 5 * bay + i + row * 2;
          const c = bottles[(i + bay * 2 + row) % bottles.length];
          const bx = x + (i - 2) * 0.115;
          const h = 0.164 + 0.033 * Math.sin(n * 2.7);
          const z = -4.173 - (n % 2) * 0.025;
          drum('paint', c, bx, y + h / 2, z, 0.044, h, 0, 0.044, 7);
          drum('paint', c, bx, y + h + 0.02, z, 0.018, 0.04, 0, 0.044, 7);
          drum('paint', c, bx, y + h + 0.077, z, 0.018, 0.074, 0, 0.018, 7);
          panel('glow', n % 2 ? 0xffb96d : 0x81d4be, bx, y + h + 0.111, z + 0.019, 0.038, 0.012);
          panel('paper', n % 3 ? ivory : red, bx, y + h / 2, z + 0.045, 0.065, 0.078);
          panel('glow', n % 3 ? 0xd56128 : 0xffcf89, bx, y + h / 2, z + 0.046, 0.045, 0.014);
          panel('glow', 0xc69055, bx + 0.034, y + h / 2, z + 0.036, 0.003, h * 0.82);
        }
      }
    }
    // Ground the free-standing props on the worn oak top. One transparent
    // batch catches the TV, zines, dispenser, coasters, lamp and register.
    const contact = (x, z, w, d) => panel('contact', white, x, 0.977, z, w, d, -H);
    contact(-1.388, -3.576, 0.98, 0.86);
    contact(-0.665, -3.444, 0.61, 0.61);
    contact(0, -3.42, 1.03, 0.604);
    contact(0.709, -3.356, 0.42, 0.42);
    contact(1.361, -3.428, 0.96, 0.61);
    // Brass swan necks, porcelain handles, color-coded levers and drip tray.
    const brass = 0xf3b863;
    local(0, 0.976, -3.52, 0, () => {
      box('metal', steel, 0, 0.009, 0.156, 0.63, 0.018, 0.255);
      for (let i = -8; i <= 8; i++) box('rubber', dark, i * 0.033, 0.019, 0.156, 0.014, 0.002, 0.22);
      for (const x of [-0.246, 0.246]) {
        drum('metal', brass, x, 0.024, 0, 0.082, 0.049);
        drum('metal', brass, x, 0.202, 0, 0.042, 0.362);
        drum('glow', 0xff9728, x, 0.08, 0, 0.045, 0.011);
      }
      bar('metal', brass, [-0.325, 0.36, 0], [0.325, 0.36, 0], 0.055, 16);
      for (const [i, color] of [0xff7238, 0xffb13a, 0x46c08d].entries()) {
        const x = (i - 1) * 0.177;
        drum('metal', brass, x, 0.36, 0.092, 0.028, 0.161, H);
        bar('metal', brass, [x, 0.36, 0.16], [x, 0.285, 0.18], 0.012);
        drum('metal', steel, x, 0.43, 0.146, 0.012, 0.123);
        drum('paint', ivory, x, 0.498, 0.146, 0.032, 0.097, 0, 0.023, 12);
        drum('glow', color, x, 0.565, 0.146, 0.047, 0.052, H, 0.047, 14);
        drum('metal', brass, x, 0.565, 0.145, 0.051, 0.042, H, 0.051, 14);
      }
    });
    // Two egg creams on coasters. The front highlight catches the sign.
    for (const x of [-0.982, 0.481]) {
      const z = x < 0 ? -3.235 : -3.3;
      contact(x, z, 0.242, 0.242);
      drum('paper', ivory, x, 0.979, z, 0.075, 0.006);
      drum('metal', steel, x, 0.992, z, 0.039, 0.021);
      drum('glow', x < 0 ? 0xba6531 : 0xe19333, x, 1.064, z, 0.053, 0.131, 0, 0.039, 14);
      drum('glow', 0xffe7bf, x, 1.147, z, 0.054, 0.036, 0, 0.053, 14);
      bar('glow', 0xffdda3, [x + 0.026, 1.007, z + 0.033], [x + 0.037, 1.126, z + 0.04], 0.002, 5);
      bar('paint', red, [x, 1.148, z], [x - 0.043, 1.255, z], 0.004, 6);
    }
    // Keep the aisle and register clear, with a brass rail below the counter.
    bar('metal', brass, [-1.91, 0.184, -2.969], [1.91, 0.184, -2.969], 0.027);
    for (const x of [-1.84, -0.61, 0.61, 1.84])
      bar('metal', brass, [x, 0.184, -2.969], [x, 0.045, -3.16], 0.019);
    for (const x of [-1.26, 1.33]) {
      const z = -2.534;
      drum('metal', iron, x, 0.043, z, 0.076, 0.08, 0, 0.239);
      drum('metal', brass, x, 0.336, z, 0.039, 0.582);
      drum('oak', wood, x, 0.616, z, 0.211, 0.057);
      drum('metal', brass, x, 0.649, z, 0.211, 0.012);
      drum('vinyl', red, x, 0.682, z, 0.196, 0.06, 0, 0.214);
    }
  }

  function rear() {
    walls(-3.22, 2.76, 'end');
    panel('brick', 0xd58670, 0, 1.61, -4.6, 5.83, 3.22);
    // Back counter, illuminated sign, VU meters, stock cubbies and sleeves.
    box('oak', 0x805238, 0, 0.455, -3.58, 3.984, 0.904, 0.772, 0.014);
    for (let j = -16; j <= 16; j++) {
      box('oak', j % 2 ? 0x573322 : 0x71462c, 0.116 * j, 0.44, -3.185, 0.11, 0.876, 0.065, 0.006);
    }
    box('oak', 0x9e6947, 0, 0.934, -3.584, 4.153, 0.083, 0.946, 0.022);
    for (let y of [0.04, 0.772, 0.892]) box('metal', gold, 0, y, -3.118, 4.139, 0.027, 0.044);
    box('litEdge', 0xff7730, 0, 0.847, -3.129, 3.97, 0.011, 0.042);
    card('exchange', 0, 0.496, -3.097, 0.965, 0.255, true);
    box('oak', 0x271414, 0, 2.467, -4.457, 4.484, 0.889, 0.093, 0.034);
    for (let n = -7; n <= 7; n++) box('metal', 0x432e27, 0, 2.455 + n * 0.055, -4.398, 4.413, 0.017, 0.036);
    litPrint('neon', 0, 2.468, -4.358, 4.31, 0.858);
    for (const s of [-1, 1]) {
      artwork(s < 0 ? 'kobe' : 'club', s * 2.46, 1.953, -4.507, 0.59, 0.893);
    }
    for (let j = -3; j <= 3; j++) box('oak', wood, j * 0.65, 1.425, -4.314, 0.037, 1.119, 0.446);
    for (let j = 0; j < 3; j++)
      box('oak', 0x8b5231, 0, 1.135 + j * 0.392, -4.312, 3.955, 0.037, 0.465, 0.005);
    for (let j = -3; j < 3; j++)
      for (let k = 0; k < 2; k++) {
        // Leave the outboard record sleeves in place. Retired sleeves and
        // radio still reserve their original UVs in the baked light atlas.
        root = j === -3 || j === 2 ? 'back' : 'reserved';
        for (let r = 0; r < 11; r++) {
          const x = j * 0.65 + 0.05 + 0.055 * r,
            h = 0.228 + 0.041 * Math.sin(j * 8 + 1.48 * r + k),
            y = 1.161 + h * 0.5 + k * 0.393;
          const c = [0x9a4632, 0x8c6a37, 0x2c5353, 0xaeaa77, 0x32425c, 0x623349][(36 + j + k * 7 + r) % 6];
          box('paint', c, x, y, -4.257, 0.052, h, 0.292);
          if ((r + k + j + 4) % 3)
            box('paper', r % 2 ? 0xa48668 : 0x897f73, x, y + 0.031, -4.109, 0.035, 0.085, 0.006);
          box('paint', 0x35221a, x, y + 0.044, -4.105, 0.024, 0.014, 0.003);
        }
      }
    local(-1.388, 0.987, -3.576, 0.2, () => {
      box('paint', 0xcab38f, 0, 0.252, 0, 0.58, 0.504, 0.423, 0.036);
      box('rubber', dark, 0, 0.258, 0.197, 0.512, 0.433, 0.076, 0.029);
      litPrint('specials', 0, 0.261, 0.238, 0.456, 0.343);
      for (const x of [-0.209, 0.205]) drum('metal', 0xdedbbf, x, 0.068, 0.258, 0.014, 0.034, H);
    });
    root = 'reserved';
    local(0.042, 0.993, -3.446, 0, () => retro(0));
    root = 'back';
    local(1.361, 0.994, -3.428, -0.07, () => {
      box('paint', 0x9e8780, 0, 0.14, 0, 0.444, 0.266, 0.419, 0.026);
      box('paint', ivory, 0, 0.302, -0.058, 0.406, 0.202, 0.256, 0.027);
      box('rubber', dark, 0, 0.312, 0.083, 0.304, 0.114, 0.034, 0.004);
      litPrint('digits', 0, 0.315, 0.102, 0.268, 0.076);
      box('rubber', 0x201e25, 0, 0.135, 0.209, 0.378, 0.043, 0.022);
      drum('metal', gold, 0, 0.137, 0.237, 0.015, 0.045, H);
      for (let j = 0; j < 7; j++)
        box('paint', j > 4 ? red : iron, (j - 3) * 0.043, 0.28, 0.161, 0.034, 0.03, 0.063, 0.006);
      drum('metal', steel, -0.415, 0.05, 0.123, 0.075, 0.023, H * 0.01);
      ball('metal', gold, -0.415, 0.088, 0.123, 0.074, 0.058, 0.074);
      drum('metal', iron, -0.415, 0.145, 0.123, 0.02, 0.023);
    });
    for (let k = 0; k < 7; k++) {
      box('paper', ivory, -0.665, 0.994 + 0.035 * k, -3.444, 0.354, 0.03, 0.353);
      decal('spine', -0.665, 0.994 + 0.035 * k, -3.265, 0.349, 0.028);
    }
    drum('metal', gold, 0.709, 1.006, -3.356, 0.107, 0.04);
    bar('metal', gold, [0.709, 1, -3.356], [0.709, 1.542, -3.356], 0.015);
    drum('lamp:shade', white, 0.709, 1.54, -3.356, 0.121, 0.205, 0, 0.204, 32);
    lamp(-1, -3.128);
    lamp(1, -3.128);
  }
  root = 'front';
  front();
  scroll('rain', -1.012, 2.562, -0.05, 0.506, 0.649, 0.16);
  scroll('kobe', 1.034, 2.518, -0.279, 0.462, 0.699, -0.154);
  clutter();
  for (let s of [-1, 1]) {
    local(s * 2.812, 0, 1.025, -s * H, () => {
      artwork(s < 0 ? 'asakusa' : 'kobe', -0.265, 1.839, 0.029, 0.383, 0.552);
      artwork(s < 0 ? 'carp' : 'club', 0.162, 1.949, 0.051, 0.251, 0.398);
      card(s < 0 ? 'exit' : 'rail', -0.058, 2.311, 0.061, 0.617, 0.176);
    });
  }
  root = 'back';
  local(0, 0, -1.89, 0, rear);
  walls(-2.785, 1.89, 'end');
  local(-2.041, 0, -2.883, 1.164, showcase);
  local(1.932, 0, -2.898, -1.147, capsuleBank);
  for (let s of [-1, 1]) {
    lamp(s, -2.776);
    lantern(s * 1.18, -2.928);
  }
  root = 'bay';
  walls(-0.5, 2.68, 'bank');
  for (let s of [-1, 1]) lamp(s, -0.705);
  for (let i = 0; i < 4; i++) {
    const [x, z] = locations[i];
    root = 'seat' + i;
    stool(
      x - Math.sign(x) * (i < 2 ? 0.947 : 0.822),
      z + (i < 2 ? 0.54 : 0.34),
      i === 1 ? 0x292627 : 0x9f4137,
      0.564,
      i % 2 === 0,
    );
    root = 'slot' + i;
    local(x, 0, z, angles[i], () => cabinet(i));
  }
  root = 'soda';
  local(2.078, 0, -1.38, angles[3], drink);
  root = 'spareToys';
  local(2.078, 0, -1.38, angles[3], showcase);
  root = 'sparePrizes';
  local(2.078, 0, -1.38, angles[3], capsuleBank);

  // Pack rectangular patches in deterministic height bins. Project boxes in
  // their own coordinate frame so opposite faces have independent lighting.
  const size = 3072,
    pads = [],
    density = 81,
    margin = 3;
  for (const obj of parts) {
    const { w, h, d, key, kind } = obj;
    if (
      !obj.lit ||
      obj.root === 'soda' ||
      obj.root.startsWith('spare') ||
      ['shine', 'glow', 'city'].includes(key) ||
      key.startsWith('lamp:')
    )
      continue;
    function patch(a, b) {
      let info = null;
      if (a * b > 0.008 && Math.min(a, b) > 0.026) {
        const u = Math.ceil(a * density),
          v = Math.ceil(b * density);
        info = { w: u, h: v, x: 0, y: 0 };
        pads.push(info);
      }
      obj.patches.push(info);
    }
    if (kind === 'b') {
      for (let k = 0; k < 2; k++) patch(d, h);
      for (let k = 0; k < 2; k++) patch(w, d);
      for (let k = 0; k < 2; k++) patch(w, h);
    }
    if (kind === 'p') patch(w, h);
    if (kind === 'side') patch(1.052, 2.1);
    if (kind === 'c') patch(w * PI, h);
    if (kind === 's') patch(w * PI, h * H);
  }
  pads.sort((a, b) => b.h - a.h || b.w - a.w);
  let left = 0,
    top = 0,
    height = 0;
  for (let item of pads) {
    if (left + item.w + margin * 2 > size) {
      top += height;
      left = height = 0;
    }
    item.x = left + margin;
    item.y = top + margin;
    left += item.w + margin * 2;
    height = Math.max(height, item.h + margin * 2);
  }
  if (top + height > size) throw Error('Lighting atlas overflow ' + (top + height));
  function expand(part) {
    const { m, w, h, d, kind, geo, patches } = part;
    const g = geo.clone(),
      { position: p, uv, normal: n } = g.attributes;
    const dst = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      let k = 0,
        u = uv.getX(i),
        v = uv.getY(i);
      if (kind === 'b') {
        k = Math.floor((i * 6) / p.count);
        u = 0.5 + (k < 2 ? p.getZ(i) : p.getX(i));
        v = 0.5 + (k === 2 || k === 3 ? p.getZ(i) : p.getY(i));
      }
      if (kind === 'side') {
        if (n.getX(i) < 0) uv.setX(i, 1 - u);
        // The inner face must not overwrite the outside's light chart.
        if (n.getX(i) * part.outside < 0.95) continue;
      }
      if (kind === 'c' && Math.abs(n.getY(i)) > 0.92) continue;
      const patch = patches[k];
      if (!patch) continue;
      dst[2 * i] = (patch.x + 0.5 + u * (patch.w - 1)) / size;
      dst[2 * i + 1] = (patch.y + 0.5 + v * (patch.h - 1)) / size;
    }
    g.scale(w, h, d);
    g.applyMatrix4(m);
    g.setAttribute('bake', new T.BufferAttribute(dst, 2));
    return g;
  }
  // Fitted pieces are assembled in the cabinet's own frame. They use live
  // lighting and never allocate or repack any of the fixed light charts.
  function assemble(f) {
    const drawn = [];
    extra = drawn;
    try {
      f({
        add,
        box,
        bar,
        ball,
        drum,
        wire,
        ring,
        panel,
        decal,
        litPrint,
        bolt,
        local,
        robot,
        portable,
        retro,
        car,
        observatory,
      });
    } finally {
      extra = null;
    }
    return drawn;
  }
  const fittings = assemble(() => local(0, 0, -1.89, 0, fountain));
  spaces.back.push(...fittings);
  return { parts, spaces, expand, assemble, size, height: top + height, locations, angles, prizes };
};
