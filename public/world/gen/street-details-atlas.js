import * as THREE from 'three'
import { makeRng } from '../engine/state.js'

// Original storefront and curb artwork. Four pixels inside each cell stop
// neighbouring designs bleeding into the cutouts at normal street distance.
const cells = ['white', 'flowers', 'herbs', 'cedar', 'bin', 'basket', 'poster', 'ring',
  'garage', 'pennant', 'ivy', 'paper', 'news', 'clay', 'fruit', 'leaf']
export const streetUVs = {
  uv: name => name,
  uvAt(name, u, v) {
    const i = cells.indexOf(name)
    return [((i % 4) * 128 + 4 + u * 120) / 512, 1 - ((i >> 2) * 128 + 124 - v * 120) / 512]
  },
}

export function streetTexture() {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 512
  const ctx = sheet.getContext('2d')
  const rng = makeRng('stoop-garden')
  function tile(name, paint) {
    const i = cells.indexOf(name)
    ctx.save()
    ctx.translate((i % 4) * 128, (i >> 2) * 128)
    ctx.beginPath()
    ctx.rect(0, 0, 128, 128)
    ctx.clip()
    paint()
    ctx.restore()
  }
  function bar(color, x = 0, y = 0, w = 128, h = 128) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function oval(color, x, y, w, h = w, angle = 0) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, angle, 0, Math.PI * 2)
    ctx.fill()
  }

  tile('white', () => bar('#ffffff'))
  const greens = ['#204338', '#315939', '#598239', '#8da947', '#bed26a']
  for (const name of ['herbs', 'flowers', 'ivy']) tile(name, () => {
    const vines = name === 'ivy'
    for (let i = 0; i < 15; i++) {
      const x = rng.range(18, 110)
      const h = rng.range(36, 112) * (vines ? 1 : 1 - Math.abs(x - 64) / 130)
      for (let j = 0; j <= h; j += 5) {
        const side = rng.chance(0.5) ? 1 : -1
        const angle = side * (vines ? -0.8 : 0.8)
        oval(greens[rng.int(0, 2) + Math.floor(2 * j / 112)], x + side * 5 + 4 * Math.sin(j / 10),
          vines ? 5 + j : 123 - j, 4, rng.range(6, 11), angle)
      }
      if (name === 'flowers') {
        const y = 123 - h
        oval(rng.pick(['#dc3b29', '#ef7089', '#fff3b2']), x, y, 7, 6)
        oval('#fdbc48', x + 1, y - 1, 3)
      }
    }
  })
  tile('cedar', () => {
    bar('#4c3025')
    for (let y = 6; y < 124; y += 40) {
      bar('#b16c42', 0, y, 128, 36)
      bar('#e4a663', 0, y, 128, 4)
      for (let i = 0; i < 24; i++) bar('#7b4e32', rng.int(0, 122), y + rng.int(4, 35), rng.range(3, 29), 1)
      for (const x of [11, 117]) oval('#432f27', x, y + 15, 2, 5)
    }
  })
  tile('clay', () => {
    bar('#b45237')
    bar('#863c31', 0, 15, 128, 23)
    bar('#da7950', 0, 4, 128, 24)
    bar('#df946a', 0, 96, 128, 6)
  })
  tile('bin', () => {
    bar('#9caba9')
    for (let i = 12; i < 121; i += 22) {
      bar('#606f78', i, 34, 7, 77)
      bar('#dae5e4', i + 7, 34, 4, 77)
    }
    bar('#333f46', 0, 13, 128, 15)
    bar('#dae5e4', 0, 6, 128, 12)
    bar('#293539', 35, 19, 58, 11)
    bar('#eee0b6', 42, 43, 44, 25)
    bar('#564f44', 47, 50, 30, 3)
    bar('#564f44', 47, 58, 19, 2)
  })
  tile('basket', () => {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 91; i++) bar('#463c32', 63 + side * i / 2, i, 3, 2)
    }
    oval('#854628', 64, 90, 47, 34)
    oval('#d58641', 64, 90, 47, 17)
    oval('#392a23', 64, 87, 43, 14)
  })
  tile('poster', () => {
    bar('#f8d38e')
    bar('#252936', 10, 10, 108, 108)
    for (let i = 0; i < 6; i++) oval(i % 2 ? '#252936' : '#f76e43', 64, 50, 36 - i * 5)
    oval('#ffce64', 64, 50, 7)
    for (let i = 0; i < 9; i++) bar('#f8d38e', 18 + 11 * i, 93, 7, 14)
  })
  tile('pennant', () => {
    bar('#223642', 4, 4, 120, 106)
    for (let i = 0; i < 8; i++) bar('#38656b', 4 + 15 * i, 12, 8, 90)
    oval('#ffcc77', 64, 49, 38)
    for (let i = 0; i < 10; i++) bar('#243240', 4 + i * 12, 91, 12, -rng.range(4, 37))
    bar('#eb6d3b', 4, 96, 120, 15)
  })
  tile('paper', () => {
    bar('#635543')
    for (let i = 0; i < 13; i++) {
      ctx.save()
      ctx.translate(rng.range(-12, 98), rng.range(-8, 86))
      ctx.rotate(rng.range(-0.3, 0.3))
      bar(rng.pick(['#efbf43', '#e96056', '#e5ddd1', '#8edbc8']), 0, 0, 52, 62)
      bar('#2e3535', 5, 5, 42, 12)
      for (let j = 22; j < 55; j += 6) bar('#2e3535', 5, j, rng.int(10, 42), 2)
      ctx.restore()
    }
  })
  tile('ring', () => {
    for (let i = 0; i < 12; i++) {
      ctx.beginPath()
      ctx.arc(64, 64, 46, i * Math.PI / 6, (i + 1.02) * Math.PI / 6)
      ctx.strokeStyle = i % 3 ? '#f35c2d' : '#eddcc9'
      ctx.lineWidth = 23
      ctx.stroke()
    }
  })
  tile('news', () => {
    bar('#ede3cf')
    bar('#3a4142', 12, 9, 104, 16)
    bar('#798580', 12, 30, 60, 42)
    for (const x of [12, 47, 82]) {
      for (let y = x === 82 ? 30 : 77; y < 117; y += 6) bar('#636458', x, y, 31, 3)
    }
  })
  tile('garage', () => {
    oval('#100f13', 64, 117, 64, 9)
    for (const x of [14, 96]) bar('#151419', x, 85, 18, 34)
    oval('#767575', 64, 59, 52, 47)
    oval('#263645', 64, 54, 45, 36)
    oval('#557175', 64, 42, 37, 13, -0.21)
    bar('#242629', 8, 58, 112, 48)
    bar('#858182', 8, 58, 112, 27)
    for (const x of [10, 93]) bar('#dd4832', x, 65, 25, 12)
    bar('#e0af5f', 50, 80, 28, 14)
  })
  for (const [name, colors] of [['fruit', ['#e6432e', '#ff9d27', '#cc2f25']], ['leaf', greens]]) tile(name, () => {
    bar('#352615')
    for (let i = 0; i < 55; i++) {
      const x = rng.range(0, 127), y = rng.range(0, 127)
      oval(rng.pick(colors), x, y, 12, 15, x)
      oval('#ffed884f', x - 4, y - 5, 5, 6)
    }
  })
  const texture = new THREE.CanvasTexture(sheet)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
