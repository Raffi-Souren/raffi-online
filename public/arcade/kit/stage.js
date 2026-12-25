// Intersect the ray with the front of the bar. The ceiling and hanging
// posters above the aisle must never whisk a visitor to the far wall.
globalThis.hitsWillowBar = function ({ origin, direction }, extra) {
  if (direction.z >= 0) return false;
  const t = (-3.097 - 1.89 - extra - origin.z) / direction.z;
  const x = origin.x + direction.x * t, y = origin.y + direction.y * t;
  return t > 0 && Math.abs(x) <= 2.06 && y > .05 && y < 2.98;
};

// The prize machines share geometry batches with other furniture. Resolve
// taps in each bank's local space so there are no extra meshes or draws.
globalThis.willowPrizeTarget = function (T, placement, bank) {
  const inverse = placement.clone().multiply(bank).invert();
  const bounds = (bottom, top, back, front) =>
    new T.Box3(new T.Vector3(-.51, bottom, back), new T.Vector3(.51, top, front));
  const boxes = [bounds(.01, .66, -.17, .34), bounds(.66, 1.59, -.08, .51), bounds(1.71, 1.99, -.04, .05)];
  const ray = new T.Ray(), point = new T.Vector3();
  return (view, limit = Infinity) => {
    ray.copy(view).applyMatrix4(inverse);
    for (const box of boxes) {
      if (ray.intersectBox(box, point) && ray.origin.distanceTo(point) < limit) return point.x < 0 ? 0 : 1;
    }
    return null;
  };
};

// The desktop and the CRT share a 1.76 s push. Approach through the
// aisle, square up to the curved glass early, then travel down its normal.
globalThis.willowShot = function (spot, aspect, fov) {
  // Carry the lens beyond the top of the steering wheel before handoff.
  const focus = Math.min(.125, Math.min(.223, .318 / aspect) / Math.tan(fov * Math.PI / 360));
  const d = .322 + (.0415 + focus) * Math.cos(.064);
  return { x: spot.x + d * Math.sin(spot.angle), z: spot.z + d * Math.cos(spot.angle),
    y: 1.334 + (.0415 + focus) * Math.sin(.064), pitch: -.064, yaw: spot.angle, focus };
};

globalThis.willowMove = function (from, to, u, throughGlass = false) {
  const t = u * u * (3 - 2 * u);
  const align = throughGlass ? 1 - (1 - t) ** 2 : t;
  const turn = to.yaw - from.yaw;
  const yaw = from.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * align;
  const c = Math.cos(to.yaw), s = Math.sin(to.yaw);
  const side = ((from.x - to.x) * c - (from.z - to.z) * s) * (1 - align);
  const back = ((from.x - to.x) * s + (from.z - to.z) * c) * (1 - t);
  return { x: to.x + side * c + back * s, z: to.z - side * s + back * c,
    y: from.y + (to.y - from.y) * align, pitch: from.pitch + (to.pitch - from.pitch) * align,
    focus: from.focus + (to.focus - from.focus) * t, yaw };
};

// Where to stand for a drink, in the counter's own frame. The coaster sits
// just above the order card on every screen, with the taps in view while a
// glass fills. Then lean in on the glass.
globalThis.willowCounter = function (width, height, fov, close = false) {
  const card = height < 384 ? 88 : 190, half = Math.tan(fov * Math.PI / 360);
  const foot = 2 * card / height - 1;
  const y = close ? 1.25 : 1.4;
  const [top, topZ, limit] = close ? [1.21, -3.172, .5] : [1.6, -3.374, .9];
  let z = close ? width < height ? -2.76 : -2.66 : -2.5, pitch;
  for (;; z += .03) {
    pitch = Math.atan(-foot * half) - Math.atan((y - .982) / (z + 3.172));
    const up = Math.atan((top - y) / (z - topZ)) - pitch;
    if (z > -1.85 || Math.tan(up) / half <= limit) break;
  }
  return { x: 0, y, z, pitch, yaw: 0, focus: z + 3.172 };
};

