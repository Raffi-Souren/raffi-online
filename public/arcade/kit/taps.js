// The bar's working parts: three levers, three house bottles and your glass.
// A serve is a plain function of time, so a test can read a whole pour
// without a graphics card. The room only draws what these functions say.
// Every position here is in the counter's own frame, like fountain() in plan.js.
globalThis.willowBar = (function () {
  'use strict';
  const H = Math.PI / 2;
  const SEAT = { x: 0, y: 0.982, z: -3.172 }, TRAY = { y: 0.996, z: -3.34 };
  const SHELF = { y: 1.546, z: -4.16 }, SPOUT = 1.261, MOUTH = 0.297, CARRY = 1.63;
  // The one flat, empty corner every control deck has, in the machine's own frame.
  const LEDGE = [-0.34, 0.984, 0.577];
  // Two stand ready on the counter in plan.js.
  const EGG_CREAMS = [[-0.982, -3.235], [0.481, -3.3]];
  const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
  const mix = (a, b, u) => a + (b - a) * u;
  const span = (t, from, to) => {
    const u = clamp((t - from) / (to - from));
    return u * u * (3 - 2 * u);
  };

  // The outside wall from the foot up, as radius and height. Then the inside:
  // where the drink starts, how high a proper pour goes, and the rim.
  const GLASSES = {
    pint: { wall: [[0, 0], [0.031, 0], [0.0318, 0.004], [0.0365, 0.07], [0.0425, 0.118], [0.0445, 0.15]],
      floor: 0.011, full: 0.13, rim: 0.15 },
    wine: { wall: [[0, 0], [0.034, 0], [0.032, 0.003], [0.007, 0.008], [0.0042, 0.03], [0.0046, 0.08], [0.013, 0.09],
      [0.0335, 0.108], [0.0425, 0.135], [0.0405, 0.166], [0.0345, 0.2]], floor: 0.092, full: 0.15, rim: 0.2 },
    flute: { wall: [[0, 0], [0.031, 0], [0.029, 0.003], [0.006, 0.008], [0.004, 0.03], [0.0045, 0.07], [0.0125, 0.084],
      [0.022, 0.11], [0.0262, 0.15], [0.0255, 0.19], [0.0225, 0.222]], floor: 0.077, full: 0.182, rim: 0.222 },
    soda: { wall: [[0, 0], [0.033, 0], [0.034, 0.006], [0.024, 0.016], [0.026, 0.03], [0.034, 0.07], [0.0405, 0.12],
      [0.0465, 0.165]], floor: 0.024, full: 0.138, rim: 0.165 },
  };
  function bore(glass, y) {
    const wall = glass.wall;
    for (let i = 2; i < wall.length; i++) {
      const [r, top] = wall[i], [low, bottom] = wall[i - 1];
      if (y <= top) return Math.max(0.003, mix(low, r, clamp((y - bottom) / (top - bottom || 1))) - 0.0014);
    }
    return wall[wall.length - 1][0] - 0.0014;
  }
  const depthOf = (glass, share) => mix(glass.floor, glass.full, clamp(share));
  /** How far up one side the drink reaches when its surface climbs by `rise` that way. */
  function reach(glass, y, rise) {
    let low = glass.floor, high = glass.rim;
    const over = at => at - y - bore(glass, at) * rise;
    if (over(low) >= 0) return low;
    if (over(high) <= 0) return high;
    for (let i = 0; i < 18; i++) {
      const at = (low + high) / 2;
      if (over(at) > 0) high = at;
      else low = at;
    }
    return low;
  }

  // arrive: the glass is down. open to shut: the drink runs. done: it is yours.
  const TIMES = {
    tap: { arrive: 0.5, open: 0.85, shut: 3.35, done: 4.45, end: 4.45 },
    bottle: { arrive: 0.5, open: 1.35, shut: 3.2, done: 3.75, end: 4.5 },
    slide: { arrive: 1.1, open: 0, shut: 0, done: 1.6, end: 1.9 },
  };
  const tapX = i => (i - 1) * 0.177;

  /** The whole serve at one moment. Heights and lengths are in metres. */
  function serveAt(drink, t) {
    const time = TIMES[drink.serve], glass = GLASSES[drink.glass];
    const run = clamp((t - time.open) / (time.shut - time.open || 1));
    const pose = { x: SEAT.x, y: SEAT.y, z: SEAT.z, lean: 0 };
    const out = { glass: pose, level: 1, head: 1, surge: 0, flow: 0, lever: 0, slosh: 0, bottle: null, from: null,
      done: t >= time.done, over: t >= time.end };
    if (drink.serve === 'slide') {
      // Down the counter from the register, and the drink rocks when it stops.
      const u = clamp(t / time.arrive), left = (1 - u) ** 3, still = Math.max(0, t - time.arrive * 0.86);
      pose.x = 1.02 * left;
      out.slosh = u < 0.86 ? -0.13 * span(t, 0, 0.2) * (1 - u) : 0.17 * Math.exp(-4.6 * still) * Math.sin(15 * still);
      return out;
    }
    // Up over the edge of the counter in your own hand.
    const put = span(t, 0, time.arrive), stop = drink.serve === 'tap' ? { x: tapX(drink.tap), ...TRAY } : SEAT;
    pose.x = stop.x;
    pose.y = mix(0.86, stop.y, put) + 0.09 * Math.sin(Math.PI * put);
    pose.z = mix(-2.86, stop.z, put);
    out.level = run;
    if (drink.serve === 'tap') {
      // Lean the glass, straighten it as it fills, and save the head for last.
      pose.lean = 0.5 * span(t, 0.2, time.arrive) * (1 - span(run, 0.42, 0.8));
      const over = Math.sin(pose.lean);
      pose.x += over * glass.rim * 0.72;
      pose.y += over * glass.wall[1][0];
      out.lever = span(t, time.open - 0.22, time.open) - span(t, time.shut - 0.04, time.shut + 0.2);
      out.flow = t >= time.open && t < time.shut + 0.05 ? 1 : 0;
      out.head = mix(0.2 * Math.min(1, run * 4), 1.16, span(run, 0.5, 1)) - 0.16 * span(t, time.shut + 0.2, time.done);
      out.from = { x: tapX(drink.tap), y: SPOUT, z: TRAY.z };
      const home = span(t, time.shut + 0.3, time.done - 0.06);
      pose.x = mix(pose.x, SEAT.x, home);
      pose.y = mix(pose.y, SEAT.y, home) + 0.04 * Math.sin(Math.PI * home);
      pose.z = mix(pose.z, SEAT.z, home);
      out.slosh = 0.09 * Math.sin(Math.PI * home) * (home < 1 ? 1 : 0);
      return out;
    }
    if (drink.pops) {
      // A little, wait for the foam to fall, then the rest.
      out.level = run < 0.36 ? 0.3 * (run / 0.36) : run < 0.52 ? 0.3 : 0.3 + 0.7 * ((run - 0.52) / 0.48);
      out.surge = (span(run, 0.06, 0.36) * (1 - 0.8 * span(run, 0.36, 0.55)) + 0.9 * span(run, 0.58, 0.95)) *
        (1 - span(t, time.shut, time.shut + 1.1));
    }
    out.flow = t >= time.open && t < time.shut && !(drink.pops && run >= 0.36 && run < 0.52) ? 1 : 0;
    const go = span(t, 0.1, time.open - 0.3) * (1 - span(t, time.shut + 0.2, time.end));
    const tip = span(t, time.open - 0.5, time.open) * (1 - span(t, time.shut - 0.05, time.shut + 0.4));
    const angle = tip * mix(1.68, 1.97, run);
    // Hold the mouth over the glass whatever the angle, so the stream stays put.
    const mouth = { x: SEAT.x + 0.004, y: SEAT.y + glass.rim + 0.034, z: SEAT.z };
    const over = { x: mouth.x + Math.sin(angle) * MOUTH, y: mouth.y - Math.cos(angle) * MOUTH, z: mouth.z };
    const upright = { x: mouth.x + 0.16, y: mouth.y - 0.05, z: mouth.z - 0.05 };
    const near = span(tip, 0, 0.8), at = k => mix(upright[k], over[k], near);
    // Lift it off the shelf and over the tap handles before it comes down.
    out.bottle = {
      x: mix(drink.bottle.x, at('x'), span(go, 0.1, 0.8)), z: mix(SHELF.z, at('z'), span(go, 0.1, 0.74)),
      y: mix(mix(SHELF.y, CARRY, span(go, 0, 0.34)), at('y'), span(go, 0.66, 1)), angle: angle * span(go, 0.8, 1),
    };
    out.from = mouth;
    return out;
  }

  // Up to your mouth and back. The level falls while the rim is at your lips.
  const SIP = { up: 0.55, hold: 1.2, done: 1.85 };
  function sipAt(t, from, to) {
    return {
      lift: span(t, 0, SIP.up) - span(t, SIP.hold, SIP.done),
      left: mix(from, to, clamp((t - SIP.up * 0.9) / (SIP.hold - SIP.up * 0.9))),
      done: t >= SIP.done,
    };
  }
  /** Tip a glass just far enough for what is left in it to reach the rim. */
  function leanFor(glass, share) {
    return Math.atan2(glass.rim - depthOf(glass, share) + 0.003, bore(glass, glass.rim));
  }

  // The moving fittings, drawn with the room's own tools and finishes. You see
  // these from half a metre, so the round ones ask for the fullest circle.
  const LEVERS = [0xff7238, 0xffb13a, 0x46c08d];
  const PIVOT = { y: 1.345, z: -3.374 };
  function lever({ drum }, color) {
    drum('metal', 0xaeb4bd, 0, 0.061, 0, 0.012, 0.123);
    drum('paint', 0xf0e6cc, 0, 0.129, 0, 0.032, 0.097, 0, 0.023);
    drum('glow', color, 0, 0.196, 0, 0.047, 0.052, H, 0.047, 32);
    drum('metal', 0xf3b863, 0, 0.196, -0.001, 0.051, 0.042, H, 0.051, 32);
  }
  function bottle({ drum, panel }, { glass, foil }, label) {
    drum('paint', glass, 0, 0.088, 0, 0.0375, 0.176, 0, 0.0375, 32);
    drum('paint', glass, 0, 0.194, 0, 0.0145, 0.036, 0, 0.0375, 32);
    drum('paint', glass, 0, 0.246, 0, 0.0142, 0.074, 0, 0.0145);
    drum('metal', foil, 0, 0.276, 0, 0.0158, 0.042, 0, 0.0158);
    panel('lamp:' + label, 0xd9cdb8, 0, 0.087, 0.0392, 0.062, 0.076);
    panel('glow', 0xe8d9b4, -0.026, 0.19, 0.0268, 0.0025, 0.03);
  }
  function coaster({ drum }) {
    drum('paper', 0xe9d9b4, SEAT.x, 0.9788, SEAT.z, 0.052, 0.006, 0, 0.052, 32);
  }

  // Two small pictures, worked out once. Froth is bubbles of every size. Lacing
  // is what the froth leaves on the glass, thickest where each sip stopped.
  const FROTH = 128;
  function bubbly() {
    let seed = 77;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const froth = new Uint8Array(FROTH * FROTH * 4).fill(255), lace = new Uint8Array(FROTH * FROTH * 4).fill(255);
    for (let i = 0; i < FROTH * FROTH; i++) {
      froth[i * 4] = froth[i * 4 + 1] = froth[i * 4 + 2] = 226;
      lace[i * 4 + 3] = 0;
    }
    const dot = (cx, cy, r, put) => {
      for (let y = Math.floor(cy - r); y <= cy + r; y++)
        for (let x = Math.floor(cx - r); x <= cx + r; x++) {
          const d = Math.hypot(x - cx, y - cy) / r, wrap = v => ((v % FROTH) + FROTH) % FROTH;
          if (d < 1) put((wrap(y) * FROTH + wrap(x)) * 4, d, (x - cx + y - cy) / r);
        }
    };
    for (let i = 0; i < 1500; i++) {
      const r = i % 23 ? 0.9 + rand() * 1.7 : 2.6 + rand() * 2.4;
      dot(rand() * FROTH, rand() * FROTH, r, (at, d, side) => {
        const v = d > 0.7 ? 198 : side < -0.55 ? 255 : 232;
        froth[at] = froth[at + 1] = froth[at + 2] = v;
      });
    }
    for (let i = 0; i < 1700; i++) {
      const line = (1 + (i % 4)) / 4, drop = rand() ** 2.4 * 0.21, y = (line - drop) * (FROTH - 1);
      dot(rand() * FROTH, y, 0.8 + rand() * (2.6 - 8 * drop), (at, d) => {
        lace[at + 3] = Math.max(lace[at + 3], Math.round((d > 0.62 ? 176 : 118) * (1 - drop * 2.6)));
      });
    }
    return { froth, lace };
  }

  /** Puts the moving parts in the room and runs them. */
  function make(T, { scene, quality, drinks, build, z, say = () => {} }) {
    // Every sip ends a hand's width from your eyes, so a glass is round on every tier.
    const sides = [28, 28, 32, 36][quality.details], rings = 7, WAIST = 0.88, GLINT = 8;
    const group = new T.Group();
    group.position.z = z;
    scene.add(group);
    group.add(build('coaster', coaster));
    const levers = LEVERS.map((color, i) => {
      const part = build('lever' + i, tools => lever(tools, color));
      part.position.set(tapX(i), PIVOT.y, PIVOT.z);
      group.add(part);
      return part;
    });
    const bottles = new Map();
    for (const drink of drinks) {
      if (!drink.bottle) continue;
      const part = build('bottle:' + drink.id, tools => bottle(tools, drink.bottle, drink.id));
      part.position.set(drink.bottle.x, SHELF.y, SHELF.z);
      group.add(part);
      bottles.set(drink.id, part);
    }

    const clear = { transparent: true, side: T.DoubleSide, forceSinglePass: true };
    const shine = new T.MeshStandardMaterial({ ...clear, color: 0xffffff, opacity: quality.atmosphere ? 0.17 : 0.13,
      roughness: 0.05, metalness: 0, envMapIntensity: 2.4, depthWrite: false });
    const glint = new T.MeshBasicMaterial({ ...clear, color: 0xffe3bd, opacity: 0.5, depthWrite: false });
    const wet = new T.MeshBasicMaterial({ ...clear, vertexColors: true });
    wet.color.setScalar(1.18);
    const print = data => {
      const map = new T.DataTexture(data, FROTH, FROTH);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.magFilter = T.LinearFilter;
      map.minFilter = T.LinearMipmapLinearFilter;
      map.generateMipmaps = true;
      map.needsUpdate = true;
      return map;
    };
    const pictures = bubbly();
    const frothy = new T.MeshBasicMaterial({ ...clear, vertexColors: true, map: print(pictures.froth) });
    frothy.color.setScalar(1.3);
    const laced = new T.MeshBasicMaterial({ ...clear, map: print(pictures.lace), depthWrite: false });
    const beads = new T.PointsMaterial({ color: 0xffffff, size: 0.0027, transparent: true, opacity: 0.7, depthWrite: false });
    const cup = new T.Group();
    cup.visible = false;
    scene.add(cup);

    const shells = new Map();
    function shell(kind) {
      if (shells.has(kind)) return shells.get(kind);
      const { wall, rim } = GLASSES[kind], part = new T.Group();
      const body = new T.Mesh(new T.LatheGeometry(wall.map(([r, y]) => new T.Vector2(r, y)), sides), shine);
      body.renderOrder = 6;
      // The rim and two long reflections say "glass" even with no light probe.
      const lip = new T.Mesh(new T.TorusGeometry(wall[wall.length - 1][0], 0.0008, 4, sides), glint);
      lip.rotation.x = H;
      lip.position.y = rim;
      const edge = [], face = [];
      for (const [angle, width] of [[-0.72, 0.004], [0.86, 0.0022]]) {
        const start = edge.length / 3, side = wall.filter(([r, y]) => r > 0.012 && y > 0.006);
        side.forEach(([r, y], i) => {
          for (const s of [-1, 1]) {
            const a = angle + (s * width) / (2 * r);
            edge.push(Math.sin(a) * (r + 0.0006), y, Math.cos(a) * (r + 0.0006));
          }
          if (i) face.push(start + 2 * i - 2, start + 2 * i - 1, start + 2 * i, start + 2 * i - 1, start + 2 * i + 1, start + 2 * i);
        });
      }
      const streak = new T.BufferGeometry();
      streak.setAttribute('position', new T.Float32BufferAttribute(edge, 3));
      streak.setIndex(face);
      const streaks = new T.Mesh(streak, glint);
      lip.renderOrder = streaks.renderOrder = 7;
      part.add(body, lip, streaks);
      part.visible = false;
      cup.add(part);
      shells.set(kind, part);
      return part;
    }

    // A body of liquid that fits its glass at any level and any lean. Its wall
    // comes first, then the surface: the middle, a ring near the edge, the edge.
    const ring = sides + 1, CAP = (rings + 1) * ring, WAVE = CAP + 1, EDGE = WAVE + ring, SHINE = EDGE + ring;
    function solid(order, material) {
      const count = SHINE + 2 * (GLINT + 1), geometry = new T.BufferGeometry(), index = [];
      const position = new T.BufferAttribute(new Float32Array(count * 3), 3), uv = new Float32Array(count * 2);
      position.setUsage?.(T.DynamicDrawUsage);
      const band = (a, b, n) => { for (let i = 0; i < n; i++) index.push(a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i); };
      for (let j = 0; j < rings; j++) band(j * ring, (j + 1) * ring, sides);
      for (let i = 0; i < sides; i++) index.push(CAP, WAVE + i, WAVE + 1 + i);
      band(WAVE, EDGE, sides);
      band(SHINE, SHINE + GLINT + 1, GLINT);
      geometry.setAttribute('position', position);
      geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(count * 3), 3));
      geometry.setAttribute('uv', new T.BufferAttribute(uv, 2).setUsage?.(T.DynamicDrawUsage) ?? new T.BufferAttribute(uv, 2));
      geometry.setIndex(index);
      const mesh = new T.Mesh(geometry, material);
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      cup.add(mesh);
      return mesh;
    }
    const liquid = solid(2, wet), foam = solid(4, frothy);
    const low = new T.Color(), high = new T.Color();
    function shape(mesh, glass, bottom, top, dome) {
      const p = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv;
      const put = (i, x, y, z) => { p.setXYZ(i, x, y, z); uv.setXY(i, x * 20, z * 20); };
      let n = 0, cx = 0, cy = 0, cz = 0;
      for (let j = 0; j <= rings; j++)
        for (let i = 0; i <= sides; i++, n++) {
          const a = (i / sides) * Math.PI * 2, y = mix(bottom(a), top(a), j / rings), r = bore(glass, y);
          p.setXYZ(n, Math.sin(a) * r, y, Math.cos(a) * r);
          uv.setXY(n, (i / sides) * 6, y * 20);
        }
      const last = rings * ring;
      for (let i = 0; i < sides; i++) {
        cx += p.getX(last + i) / sides;
        cy += p.getY(last + i) / sides;
        cz += p.getZ(last + i) / sides;
      }
      put(CAP, cx, cy + dome, cz);
      const at = (i, u, up) => [mix(cx, p.getX(last + i), u), mix(cy, p.getY(last + i), u) + up, mix(cz, p.getZ(last + i), u)];
      for (let i = 0; i <= sides; i++) {
        put(WAVE + i, ...at(i, WAIST, dome * 0.86));
        put(EDGE + i, ...at(i, 1, 0));
      }
      // The lamp, caught as one curved light on the surface. Froth has none.
      for (let i = 0; i <= GLINT; i++) {
        const k = Math.round(sides * 0.31) + i, wide = dome ? 0 : 0.055 * Math.sin((Math.PI * i) / GLINT);
        put(SHINE + i, ...at(k % sides, 0.7 - wide, 0.0003));
        put(SHINE + GLINT + 1 + i, ...at(k % sides, 0.7 + wide, 0.0003));
      }
      p.needsUpdate = uv.needsUpdate = true;
    }
    function tint(mesh, from, to, [middle, near, edge], spark) {
      const c = mesh.geometry.attributes.color;
      low.set(from);
      high.set(to);
      let n = 0;
      for (let j = 0; j <= rings; j++)
        for (let i = 0; i <= sides; i++) {
          // Bright where the shelf lights come straight through, dark at the sides.
          const through = Math.cos((i / sides) * Math.PI * 2) ** 2, u = (j / rings) ** 0.8 * (0.5 + 0.5 * through);
          const shade = 0.6 + 0.4 * through;
          c.setXYZ(n++, mix(low.r, high.r, u) * shade, mix(low.g, high.g, u) * shade, mix(low.b, high.b, u) * shade);
        }
      const paint = (i, shade, white = 0) => c.setXYZ(i, mix(high.r * shade, 1, white), mix(high.g * shade, 0.86, white), mix(high.b * shade, 0.66, white));
      paint(CAP, middle);
      for (let i = 0; i <= sides; i++) {
        paint(WAVE + i, near);
        paint(EDGE + i, edge);
      }
      for (let i = SHINE; i < c.count; i++) paint(i, 1, spark);
      c.needsUpdate = true;
    }
    // What the head leaves behind, from the level now to where it was first poured.
    const film = new T.BufferGeometry(), laces = 8, around = [];
    film.setAttribute('position', new T.BufferAttribute(new Float32Array((laces + 1) * ring * 3), 3).setUsage?.(T.DynamicDrawUsage));
    film.setAttribute('uv', new T.BufferAttribute(new Float32Array((laces + 1) * ring * 2), 2));
    for (let j = 0; j < laces; j++)
      for (let i = 0; i < sides; i++) {
        const a = j * ring + i, b = a + ring;
        around.push(a, a + 1, b, a + 1, b + 1, b);
      }
    film.setIndex(around);
    const lace = new T.Mesh(film, laced);
    lace.renderOrder = 5;
    lace.frustumCulled = false;
    cup.add(lace);
    function cling(drink, left) {
      lace.visible = !!drink.head && left < 0.995;
      if (!lace.visible) return;
      const glass = GLASSES[drink.glass], p = film.attributes.position, uv = film.attributes.uv;
      for (let j = 0, n = 0; j <= laces; j++)
        for (let i = 0; i <= sides; i++, n++) {
          const share = mix(left, 1, j / laces), a = (i / sides) * Math.PI * 2;
          const y = Math.min(glass.rim - 0.001, depthOf(glass, share) + drink.head * 0.8), r = bore(glass, y) + 0.0004;
          p.setXYZ(n, Math.sin(a) * r, y, Math.cos(a) * r);
          uv.setXY(n, (i / sides) * 3, share);
        }
      p.needsUpdate = uv.needsUpdate = true;
    }

    const stream = new T.Mesh(new T.CylinderGeometry(1, 0.78, 1, 8, 1, true), new T.MeshBasicMaterial({ transparent: true, opacity: 0.92 }));
    stream.visible = false;
    stream.renderOrder = 1;
    group.add(stream);
    const straw = new T.Mesh(new T.CylinderGeometry(0.0036, 0.0036, 0.23, 7), new T.MeshBasicMaterial({ color: 0xd8432f }));
    straw.position.set(-0.012, 0.13, -0.006);
    straw.rotation.z = 0.17;
    cup.add(straw);
    const most = Math.max(...drinks.map(drink => drink.fizz || 0));
    const bubbles = new T.Points(new T.BufferGeometry(), beads);
    bubbles.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(most * 3), 3));
    bubbles.frustumCulled = false;
    bubbles.renderOrder = 3;
    cup.add(bubbles);

    let now = null, clock = 0, rest = 0, stale = true;
    const cam = { x: 0, y: 1.4, z: 0, yaw: 0 };
    const seat = () => ({ x: SEAT.x, y: SEAT.y, z: SEAT.z + z });

    /** Draws what is in the glass. `wx` and `wz` are the slopes of its surface. */
    function pourInto(drink, level, head, surge, wx, wz) {
      const glass = GLASSES[drink.glass], y = depthOf(glass, level);
      const wave = a => Math.min(glass.rim - 0.0015, reach(glass, y, Math.sin(a) * wx + Math.cos(a) * wz));
      const thick = level > 0.004 ? (drink.head || 0) * head + 0.034 * surge : 0;
      liquid.visible = level > 0.004;
      shape(liquid, glass, () => glass.floor, wave, 0);
      foam.visible = thick > 0.0006;
      if (foam.visible) shape(foam, glass, wave, a => wave(a) + thick, thick * 0.22);
      cling(drink, drink === now?.drink && now.act !== 'serve' ? level : 1);
      const count = liquid.visible ? drink.fizz || 0 : 0, p = bubbles.geometry.attributes.position;
      bubbles.visible = count > 0;
      bubbles.geometry.setDrawRange(0, count);
      for (let i = 0; i < count; i++) {
        const lane = (i * 0.618034) % 1, pace = 0.32 + 0.4 * ((i * 0.37) % 1), up = (clock * pace + i * 0.271) % 1;
        const a = (lane - 0.5) * 2.5, at = mix(glass.floor + 0.004, Math.max(glass.floor + 0.004, wave(a) - 0.002), up);
        p.setXYZ(i, Math.sin(a) * (bore(glass, at) + 0.0011), at, Math.cos(a) * (bore(glass, at) + 0.0011));
      }
      p.needsUpdate = true;
    }
    function dress(drink) {
      for (const part of shells.values()) part.visible = false;
      shell(drink.glass).visible = true;
      straw.visible = !!drink.straw;
      // Deep in the middle and thin at the edge, so the edge is where it glows.
      tint(liquid, drink.liquid[0], drink.liquid[1], [0.7, 0.86, 1.32], 0.62);
      tint(foam, drink.foam, drink.foam, [1.02, 1, 0.72], 0);
      laced.color.set(drink.foam);
      stream.material.color.set(drink.liquid[1]).multiplyScalar(1.1);
      beads.color.set(drink.foam);
      cup.visible = true;
    }
    function rewind() {
      stream.visible = false;
      for (const part of levers) part.rotation.x = 0;
      for (const drink of drinks) {
        const part = bottles.get(drink.id);
        if (!part) continue;
        part.position.set(drink.bottle.x, SHELF.y, SHELF.z);
        part.rotation.z = 0;
      }
    }
    /** Stands the glass somewhere, as it is, with nothing moving. */
    function stand(spot) {
      cup.position.set(spot.x, spot.y, spot.z);
      cup.rotation.set(0, 0, 0);
      pourInto(now.drink, now.left, 1, 0, 0, 0);
    }
    const cues = {
      tap: [[0.02, 'glass'], [TIMES.tap.open, 'pour'], [TIMES.tap.done - 0.08, 'set']],
      bottle: [[0.02, 'glass'], [TIMES.bottle.open, 'wine'], [TIMES.bottle.end - 0.1, 'set']],
      pops: [[0.02, 'glass'], [TIMES.bottle.open - 0.55, 'pop'], [TIMES.bottle.open, 'wine'], [TIMES.bottle.end - 0.1, 'set']],
      slide: [[0, 'slide'], [TIMES.slide.arrive * 0.86, 'set']],
    };

    function drawServe(t) {
      const { drink } = now, s = serveAt(drink, t), glass = GLASSES[drink.glass];
      cup.position.set(s.glass.x, s.glass.y, s.glass.z + z);
      cup.rotation.set(0, 0, s.glass.lean);
      pourInto(drink, s.level, s.head, s.surge, s.slosh - Math.tan(s.glass.lean), 0);
      if (drink.serve === 'tap') levers[drink.tap].rotation.x = s.lever * 0.62;
      const part = s.bottle && bottles.get(drink.id);
      if (part) {
        part.position.set(s.bottle.x, s.bottle.y, s.bottle.z);
        part.rotation.z = s.bottle.angle;
      }
      stream.visible = s.flow > 0;
      if (stream.visible) {
        const land = s.glass.y + Math.max(depthOf(glass, s.level), glass.floor + 0.03 * Math.sin(s.glass.lean));
        const width = (drink.serve === 'tap' ? 0.0048 : 0.0034) * (1 + 0.09 * Math.sin(t * 43));
        stream.scale.set(width, Math.max(0.004, s.from.y - land), width);
        stream.position.set(s.from.x, (s.from.y + land) / 2, s.from.z);
      }
      return s;
    }

    return {
      get glass() { return now && { id: now.drink.id, left: now.left, at: now.at, busy: now.act !== 'still' }; },
      pour(drink) {
        rewind();
        now = { drink, left: 1, at: 'bar', act: 'serve', t: 0, told: false, cue: 0 };
        dress(drink);
        stale = true;
        say('drink', { id: drink.id, state: 'pouring', left: 1, at: 'bar' });
      },
      /** A glass that was here before: where you left it, as full as you left it. */
      place(drink, left, at, spot) {
        rewind();
        now = { drink, left, at, act: 'still', t: 0 };
        dress(drink);
        now.spot = spot;
        stand(spot || seat());
        stale = true;
      },
      sip(sips) {
        if (!now || now.act !== 'still' || now.left <= 0) return false;
        const to = Math.max(0, Math.round((now.left - 1 / sips) * sips) / sips);
        Object.assign(now, { act: 'sip', t: 0, from: now.left, to, cue: 0 });
        return true;
      },
      /** Take it with you: into your hand, across the floor, down beside a machine. */
      carry(at, spot) {
        if (!now || now.act === 'serve' || (now.act === 'still' && now.at === at)) return false;
        if (now.act === 'sip') now.left = now.to;
        Object.assign(now, { act: 'carry', t: 0, at, was: cup.position.clone(), spot, cue: 0 });
        return true;
      },
      clear() {
        rewind();
        now = null;
        cup.visible = false;
        stale = true;
      },
      /** Moves everything on by `dt`. True when the room needs another picture. */
      step(dt, eye, reduced) {
        Object.assign(cam, { x: eye.x, y: eye.y, z: eye.z, yaw: eye.yaw });
        if (!now) { const was = stale; stale = false; return was; }
        clock += Math.min(dt, 0.25);
        const act = now.act;
        if (act === 'serve') {
          now.t = reduced ? Infinity : now.t + dt;
          const list = reduced ? [[0, 'set']] : cues[now.drink.pops ? 'pops' : now.drink.serve];
          while (now.cue < list.length && now.t >= list[now.cue][0]) say('sound', list[now.cue++][1]);
          const s = drawServe(Math.min(now.t, 60));
          if (s.done && !now.told) {
            now.told = true;
            say('drink', { id: now.drink.id, state: 'ready', left: 1, at: 'bar' });
          }
          if (s.over) {
            rewind();
            now.act = 'still';
            rest = 0;
            stand(seat());
          }
          return true;
        }
        const home = now.spot || seat();
        if (act === 'sip') {
          now.t = reduced ? Infinity : now.t + dt;
          const s = sipAt(now.t, now.from, now.to), glass = GLASSES[now.drink.glass];
          if (!now.cue && now.t >= SIP.up) { now.cue = 1; say('sound', 'sip'); }
          const lean = s.lift * leanFor(glass, s.left), c = Math.cos(cam.yaw), sn = Math.sin(cam.yaw);
          // Bring the rim to just under the eyes, whichever way they are facing.
          const reach = 0.17 + glass.rim * Math.sin(lean), rise = -0.05 - glass.rim * Math.cos(lean);
          const to = { x: cam.x - sn * reach, y: cam.y + rise, z: cam.z - c * reach };
          const arc = 0.03 * Math.sin(Math.PI * s.lift);
          cup.position.set(mix(home.x, to.x, s.lift), mix(home.y, to.y, s.lift) + arc, mix(home.z, to.z, s.lift));
          cup.rotation.set(lean, cam.yaw * s.lift, 0, 'YXZ');
          pourInto(now.drink, s.left, 1, 0, 0, Math.tan(lean));
          if (s.done) {
            now.left = now.to;
            now.act = 'still';
            rest = 0;
            stand(home);
            if (!reduced) say('sound', 'set');
            say('drink', { id: now.drink.id, state: now.left > 0 ? 'ready' : 'empty', left: now.left, at: now.at });
          }
          return true;
        }
        if (act === 'carry') {
          now.t = reduced ? Infinity : now.t + dt;
          const up = span(now.t, 0, 0.35), down = span(now.t, 0.95, 1.45), c = Math.cos(cam.yaw), sn = Math.sin(cam.yaw);
          const hand = { x: cam.x + 0.13 * c - 0.42 * sn, y: cam.y - 0.24, z: cam.z - 0.13 * sn - 0.42 * c };
          const at = k => mix(mix(now.was[k], hand[k], up), home[k], down);
          cup.position.set(at('x'), at('y') + 0.05 * Math.sin(Math.PI * down), at('z'));
          cup.rotation.set(0, 0, 0.07 * Math.sin(now.t * 9) * up * (1 - down) || 0);
          pourInto(now.drink, now.left, 1, 0, 0.1 * Math.sin(now.t * 11) * up * (1 - down) || 0, 0);
          if (now.t >= 1.45) {
            now.act = 'still';
            rest = 0;
            stand(home);
            if (!reduced) say('sound', 'set');
            say('drink', { id: now.drink.id, state: now.left > 0 ? 'ready' : 'empty', left: now.left, at: now.at });
          }
          return true;
        }
        // Bubbles rise for a few seconds, then the room can stop drawing.
        const lively = !reduced && quality.atmosphere && now.left > 0 && now.drink.fizz > 0 && (rest += dt) < 7;
        if (lively) pourInto(now.drink, now.left, 1, 0, 0, 0);
        const was = stale;
        stale = false;
        return lively || was;
      },
      /** What a tap lands on where you stand: your glass, a tap, a house bottle or an egg cream. */
      hit(ray, here) {
        const foot = new T.Vector3(), top = new T.Vector3();
        let best = 1, found = null;
        // A finger covers more the further back you stand. The closest thing under it wins.
        const aim = (x, y, depth, height, reach, answer) => {
          foot.set(x, y, depth);
          top.set(x, y + height, depth);
          const score = Math.sqrt(Math.max(0, ray.distanceSqToSegment(foot, top))) / Math.min(0.15, reach + 0.03 * ray.origin.distanceTo(top));
          if (score < best) { best = score; found = answer; }
        };
        const p = cup.position;
        if (now?.act === 'still' && now.at === here) aim(p.x, p.y, p.z, GLASSES[now.drink.glass].rim, 0.045, { sip: true });
        if (here !== 'bar') return found;
        for (const { id, serve, tap, bottle } of drinks) {
          const order = { order: id };
          if (serve === 'tap') aim(tapX(tap), 1.3, PIVOT.z + z, 0.28, 0.045, order);
          else if (bottle) aim(bottle.x, SHELF.y + 0.02, SHELF.z + z, 0.26, 0.035, order);
          else for (const [x, depth] of EGG_CREAMS) aim(x, 1, depth + z, 0.2, 0.06, order);
        }
        return found;
      },
    };
  }

  return { SEAT, SHELF, TRAY, LEDGE, SPOUT, GLASSES, TIMES, SIP, LEVERS, bore, depthOf, reach, tapX, serveAt, sipAt, leanFor, lever, bottle, coaster, make };
})();
