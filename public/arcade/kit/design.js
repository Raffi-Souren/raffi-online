// Read a small raster once per cover. The palette, contrast, edge direction,
// silhouette and luminance bands drive the woodwork as well as the graphics.
globalThis.cabinetStudio = (() => {
  const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
  function hash(str) {
    let code = 2166136261;
    for (const ch of str) code = Math.imul(code ^ ch.codePointAt(0), 16777619);
    return code >>> 0;
  }
  function random(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  const hex = (a) =>
    '#' +
    a
      .map((n) =>
        Math.round(clamp(n, 0, 255))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('');
  const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const light = (a) => (a[0] * 0.24 + a[1] * 0.66 + a[2] * 0.1) / 255;
  const sat = (a) => (Math.max(...a) - Math.min(...a)) / 255;
  function blend(a, b, f) {
    return hex(rgb(a).map((v, i) => v * (1 - f) + rgb(b)[i] * f));
  }
  function sample(img) {
    if (!img) return null;
    const canvas = document.createElement('canvas'),
      n = 48;
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, n, n);
    let pixels;
    try {
      pixels = ctx.getImageData(0, 0, n, n).data;
    } catch {
      return null;
    }
    const bins = new Map(),
      bands = Array(12).fill(0),
      luma = new Float32Array(n * n);
    let count = 0,
      dx = 0,
      dy = 0,
      lum = 0,
      variance = 0,
      seed = 0;
    for (let i = 0; i < n * n; i++) {
      let j = i * 4;
      if (pixels[j + 3] < 96) continue;
      const [r, g, b] = [pixels[j], pixels[j + 1], pixels[j + 2]];
      const bucket = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
      seed = Math.imul(seed ^ bucket, 16777619);
      const entry = bins.get(bucket) || [0, 0, 0, 0];
      entry[0] += r;
      entry[1] += g;
      entry[2] += b;
      entry[3]++;
      bins.set(bucket, entry);
      const v = light([r, g, b]);
      luma[i] = v;
      lum += v;
      variance += v * v;
      count++;
      const x = i % n;
      bands[x >> 2] += v / (4 * n);
      if (x) dx += Math.abs(v - luma[i - 1]);
      if (i >= n) dy += Math.abs(v - luma[i - n]);
    }
    if (!count) return null;
    const swatches = [...bins.values()].map((a) => ({ c: a.slice(0, 3).map((v) => v / a[3]), n: a[3] }));
    const pick = (fn) => swatches.reduce((best, v) => (fn(v) > fn(best) ? v : best));
    const base = pick((a) => a.n).c;
    const vivid = ({ n, c }) => Math.pow(n, 0.51) * (0.04 + sat(c) * 1.6) * (0.4 + light(c));
    const ink = pick(vivid).c;
    const other = pick(
      (a) => (vivid(a) + Math.sqrt(a.n) * 0.13) * Math.hypot(...a.c.map((c, i) => c - ink[i])),
    ).c;
    return {
      dominant: hex(base),
      ink: hex(ink),
      other: hex(other),
      bands,
      ratio: img.width / img.height,
      edge: clamp(((dx + dy) / count) * 4),
      vertical: dx / (dx + dy + 0.0001),
      contrast: Math.sqrt(Math.max(0, variance / count - (lum / count) ** 2)),
      lum: lum / count,
      seed,
    };
  }
  const hints = [
    [/puck|hockey|rink/, 'rink', 'sticks'],
    [/gridiron|rugby|touchdown|american football/, 'gridiron', 'pads'],
    [/volley/, 'net', 'solo'],
    [/dice|board game|tabletop/, 'dice', 'dials'],
    [/torii|shrine|dojo|shogun/, 'gate', 'sticks'],
    [/rain|water|hydro/, 'water', 'pads'],
    [/hoop|basket|dunk|court/, 'hoops', 'ball'],
    [/football|pitch|soccer|goal|kick|stadium/, 'pitch', 'sticks'],
    [/tennis|padel|racket|badminton|ping pong/, 'racket', 'sticks'],
    [
      /redline|racer|drive|drift|kart|rally|turbo|racing|race|\bgp\b|overtake|road|motor|speedway/,
      'road',
      'wheel',
    ],
    [/sea|ocean|sail|tide|cargo|pirate|wake|naut|ship|harbor|cruise/, 'sail', 'dials'],
    [/cosmo|galaxy|orbit|planet|moon|lunar|astro|space|comet/, 'orbit', 'solo'],
    [/mix|vinyl|disc|groove|record|turntable|dj\b/, 'vinyl', 'mix'],
    [/piano|synth|chord|keys|sound|wave|music/, 'sound', 'piano'],
    [/drum|beat|rhythm|sampler/, 'sound', 'pads'],
    [/lens|camera|photo|snap/, 'lens', 'dials'],
    [/cinema|movie|video|movie|reel|film/, 'reel', 'mix'],
    [/iris|palette|paint|sketch|draw|ink|color|canvas/, 'bloom', 'ball'],
    [/garden|forest|zen|tree|farm|botan/, 'garden', 'ball'],
    [/crystal|jewel|gem|mineral/, 'gem', 'sticks'],
    [/city|urban|tower|neon|metro|skyline/, 'metro', 'solo'],
    [/peak|snow|ski|mountain|trail|summit/, 'peaks', 'solo'],
    [/pixel|block|brick|tile|puzzle/, 'pixel', 'pads'],
    [/radar|radio|signal|scan/, 'signal', 'dials'],
    [/studio|code|notes?|terminal|text|editor|type/, 'circuit', 'keys'],
  ];
  function design(project, image, logo, duplicate = 0) {
    const mark = logo && sample(logo),
      stats = sample(image) || mark;
    const identity = hash(
      [project.title, project.kind, project.style || '', project.variant || '', duplicate].join('/'),
    );
    const seed = (identity ^ (stats?.seed || 0) ^ (mark?.seed * 7 || 0)) >>> 0;
    const rand = random(seed),
      pick = (list) => list[Math.floor(rand() * list.length)];
    const match = (s) => hints.find(([re]) => re.test((s || '').toLowerCase()));
    const hint = match(project.style) || match(project.title);
    const old =
      project.cabinet &&
      {
        racing: ['road', 'wheel'],
        keyboard: ['circuit', 'keys'],
        joystick: ['pixel', 'sticks'],
        orbit: ['orbit', 'sticks'],
      }[project.cabinet];
    const edge = stats?.edge ?? rand(),
      vert = stats?.vertical ?? rand(),
      tone = stats?.lum ?? rand(),
      contrast = stats?.contrast ?? rand() * 0.3;
    const crown =
      project.crown ||
      old?.[0] ||
      hint?.[1] ||
      pick(
        edge > 0.62
          ? ['pixel', 'metro', 'circuit', 'gem', 'lattice']
          : vert > 0.53
            ? ['peaks', 'arc', 'sound', 'bloom', 'signal']
            : ['lattice', 'arc', 'bloom', 'orbit', 'gem'],
      );
    const controls =
      project.controls ||
      old?.[1] ||
      hint?.[2] ||
      (project.kind === 'app'
        ? pick(['keys', 'dials', 'ball', 'pads', 'mix'])
        : pick(['solo', 'sticks', 'ball', 'pads']));
    const profile =
      project.profile ||
      { road: 'slope', bloom: 'curve', orbit: 'arch', metro: 'steps', circuit: 'spines', vinyl: 'sweep' }[
        crown
      ] ||
      pick(edge > 0.63 ? ['steps', 'spines', 'slope'] : ['curve', 'sweep', 'arch', 'slope']);
    const model =
      controls === 'wheel' ? 0 : controls === 'keys' ? 2 : crown === 'orbit' || vert > 0.61 ? 1 : 3;
    const baseColor =
      project.color ||
      (mark && sat(rgb(mark.ink)) > 0.21 ? mark.ink : null) ||
      stats?.ink ||
      pick(['#e64728', '#ffbe51', '#2f99cf', '#50c88e', '#da5786', '#b752c8', '#56cee7', '#7d8ce1']);
    const accent = light(rgb(baseColor)) < 0.34 ? blend(baseColor, '#ffeedb', 0.23) : baseColor;
    let second = stats?.other || pick(['#ffcc58', '#74e4c8', '#ff6842', '#eea2e3']);
    if (Math.abs(light(rgb(second)) - light(rgb(accent))) < 0.19 || light(rgb(second)) < 0.14)
      second = blend(second, '#fff0bd', 0.64);
    const base = stats?.dominant || blend(accent, '#201931', 0.4);
    const pale = tone > 0.62 || (!stats && rand() > 0.84);
    const paint = blend(blend(base, accent, 0.34), pale ? '#fff5da' : '#0b1020', pale ? 0.46 : 0.22);
    const dark = blend(base, '#060811', 0.76);
    const trim = blend(second, '#ffedce', 0.25);
    const bands = stats?.bands || Array.from({ length: 12 }, () => rand() * 0.8 + 0.1);
    const style = ['pitch', 'hoops', 'racket'].includes(crown)
      ? 'arena'
      : controls === 'wheel'
        ? 'race'
        : ['piano', 'mix', 'dials', 'keys'].includes(controls)
          ? 'studio'
          : profile === 'arch' || profile === 'curve'
            ? 'orbit'
            : profile === 'steps' || profile === 'spines'
              ? 'pixel'
              : 'classic';
    return {
      seed,
      style,
      negative: mark ? mark.lum < 0.47 : null,
      accent,
      second,
      paint,
      base,
      dark,
      trim,
      pale,
      crown,
      controls,
      profile,
      model,
      edge,
      vert,
      tone,
      bands,
      width: 0.863 + 0.15 * rand() + 0.032 * clamp((stats?.ratio || 1) / 2),
      height: 0.919 + 0.083 * rand() + 0.021 * (1 - edge),
      depth: 0.918 + 0.098 * rand() + 0.057 * vert,
      rise: 0.046 + 0.055 * rand() + 0.043 * contrast,
      flare: 0.023 + 0.027 * rand() + 0.036 * vert,
      flutes: 3 + Math.floor(5 * edge + rand() * 3),
      round: rand(),
      emblem: project.sculpture || null,
      font:
        controls === 'wheel'
          ? 'speed'
          : project.kind === 'app'
            ? pick(['book', 'mono', 'clean'])
            : pick(['speed', 'slab', 'clean', 'arcade']),
      stripes: 2 + Math.floor(rand() * 3),
      pattern: Math.floor(rand() * 6),
      finish: project.finish || pick(['enamel', 'satin', 'alloy', 'enamel']),
    };
  }
  return { design, random, blend, hash, sample };
})();
