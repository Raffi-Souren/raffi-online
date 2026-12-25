// Per-project fabrication. Coordinates are in metres in the cabinet frame.
// The inner chassis carries the baked light. The routed sides, fascia,
// ornaments and bespoke controls are generated from the art for each project.
// Trace the exterior edges of the opaque pixels and mill a beveled backer.
// A two-pixel bleed keeps small lettering connected under the printed face.
// Bound the tracing resolution and complexity even for photographic inputs.
function iconSign(T, img) {
  const scale = Math.min(154 / img.width, 92 / img.height);
  const w = Math.max(1, Math.round(img.width * scale)),
    h = Math.max(1, Math.round(img.height * scale));
  const W = w + 8,
    H = h + 8,
    canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 4, 4, w, h);
  const data = ctx.getImageData(0, 0, W, H).data,
    mask = new Uint8Array(W * H);
  for (let y = 4; y < H - 4; y++)
    for (let x = 4; x < W - 4; x++) {
      const i = y * W + x;
      if (data[4 * i + 3] < 72) continue;
      for (let t = -2; t <= 2; t++) mask.fill(1, i + t * W - 2, i + t * W + 3);
    }
  const edges = new Map();
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!mask[i]) continue;
      if (!mask[i - W]) edges.set(i, i + 1);
      if (!mask[i + 1]) edges.set(i + 1, i + 1 + W);
      if (!mask[i + W]) edges.set(i + 1 + W, i + W);
      if (!mask[i - 1]) edges.set(i + W, i);
    }
  const shapes = [],
    unit = Math.min(0.694 / W, 0.277 / H);
  while (edges.size) {
    const first = edges.keys().next().value,
      outline = [];
    let area = 0,
      i = first,
      prev;
    do {
      const next = edges.get(i);
      if (next === undefined) break;
      edges.delete(i);
      const x = i % W,
        y = Math.floor(i / W);
      area += x * Math.floor(next / W) - y * (next % W);
      if (prev !== next - i) outline.push(new T.Vector2((x - W * 0.5) * unit, (H * 0.5 - y) * unit));
      prev = next - i;
      i = next;
    } while (i !== first);
    if (i === first && outline.length >= 3 && area > 36) shapes.push(new T.Shape(outline));
  }
  if (!shapes.length) return null;
  const width = w * unit,
    height = h * unit;
  const backing =
    shapes.length > 18
      ? new T.RoundedBoxGeometry(width + 0.012, height + 0.012, 0.03, 1, 0.005).translate(0, 0, -0.015)
      : new T.ExtrudeGeometry(shapes, {
          depth: 0.027,
          bevelThickness: 0.001,
          bevelSize: 0.0007,
          bevelSegments: 1,
        }).translate(0, 0, -0.028);
  return { width, height, backing: backing.index ? backing.toNonIndexed() : backing };
}
globalThis.machineShop = function (T, plan, d) {
  return plan.assemble((tools) => {
    const { box, bar, ball, drum, ring, add, bolt, local, litPrint, car, observatory } = tools;
    const H = Math.PI / 2,
      P = Math.PI,
      signs = [-1, 1],
      steel = 0xb9b4a4,
      black = 0x100f17,
      brass = 0xd59a50,
      white = 0xffebca;
    const col = (s) => parseInt(s.slice(1), 16),
      a = col(d.accent),
      b = col(d.second),
      c = col(d.paint),
      rim = col(d.trim),
      ink = col(d.dark);
    const rand = cabinetStudio.random(d.seed);
    const i = d.model,
      depth = [0.422, 0.38, 0.351, 0.404][i],
      y = [0, 0.051, -0.061, 0.022][i],
      top = 2.024 + y;
    const f = d.flare,
      lift = d.rise;
    const sides = plan.spaces['slot' + i].filter((p) => p.kind === 'side');
    const waist = 0.304 + f * 0.74,
      lean = 0.18 + d.round * 0.08;
    const shapePoints = {
      curve: [
        [0.354, 1.068],
        [0.303, 1.143],
        [0.276, 1.29],
        [0.273, 1.438],
        [0.301, 1.596],
        [0.35, 1.685 + y],
      ],
      steps: [
        [0.347, 1.065],
        [0.308, 1.065],
        [0.308, 1.198],
        [0.269, 1.198],
        [0.269, 1.511],
        [0.319, 1.511],
        [0.319, 1.68 + y],
      ],
      arch: [
        [0.32, 1.078],
        [lean, 1.23],
        [0.186, 1.39],
        [0.234, 1.557],
        [0.338, 1.691 + y],
      ],
      sweep: [
        [0.34, 1.07],
        [0.222, 1.15],
        [0.162, 1.28],
        [0.211, 1.47],
        [0.364, 1.689 + y],
      ],
      slope: [
        [0.293, 1.081],
        [0.223, 1.56 + y],
        [0.393, 1.704 + y],
      ],
      spines: [
        [0.352, 1.14],
        [lean, 1.219],
        [0.321, 1.321],
        [lean, 1.424],
        [0.333, 1.524],
        [0.267, 1.65 + y],
      ],
    }[d.profile];
    const points = [
      [-0.425, 0.053],
      [0.311, 0.053],
      [0.362, 0.147],
      [waist, 0.72],
      [0.361, 0.816],
      [0.611, 0.864],
      [0.628, 0.948],
      [0.579, 1.016],
      [0.361, 1.016],
      ...shapePoints,
      [depth + f, 1.754 + y],
      [depth + f, 1.964 + y],
      [depth - 0.022, top + 0.029],
      [-0.135, top + lift * 0.75],
      [-0.39, top + 0.019],
      [-0.445, 1.931 + y],
    ];
    const path = new T.Shape(points.map(([z, h]) => new T.Vector2(-z, h)));
    const side = new T.ExtrudeGeometry(path, {
      depth: 0.026,
      bevelEnabled: true,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      bevelSegments: 1,
    });
    const pos = side.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      side.attributes.uv.setXY(
        j,
        T.MathUtils.clamp((pos.getX(j) + 0.631) / 1.067, 0, 1),
        T.MathUtils.clamp(pos.getY(j) / (top + 0.082), 0, 1),
      );
    }
    side.rotateY(H);
    side.translate(-0.013, 0, 0);
    const edgeStyle = d.profile === 'spines' || d.profile === 'steps';
    const color = d.finish === 'alloy' ? steel : rim;
    for (const s of signs) {
      const plate = add('side', 'label:side' + i, 0xffffff, s * 0.505, 0, 0, 1, 1, 1, 0, side);
      plate.outside = s;
      plate.patches = sides.find((t) => t.outside === s).patches;
      for (let j = 0; j < points.length; j++) {
        const [z, v] = points[j],
          [zz, vv] = points[(j + 1) % points.length];
        bar('paint', c, [s * 0.506, v, z], [s * 0.506, vv, zz], 0.015, 8);
        if (j > 2 && j < points.length - 3) {
          bar(
            edgeStyle ? 'litEdge' : 'metal',
            edgeStyle ? a : color,
            [s * 0.518, v, z],
            [s * 0.518, vv, zz],
            0.0048,
            6,
          );
        }
      }
      // Separate face rails, standoffs, illuminated reveal and numbered fins.
      const rails = d.profile === 'spines' || d.profile === 'slope';
      box('paint', c, s * 0.468, 1.336, 0.314, 0.056, 0.591, 0.048, 0.013, -0.065);
      box('metal', color, s * 0.439, 1.344, 0.339, 0.008, 0.563, 0.012, 0, -0.065);
      for (let u = 0; u < d.flutes; u++) {
        const t = u / (d.flutes - 1),
          h = 1.129 + t * 0.378;
        box(
          rails ? 'litEdge' : 'metal',
          rails ? a : rim,
          s * 0.47,
          h,
          0.343 - (h - 1.32) * 0.067,
          0.038,
          0.01 + f * 0.045,
          0.008,
          0.002,
        );
      }
      for (const t of signs) bolt(s * 0.469, 1.335 + 0.254 * t, 0.348 - 0.017 * t, 1.11);
      local(0, 1.871 + y, depth + 0.062, 0, () => {
        if (d.style === 'arena') {
          box('metal', brass, s * 0.507, 0, 0, 0.078, 0.323, 0.071, 0.016);
          for (let k = -2; k <= 2; k++)
            drum('shine', 0xffe1ab, s * 0.507, k * 0.061, 0.043, 0.018, 0.02, H);
          box('paint', c, 0, 0.143 * s, 0, 0.96, 0.046, 0.07, 0.005);
          for (let k = -9; k <= 9; k++)
            drum('shine', 0xffc459, k * 0.05, 0.143 * s, 0.04, 0.009, 0.018, H, 0.009, 8);
        } else if (d.style === 'studio') {
          box('oak', 0xaf6329, s * 0.509, 0, -0.009, 0.094, 0.302, 0.129, 0.024);
          box('metal', brass, 0, s * 0.136, 0.018, 0.974, 0.018, 0.014);
          for (let t of signs) bolt(s * 0.511, t * 0.11, 0.068, 1.5);
          for (let j = -3; j <= 3; j++) box('rubber', ink, s * 0.503, 0.022 * j, 0.06, 0.046, 0.006, 0.008);
        } else if (d.style === 'orbit') {
          box('paint', c, s * 0.499, 0, -0.004, 0.09, 0.266, 0.093, 0.034);
          for (let j = 0; j < 12; j++) {
            const path = (t) => [
              s * (0.453 + 0.089 * Math.sin((t * P) / 12)),
              0.134 * Math.cos((t * P) / 12),
              0.051,
            ];
            bar('litEdge', j % 4 ? b : a, path(j), path(j + 1), 0.009);
          }
          box('metal', rim, 0, 0.134 * s, 0.049, 0.937, 0.018, 0.016, 0.004);
        } else if (d.style === 'pixel') {
          for (let j = -2; j <= 2; j++) {
            const x = s * (0.473 + (j % 2 ? 0.015 : 0));
            box('paint', j % 2 ? c : a, x, 0.065 * j, 0, 0.076, 0.063, 0.096, 0.004);
            box('litEdge', j % 2 ? a : rim, x, 0.065 * j, 0.051, 0.044, 0.012, 0.008);
          }
        } else {
          box('paint', c, s * 0.507, 0, -0.017, 0.064, 0.305, 0.076, 0.012);
          box('litEdge', a, s * 0.503, 0, 0.024, 0.014, 0.218, 0.011);
        }
      });
      if (rails) {
        for (let j = 0; j < 3; j++) {
          const xx = s * (0.468 - j * 0.034);
          local(
            xx,
            top + 0.037,
            0.302,
            0,
            () =>
              box('metal', j % 2 ? rim : a, 0, 0, 0, 0.021, 0.052 + (3 - j) * lift * 0.49, 0.201, 0.007),
            -0.31,
          );
        }
      }
      // Project-dependent cut-outs and hardware at the kick panel and bezel.
      if (d.controls === 'wheel') {
        box('metal', steel, s * 0.387, 0.535, 0.363, 0.146, 0.473, 0.034, 0.014);
        for (let j = 0; j < 8; j++)
          box('rubber', ink, s * 0.388, 0.345 + j * 0.052, 0.391, 0.123, 0.026, 0.029, 0.004, -0.28);
        for (let j = 0; j < 2; j++)
          bar(
            'paint',
            j ? a : ink,
            [s * (0.414 + j * 0.049), 0.138, 0.395],
            [s * (0.414 + j * 0.049), 0.836, 0.395],
            0.017,
          );
        {
          local(
            s * 0.233,
            0.145,
            0.471,
            0,
            () => {
              box('metal', black, 0, 0, 0, 0.171, 0.059, 0.289, 0.015);
              for (let t = -3; t <= 3; t++) box('metal', steel, 0, 0.032, t * 0.031, 0.128, 0.013, 0.012);
            },
            0.506,
          );
        }
      } else if (['mix', 'piano', 'dials', 'pads'].includes(d.controls)) {
        box('paint', ink, s * 0.413, 0.504, 0.363, 0.133, 0.571, 0.029, 0.008);
        for (let j = 0; j < 3; j++) {
          const h = 0.33 + j * 0.158;
          drum('rubber', black, s * 0.413, h, 0.384, 0.058, 0.019, H);
          ring('metal', rim, s * 0.413, h, 0.397, 0.055, 0.0035);
          ball('paint', a, s * 0.413, h, 0.405, 0.026, 0.026, 0.01);
        }
        for (let j = 0; j < 9; j++)
          box(
            'litEdge',
            j > 6 ? b : a,
            0.471 * s,
            1.117 + j * 0.047,
            0.358 - (j * 0.047 - 0.217) * 0.067,
            0.053,
            0.012,
            0.008,
          );
      } else if (['curve', 'arch'].includes(d.profile)) {
        for (let k = 0; k < 2; k++) {
          const x = s * (0.444 - k * 0.036);
          bar(k ? 'metal' : 'paint', k ? rim : c, [x, 0.232, 0.369], [x, 0.657, 0.369], 0.017);
          for (let j = 0; j < 8; j++) {
            const t = (P * j) / 16,
              u = (P * (j + 1)) / 16,
              r = 0.104 - k * 0.036;
            bar(
              k ? 'metal' : 'litEdge',
              k ? rim : a,
              [s * (0.34 + r * Math.cos(t)), 0.657 + r * Math.sin(t), 0.369],
              [s * (0.34 + r * Math.cos(u)), 0.657 + r * Math.sin(u), 0.369],
              0.009,
            );
          }
        }
        for (let j = 0; j < 3; j++) {
          let h = 1.152 + j * 0.183;
          drum('metal', color, 0.47 * s, h, 0.361 - (h - 1.34) * 0.068, 0.034, 0.041, H);
          drum('litEdge', a, 0.47 * s, h, 0.384 - (h - 1.34) * 0.068, 0.017, 0.011, H);
        }
      } else if (d.profile === 'steps' || d.profile === 'spines') {
        for (let j = 0; j < 9; j++) {
          const w = 0.035 + 0.094 * d.bands[s === 1 ? j : 11 - j];
          box(
            'paint',
            j % 2 ? a : c,
            s * (0.468 - w * 0.5),
            0.347 + j * 0.05,
            0.376,
            w,
            0.038,
            0.066,
            0.009,
          );
          box('litEdge', j % 3 ? a : b, s * (0.473 - w), 0.347 + j * 0.05, 0.412, 0.011, 0.025, 0.009);
        }
      } else {
        for (let j = 0; j < d.stripes; j++) {
          const x = s * (0.463 - 0.026 * j),
            end = 0.777 - f * j;
          bar(
            j === 1 ? 'litEdge' : 'paint',
            j === 0 ? rim : j === 1 ? a : c,
            [x, 0.371, 0.371],
            [x, end, 0.371],
            0.008,
          );
          bar('paint', j ? b : c, [x, end, 0.371], [x - s * 0.06, end + 0.057, 0.371], 0.008);
        }
      }
      box('metal', rim, s * 0.405, 0.147, 0.354, 0.116, 0.009, 0.013);
    }
    // A curved, wedged or stepped illuminated marquee cap. Its contour follows
    // a low-resolution scan of the actual artwork from left to right.
    function ridge(x) {
      const u = Math.abs(x * 2);
      return d.profile === 'steps'
        ? Math.floor((1 - u) * 4) * 0.25
        : d.profile === 'slope'
          ? x + 0.5
          : d.profile === 'spines'
            ? Math.abs(Math.sin(x * P * 3))
            : d.profile === 'arch'
              ? Math.sqrt(Math.max(0, 1 - u * u))
              : Math.pow(1 - u * u, 2);
    }
    let prev;
    for (let j = 0; j < 12; j++) {
      const x = j / 11 - 0.5;
      const h = lift * (ridge(x) * 0.74 + 0.31 * d.bands[j] + 0.18);
      const now = [x, top + 0.034 + h, depth - 0.018];
      box(
        'paint',
        j % 2 && edgeStyle ? c : ink,
        x,
        top + 0.011 + h * 0.5,
        depth - 0.055,
        0.09,
        h + 0.029,
        0.09,
        0.004,
      );
      if (prev) {
        bar('metal', color, prev, now, 0.012);
        bar(
          'litEdge',
          j % 4 === 0 ? b : a,
          [prev[0], prev[1] - 0.008, depth - 0.003],
          [now[0], now[1] - 0.008, depth - 0.003],
          0.005,
        );
      }
      prev = now;
    }
    box('metal', color, 0, 1.735 + y, depth + 0.03, 0.978, 0.011, 0.04);
    box('litEdge', a, 0, 1.741 + y, depth + 0.052, 0.88, 0.008, 0.007);
    const y0 = top + 0.042;
    box('paint', ink, 0, y0, 0, 0.816, 0.042, 0.34, 0.012);
    box('metal', rim, 0, y0 + 0.024, 0, 0.751, 0.014, 0.302, 0.004);
    const cap = y0 + 0.031,
      plinth = 0.052 + lift * 0.33;
    box('paint', ink, 0, cap + plinth * 0.5, 0.084, 0.699, plinth, 0.205, 0.009);
    box('metal', color, 0, cap + plinth, 0.084, 0.726, 0.018, 0.234, 0.005);
    local(0, cap + plinth + 0.009, 0.095, 0, () => crown());
    if (!['keys', 'wheel', 'sticks'].includes(d.controls)) hardware();

    function hardware() {
      const knob = (x, z, r, color, h = 0.036) => {
        drum('rubber', black, x, 1.005, z, r + 0.006, 0.018);
        drum('paint', color, x, 1.008 + h * 0.5, z, r, h);
        drum('metal', steel, x, 1.009 + h, z, r * 0.88, 0.004);
        box('paint', black, x, 1.013 + h, z - r * 0.32, 0.006, 0.004, r * 0.66);
      };
      function key(x, z, color) {
        box('rubber', black, x, 1.006, z, 0.083, 0.017, 0.069, 0.008);
        box('paint', color, x, 1.019, z, 0.071, 0.017, 0.058, 0.006);
        box('litEdge', color, x, 1.028, z - 0.014, 0.053, 0.003, 0.008);
      }
      if (d.controls === 'solo') {
        drum('rubber', black, -0.233, 1.017, 0.436, 0.083, 0.041);
        drum('metal', steel, -0.233, 1.081, 0.436, 0.011, 0.119);
        ball('paint', a, -0.233, 1.161, 0.436, 0.051);
        for (let t = 0; t < 6; t++)
          knob(
            0.083 + (t % 3) * 0.111,
            0.417 + Math.floor(t / 3) * 0.095 - 0.044 * Math.sin(t % 3),
            0.037,
            t % 2 ? a : b,
            0.014,
          );
      } else if (d.controls === 'piano') {
        for (let j = 0; j < 20; j++) {
          const x = (j - 9.5) * 0.04;
          box('paint', white, x, 1.011, 0.467, 0.038, 0.036, 0.183, 0.003, 0.06);
          if (j < 19 && j % 7 !== 2 && j % 7 !== 6)
            box('rubber', ink, x + 0.02, 1.038, 0.428, 0.024, 0.026, 0.114, 0.003, 0.06);
        }
        for (let j = 0; j < 6; j++)
          knob((j < 3 ? -0.361 : 0.173) + (j % 3) * 0.089, 0.31, 0.024, j % 2 ? a : ink);
      } else if (d.controls === 'mix') {
        for (const s of signs) {
          drum('metal', rim, 0.278 * s, 1.026, 0.424, 0.134, 0.033);
          drum('rubber', black, 0.278 * s, 1.048, 0.424, 0.123, 0.013);
          for (let j = 1; j < 4; j++)
            ring('metal', 0x493439, 0.278 * s, 1.057, 0.424, 0.052 + j * 0.016, 0.0015, H);
          drum('litEdge', s === 1 ? a : b, 0.278 * s, 1.059, 0.424, 0.043, 0.005);
        }
        for (let j = -2; j <= 2; j++) {
          box('rubber', black, j * 0.048, 1.01, 0.45, 0.014, 0.011, 0.152);
          box('paint', j % 2 ? b : a, j * 0.048, 1.027, 0.41 + 0.092 * rand(), 0.034, 0.033, 0.037, 0.004);
        }
      } else if (d.controls === 'ball') {
        ring('metal', rim, 0, 1.018, 0.438, 0.095, 0.014, H);
        ball('paint', a, 0, 1.015, 0.438, 0.095);
        for (const s of signs)
          for (let t = 0; t < 3; t++)
            knob(s * (0.196 + t * 0.084), 0.44 + 0.034 * Math.sin(t * 2), 0.032, t === 0 ? b : a, 0.013);
      } else if (d.controls === 'pads') {
        // Keep the front row behind the glass ledge on the left corner.
        for (let j = -3; j <= 3; j++)
          for (let k = 0; k < 3; k++)
            key(j * 0.103, 0.341 + k * 0.076, [a, b, rim, c][Math.floor(rand() * 4)]);
        for (let s of signs) knob(0.412 * s, 0.422, 0.039, rim);
      } else {
        for (let j = -2; j <= 2; j++)
          knob(j * 0.171, 0.427, j === 0 ? 0.094 : 0.056, j === 0 ? a : b, 0.075 - 0.008 * Math.abs(j));
      }
    }
    function crown() {
      if (d.icon) {
        const { width, height, backing } = d.icon;
        const y = height * 0.5 + 0.052;
        for (const s of signs) {
          box('metal', steel, s * width * 0.31, y * 0.5, -0.025, 0.015, y, 0.013);
          for (let j = 0; j < 3; j++) {
            const x = s * (width * 0.5 + 0.038 + j * 0.033),
              h = 0.043 + height * 0.56 * d.bands[s === 1 ? 9 + j : j];
            box('paint', c, x, h * 0.5, 0, 0.023, h, 0.083, 0.003);
            box('litEdge', j % 2 ? b : a, x, h, 0.046, 0.023, 0.014, 0.009);
          }
        }
        add('icon', 'metal', a, 0, y, 0.036, 1, 1, 1, 0, backing);
        tools.panel('iconFace', 0xffffff, 0, y, 0.037, width, height);
        return;
      }
      if (d.emblem?.length) {
        for (const part of d.emblem) {
          const [x, y, z] = part.at,
            [w, h, depth] = part.size,
            color = col(part.color);
          const key = part.surface || 'paint';
          local(
            x,
            y,
            z,
            ((part.turn || 0) * P) / 180,
            () => {
              if (part.shape === 'ball') ball(key, color, 0, 0, 0, w / 2, h / 2, depth / 2);
              else if (part.shape === 'ring') ring(key, color, 0, 0, 0, w / 2, h / 2);
              else if (part.shape === 'drum') drum(key, color, 0, 0, 0, w / 2, h, 0, depth / 2);
              else box(key, color, 0, 0, 0, w, h, depth, Math.min(0.009, w / 5, h / 5, depth / 5));
            },
            ((part.tilt || 0) * P) / 180,
            ((part.roll || 0) * P) / 180,
          );
        }
        return;
      }
      const height = 0.279 + rand() * 0.057;
      switch (d.crown) {
        case 'road':
          car(0);
          for (const s of signs) {
            bar('metal', steel, [s * 0.285, 0, 0.018], [s * 0.323, 0.32, 0.018], 0.007);
            for (let k = 0; k < 4; k++)
              for (let j = 0; j < 5; j++)
                box(
                  'paint',
                  (k + j) % 2 ? ink : rim,
                  s * (0.336 + j * 0.03),
                  0.301 - k * 0.03,
                  0.019 + 0.014 * Math.sin(j),
                  0.031,
                  0.031,
                  0.009,
                );
          }
          break;
        case 'orbit':
          observatory(0);
          for (let t = 0; t < 4; t++)
            ball(
              'litEdge',
              t % 2 ? a : b,
              0.153 * Math.sin(t * 1.7),
              0.198 + 0.153 * Math.cos(t * 1.7),
              0.039,
              0.018,
            );
          break;
        case 'hoops': {
          box('paint', ivory(), 0, 0.192, -0.057, 0.467, 0.297, 0.032, 0.012);
          for (const s of signs) {
            box('paint', a, 0.219 * s, 0.192, -0.032, 0.018, 0.283, 0.021);
            box('paint', a, 0, 0.192 + 0.138 * s, -0.032, 0.449, 0.018, 0.021);
            box('paint', ink, s * 0.081, 0.173, -0.023, 0.013, 0.119, 0.009);
            box('paint', ink, 0, 0.173 + s * 0.056, -0.023, 0.169, 0.012, 0.01);
          }
          ring('paint', 0xe93b0c, 0, 0.174, 0.069, 0.116, 0.011, H);
          for (let k = 0; k < 12; k++) {
            let t = (k * P) / 6;
            for (let s of signs)
              bar(
                'paint',
                white,
                [0.112 * Math.cos(t), 0.17, 0.069 + 0.112 * Math.sin(t)],
                [0.066 * Math.cos(t + s * 0.81), 0.039, 0.069 + 0.066 * Math.sin(t + s * 0.81)],
                0.0019,
                5,
              );
          }
          ball('paint', 0xed6822, 0.13, 0.299, 0.089, 0.084);
          for (let j = 0; j < 3; j++)
            local(0.13, 0.299, 0.089, j * 1.037, () => ring('rubber', ink, 0, 0, 0, 0.084, 0.0028), 0.62);
          break;
        }
        case 'gridiron':
          for (let s of signs) {
            local(0.3 * s, 0, 0, 0, () => {
              bar('paint', 0xffcc42, [0, 0, 0], [0, 0.126, 0], 0.011);
              box('paint', 0xffcc42, 0, 0.122, 0, 0.194, 0.019, 0.02);
              for (const q of signs) box('paint', 0xffcc42, q * 0.088, 0.224, 0, 0.017, 0.214, 0.017);
            });
          }
          local(
            0,
            0.152,
            0.03,
            0,
            () => {
              ball('paint', 0x963b1b, 0, 0, 0, 0.191, 0.105, 0.105);
              for (let s of signs)
                local(0.122 * s, 0, 0, H, () => ring('paint', white, 0, 0, 0, 0.081, 0.008));
              box('paint', white, 0, 0, 0.104, 0.125, 0.009, 0.008);
              for (let j = -3; j <= 3; j++) box('paint', white, 0.016 * j, 0, 0.105, 0.006, 0.044, 0.008);
            },
            0,
            0.37,
          );
          drum('metal', brass, 0, 0.028, 0, 0.096, 0.059, 0, 0.134);
          break;
        case 'rink':
          for (const s of signs) {
            bar('oak', 0xd58638, [s * 0.321, 0.351, 0], [s * 0.033, 0.046, 0], 0.016);
            box('paint', 0x232332, s * 0.121, 0.046, 0, 0.196, 0.067, 0.044, 0.012);
            bar('paint', a, [s * 0.321, 0.351, 0], [s * 0.26, 0.286, 0], 0.019);
            for (let t = 0; t < 4; t++)
              box('paint', white, s * (0.153 + 0.015 * t), 0.046, 0, 0.007, 0.069, 0.046);
          }
          local(
            0,
            0.091,
            0.1,
            0,
            () => {
              drum('rubber', black, 0, 0, 0, 0.137, 0.083, H);
              ring('paint', white, 0, 0, 0.043, 0.101, 0.006);
              drum('paint', a, 0, 0, 0.044, 0.069, 0.004, H);
              for (let i = -1; i <= 1; i++)
                box('litEdge', rim, i * 0.026, 0, 0.048, 0.014, 0.074 - Math.abs(i) * 0.036, 0.006);
            },
            -0.55,
          );
          break;
        case 'net':
          for (const s of signs) drum('paint', a, 0.293 * s, 0.127, 0, 0.014, 0.278);
          for (let k = -9; k <= 9; k++) box('metal', steel, 0.031 * k, 0.164, 0, 0.002, 0.159, 0.004);
          for (let k = -3; k <= 3; k++)
            box(
              k === 3 ? 'litEdge' : 'metal',
              white,
              0,
              0.164 + 0.026 * k,
              0,
              0.572,
              k === 3 ? 0.012 : 0.003,
              0.003,
            );
          ball('paint', 0xfbd255, 0.031, 0.223, 0.103, 0.108);
          for (let k = 0; k < 3; k++)
            local(
              0.031,
              0.223,
              0.103,
              0.29,
              () => ring('paint', k ? 0x2740ab : white, 0, 0.037, 0, 0.101, 0.01, H),
              0,
              (k * 2 * P) / 3,
            );
          break;
        case 'gate':
          for (const s of signs) {
            bar('paint', 0xd73318, [0.222 * s, 0, 0], [0.188 * s, 0.34, 0], 0.024);
            drum('metal', ink, 0.22 * s, 0.031, 0, 0.037, 0.06);
            bar('oak', 0x361d22, [0, 0.302, 0], [s * 0.254, 0.308, 0], 0.026);
            bar('oak', 0x361d22, [s * 0.254, 0.308, 0], [s * 0.351, 0.333, 0], 0.026);
            drum('shine', 0xff9243, 0.29 * s, 0.216, 0, 0.038, 0.103);
            for (const j of signs) drum('metal', ink, 0.29 * s, 0.216 + j * 0.056, 0, 0.029, 0.018);
            box('metal', brass, s * 0.29, 0.297, 0, 0.008, 0.068, 0.008);
          }
          for (const y of [0.204, 0.27]) box('paint', 0xd73318, 0, y, 0, 0.605, 0.026, 0.052);
          box('metal', 0x351b22, 0, 0.24, 0.026, 0.065, 0.109, 0.018);
          box('metal', brass, 0, 0.24, 0.037, 0.04, 0.075, 0.01);
          break;
        case 'water':
          drum('paint', a, 0, 0.031, 0, 0.186, 0.061, 0, 0.217);
          drum('metal', brass, 0, 0.065, 0, 0.185, 0.009);
          for (let k = 0; k < 7; k++) {
            const x = 0.091 * (k - 3),
              h = 0.07 + 0.031 * rand() + 0.071 * (3 - Math.abs(k));
            ball('paint', k % 2 ? a : 0x328ed9, x, h, 0, 0.052, 0.076, 0.059);
            drum('paint', k % 2 ? a : 0x328ed9, x, h + 0.071, 0, 0.002, 0.079, 0, 0.051);
            ball('litEdge', white, x + 0.021, h + 0.021, 0.048, 0.011, 0.022, 0.008);
          }
          break;
        case 'dice':
          for (const s of signs)
            local(
              0.126 * s,
              0.151,
              0,
              0.46 * s,
              () => {
                box('paint', s > 0 ? 0xae2124 : white, 0, 0, 0, 0.236, 0.236, 0.236, 0.026);
                for (let i = -1; i < 2; i++)
                  for (let j of signs) {
                    drum('paint', s > 0 ? white : ink, j * 0.053, i * 0.064, 0.12, 0.017, 0.009, H);
                    drum('paint', s > 0 ? white : ink, 0.063 * j, 0.12, 0.063 * j, 0.017, 0.009);
                  }
                local(0, 0, 0, -s * H, () =>
                  drum('paint', s > 0 ? white : 0xcb2122, 0, 0, 0.119, 0.047, 0.012, H),
                );
              },
              0.145,
              -0.19 * s,
            );
          break;
        case 'pitch':
        case 'racket':
          for (const s of signs) {
            local(
              0.29 * s,
              0.19,
              0.045,
              0,
              () => {
                if (d.crown === 'racket') {
                  ring('paint', a, 0, 0, 0, 0.112, 0.013);
                  for (let j = -4; j <= 4; j++) {
                    let h = Math.sqrt(0.0118 - j * j * 0.0004);
                    box('metal', rim, j * 0.02, 0, 0, 0.003, 2 * h, 0.003);
                    box('metal', rim, 0, j * 0.02, 0.002, 2 * h, 0.003, 0.003);
                  }
                  box('rubber', ink, 0, -0.15, 0, 0.036, 0.123, 0.03);
                } else {
                  box('metal', steel, 0, -0.047, 0, 0.022, 0.3, 0.021);
                  box('metal', ink, 0, 0.04, 0, 0.189, 0.149, 0.049, 0.007);
                  for (let j = 0; j < 4; j++)
                    for (let t = -1; t < 2; t++)
                      drum('shine', white, (j - 1.5) * 0.041, 0.041 + t * 0.04, 0.031, 0.014, 0.015, H);
                }
              },
              0,
              -s * 0.39,
            );
          }
          ball('paint', d.crown === 'racket' ? 0xc9f357 : ivory(), 0, 0.117, 0, 0.123);
          for (let t = 0; t < 5; t++)
            local(
              0,
              0.117,
              0,
              0,
              () =>
                drum(
                  'rubber',
                  d.crown === 'pitch' ? 0x192538 : white,
                  0,
                  0.091,
                  0.077,
                  0.032,
                  0.009,
                  H - 0.82,
                  0.032,
                  5,
                ),
              0,
              t * P * 0.4,
            );
          break;
        case 'vinyl':
          for (let k = -1; k < 2; k++)
            local(k * 0.192, 0.151, k === 0 ? 0.043 : 0, 0, () => {
              drum('rubber', black, 0, 0, 0, 0.162, 0.021, H);
              for (let v = 1; v <= 4; v++) ring('metal', 0x494755, 0, 0, 0.012, 0.062 + 0.021 * v, 0.002);
              drum('litEdge', k === 0 ? a : b, 0, 0, 0.015, 0.063, 0.008, H);
              drum('metal', steel, 0, 0, 0.02, 0.011, 0.009, H);
            });
          break;
        case 'lens':
        case 'reel':
          box('paint', c, 0, 0.124, 0, 0.491, 0.235, 0.176, 0.027);
          if (d.crown === 'lens') {
            box('metal', steel, 0, 0.218, 0, 0.504, 0.058, 0.182, 0.007);
            box('paint', ink, 0.062, 0.274, 0, 0.168, 0.065, 0.121, 0.009);
            drum('metal', steel, -0.143, 0.26, 0, 0.044, 0.034);
            for (let j = 0; j < 5; j++)
              drum('metal', j % 2 ? rim : ink, 0, 0.132, 0.11 + 0.018 * j, 0.116 - 0.006 * j, 0.019, H);
            ball('paint', 0x122754, 0, 0.132, 0.192, 0.076, 0.076, 0.026);
            ring('litEdge', a, 0, 0.132, 0.213, 0.053, 0.003);
          } else {
            for (const s of signs) {
              drum('metal', rim, 0.117 * s, 0.263, 0.096, 0.11, 0.033, H);
              for (let j = 0; j < 6; j++)
                drum(
                  'rubber',
                  ink,
                  0.117 * s + 0.064 * Math.cos((j * P) / 3),
                  0.263 + 0.064 * Math.sin((j * P) / 3),
                  0.117,
                  0.022,
                  0.012,
                  H,
                );
            }
            bar('metal', steel, [0.214, 0.11, 0], [0.381, 0.11, 0], 0.071);
          }
          break;
        case 'sail':
          box('oak', 0xba7538, 0, 0.051, 0.018, 0.514, 0.092, 0.196, 0.028);
          for (const s of signs) {
            bar('metal', brass, [s * 0.132, 0, 0.033], [s * 0.311, 0.126, 0.033], 0.049);
            bar('metal', brass, [s * 0.104, 0, 0], [s * 0.104, 0.353, 0], 0.008);
            for (let j = 0; j < 7; j++)
              box(
                'paint',
                s === 1 ? a : rim,
                s * (0.112 - 0.009 * j),
                0.133 + 0.028 * j,
                0.022,
                0.182 - 0.021 * j,
                0.029,
                0.026,
                0.002,
              );
            box('paint', b, 0.104 * s + 0.036, 0.329, 0.007, 0.082, 0.04, 0.012);
          }
          break;
        case 'garden':
          drum('paint', a, 0, 0.045, 0, 0.149, 0.086, 0, 0.097);
          bar('oak', 0x97442a, [0, 0.069, 0], [-0.062, 0.266, 0.01], 0.023);
          for (let j = 0; j < 5; j++) {
            const x = Math.sin(j * 2.51) * 0.173,
              h = 0.17 + 0.035 * j;
            bar('oak', 0x65342a, [0, 0.12, 0], [x, h, 0.021], 0.011);
            ball('paint', j % 2 ? 0x536c38 : 0x1a6249, x, h, 0, 0.118, 0.043, 0.088);
          }
          break;
        case 'signal':
          drum('paint', ink, 0, 0.026, 0, 0.106, 0.052);
          bar('metal', steel, [0, 0.04, 0], [0.015, 0.154, 0], 0.025);
          local(
            0,
            0.152,
            0,
            0,
            () => {
              drum('metal', rim, 0, 0, 0, 0.173, 0.11, 0, 0.039, 16);
              drum('paint', a, 0, 0.055, 0, 0.17, 0.007, 0, 0.17, 16);
              ring('litEdge', b, 0, 0.061, 0, 0.168, 0.005, H);
              for (const s of signs) bar('metal', steel, [s * 0.158, 0.061, 0], [0, 0.18, 0], 0.005);
              ball('litEdge', rim, 0, 0.179, 0, 0.026);
            },
            0.686,
            -0.54,
          );
          break;
        case 'circuit':
          box('paint', 0x1b6852, 0, 0.154, 0, 0.566, 0.299, 0.044, 0.008);
          box('rubber', ink, 0, 0.152, 0.04, 0.18, 0.18, 0.041, 0.009);
          box('metal', rim, 0, 0.152, 0.07, 0.134, 0.134, 0.019, 0.006);
          box('litEdge', a, 0, 0.152, 0.087, 0.074, 0.074, 0.016);
          for (let s of signs)
            for (let k = 0; k < 7; k++) {
              let y = 0.088 + k * 0.022,
                tip = 0.151 + rand() * 0.108;
              bar('metal', brass, [s * 0.084, y, 0.043], [s * tip, y, 0.033], 0.003);
              drum('litEdge', k % 2 ? b : a, s * tip, y, 0.034, 0.008, 0.008, H);
            }
          break;
        case 'gem':
          for (let k = -2; k <= 2; k++) {
            const t = Math.abs(k),
              h = 0.241 - t * 0.044;
            local(
              0.083 * k,
              0,
              0.041 - 0.033 * t,
              0,
              () => {
                drum('paint', [a, b, c][t], 0, h * 0.5, 0, 0.079, h, 0, 0.044, 5);
                drum('metal', rim, 0, h, 0, 0.081, 0.006, 0, 0.081, 5);
                drum('litEdge', t % 2 ? a : b, 0, h + 0.045, 0, 0.001, 0.09, 0, 0.079, 5);
              },
              0,
              -0.385 * k,
            );
          }
          break;
        case 'arc':
        case 'bloom':
        case 'lattice': {
          const n = d.crown === 'bloom' ? 10 : d.crown === 'lattice' ? 13 : 6;
          for (let k = 0; k < n; k++) {
            const q = k / n,
              flower = d.crown === 'bloom',
              arc = d.crown === 'arc';
            const x = flower ? 0.082 * Math.cos(q * P * 2) : arc ? 0 : (q - 0.5) * 0.471;
            const h = flower
              ? 0.178 + 0.082 * Math.sin(q * P * 2)
              : arc
                ? 0.02
                : 0.146 + 0.066 * Math.sin(q * P * 2);
            const r = arc ? 0.161 + q * 0.116 : flower ? 0.091 : 0.115;
            local(x, h, 0, arc ? 0 : q * 1.317, () => {
              if (arc) {
                for (let t = 0; t < 16; t++) {
                  let angle = (P * t) / 16,
                    end = (P * (t + 1)) / 16;
                  bar(
                    'litEdge',
                    k % 2 ? a : b,
                    [r * Math.cos(angle), r * Math.sin(angle), 0],
                    [r * Math.cos(end), r * Math.sin(end), 0],
                    0.006,
                  );
                }
              } else
                ring(
                  k % 3 === 0 ? 'litEdge' : 'metal',
                  k % 2 ? a : b,
                  0,
                  0,
                  0,
                  r,
                  0.006,
                  flower ? 0.37 : q,
                );
            });
          }
          if (!['arc', 'lattice'].includes(d.crown)) {
            drum('metal', rim, 0, 0.083, 0, 0.014, 0.167);
            ball('litEdge', b, 0, 0.186, 0.021, 0.046);
          }
          break;
        }
        case 'peaks':
        case 'metro':
        case 'sound':
        case 'pixel':
          for (let k = 0; k < 12; k++) {
            const x = (k - 5.5) * 0.061,
              h = 0.042 + height * (0.47 * d.bands[k] + 0.35 * rand() + 0.282 * (1 - Math.abs(x) * 2));
            const shade = [a, c, b, ink][k % 4];
            if (d.crown === 'peaks') {
              local(
                x,
                0,
                rand() * 0.1 - 0.056,
                0,
                () => {
                  drum('paint', shade, 0, h * 0.5, 0, 0.001, h, 0, 0.073, 5);
                  drum('litEdge', rim, 0, h * 0.958, 0, 0.001, h * 0.16, 0, 0.021, 5);
                },
                0,
                (rand() - 0.5) * 0.426,
              );
            } else if (d.crown === 'pixel') {
              for (let j = 0; j < 6; j++)
                if (rand() > 0.41 || j === 0)
                  box(
                    j % 3 ? 'paint' : 'litEdge',
                    [c, a, b][j % 3],
                    x,
                    0.028 + j * 0.05,
                    0.023,
                    0.057,
                    0.047,
                    0.058,
                    0.004,
                  );
            } else {
              box('paint', d.crown === 'metro' ? ink : shade, x, h / 2, 0, 0.054, h, 0.074, 0.004);
              for (let j = 1; j < h / 0.034; j++) {
                if (d.crown === 'metro' && rand() > 0.62) continue;
                box(
                  'litEdge',
                  j % 3 ? a : b,
                  x,
                  j * 0.034,
                  0.039,
                  d.crown === 'metro' ? 0.017 : 0.041,
                  0.014,
                  0.005,
                );
              }
              box('litEdge', rim, x, h, 0.006, 0.052, 0.009, 0.066);
            }
          }
          break;
      }
    }
    function ivory() {
      return 0xede5d3;
    }
  });
};
