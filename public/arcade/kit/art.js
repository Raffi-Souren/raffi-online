// In-room illustration. All textures are drawn locally. The same images
// appear on the light boxes and instruction decals without network access.
window.roomArt = function (T, anisotropy = 4, drinks = []) {
  let seed = 811;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pale = '#fff3cd',
    ink = '#181529';
  function canvas(w, h, paint) {
    const page = document.createElement('canvas');
    page.width = w;
    page.height = h;
    const c = page.getContext('2d');
    paint(c, w, h);
    const map = new T.CanvasTexture(page);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = anisotropy;
    return map;
  }
  function rect(c, color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function disk(c, color, x, y, r) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  function line(c, color, width, ...p) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.stroke();
  }
  function gradient(c, h, ...colors) {
    const g = c.createLinearGradient(0, 0, 0, h);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  }
  function glow(c, x, y, r, color, power = 1) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color + '00');
    c.save();
    c.globalAlpha = power;
    rect(c, g, x - r, y - r, r * 2, r * 2);
    c.restore();
  }
  function type(c, msg, x, y, size, max, color, italic = false) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = (italic ? 'italic ' : '') + '900 ' + size + 'px "Arial Black",Impact,Arial,sans-serif';
    c.fillStyle = color;
    c.fillText(msg, x, y, max);
  }
  let grain;
  function noise(c, w, h, count) {
    if (!grain) {
      grain = document.createElement('canvas');
      grain.width = grain.height = 192;
      const g = grain.getContext('2d');
      for (let i = 0; i < 3720; i++)
        rect(g, i % 2 ? '#eefeff13' : '#11051a28', rnd() * 192, rnd() * 192, 1 + rnd() * 1.7, 1 + rnd());
    }
    c.save();
    c.globalAlpha = Math.min(1, (count * 10) / (w * h));
    c.fillStyle = c.createPattern(grain, 'repeat');
    c.fillRect(0, 0, w, h);
    c.restore();
  }
  function image(p, i) {
    const a = p.color;
    return canvas(560, 420, (c, w, h) => {
      rect(c, gradient(c, 290, '#0b1041', '#56365c', a), 0, 0, w, h);
      for (let j = 0; j < 105; j++) disk(c, pale, rnd() * w, rnd() * 166, rnd() * 1.5);
      if (i === 3) {
        // A title-specific star field for stick cabinets with no cover.
        glow(c, 241, 231, 209, a, 0.79);
        const radius = 116;
        for (let k = 0; k < 4; k++) {
          c.beginPath();
          c.lineWidth = k % 2 ? 3 : 6;
          c.strokeStyle = k % 2 ? pale : a;
          c.arc(280, 204, radius + k * 10, 0.464 * k, Math.PI * 1.37 + 0.474 * k);
          c.stroke();
        }
        for (let j = 0; j < 112; j++) {
          const r = 163 + rnd() * 156,
            angle = rnd() * Math.PI * 2;
          const x = 280 + r * Math.cos(angle),
            y = 204 + r * Math.sin(angle);
          line(c, j % 2 ? pale : a, 1.6, x, y, x + 20 * Math.cos(angle), y + 20 * Math.sin(angle));
        }
        type(c, Array.from(p.title)[0].toUpperCase(), 286, 201, 208, 197, ink, true);
        type(c, Array.from(p.title)[0].toUpperCase(), 277, 192, 208, 197, pale, true);
      } else if (i % 3 === 0) {
        disk(c, '#fff2ae', 278, 170, 94);
        for (let y = 155; y < 265; y += 10) rect(c, a, 175, y, 204, 1 + (y - 150) * 0.06);
        for (let j = 0; j < 85; j++) {
          const x = rnd() * w,
            y = 212 - rnd() * (28 + Math.abs(x - 280) / 2);
          rect(c, ink, x, y, 20, 220);
          for (let r = y + 4; r < 207; r += 8)
            if (rnd() > 0.55) rect(c, rnd() > 0.33 ? a : '#ffe57d', x + 3, r, 7, 4);
        }
        rect(c, '#161329', 0, 207, w, 218);
        for (const x of [0, 110, 200, 361, 450, 560]) line(c, '#e34b88', 4, 280, 201, x, 420);
        for (let t = 1; t < 13; t++) rect(c, '#a13362', 0, 210 + t * t * 2, w, 2);
        for (let s of [-1, 1]) {
          line(c, '#ffc654', 9, 280 + s * 60, 209, 280 + s * 340, 361);
          line(c, pale, 5, 280 + s * 65, 209, 280 + s * 340, 345);
        }
        rect(c, '#201225', 189, 298, 182, 53);
        rect(c, '#a82046', 193, 290, 174, 45);
        rect(c, '#ff4739', 213, 266, 134, 34);
        rect(c, '#1c1d3c', 220, 272, 120, 21);
        rect(c, '#140e21', 201, 300, 158, 24);
        for (let x of [207, 299]) {
          glow(c, x + 24, 314, 66, '#ff3029', 0.7);
          rect(c, '#ffe788', x, 306, 54, 10);
        }
        rect(c, '#ffdbc4', 264, 321, 30, 9);
      } else if (i % 3 === 1) {
        rect(c, '#090f20', 0, 0, w, h);
        glow(c, 255, 180, 247, a, 0.32);
        for (let n = 0; n < 66; n++) {
          c.strokeStyle = n % 4 === 0 ? pale : a;
          c.lineWidth = 2;
          c.beginPath();
          c.ellipse(
            280 + Math.cos(n * 0.19) * 57,
            194 + Math.sin(n * 0.19) * 44,
            79,
            140,
            n * 0.1,
            0,
            Math.PI * 2,
          );
          c.stroke();
        }
      } else {
        disk(c, '#ffd5af', 350, 173, 110);
        glow(c, 350, 158, 174, '#ffebca', 0.5);
        for (let j = 0; j < 3; j++) {
          for (let x = 0; x < w; x += 2) {
            const y = 230 + 46 * j + Math.sin(x * 0.017 + j) * 37 + Math.sin(x * 0.074) * 4 + rnd() * 5;
            rect(c, ['#533668', '#27234c', '#14132b'][j], x, y, 2, h - y);
          }
        }
        line(c, pale, 3, 119, 260, 284, 97);
        disk(c, pale, 284, 97, 9);
        glow(c, 283, 97, 45, '#ffd064');
      }
      rect(c, '#150a1fbe', 0, 360, w, 60);
      type(c, p.kind === 'game' ? 'P U S H   S T A R T' : 'O P E N   A P P', 280, 389, 19, 340, pale);
      type(c, short(p.title).toUpperCase(), 280, 49, 38, 475, pale, true);
      noise(c, w, h, 3900);
    });
  }
  const short = (s) => (s.length > 28 ? s.slice(0, 27) + '…' : s);
  function sign(title) {
    return canvas(1536, 320, (c, w, h) => {
      rect(c, '#160d0d', 0, 0, w, h);
      for (let i = 0; i < h; i += 13) rect(c, '#281015', 0, i, w, 4);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      // A real sign has a frame, fastening screws and exposed standoffs.
      for (const x of [59, w - 59]) {
        for (const y of [32, h - 32]) {
          disk(c, '#4d2718', x, y, 9);
          disk(c, '#f7ae64', x - 1, y - 1, 5);
          line(c, '#713324', 3, x - 3, y + 3, x + 3, y - 3);
        }
        glow(c, x + (x < w / 2 ? 61 : -61), 147, 139, '#d3231f', 0.32);
      }
      const lineText = short(title);
      c.font = 'italic 900 204px "Georgia",serif';
      for (const [width, shade, blur] of [
        [15, '#7e0918', 36],
        [10, '#ff2135', 14],
        [6, '#ff4c64', 9],
        [2.5, '#ffe7b2', 4],
      ]) {
        c.lineWidth = width;
        c.shadowBlur = blur;
        c.strokeStyle = shade;
        c.shadowColor = '#ff1225';
        c.strokeText(lineText, w / 2, 128, 1320);
      }
      c.font = 'bold 45px sans-serif';
      c.fillStyle = '#ffbe67';
      c.shadowColor = '#ff3614';
      c.shadowBlur = 18;
      c.fillText('A R C A D E   •   B A R', w / 2, 270, 494);
      for (const y of [264, 275]) {
        line(c, '#ff562f', 4, 230, y, 500, y);
        line(c, '#ff562f', 4, 1036, y, 1306, y);
      }
    });
  }
  function fit(c, source, x, y, w, h, mode = 'cover') {
    const z = (mode === 'contain' ? Math.min : Math.max)(w / source.width, h / source.height);
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.drawImage(
      source,
      x + (w - source.width * z) / 2,
      y + (h - source.height * z) / 2,
      source.width * z,
      source.height * z,
    );
    c.restore();
  }
  function bands(c, d, w, h) {
    c.save();
    c.globalAlpha = 0.32;
    for (let k = 0; k < 12; k++) {
      const r = d.bands[k],
        color = [d.accent, d.trim, d.second][k % 3];
      const x = (w * (k + 0.5)) / 12;
      if (d.pattern === 0) line(c, color, 2 + k * 0.74, x - w * 0.1, 0, x + w * 0.13, h);
      if (d.pattern === 1) {
        c.strokeStyle = color;
        c.lineWidth = 4;
        c.beginPath();
        c.arc(w * 0.62, h * 0.49, (k + 1) * w * 0.052, 0, Math.PI * 2);
        c.stroke();
      }
      if (d.pattern === 2) rect(c, color, x - w / 39, h * (1 - r), w / 19, h * r);
      if (d.pattern === 3)
        line(c, color, 5, 0, (k * h) / 9, w * 0.4, (k * h) / 9 - h * 0.21, w, (k * h) / 9);
      if (d.pattern === 4) for (let j = 0; j < 10; j++) disk(c, color, x, h * j * 0.12, 1 + r * w * 0.019);
      if (d.pattern === 5) line(c, color, 5, x, 0, w * 0.5, h * 0.58, x, h);
    }
    c.restore();
  }
  function wordmark(c, p, d, logo, x, y, w, h) {
    if (logo) {
      c.save();
      c.shadowColor = d.negative ? '#fff4cf' : '#0d070d';
      c.shadowBlur = h * 0.085;
      c.shadowOffsetY = h * 0.02;
      for (let j = 0; j < 2; j++) fit(c, logo, x - w / 2, y - h / 2, w, h, 'contain');
      c.restore();
      return;
    }
    const size = h * 0.915;
    const face = {
      speed: 'italic 1000 ' + size + 'px Impact, "Arial Black", sans-serif',
      book: 'italic 900 ' + size + 'px Georgia,serif',
      arcade: 'bold ' + size + 'px Consolas,monospace',
      slab: '900 ' + size + 'px Georgia,serif',
      mono: 'bold ' + size + 'px monospace',
      clean: '900 ' + size + 'px "Arial Black",Arial,sans-serif',
    }[d.font];
    const name = ['clean', 'book'].includes(d.font) ? short(p.title) : short(p.title).toUpperCase();
    c.save();
    c.lineJoin = 'round';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = face;
    c.lineWidth = h * 0.11;
    c.strokeStyle = d.dark;
    c.strokeText(name, x + h * 0.032, y + h * 0.071, w);
    c.strokeStyle = d.accent;
    c.lineWidth = h * 0.078;
    c.strokeText(name, x, y, w);
    c.fillStyle = d.dark;
    c.lineWidth = h * 0.063;
    c.strokeStyle = d.dark;
    c.strokeText(name, x, y, w);
    c.fillStyle = d.pale || d.controls === 'wheel' ? d.accent : pale;
    c.fillText(name, x, y, w);
    c.restore();
  }
  // The nearest cabinet has about 140 pixels of marquee at the door. Use a
  // second line for long names so the main letters still read down the aisle.
  function marquee(p, index, picture, d, logo, strip, record) {
    return canvas(1024, 238, (c, w, h) => {
      if (strip) {
        fit(c, strip, 0, 0, w, h, 'contain');
        return;
      }
      const race = p.id === 'borough-gp',
        party = p.id === 'block-party-brawl',
        mash = p.id === 'dockyard',
        hunters = p.id === 'signal-lost',
        vinyl = p.id === 'dead-wax';
      const bg = race ? '#08142d' : party ? '#3a1a27' : mash ? '#261841' : d.dark;
      const bright = race ? '#e4fcff' : hunters ? '#fff1fd' : vinyl ? '#dfffa5' : pale;
      rect(c, gradient(c, h, cabinetStudio.blend(d.paint, bg, 0.48), bg, bg), 0, 0, w, h);
      const [top, bottom] = race ? ['BOROUGH', 'GRAND PRIX']
        : party ? ['BLOCK PARTY', 'BRAWL']
        : mash ? ['SUPER', 'MASH BROS']
        : hunters ? ['ALIEN VS', 'PREDATOR'] : ['', p.title.toUpperCase()];
      for (const side of [1, -1]) {
        c.save();
        if (side < 0) { c.translate(w, 0); c.scale(-1, 1); }
        if (race) {
          c.transform(1, 0, -0.25, 1, 0, 0);
          for (let i = 0; i < 4; i++)
            for (let j = 0; j < 8; j++)
              if ((i + j) % 2) rect(c, '#b5e6fa', 31 * i, 31 * j, 31, 31);
          line(c, '#ff6237', 23, 142, 0, 142, h);
          line(c, d.accent, 11, 172, 0, 172, h);
        } else if (party) {
          for (const y of [36, 92, 146, 201])
            line(c, '#cf423f', 20, 0, y + 22, 248, y - 23);
          c.beginPath();
          c.moveTo(136, 14);
          for (const [x, y] of [[222, 14], [143, 96], [207, 96], [46, 226], [101, 133], [42, 133]]) c.lineTo(x, y);
          c.closePath();
          c.strokeStyle = ink;
          c.lineWidth = 16;
          c.stroke();
          c.fillStyle = d.accent;
          c.fill();
        } else if (mash) {
          disk(c, '#ff9578', 66, 109, 91);
          for (let j = 0; j < 7; j++) rect(c, '#ac5f9c', 0, 106 + j * 13, 157, j + 2);
          for (const [x, y, color] of [[0, 98, '#ff4cb2'], [44, 149, '#bdff54'], [88, 121, '#64f3fe'], [132, 183, '#ff4cb2']]) {
            rect(c, '#261841', x, y, 44, h - y);
            rect(c, color, x, y, 44, 7);
            for (let row = y + 17; row < h; row += 19) rect(c, color, x + 10, row, 11, 6);
          }
        } else if (hunters) {
          glow(c, 86, h / 2, 141, '#cb2382', 0.78);
          for (let j = 0; j < 3; j++) {
            const x = 109 + j * 36;
            c.beginPath();
            c.moveTo(x, 6);
            c.quadraticCurveTo(x - 95, 62, x - 111, 229);
            c.quadraticCurveTo(x - 72, 109, x, 6);
            c.fillStyle = j === 1 ? '#fff6c3' : '#82ede0';
            c.fill();
          }
        } else if (vinyl) {
          disk(c, '#090b12', 6, h / 2, 162);
          for (let r = 65; r < 167; r += 14) {
            c.beginPath();
            c.strokeStyle = r > 145 ? d.accent : '#626047';
            c.lineWidth = 3;
            c.arc(6, h / 2, r, 0, 2 * Math.PI);
            c.stroke();
          }
          disk(c, '#eb5e35', 6, h / 2, 56);
        } else {
          for (let i = 0; i < 3; i++) {
            const x = 4 + i * 34;
            line(c, i === 1 ? '#ffc760' : d.accent, 24, x, 0, x + 66, h / 2, x, h);
          }
        }
        c.restore();
      }
      c.save();
      if (record) c.scale(1, .63);
      if (logo) fit(c, logo, 166, 20, 692, 198, 'contain');
      else {
        c.save();
        c.translate(w / 2, top ? 152 : h / 2);
        if (race || party || vinyl) c.transform(1, 0, -0.19, 1, 0, 0);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        const span = party ? 508 : vinyl ? 638 : 674;
        const face = party ? 'Georgia,serif' : 'Arial,"DejaVu Sans",sans-serif';
        c.font = '900 ' + (top ? 146 : 155) + 'px ' + face;
        c.lineWidth = 9;
        c.strokeStyle = '#100c18';
        c.strokeText(bottom, 0, 0, span);
        c.fillStyle = hunters || mash ? '#ff3c97' : race ? '#1560ac' : party ? '#d43b29' : '#070b0d';
        c.fillText(bottom, 0, 8, span);
        c.fillStyle = bright;
        c.fillText(bottom, 0, 0, span);
        c.restore();
        if (top) type(c, top, w / 2, 51, 67, 466, d.accent, race);
      }
      c.restore();
      if (record) {
        rect(c, '#0c0a11', 160, 150, w - 320, 80);
        rect(c, '#ffc166', 161, 150, w - 322, 2);
        c.save();
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = 'bold 65px monospace';
        c.shadowBlur = 12;
        c.shadowColor = '#ff7900';
        c.fillStyle = '#ffe69b';
        c.fillText(record, w / 2, 191, w - 360);
        c.restore();
      }
      for (const y of [0, h - 8]) rect(c, d.accent, 0, y, w, 8);
      noise(c, w, h, 9500);
    });
  }
  function jacket(p, i, cover, d, logo) {
    return canvas(432, 864, (c, w, h) => {
      rect(c, d.dark, 0, 0, w, h);
      bands(c, d, w, h);
      const lift = d.profile === 'steps' ? 10 : 65 + 120 * d.vert;
      c.save();
      c.beginPath();
      c.moveTo(0, 107 + lift);
      c.lineTo(w, 109);
      c.lineTo(w, 560 - lift * 0.5);
      c.lineTo(0, 574 + lift * 0.5);
      c.closePath();
      c.clip();
      fit(c, cover, -7, 103, w + 14, 484 + lift * 0.55);
      c.restore();
      for (let j = 0; j < d.stripes; j++)
        line(
          c,
          [d.accent, d.trim, d.paint, d.second][j],
          15,
          0,
          586 + lift * 0.5 + 20 * j,
          w,
          570 - lift * 0.5 + 20 * j,
        );
      rect(c, d.dark, 0, 696, w, 148);
      if (d.negative) rect(c, d.trim, 11, 689, w - 22, 107);
      wordmark(c, p, d, logo, w * 0.5, 746, w * 0.864, 76);
      type(
        c,
        'WILLOW PLACE     /     CAB ' + String(i + 1).padStart(2, '0'),
        w * 0.5,
        811,
        19,
        w * 0.78,
        d.trim,
      );
      noise(c, w, h, 26619);
    });
  }
  function panelArt(d, p) {
    return canvas(768, 308, (c, w, h) => {
      rect(c, gradient(c, h, d.dark, d.paint, d.dark), 0, 0, w, h);
      bands(c, d, w, h);
      for (let s of [0, 1]) {
        for (let j = 0; j < d.stripes; j++)
          line(
            c,
            [d.accent, d.trim, d.paint, d.second][j],
            5,
            0,
            s * h + (s ? -1 : 1) * (11 + j * 8),
            w,
            s * h + (s ? -1 : 1) * (11 + j * 8),
          );
      }
      if (d.controls === 'wheel') {
        for (let i = 0; i < 22; i++)
          for (let j = 0; j < 2; j++) rect(c, (i + j) % 2 ? d.dark : pale, 35 * i, 133 + j * 35, 35, 35);
      } else if (d.controls === 'ball') {
        // Chalk lines on the miniature pitch around the trackball.
        c.strokeStyle = d.trim;
        c.lineWidth = 4;
        c.strokeRect(26, 50, w - 52, 188);
        for (const x of [26, w - 97]) c.strokeRect(x, 81, 71, 126);
        line(c, d.trim, 4, w / 2, 50, w / 2, 238);
        c.beginPath();
        c.arc(w / 2, 144, 61, 0, 2 * Math.PI);
        c.stroke();
      } else if (d.controls === 'keys') {
        for (let x = 15; x < w; x += 39) line(c, d.accent, 16, x, 194, x + 37, 231);
      } else {
        for (let j = 0; j < 18; j++)
          for (let k = 0; k < d.bands[j % 12] * 9; k++)
            rect(c, k > 6 ? d.second : d.accent, j * 42 + 13, 217 - k * 18, 27, 11);
      }
      type(c, short(p.title).toUpperCase(), w / 2, h - 48, 23, w * 0.48, pale, true);
      noise(c, w, h, 20431);
    });
  }
  function guide(d) {
    const instructions = {
      piano: 'KEYS     /     TONE',
      mix: 'CUE    •    MIX    •    CUE',
      keys: 'KEYBOARD    /    TRACKBALL',
      wheel: 'STEER   ◀  ▶     SHIFT     GAS',
      sticks: '1P   MOVE   /   ACTION   2P',
      solo: 'MOVE     /     ACTION',
      pads: 'PAD    •    SELECT',
      dials: 'TURN    ◀   /   ▶',
      ball: 'ROLL    •    SELECT',
    };
    return canvas(360, 64, (c, w, h) => {
      rect(c, d.dark, 0, 0, w, h);
      rect(c, d.accent, 4, 4, w - 8, 18);
      type(c, 'C O N T R O L S', 180, 14, 14, 190, d.dark);
      type(c, instructions[d.controls], 180, 43, 24, 323, pale);
    });
  }
  function frame(img, aspect) {
    const h = 512,
      w = Math.round(h * aspect);
    return canvas(w, h, (c) => {
      rect(c, '#dbcaad', 0, 0, w, h);
      rect(c, '#493628', 6, 6, w - 12, h - 12);
      rect(c, '#ebdcbf', 8, 8, w - 16, h - 16);
      fit(c, img, 12, 12, w - 24, h - 24, 'contain');
      noise(c, w, h, 8900);
    });
  }
  const slogans = {
    luck: ['BK', '#bf241c', '#ffdf86'],
    hifi: ['S T E R E O    •    H I – F I', '#2e2726', '#dcbc85'],
    rail: ['WILLOW PL    11201', '#265044', '#dbc997'],
    hobby: ['THE TOY WINDOW   •   BKLYN', '#eef0d4', '#203465'],
    price: ['DISPLAY ONLY', '#f7dd99', '#af2c16'],
    prize: ['FREE PLAY', '#f7dd99', '#af2c16'],
    gacha: ['★   POCKET PRIZES   ★', '#c02419', '#ffe8be'],
    monitor: [
      'POWER     ▪     RGB      MONITOR    15.7 kHz          ◉   HOLD        ◉   COLOR',
      '#131112',
      '#dfbc93',
    ],
    exit: ['S P I N   C Y C L E    •    E X I T', '#14352a', '#ffeec9'],
    number: ['718', '#a5291c', '#ffdda1'],
    warning: ['⚡', '#fbc055', ink],
    plate: ['B K L Y N', '#efd4ac', ink],
    dial: ['120', '#171526', '#ffda8a'],
    push: ['PUSH', '#fd4b15', '#fff6bc'],
    mark: ['R', '#1e181b', '#fab946'],
    house: ['LAST WASH   11 PM', '#164041', '#f6e5b8'],
    notice: ['F R E E    P L A Y', '#7d241b', '#fff0d0'],
    soda: ['I C E   C O L D    •    S E L T Z E R', '#c32321', pale],
    digits: ['$   2 . 0 0', '#130e0c', '#ef6d1d'],
    spine: ['●    WILLOW WEEKLY       JULY 1993       ■    VOL. 3', '#ded2a1', '#39292c'],
    serial: ['NY   •   3921-14      15.7 kHz', '#16141b', '#e1c395'],
  };

  function label(name) {
    if (name === 'contact')
      return canvas(128, 128, (c) => {
        const falloff = c.createRadialGradient(64, 64, 0, 64, 64, 64);
        falloff.addColorStop(0, '#100603de');
        falloff.addColorStop(0.44, '#100603ac');
        falloff.addColorStop(1, '#10060300');
        rect(c, falloff, 0, 0, 128, 128);
      });
    if (name === 'cubby')
      return canvas(256, 144, (c, w, h) => {
        rect(c, gradient(c, h, '#e37a43', '#743015', '#42180b', '#f6a445'), 0, 0, w, h);
        for (let x = 18; x < w; x += 63) glow(c, x, 9, 58, '#ffb85b', 0.63);
        for (let x = 29; x < w; x += 48) glow(c, x, h - 19, 48, '#e68b38', 0.73);
        rect(c, '#230a0938', 0, 0, 18, h);
        rect(c, '#230a0938', w - 18, 0, 18, h);
        noise(c, w, h, 3600);
      });
    if (name === 'shade')
      return canvas(512, 96, (c, w, h) => {
        rect(c, gradient(c, h, '#cd631b', '#f8bb61', '#fff3bc', '#faa438'), 0, 0, w, h);
        for (let x = 0; x < w; x += 16) {
          rect(c, '#651d143f', x, 0, 5, h);
          rect(c, '#fffcc370', x + 7, 0, 2, h);
        }
        for (const y of [2, h - 5]) rect(c, '#843815', 0, y, w, 3);
        noise(c, w, h, 3900);
      });
    if (name === 'exchange')
      return canvas(486, 145, (c, w, h) => {
        rect(c, '#ffa059', 0, 0, w, h);
        c.lineWidth = 4;
        c.strokeStyle = '#5b2015';
        c.strokeRect(7, 7, w - 14, h - 14);
        type(c, 'BEER   •   WINE', w / 2, h * 0.4, 62, w * 0.86, '#5b2015');
        type(c, 'S O D A    O N    T A P', w / 2, h * 0.77, 25, w * 0.62, '#5b2015');
        noise(c, w, h, 2911);
      });
    // The same three beers, in the same colours, as the three tap handles.
    if (name === 'specials')
      return canvas(480, 360, (c, w, h) => {
        rect(c, '#071e28', 0, 0, w, h);
        type(c, '★    O N    T A P    ★', 240, 56, 40, 400, '#ffe9b8');
        line(c, '#ffe9b8', 3, 39, 97, 441, 97);
        for (const [i, beer] of drinks.filter((d) => d.serve === 'tap').entries()) {
          disk(c, beer.color, 49, 144 + 74 * i, 13);
          type(c, beer.name, 256, 146 + 74 * i, 40, 352, beer.color, true);
        }
        for (let y = 0; y < h; y += 4) rect(c, '#0004', 0, y, w, 1);
        noise(c, w, h, 6500);
      });
    // Three house wines, each labelled for the machine it goes with.
    if (name === 'test-pressing')
      return canvas(248, 304, (c, w, h) => {
        rect(c, '#f1e7cc', 0, 0, w, h);
        disk(c, '#7d1c2c', 124, 128, 92);
        for (const r of [86, 78]) {
          c.beginPath();
          c.strokeStyle = '#f1e7cc55';
          c.lineWidth = 2;
          c.arc(124, 128, r, 0, Math.PI * 2);
          c.stroke();
        }
        type(c, 'SIDE  A', 124, 82, 21, 92, pale);
        type(c, '33', 72, 128, 30, 40, pale);
        type(c, 'RED', 178, 128, 24, 48, pale);
        type(c, 'NOT FOR RADIO', 124, 178, 14, 104, pale);
        disk(c, ink, 124, 128, 13);
        type(c, 'TEST PRESSING', 124, 252, 34, 216, ink);
        type(c, '1  O F  3 0 0', 124, 283, 15, 120, '#7d1c2c');
        noise(c, w, h, 2400);
      });
    if (name === 'extra-time')
      return canvas(248, 304, (c, w, h) => {
        rect(c, gradient(c, h, '#ffbd63', '#ef7a2a'), 0, 0, w, h);
        c.lineWidth = 5;
        c.strokeStyle = pale;
        c.strokeRect(14, 14, w - 28, 196);
        c.beginPath();
        c.arc(124, 112, 60, 0, Math.PI * 2);
        c.stroke();
        line(c, pale, 5, 14, 112, 234, 112);
        rect(c, ink, 76, 87, 96, 50);
        type(c, "90+", 124, 114, 40, 84, '#ffd34f');
        type(c, 'EXTRA TIME', 124, 241, 38, 216, ink);
        type(c, 'O R A N G E   W I N E', 124, 277, 17, 190, '#5b2015');
        noise(c, w, h, 2400);
      });
    if (name === 'stoop-bubbles')
      return canvas(248, 304, (c, w, h) => {
        rect(c, '#17392f', 0, 0, w, h);
        for (const [x, y, r] of [[60, 70, 15], [98, 36, 9], [136, 92, 21], [186, 50, 13], [206, 118, 9], [92, 122, 8], [160, 26, 6]]) {
          c.beginPath();
          c.strokeStyle = '#ffe59a';
          c.lineWidth = 4;
          c.arc(x, y, r, 0, Math.PI * 2);
          c.stroke();
          disk(c, '#fff6d6', x - r * 0.35, y - r * 0.35, Math.max(1.5, r * 0.16));
        }
        for (let i = 0; i < 5; i++) rect(c, i % 2 ? '#a4583a' : '#bf6d47', 24 + i * 20, 208 - i * 14, w - 48 - i * 40, 14);
        type(c, 'STOOP BUBBLES', 124, 244, 35, 216, '#ffe59a');
        type(c, 'B R O O K L Y N', 124, 279, 17, 150, pale);
        noise(c, w, h, 2400);
      });
    if (name === 'cloth')
      return canvas(420, 584, (c, w, h) => {
        rect(c, '#122335', 0, 0, w, h);
        for (let i = 0; i < 61; i++) rect(c, i % 6 ? '#aeaeae' : '#555473', i * 7, 0, i % 6 ? 2 : 5, h);
        noise(c, w, h, 18000);
      });
    if (name === 'soda2')
      return canvas(364, 442, (c, w, h) => {
        rect(c, '#ad251b', 0, 0, w, h);
        disk(c, '#ffe2ac', 170, 210, 123);
        for (let j = 0; j < 13; j++)
          line(c, j % 2 ? '#ff9526' : '#ee2c1c', 19, 0, 185 + 32 * j, 354, -23 + 32 * j);
        c.save();
        c.translate(190, 221);
        c.rotate(-0.291);
        type(c, 'SODA', 2, 8, 115, 330, '#731721', true);
        type(c, 'SODA', 0, 0, 115, 326, pale, true);
        c.restore();
        type(c, 'B R O O K L Y N   F I Z Z', 182, 364, 30, 320, pale);
        type(c, '1 9 8 9      /      N Y', 182, 409, 18, 215, pale);
        noise(c, w, h, 9314);
      });
    if (name.startsWith('can'))
      return canvas(64, 128, (c, w, h) => {
        rect(c, ['#c82616', '#ef9a27', '#17498b', '#e8ddb6', '#267449'][+name.at(-1)], 0, 0, w, h);
        disk(c, pale, 32, 55, 27);
        type(c, ['CHERRY', 'CITRUS', 'PLAIN', 'CREAM', 'LIME'][+name.at(-1)], 32, 56, 19, 49, ink);
        type(c, 'FIZZ', 32, 102, 12, 57, pale);
      });
    if (name.startsWith('deck'))
      return canvas(768, 282, (c, w, h) => {
        const k = +name.at(-1);
        rect(c, ['#cc893d', '#152842', '#b6b8a2', '#175345'][k], 0, 0, w, h);
        for (let i = 0; i < 4; i++) {
          line(
            c,
            [ink, pale, '#b32c16', ink][i],
            9,
            -5,
            263 - i * 12,
            182,
            263 - i * 12,
            266,
            202 - i * 12,
            w,
            202 - i * 12,
          );
          line(c, [ink, pale, '#b32c16', ink][i], 6, 0, 16 + i * 8, w, 16 + i * 8);
        }
        for (let s = 0; s < 2; s++) {
          type(c, s ? 'P L A Y E R   2' : 'P L A Y E R   1', 174 + s * 393, 69, 16, 193, pale);
          if (k === 0)
            for (let j = 0; j < 18; j++)
              for (let x = 0; x < 2; x++)
                rect(c, (j + x + s) % 2 ? pale : ink, 2 + j * 43, 111 + x * 32, 43, 32);
        }
        noise(c, w, h, 8720);
      });
    if (name === 'dialRadio')
      return canvas(480, 98, (c, w, h) => {
        rect(c, '#291711', 0, 0, w, h);
        for (let k = 1; k < 100; k++) rect(c, '#e6b86c', k * 4.8, 16, 2, k % 5 ? 14 : 28);
        type(c, 'RAF   •   88   92    98    102    108  FM', 240, 71, 26, 430, '#feb656');
        rect(c, '#fa4416', 342, 9, 4, 77);
      });
    if (name === 'coin' || name === 'service' || name.startsWith('guide')) {
      const coin = name === 'coin',
        guide = name.startsWith('guide');
      return canvas(512, guide ? 92 : 218, (c, w, h) => {
        rect(c, '#f2d9a4', 0, 0, w, h);
        rect(c, '#9d2f21', 5, 6, w - 10, h * 0.29);
        type(
          c,
          coin
            ? 'W I L L O W    P L A C E'
            : guide
              ? 'P L A Y    G U I D E'
              : 'B R O O K L Y N    •    S E R V I C E',
          256,
          h * 0.177,
          h * 0.2,
          468,
          pale,
        );
        type(
          c,
          coin
            ? 'FREE PLAY'
            : guide
              ? [
                  '◀   DRIVE   ▶    GAS    /    BRAKE',
                  '◀   MOVE   ▶     1   2   3   ACTION',
                  'TRACK BALL   •   SELECT   •   START',
                  '1P     PUSH   START      2P',
                ][+name.at(-1)]
              : 'AC 120V    •   60 Hz',
          256,
          h * 0.66,
          h * (coin ? 0.64 : 0.31),
          455,
          ink,
          true,
        );
        if (!coin && !guide) type(c, 'NO.    1 8 1 9 3     –     S E R I E S  4', 256, 194, 23, 401, ink);
        noise(c, w, h, 8000);
      });
    }
    const [word, bg, fg] = slogans[name] || ['WILLOW', '#1e1729', pale];
    if (name === 'manga' || name === 'coffee')
      return canvas(72, 432, (c, w, h) => {
        const str = name === 'coffee' ? 'JOE' : 'ZINE';
        rect(c, name === 'coffee' ? '#7a2813' : '#bf1a15', 0, 0, w, h);
        for (let i = 0; i < str.length; i++)
          type(c, str[i], 36, ((i + 0.5) * h) / str.length, 65, 65, pale);
      });
    if (name === 'redLamp')
      return canvas(208, 310, (c) => {
        rect(c, '#ed5423', 0, 0, 208, 310);
        type(c, 'W', 106, 143, 155, 187, '#3c1110');
        line(c, '#481316', 5, 26, 253, 180, 253);
      });
    const v = name === 'number';
    const w = v ? 206 : 486,
      h = v ? 351 : name === 'monitor' ? 36 : 145;
    return canvas(w, h, (c) => {
      rect(c, bg, 0, 0, w, h);
      c.lineWidth = 4;
      c.strokeStyle = fg;
      c.strokeRect(7, 7, w - 14, h - 14);
      if (v) {
        for (let k = 0; k < 3; k++) type(c, word[k], 103, 66 + 107 * k, 91, 147, fg);
      } else type(c, word, w / 2, h * 0.51, h * 0.61, w * 0.88, fg);
      noise(c, w, h, 2911);
    });
  }
  // A title card for projects without a usable screen. Use any original
  // mark available. Keep it clearly distinguishable from a gameplay capture.
  function titleCard(p, d, mark) {
    const random = cabinetStudio.random(d.seed);
    return canvas(720, 520, (c, w, h) => {
      const bg = d.negative ? d.trim : d.dark;
      rect(c, bg, 0, 0, w, h);
      glow(c, w * 0.5, h * 0.44, 370, d.negative ? pale : d.paint, 0.8);
      bands(c, d, w, h);
      c.save();
      c.translate(w / 2, h * 0.488);
      const spokes = 6 + Math.floor(random() * 12);
      const radius = 169 + random() * 56;
      const phase = random() * Math.PI;
      for (let k = 0; k < spokes; k++) {
        c.save();
        c.rotate(phase + (2 * Math.PI * k) / spokes);
        for (let j = 0; j < 5; j++) {
          const y = radius + d.bands[(j + k) % 12] * 37 + j * 12;
          const color = [d.accent, d.paint, d.trim, d.second][(k + j) % 4];
          if (d.pattern % 2) disk(c, color, 0, -y, random() * 6 + 3);
          else line(c, color, 2 + random() * 5, -14, -y, 14, -y);
        }
        c.restore();
      }
      c.restore();
      if (mark) wordmark(c, p, d, mark, w * 0.5, h * 0.49, w * 0.77, h * 0.52);
      else wordmark(c, p, d, null, w * 0.5, h * 0.49, w * 0.769, h * 0.224);
      rect(c, d.dark, 0, h * 0.81, w, 48);
      type(c, p.kind === 'app' ? 'O P E N   A P P' : 'P L A Y', w / 2, h * 0.81 + 24, 22, w * 0.8, pale);
    });
  }
  function badge(img) {
    const scale = Math.min(1, 768 / img.width, 400 / img.height);
    return canvas(
      Math.max(1, Math.round(img.width * scale)),
      Math.max(1, Math.round(img.height * scale)),
      (c, w, h) => c.drawImage(img, 0, 0, w, h),
    );
  }
  function mount(img) {
    // Keep the whole cover visible, including portrait screenshots.
    return canvas(960, 693, (c, w, h) => {
      const s = Math.min(w / img.width, h / img.height);
      rect(c, '#0b0912', 0, 0, w, h);
      c.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
    });
  }
  return { label, marquee, jacket, sign, image, mount, titleCard, badge, frame, guide, panelArt };
};
