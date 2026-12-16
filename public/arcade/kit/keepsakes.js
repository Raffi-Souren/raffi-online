// Selected pieces live on the stereo stacks and in lit cabinets at the rear.
// The first four are closest to the entrance, with space for twelve more.
globalThis.collectibles = function (tools, list, extra) {
  const { local, box, drum, ball, ring, wire, bar, robot, litPrint, portable, panel, decal } = tools;
  const P = Math.PI,
    H = P / 2,
    black = 0x131119,
    ivory = 0xead9af,
    gold = 0xc99447,
    silver = 0xb3b4b6,
    red = 0xbf241c,
    teal = 0x126a68;
  const colors = [red, 0x285990, teal, gold, ivory],
    signs = [-1, 1];
  function object(name) {
    switch (name) {
      case 'robot':
        robot(0, 0, 0.826, red);
        break;
      case 'pocket':
        portable(-0.074, 0.115, teal);
        portable(0.074, 0.115, ivory);
        break;
      case 'daruma':
        ball('paint', red, 0, 0.141, 0, 0.145, 0.154, 0.13);
        drum('paint', black, 0, 0.016, 0, 0.087, 0.03);
        ball('paint', ivory, 0, 0.182, 0.087, 0.116, 0.083, 0.054);
        for (const s of signs) {
          drum('paint', 0xfff7d7, 0.052 * s, 0.192, 0.139, 0.031, 0.011, H);
          drum('paint', black, 0.052 * s, 0.192, 0.147, 0.016, 0.008, H);
          local(
            0.058 * s,
            0.226,
            0.142,
            0,
            () => box('paint', black, 0, 0, 0, 0.079, 0.012, 0.012, 0.003),
            0,
            0.32 * s,
          );
          for (let n = 0; n < 3; n++)
            bar(
              'metal',
              gold,
              [s * (0.078 + 0.017 * n), 0.031 + n * 0.014, 0.09],
              [s * (0.05 + 0.028 * n), 0.089 + n * 0.015, 0.114],
              0.005,
            );
          bar('paint', black, [0, 0.15, 0.143], [s * 0.055, 0.133, 0.134], 0.004);
        }
        decal('luck', 0, 0.072, 0.125, 0.061, 0.067);
        break;
      case 'vinyl':
        for (let i = 0; i < 4; i++) {
          box('paper', colors[i], 0, 0.011 + i * 0.017, 0, 0.297, 0.014, 0.226);
          decal('spine', 0, 0.011 + i * 0.017, 0.115, 0.285, 0.013);
        }
        drum('rubber', black, 0, 0.188, 0, 0.139, 0.018, H);
        for (let j = 1; j < 8; j++) ring('metal', 0x50434a, 0, 0.188, 0.012, 0.057 + j * 0.01, 0.0012);
        drum('paint', red, 0, 0.188, 0.014, 0.051, 0.007, H);
        drum('metal', silver, 0, 0.188, 0.021, 0.006, 0.007, H);
        break;
      case 'trophy':
        box('oak', 0x8e5847, 0, 0.031, 0, 0.199, 0.062, 0.155, 0.008);
        box('metal', gold, 0, 0.038, 0.081, 0.133, 0.033, 0.011);
        drum('metal', gold, 0, 0.106, 0, 0.021, 0.094, 0, 0.048);
        drum('metal', gold, 0, 0.215, 0, 0.101, 0.148, 0, 0.034);
        drum('paint', 0x483025, 0, 0.29, 0, 0.096, 0.003);
        for (let s of signs) ring('metal', gold, s * 0.098, 0.233, 0, 0.044, 0.009);
        break;
      case 'camera':
      case 'film':
        box('paint', black, 0, 0.094, 0, 0.307, 0.184, 0.136, 0.015);
        box('metal', silver, 0, 0.168, 0, 0.308, 0.051, 0.138, 0.006);
        for (let j = 0; j < 5; j++)
          drum('metal', j % 2 ? silver : black, 0, 0.081, 0.067 + 0.013 * j, 0.068 - j * 0.004, 0.017, H);
        ball('paint', 0x142a4e, 0, 0.081, 0.126, 0.048, 0.048, 0.016);
        ring('metal', teal, 0, 0.081, 0.138, 0.035, 0.003);
        box('paint', black, 0.094, 0.169, 0.07, 0.069, 0.025, 0.016);
        if (name === 'film')
          for (const s of signs) {
            drum('metal', silver, 0.076 * s, 0.245, 0, 0.073, 0.038, H);
            for (let j = 0; j < 6; j++)
              drum(
                'rubber',
                black,
                0.076 * s + 0.041 * Math.sin((j * P) / 3),
                0.245 + 0.041 * Math.cos((j * P) / 3),
                0.024,
                0.014,
                0.012,
                H,
              );
          }
        else drum('metal', silver, -0.103, 0.206, 0, 0.026, 0.029);
        break;
      case 'bonsai':
        drum('paint', teal, 0, 0.046, 0, 0.112, 0.084, 0, 0.087);
        drum('oak', 0x442a17, 0, 0.086, 0, 0.102, 0.012);
        wire(
          [
            [0, 0.09, 0],
            [-0.039, 0.142, 0],
            [0.026, 0.191, 0],
            [0.007, 0.259, 0],
          ],
          0.019,
          0x663513,
        );
        for (let j = 0; j < 8; j++) {
          const h = 0.147 + 0.018 * j,
            x = Math.cos(j * 1.52) * (0.103 - 0.008 * j),
            z = 0.044 * Math.sin(j);
          bar('oak', 0x8f6944, [0, h - 0.045, 0], [x, h, z], 0.009);
          ball('paint', j % 2 ? 0x27502b : 0x216041, x, h, z, 0.073, 0.033, 0.052);
        }
        break;
      case 'manga':
        for (let i = 0; i < 6; i++) {
          const x = (i - 2.5) * 0.044;
          box('paper', ivory, x, 0.135, 0, 0.043, 0.27, 0.183, 0.002);
          decal('manga', x, 0.151, 0.093, 0.038, 0.196);
          box('paint', colors[i % 4], x, 0.026, 0.092, 0.04, 0.014, 0.004);
        }
        break;
      case 'tapes':
        for (let j = 0; j < 3; j++) {
          const y = 0.057 + j * 0.103;
          box('paint', black, 0, y, 0, 0.23, 0.099, 0.11, 0.006);
          box('paint', colors[j], 0, y, 0.056, 0.204, 0.076, 0.004);
          box('rubber', black, 0, y, 0.062, 0.149, 0.028, 0.006);
          for (const s of signs) drum('metal', silver, s * 0.052, y, 0.066, 0.018, 0.008, H);
        }
        break;
      case 'headphones':
        drum('metal', black, 0, 0.012, 0, 0.083, 0.022);
        drum('metal', gold, 0, 0.156, 0, 0.007, 0.288);
        wire(
          [
            [-0.121, 0.124, 0],
            [-0.124, 0.236, 0],
            [-0.075, 0.308, 0],
            [0.072, 0.308, 0],
            [0.124, 0.236, 0],
            [0.122, 0.124, 0],
          ],
          0.014,
          black,
        );
        for (const s of signs)
          local(s * 0.113, 0.131, 0, s * H, () => {
            drum('rubber', black, 0, 0, 0, 0.079, 0.055, H);
            drum('paint', teal, 0, 0, 0.034, 0.068, 0.031, H);
            ring('metal', gold, 0, 0, 0.051, 0.055, 0.005);
          });
        break;
      case 'ramune':
        for (let j = -1; j <= 1; j++)
          local(j * 0.096, 0, 0, 0, () => {
            drum('paint', 0x317d88, 0, 0.107, 0, 0.041, 0.21);
            drum('paint', 0x75a4ae, 0, 0.231, 0, 0.018, 0.064, 0, 0.041);
            drum('paint', 0x486073, 0, 0.277, 0, 0.018, 0.043);
            drum('paint', ivory, 0, 0.296, 0, 0.028, 0.027);
            drum('paint', colors[j + 1], 0, 0.094, 0, 0.042, 0.12);
            litPrint('can' + (j + 1), 0, 0.094, 0.043, 0.045, 0.106);
          });
        break;
      case 'lamp':
        drum('metal', silver, 0, 0.033, 0, 0.061, 0.063, 0, 0.087);
        drum('glow', 0xc73356, 0, 0.169, 0, 0.036, 0.221, 0, 0.065);
        drum('metal', silver, 0, 0.299, 0, 0.023, 0.041, 0, 0.037);
        for (let j = 0; j < 4; j++)
          ball(
            'litEdge',
            0xff9824,
            0.014 * Math.sin(j * 3),
            0.089 + 0.05 * j,
            0.059 - 0.006 * j,
            0.021,
            0.027,
            0.017,
          );
        break;
      case 'gamepad':
        for (let j = 0; j < 2; j++)
          local(0, 0.055 + 0.113 * j, 0, 0, () => {
            box('paint', j ? ivory : teal, 0, 0, 0, 0.314, 0.107, 0.123, 0.014);
            for (let s of signs) {
              box('rubber', black, -0.092, 0, 0.067, s > 0 ? 0.021 : 0.078, s > 0 ? 0.078 : 0.021, 0.008);
              drum('paint', red, 0.085 + 0.025 * s, 0.012 * s, 0.068, 0.018, 0.015, H);
            }
            box('rubber', black, 0, -0.013, 0.065, 0.047, 0.016, 0.009);
          });
        break;
      case 'boombox':
        box('metal', silver, 0, 0.113, 0, 0.348, 0.222, 0.148, 0.009);
        for (let s of signs) {
          drum('rubber', black, s * 0.094, 0.099, 0.083, 0.067, 0.021, H);
          ring('metal', gold, s * 0.094, 0.099, 0.098, 0.049, 0.004);
          box('paint', black, s * 0.096, 0.25, 0, 0.014, 0.081, 0.021);
        }
        box('rubber', black, 0, 0.293, 0, 0.205, 0.019, 0.023);
        litPrint('dialRadio', 0, 0.193, 0.076, 0.268, 0.034);
        break;
      case 'globe':
        drum('oak', 0x855b3c, 0, 0.029, 0, 0.099, 0.052);
        ring('metal', gold, 0, 0.19, 0, 0.137, 0.006);
        ball('paint', 0x286588, 0, 0.19, 0, 0.119);
        for (let j = 0; j < 5; j++)
          ring(
            'metal',
            gold,
            0,
            0.19 + 0.033 * (j - 2),
            0,
            Math.sqrt(0.119 ** 2 - ((j - 2) * 0.033) ** 2),
            0.0017,
            H,
          );
        for (let j = 0; j < 6; j++)
          local(0, 0.19, 0, (j * P) / 6, () => ring('metal', gold, 0, 0, 0, 0.119, 0.0016));
        break;
    }
  }
  list.slice(0, 4).forEach((name, i) => {
    const s = i % 2 ? 1 : -1;
    local(s * 2.53, 0, 1.599, -s * H, () =>
      local((i < 2 ? 0.244 : -0.244) * -s, 1.429, 0.062, -0.14 * s, () => object(name)),
    );
  });
  for (const s of signs) {
    const objects = list.slice(s === -1 ? 4 : 10, s === -1 ? 10 : 16);
    if (!objects.length) continue;
    local(1.822 * s, 0, -4.392 - extra, -s * 0.708, () => {
      box('oak', 0x593730, 0, 0.511, -0.033, 1.106, 1.022, 0.452, 0.015);
      box('paint', 0x16262a, 0, 1.487, -0.145, 1.078, 0.977, 0.055);
      for (let r = 0; r < 3; r++) {
        box('metal', gold, 0, 1.03 + r * 0.456, 0.034, 1.161, 0.037, 0.386, 0.004);
        if (r) box('litEdge', 0xffdfaf, 0, 1.008 + r * 0.456, 0.134, 1.1, 0.013, 0.038);
      }
      for (let t of signs) box('oak', 0x9b5731, 0.552 * t, 1.487, 0.017, 0.042, 0.92, 0.414, 0.004);
      for (let j = 0; j < objects.length; j++)
        local(((j % 3) - 1) * 0.355, 1.051 + Math.floor(j / 3) * 0.456, 0.027, 0, () => object(objects[j]));
      panel('glassPane', ivory, 0, 1.487, 0.231, 1.074, 0.887, 0, false);
    });
  }
};