// Removing a WebGL iframe can block the host until pending draws drain.
// Poll once per animation frame, with a zero timeout, on software renderers.
globalThis.willowFrameQueue = function (gl) {
  let fence = null, skipped = 0;
  return {
    ready() {
      if (!fence) return true;
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(fence);
      fence = null;
      return true;
    },
    // Accumulate the camera step across skipped callbacks, without counting a pause.
    motionStep(dt) {
      if (!this.ready()) {
        skipped += dt;
        return null;
      }
      const elapsed = skipped + dt;
      skipped = 0;
      return elapsed;
    },
    pause() { skipped = 0; },
    submitted() {
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
  };
};

globalThis.makeStage = function (canvas, catalog, api) {
  'use strict';
  const T = RoomEngine,
    { projects: items } = catalog,
    clamp = T.MathUtils.clamp;
  const compact = matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 650;
  const renderer = new T.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: 'high-performance' });
  const queue = api.software?.(renderer.getContext()) ? willowFrameQueue(renderer.getContext()) : null;
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(54, 1, 0.047, 35);
  const { quality } = api;
  const lens = roomLens(T, renderer, scene, eye, compact, quality);
  const modelKit = arcadeGeometry(T, quality);
  const filtering = queue ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const art = roomArt(T, filtering, api.drinks),
    plan = nightPlan(modelKit);
  const { locations, angles } = plan;
  const depth = 2.68,
    bays = Math.ceil(items.length / 4),
    extra = (bays - 1) * depth;
  const textures = {},
    loader = new T.TextureLoader(),
    files = api.files;
  let dirty = true,
    reflected = true,
    ready = false,
    probe = quality.atmosphere;
  scene.background = new T.Color(0x0d0e16);
  scene.fog = new T.FogExp2(0x140e1c, 0.043);
  const images = Object.entries(files).map(
    ([key, uri]) =>
      new Promise((resolve) => {
        const map = (textures[key] = loader.load(uri, resolve, undefined, () => {
          console.warn('Missing texture', key);
          resolve();
        }));
        if (!/N$|^(metal|oil|wear|light)$/.test(key)) map.colorSpace = T.SRGBColorSpace;
        if (key === 'light') {
          map.generateMipmaps = false;
          map.minFilter = T.LinearFilter;
        } else {
          map.wrapS = map.wrapT = T.RepeatWrapping;
          map.anisotropy = filtering;
        }
      }),
  );
  const { stock, cabinet, print } = finishes(T, textures, lens, art, catalog.title, locations, items.length, depth);
  const templates = new Map(),
    units = new Map(),
    groups = new Map(),
    framed = new Map();
  const gallery = catalog.decor.posters;
  const keepsakes = catalog.decor.memorabilia;
  function finishPrint(number, bay) {
    const id = gallery[(number + bay * 4) % gallery.length];
    const key = id + ':' + (number < 2);
    if (!framed.has(key)) {
      const picture = textures[id]?.image;
      const mat = picture
        ? print(art.frame(picture, number < 2 ? 0.727 : 0.675), number < 2 ? 0.098 : 0.058)
        : stock('print:rain');
      framed.set(key, mat);
    }
    return framed.get(key);
  }
  function drawing(name, custom = null) {
    if (!custom && templates.has(name)) return templates.get(name);
    const parts = new Map(),
      result = new Map();
    const slot = name.startsWith('slot'),
      model = slot ? Number(name[4]) : 0;
    const inverse = slot
      ? new T.Matrix4()
          .makeRotationY(angles[model])
          .setPosition(locations[model][0], 0, locations[model][1])
          .invert()
      : null;
    const key = name.split('/')[0];
    for (const part of custom || plan.spaces[key]) {
      if (slot && (part.section === 'pattern' || (part.section === 'gear' && !name.endsWith('/hardware'))))
        continue;
      const g = plan.expand(part),
        n = g.attributes.position.count;
      if (inverse) g.applyMatrix4(inverse);
      const a = new Float32Array(n * 3),
        rgb = new T.Color(part.key.startsWith('body') ? 0xffffff : part.c);
      for (let i = 0; i < n; i++) rgb.toArray(a, i * 3);
      g.setAttribute('color', new T.BufferAttribute(a, 3));
      if (!parts.has(part.key)) parts.set(part.key, []);
      parts.get(part.key).push(g);
    }
    for (const [key, arr] of parts) result.set(key, arr.length === 1 ? arr[0] : T.mergeGeometries(arr));
    if (!custom) templates.set(name, result);
    return result;
  }
  function buildMeshes(group, buffers, unit, bay = 0) {
    for (const [key, buffer] of buffers) {
      let mat;
      if (unit && key.startsWith('tube')) mat = unit.screenMat;
      else if (unit && key.startsWith('lamp:title')) mat = unit.marquee;
      else if (unit && key.startsWith('label:side')) mat = unit.side;
      else if (unit && key.startsWith('label:deck')) mat = unit.panel;
      else if (unit && key.startsWith('label:guide')) mat = unit.guide;
      else if (unit && key === 'iconFace') mat = unit.icon;
      else if (unit && key.startsWith('body')) mat = unit.body;
      else if (key.startsWith('frame:')) mat = finishPrint(Number(key.slice(6)), bay);
      else mat = stock(key);
      const mesh = new T.Mesh(buffer, mat);
      mesh.name = key;
      if (key === 'floor') lens.floors.push(mesh);
      if (unit && mat === unit.screenMat) unit.screen = mesh;
      group.add(mesh);
    }
  }
  const prizeBanks = [];
  function construct(parent, name, bay = 0) {
    const group = new T.Group();
    buildMeshes(group, drawing(name), null, bay);
    parent.add(group);
    if (plan.prizes[name]) prizeBanks.push({ group, bank: plan.prizes[name] });
    return group;
  }
  const duplicates = new Map();
  const spots = items.map((p, i) => {
    const floor = Math.floor(i / 4),
      room = items.length - floor * 4,
      k = room === 3 ? [0, 2, 1][i % 4] : i % 4;
    const [x, z] = locations[k],
      key = p.title + '|' + p.kind;
    const variant = duplicates.get(key) || 0;
    duplicates.set(key, variant + 1);
    return { p, i, k, x, z: z - depth * floor, angle: angles[k], floor, variant };
  });
  let playing = null;
  function placeAt(group, source, target) {
    if (source === target) return group;
    group.rotation.y = angles[target] - angles[source];
    const offset = new T.Vector3(locations[source][0], 0, locations[source][1]).applyEuler(group.rotation);
    group.position.set(locations[target][0], 0, locations[target][1]).sub(offset);
    return group;
  }
  function readImage(url) {
    if (!url) return null;
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => {
        console.warn('Using fallback artwork');
        resolve(null);
      };
      image.src = url;
    });
  }
  function install(g, spot) {
    const { i, p, k, variant } = spot;
    const group = new T.Group();
    group.position.set(locations[k][0], 0, locations[k][1]);
    group.rotation.y = angles[k];
    g.add(group);
    const unit = { spot, p, group };
    units.set(i, unit);
    construct(g, 'seat' + k);
    function fit([picture, logo, strip, emblem, artwork]) {
      if (units.get(i) !== unit) return;
      const design = cabinetStudio.design(p, artwork || picture || strip || emblem, logo, variant),
        model = design.model;
      if (emblem && !design.emblem) {
        design.icon = iconSign(T, emblem);
        if (design.icon) {
          unit.icon = print(art.badge(emblem), 0.64);
          unit.icon.alphaTest = 0.4;
        }
      }
      const poster =
        picture || artwork
          ? art.mount(picture || artwork)
          : art.titleCard(p, design, logo || strip || emblem);
      const materials = cabinet(
        p,
        i,
        poster,
        design,
        artwork || picture || emblem || poster.image,
        logo,
        strip,
      );
      Object.assign(unit, materials, { poster, screenMat: materials.tube });
      // Update the existing light box in place. No new geometry, shaders,
      // or per-frame texture uploads when the signature changes.
      unit.sign = line => {
        if (line === (unit.line || '')) return;
        const previous = unit.marquee.map;
        unit.marquee.map = art.marquee(p, i, null, design, logo, strip, line);
        previous.dispose();
        unit.line = line;
        dirty = reflected = true;
      };
      group.scale.set(design.width, design.height, design.depth);
      const builtIn = ['wheel', 'keys', 'sticks'].includes(design.controls);
      const chassis = 'slot' + model + (builtIn ? '/hardware' : '');
      buildMeshes(group, drawing(chassis), unit);
      unit.custom = drawing('custom', machineShop(modelKit, plan, design));
      buildMeshes(group, unit.custom, unit);
      if (i === 0 && model === 0) {
        const cup = construct(g, 'coffee');
        cup.position.set(locations[0][0] * (1 - design.width), 0, 0);
        cup.scale.set(design.width, design.height, design.depth);
      }
      dirty = reflected = true;
    }
    if (!p.poster && !p.logo && !p.marquee && !p.emblem && !p.artwork) {
      fit([]);
      return;
    }
    return Promise.all([
      readImage(p.poster),
      readImage(p.logo),
      readImage(p.marquee),
      readImage(p.emblem),
      readImage(p.artwork),
    ]).then(fit);
  }
  function drop(b) {
    const group = groups.get(b);
    for (const [i, u] of units) {
      if (u.spot.floor !== b) continue;
      if (playing === u) stop();
      if (u.custom) {
        for (const buffer of u.custom.values()) buffer.dispose();
        for (const mat of [u.marquee, u.side, u.panel, u.guide, u.body, u.screenMat, u.icon].filter(
          Boolean,
        )) {
          mat.map?.dispose();
          mat.dispose();
        }
        u.poster.dispose();
      }
      units.delete(i);
    }
    group.traverse((mesh) => {
      const index = lens.floors.indexOf(mesh);
      if (index >= 0) lens.floors.splice(index, 1);
    });
    groups.delete(b);
    scene.remove(group);
  }
  // This room has just two fixed bays. Coalesce the repeated fixtures by
  // finish once, after placement. Screens and shells remain tap targets.
  function batchRoom() {
    scene.updateMatrixWorld(true);
    for (const prize of prizeBanks) prize.hit = willowPrizeTarget(T, prize.group.matrixWorld, prize.bank);
    const machines = new Set([...units.values()].map(u => u.group));
    const batches = new Map();
    scene.traverse(mesh => {
      if (!mesh.isMesh || mesh.material.transparent || lens.floors.includes(mesh)) return;
      if (machines.has(mesh.parent) && !['paint', 'metal', 'oak', 'rubber', 'litEdge', 'glow'].includes(mesh.name)) return;
      const key = mesh.material;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(mesh);
    });
    for (const [material, pieces] of batches) {
      if (pieces.length < 2) continue;
      const parts = pieces.map(mesh => mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
      const joined = T.mergeGeometries(parts);
      parts.forEach(part => part.dispose());
      if (!joined) continue;
      pieces.forEach(mesh => mesh.removeFromParent());
      scene.add(new T.Mesh(joined, material));
    }
  }
  const opening = [];
  let lastBay = -1;
  function populate(z) {
    const here = clamp(Math.round((-z - 0.5) / depth), 0, bays - 1);
    if (lastBay === here) return;
    lastBay = here;
    for (const b of groups.keys()) if (bays > 4 && Math.abs(b - here) > 2) drop(b);
    const range = bays <= 4 ? bays : 2;
    for (let b = Math.max(0, here - range); b <= Math.min(here + range, bays - 1); b++) {
      if (groups.has(b)) continue;
      const g = new T.Group();
      g.position.z = -b * depth;
      groups.set(b, g);
      scene.add(g);
      construct(g, 'bay', b);
      const occupied = new Set();
      for (const spot of spots.slice(b * 4, b * 4 + 4)) {
        const pending = install(g, spot);
        if (pending) {
          if (!ready) opening.push(pending);
          else pending.catch(graphicsFailure);
        }
        occupied.add(spot.k);
      }
      for (let k = 0; k < 4; k++)
        if (!occupied.has(k)) {
          const machine = construct(g, k === 1 ? 'spareToys' : k === 2 ? 'sparePrizes' : 'soda');
          placeAt(machine, 3, k);
        }
    }
    dirty = reflected = true;
  }
  scene.add(new T.HemisphereLight(0xd2def6, 0xd2a180, 0.355));
  function bulb(x, y, z, c, p, d = 4.7) {
    const l = new T.PointLight(c, p, d, 2);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  }
  const rails = [];
  for (const s of [-1, 1])
    for (let j = -1; j <= 1; j++) {
      const lamp = bulb(s * 1.358, 2.74, 0, s < 0 ? 0xa2e6ff : 0xffbc7c, 3.26);
      rails.push({ lamp, j });
    }
  bulb(0, 2.18, -5.8 - extra, 0xff3727, 2.79);
  bulb(0, 1.75, 3.78, 0x769eff, 2.41);
  for (let s of [-1, 1]) bulb(1.31 * s, 1.32, -0.025, 0xa1bbff, 0.22, 1.36);
  function lights() {
    for (const { lamp, j } of rails) {
      const i = lastBay + j;
      lamp.position.z = i < 0 ? 1.79 : i >= bays ? -2.776 - extra : -0.705 - i * depth;
    }
  }
  // Capture the actual furnished room once for filtered glass, brass and plastic reflections.
  function capture() {
    const cube = new T.WebGLCubeRenderTarget(compact ? 128 : 256, {
      type: lens.type,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    const probeCamera = new T.CubeCamera(0.052, 24, cube);
    probeCamera.position.set(0, 1.43, -0.285);
    lens.floors.forEach((m) => (m.visible = false));
    probeCamera.update(renderer, scene);
    lens.floors.forEach((m) => (m.visible = true));
    scene.environment = cube.texture;
    scene.environmentIntensity = 0.69;
    probe = false;
  }
  function stop() {
    if (!playing) return;
    const unit = playing,
      { video, map } = unit.media;
    playing = unit.media = null;
    unit.screenMat.emissiveMap = unit.poster;
    unit.screenMat.needsUpdate = true;
    video.onerror = video.onplaying = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    map.dispose();
    dirty = reflected = true;
  }
  function preview(unit) {
    if (playing === unit) return;
    stop();
    if (!unit?.screenMat || !unit?.p.clip || unit.failed || reduced || navigator.connection?.saveData)
      return;
    const video = document.createElement('video');
    video.loop = video.muted = video.playsInline = true;
    // Repaint still views only as the decoder supplies new frames.
    const onFrame = () => {
      if (unit.media?.video !== video) return;
      dirty = true;
      video.requestVideoFrameCallback(onFrame);
    };
    video.requestVideoFrameCallback?.(onFrame);
    const map = new T.VideoTexture(video);
    map.colorSpace = T.SRGBColorSpace;
    unit.media = { video, map };
    playing = unit;
    const fail = () => {
      if (unit.media?.video !== video) return;
      unit.failed = true;
      stop();
    };
    video.onplaying = () => {
      if (unit.media?.video === video) {
        unit.screenMat.emissiveMap = map;
        unit.screenMat.needsUpdate = true;
        dirty = true;
      }
    };
    video.onerror = fail;
    video.src = unit.p.clip;
    video.play().catch(fail);
  }
  const keys = new Set(),
    pointer = new T.Vector2(),
    ray = new T.Raycaster();
  let running = false,
    reduced = false,
    drag = null,
    focused = true,
    selected = 0;
  let frame = 0,
    raf = 0,
    last = 0,
    marked = 0,
    atEntrance = true, selectedByBar = false;
  const cam = {},
    target = {};
  const nearestAngle = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
  function view(i) {
    const s = spots[i],
      narrow = innerWidth < innerHeight * 0.8;
    const r = narrow ? 2.42 : 2.525;
    const off = s.x < 0 ? -0.291 : 0.291;
    const yaw = s.angle + Math.atan2(off, r);
    return {
      x: s.x + r * Math.sin(s.angle) + off * Math.cos(s.angle),
      y: 1.457,
      z: s.z + r * Math.cos(s.angle) - off * Math.sin(s.angle),
      pitch: -0.007,
      yaw,
      focus: r - 0.27,
    };
  }
  let trip = null;
  function interrupt() {
    if (!trip) return;
    trip = null;
    api.zoom?.(false);
    Object.assign(target, cam);
  }
  function play(i) {
    if (!spots[i] || trip?.play != null) return;
    if (reduced) return api.launch(i);
    if (selected !== i || !focused || atEntrance || selectedByBar) seek(i);
    const via = view(i);
    const walk = Math.hypot(cam.x - via.x, cam.z - via.z) > .45 || Math.cos(cam.yaw - via.yaw) < .93;
    trip = { start: performance.now(), from: { ...cam }, via: walk ? via : null, play: i };
    api.zoom?.(true);
    keys.clear();
    drag = null;
  }
  function reveal(i) {
    if (i >= 0) seek(i);
    if (!reduced) {
      trip = { start: performance.now(), back: i, from: { ...target, z: target.z + .77, y: 1.54 } };
      if (i >= 0) api.zoom?.(true);
    }
    dirty = true;
  }
  function advance(now) {
    const { start, via, play, back, from } = trip;
    const elapsed = Math.max(0, now - start);
    const walking = via ? 850 : 0;
    if (elapsed < walking && !reduced) {
      Object.assign(cam, willowMove(from, via, elapsed / walking));
      return;
    }
    const u = reduced ? 1 : clamp((elapsed - walking) / (back === -1 ? 850 : 1760), 0, 1);
    const glass = i => willowShot(spots[i], eye.aspect, eye.fov);
    const pose = play != null ? willowMove(via || from, glass(play), u, true)
      : back >= 0 ? willowMove(view(back), glass(back), 1 - u, true)
        : willowMove(from, target, u);
    Object.assign(cam, pose);
    if (u < 1) return;
    trip = null;
    Object.assign(target, cam);
    if (play == null) api.zoom?.(false);
    else return play;
  }
  function seek(i) {
    if (!spots[i]) return;
    interrupt();
    selectedByBar = false;
    api.select(i);
    atEntrance = false;
    focused = true;
    selected = i;
    marked = performance.now();
    stop();
    Object.assign(target, view(i));
    target.yaw = nearestAngle(target.yaw, cam.yaw);
  }
  function home() {
    interrupt();
    atEntrance = true;
    focused = true;
    selected = 0;
    selectedByBar = false;
    api.select(0);
    stop();
    marked = performance.now();
    Object.assign(
      target,
      { x: 0, y: 1.4, z: innerWidth < innerHeight ? 4.02 : 3.69, yaw: 0, pitch: -0.02, focus: 3.98 },
    );
    target.yaw = nearestAngle(target.yaw, cam.yaw || 0);
  }
  function bar() {
    interrupt();
    atEntrance = false;
    focused = true;
    stop();
    selectedByBar = true;
    api.select(-1);
    // Look down a touch on wide screens, so the taps clear the order card.
    const tall = innerWidth < innerHeight;
    Object.assign(target, { x: 0, y: 1.54, z: tall ? -3.85 : -4.95,
      yaw: nearestAngle(0, cam.yaw), pitch: tall ? 0.03 : -0.05, focus: 3.16 });
  }
  // The levers, the house bottles and the glass in front of you.
  let drinks = null;
  const counterZ = -1.89 - extra;
  function counter(close) {
    interrupt();
    const pose = willowCounter(innerWidth, innerHeight, eye.fov, close);
    Object.assign(target, pose, { z: pose.z + counterZ, yaw: nearestAngle(0, cam.yaw) });
  }
  function served(action, value) {
    if (action === 'drink' && value.state === 'ready' && value.at === 'bar' && value.left === 1 &&
      selectedByBar && focused) counter(true);
    api.serve?.(action, value);
  }
  function openBar() {
    drinks = willowBar.make(T, { scene, quality, drinks: api.drinks ?? [], z: counterZ, say: served,
      build(name, draw) {
        const group = new T.Group();
        buildMeshes(group, drawing(name, plan.assemble(draw)));
        return group;
      } });
  }
  // The clear corner of each control deck, to the left of the player.
  function ledge(id) {
    const unit = [...units.values()].find((u) => u.p.id === id);
    if (!unit) return null;
    unit.group.updateWorldMatrix(true, false);
    return unit.group.localToWorld(new T.Vector3(...willowBar.LEDGE));
  }
  function pour(drink) {
    if (!drinks || !drink) return;
    if (!selectedByBar || !focused) bar();
    counter(false);
    drinks.pour(drink);
    dirty = true;
  }
  function sip() {
    if (drinks?.sip(api.sips)) dirty = true;
  }
  function carry(id) {
    const spot = ledge(id);
    if (spot && drinks?.carry(id, spot)) dirty = true;
  }
  /** Puts back a glass from before a game, where it stood and as full as it was. */
  function place(drink, left, at) {
    const spot = at === 'bar' ? null : ledge(at);
    if (!drinks || !drink || (at !== 'bar' && !spot)) return;
    drinks.place(drink, left, at, spot);
    dirty = true;
  }
  function resize() {
    const ratio = innerWidth / innerHeight;
    const scale = Math.min(
      Math.max(devicePixelRatio * 1.25, 1.5), 3,
      Math.sqrt((quality.lens ? 6400000 : quality.atmosphere ? 3000000 : 960 * 540) / (innerWidth * innerHeight)),
    );
    const w = Math.round(innerWidth * scale),
      h = Math.round(innerHeight * scale);
    renderer.setSize(w, h, false);
    eye.aspect = ratio;
    eye.fov = clamp(Math.max(54, (2 * Math.atan(0.802 / ratio) * 180) / Math.PI), 52, 78);
    if (ratio < 0.94) eye.fov = clamp((2 * Math.atan(0.503 / ratio) * 180) / Math.PI, 65, 98);
    eye.updateProjectionMatrix();
    lens.resize(w, h);
    if (atEntrance && !trip) {
      home();
      Object.assign(cam, target);
    }
    if (selectedByBar && focused) {
      const glass = drinks?.glass;
      if (glass?.at === 'bar') counter(!glass.busy);
      else bar();
    }
    dirty = reflected = true;
  }
  resize();
  function graphicsFailure(err) {
    console.warn('Could not assemble room', err);
    api.flat();
  }
  Promise.all(images)
    .then(async () => {
      construct(scene, 'front');
      if (items.length > 1) construct(scene, 'shirt');
      construct(scene, 'back').position.z = -extra;
      const dressing = plan.assemble((tools) => collectibles(tools, keepsakes, extra));
      buildMeshes(scene, drawing('keepsakes', dressing));
      populate(cam.z);
      lights();
      await Promise.all(opening);
      opening.length = 0;
      batchRoom();
      openBar();
      ready = dirty = reflected = true;
    })
    .catch(graphicsFailure);
  addEventListener('resize', resize);
  canvas.addEventListener('webglcontextlost', api.flat);
  addEventListener('keydown', (e) => {
    if (!running || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
      if (trip?.play != null) return;
      interrupt();
      keys.add(e.code);
      focused = atEntrance = false;
      e.preventDefault();
    }
    if (e.key === 'Home' || e.key === 'Escape') {
      e.preventDefault();
      home();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => {
    if (!running || !e.isPrimary || trip?.play != null) return;
    interrupt();
    canvas.focus({ preventScroll: true });
    drag = { x: e.clientX, y: e.clientY, yaw: target.yaw, pitch: target.pitch, cabinet: focused && !selectedByBar && !atEntrance, t: performance.now() };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) < 5) return;
    atEntrance = focused = false;
    target.yaw = drag.yaw + dx * 3.2 / innerWidth;
    target.pitch = clamp(drag.pitch + dy * 2.1 / innerHeight, -0.883, 0.78);
  });
  canvas.addEventListener('pointercancel', () => (drag = null));
  canvas.addEventListener('pointerup', (e) => {
    if (!drag || !e.isPrimary) return;
    const d = drag;
    drag = null;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (
      d.cabinet && e.pointerType === 'touch' &&
      Math.abs(dx) > 55 &&
      Math.abs(dx) > Math.abs(dy) * 1.5 &&
      performance.now() - d.t < 450
    ) {
      api.shift(dx < 0 ? 1 : -1);
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) > 8) return;
    pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    ray.setFromCamera(pointer, eye);
    const service = drinks?.hit(ray.ray, selectedByBar ? 'bar' : focused && !atEntrance ? items[selected]?.id : null);
    if (service) return api.serve?.('service', service);
    const hit = ray.intersectObjects([...units.values()].map((u) => u.group))[0];
    for (const prize of prizeBanks) {
      const bank = prize.hit?.(ray.ray, hit?.distance);
      if (bank != null) return api.prizes(bank);
    }
    if (!hit) {
      // Tap the lit bar at the back or a patch of floor in the aisle.
      const floor = ray.intersectObjects(lens.floors)[0]?.point;
      if (hitsWillowBar(ray.ray, extra)) bar();
      else if (floor && Math.abs(floor.x) < 1.6 && floor.z >= -4.96 - extra) {
        focused = atEntrance = false;
        target.z = clamp(floor.z, -4.52 - extra, 3.69);
        target.x = clamp(floor.x, -.8, .8);
      }
      return;
    }
    for (const [i, u] of units)
      if (hit.object.parent === u.group) {
        if (i === selected && focused && !atEntrance && !selectedByBar) play(i);
        else seek(i);
        break;
      }
  });
  function nearest(now) {
    // Walking up to the counter is the same as asking for the bar.
    if (cam.z < -0.9 - extra && Math.cos(cam.yaw) > 0.74) {
      if (!selectedByBar) {
        selectedByBar = true;
        stop();
        api.select(-1);
      }
      target.focus = clamp(cam.z + 3.1 + 1.89 + extra, 1.1, 4.25);
      return;
    }
    let best = Infinity,
      index = selected;
    for (const { spot: s } of units.values()) {
      const dx = cam.x - s.x,
        dz = cam.z - s.z;
      const angle = Math.abs(nearestAngle(Math.atan2(dx, dz), cam.yaw) - cam.yaw);
      const score = angle + Math.hypot(dx, dz) * 0.149;
      if (score < best) {
        best = score;
        index = s.i;
      }
    }
    if (index !== selected || selectedByBar) {
      selectedByBar = false;
      selected = index;
      api.select(index);
      stop();
    }
    target.focus = clamp(Math.hypot(cam.x - spots[index].x, cam.z - spots[index].z) - 0.325, 1.1, 4.25);
    marked = now;
  }
  function tick(now) {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min((now - last) * 0.001, 0.051);
    last = now;
    if (!ready) return;
    const forward =
      Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
    const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    if (forward || side) {
      const step = (dt * 2.33) / Math.max(1, Math.hypot(forward, side));
      const c = Math.cos(target.yaw),
        s = Math.sin(target.yaw);
      target.z = clamp(target.z - step * (forward * c + side * s), -4.605 - extra, 3.69);
      const bound = target.z > 1.45 ? 1.376 : 0.803;
      target.x = clamp(target.x + step * (side * c - forward * s), -bound, bound);
    }
    // Keep collecting movement while busy. Only advance the trip (including
    // its one-time game handoff) when we can draw the resulting camera pose.
    const motionDt = queue ? queue.motionStep(dt) : dt;
    if (motionDt == null) return;
    let moved = !!trip;
    const launch = trip ? advance(now) : undefined;
    if (!moved) for (const k of ['x', 'y', 'z', 'pitch', 'yaw', 'focus']) {
      const delta = target[k] - cam[k];
      if (delta === 0) continue;
      cam[k] += reduced || Math.abs(delta) < 0.0001 ? delta : delta * (1 - Math.exp(-motionDt * 11));
      moved = true;
    }
    if (drinks?.step(motionDt, cam, reduced)) dirty = true;
    if (dirty || moved) {
      populate(cam.z);
      lights();
      eye.position.set(cam.x, cam.y, cam.z);
      eye.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ');
      if (!focused) nearest(now);
    }
    if (launch == null && !selectedByBar && !atEntrance && focused && quality.atmosphere && now - marked > 310 && !reduced && units.get(selected)?.p.clip) preview(units.get(selected));
    if (!moved && !dirty && !reflected && (!playing || playing.media.video.requestVideoFrameCallback))
      return;
    try {
      if (probe) capture();
      lens.draw(reflected || moved || (!!playing && frame % 6 === 0), cam.focus);
      queue?.submitted();
      if (typeof launch === 'number') api.launch(launch);
      if (!frame) api.ready();
      dirty = reflected = false;
      frame++;
    } catch (error) {
      console.warn('Graphics unavailable', error);
      api.flat();
    }
  }
  return {
    seek, home, bar, play, reveal, pour, sip, carry, place,
    record(i, line) {
      units.get(i)?.sign?.(line);
    },
    update(active, reduce) {
      reduced = reduce;
      if (!active || reduced) stop();
      if (running === active) return;
      running = active;
      queue?.pause();
      keys.clear();
      drag = null;
      cancelAnimationFrame(raf);
      if (running) {
        dirty = reflected = true;
        last = marked = performance.now();
        raf = requestAnimationFrame(tick);
      }
    },
  };
};
