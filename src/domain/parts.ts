import { buildBoards } from './builds'
import type { Item } from './types'

/**
 * Every piece of furniture is a handful of simple solids. The plan draws them from above and
 * the 3D view draws them as they are, so the two can never disagree. To use real models later,
 * swap the 3D renderer for the kinds that have one and keep this as the fallback.
 *
 * x is left to right, z is back to front, both from the centre. y is the height of the underside.
 */
export interface Part {
  shape: 'box' | 'cylinder' | 'ball'
  x: number; y: number; z: number
  w: number; h: number; d: number
  color: string
  round?: number
  glow?: boolean
}

const METAL = '#4a4b52'
const LINEN = '#efeae1'
const SCREEN = '#20242e'
const WOOD = '#8e6644'

export function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0
  const t = Math.abs(amount)
  return '#' + [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16)
    return Math.round(v + (target - v) * t).toString(16).padStart(2, '0')
  }).join('')
}

export function partsOf(item: Pick<Item, 'kind' | 'w' | 'd' | 'h' | 'color' | 'build'>): Part[] {
  const { w, d, h, color } = item
  const dark = shade(color, -0.22)
  const light = shade(color, 0.18)
  const out: Part[] = []
  const box = (x: number, y: number, z: number, bw: number, bh: number, bd: number, c = color, round = 0) =>
    out.push({ shape: 'box', x, y, z, w: bw, h: bh, d: bd, color: c, round })
  const tube = (x: number, y: number, z: number, dia: number, th: number, c = METAL, glow = false) =>
    out.push({ shape: 'cylinder', x, y, z, w: dia, h: th, d: dia, color: c, glow })
  const legs = (top: number, size: number, inset: number, c: string) => {
    for (const i of [-1, 1]) for (const j of [-1, 1])
      box(i * (w / 2 - inset - size / 2), 0, j * (d / 2 - inset - size / 2), size, top, size, c)
  }
  const drawers = (cols: number, rows: number, from: number) => {
    const cw = (w - 4) / cols
    const rh = (h - from - 4) / rows
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const x = -w / 2 + 2 + cw * (c + 0.5)
      box(x, from + 1 + r * rh, d / 2 - 1.2, cw - 1.5, rh - 1.5, 1.6, light, 0.4)
      box(x, from + r * rh + rh * 0.6, d / 2 - 0.4, Math.min(14, cw * 0.3), 1.2, 1, METAL)
    }
  }

  switch (item.kind) {
    case 'custom':
      for (const b of item.build ? buildBoards(item.build) : [])
        box(b.x, b.y, b.z, b.w, b.h, b.d, b.name === 'Door' ? light : b.stock === 'back' ? dark : color)
      break
    case 'bed-queen': case 'bed-king': case 'bed-twin': {
      const pillows = w > 130 ? 2 : 1
      box(0, 0, -d / 2 + 4, w, h, 8, dark, 2)
      box(0, 8, 4, w - 2, 20, d - 8, WOOD, 2)
      box(0, 28, 5, w - 6, 24, d - 14, LINEN, 5)
      box(0, 30, d * 0.14, w - 2, 25, d * 0.7 - 4, color, 5)
      box(0, 31, -d * 0.18, w - 1, 25.5, d * 0.1, light, 4)
      for (let i = 0; i < pillows; i++)
        box((i - (pillows - 1) / 2) * (w / pillows) * 0.94, 50, -d / 2 + 30, (w / pillows) * 0.82, 13, 36, '#faf7f1', 6)
      break
    }
    case 'sofa': case 'loveseat': case 'armchair': {
      const arm = Math.min(18, w * 0.18)
      const seats = item.kind === 'sofa' ? 3 : item.kind === 'loveseat' ? 2 : 1
      const inner = w - 2 * arm
      box(0, 6, 0, w - 2, h * 0.3, d - 2, dark, 3)
      box(0, 10, -d / 2 + 11, w - 4, h - 10, 22, color, 7)
      for (const i of [-1, 1]) box(i * (w / 2 - arm / 2), 6, 0, arm, h * 0.68, d, color, 6)
      for (let i = 0; i < seats; i++) {
        const x = (i - (seats - 1) / 2) * (inner / seats)
        box(x, h * 0.34, 10, inner / seats - 1.5, h * 0.2, d - 26, light, 5)
        box(x, h * 0.5, -d / 2 + 25, inner / seats - 3, h * 0.42, 14, light, 6)
      }
      legs(6, 5, 6, WOOD)
      break
    }
    case 'office-chair': case 'gaming-chair': {
      const seat = 45
      const racing = item.kind === 'gaming-chair'
      for (const a of [0, 60, 120]) {
        const wide = a === 0
        if (wide) box(0, 4, 0, w * 0.86, 4, 6, METAL, 1.5)
        else box(0, 4, 0, 6, 4, d * 0.86, METAL, 1.5)
      }
      for (const [x, z] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) out.push({ shape: 'ball', x: x * w * 0.41, y: 0, z: z * d * 0.41, w: 6, h: 6, d: 6, color: '#26272b' })
      tube(0, 6, 0, 6, seat - 8)
      box(0, seat - 2, 3, w * 0.8, 10, d * 0.76, color, 4)
      box(0, seat + 10, -d * 0.36, w * 0.72, h - seat - 10, 9, color, 4)
      if (racing) {
        box(0, seat + 20, -d * 0.31, w * 0.34, h - seat - 34, 5, '#26272b', 2)
        box(0, h - 26, -d * 0.29, w * 0.4, 13, 7, '#26272b', 3)
      }
      for (const i of [-1, 1]) {
        box(i * w * 0.44, seat, 0, 3, 20, 5, METAL)
        box(i * w * 0.44, seat + 20, 0, 7, 3, d * 0.42, '#2c2d32', 1.4)
      }
      break
    }
    case 'dining-chair':
      legs(h * 0.52, 4, 1, dark)
      box(0, h * 0.5, 0, w, 5, d, color, 2)
      for (const i of [-1, 1]) box(i * (w / 2 - 3), h * 0.55, -d / 2 + 2.5, 4, h * 0.45, 4, dark)
      box(0, h * 0.76, -d / 2 + 2.5, w - 8, h * 0.22, 3, color, 1.2)
      break
    case 'desk': case 'desk-large':
      legs(h - 4, 5, 2, item.kind === 'desk' ? dark : METAL)
      box(0, h - 4, 0, w, 4, d, color, 1)
      if (item.kind === 'desk') box(w / 2 - 24, h - 18, 2, 40, 14, d - 12, light, 1)
      else box(0, h - 22, -d / 2 + 6, w - 14, 12, 2, METAL)
      break
    case 'dining-table': case 'coffee-table':
      legs(h - 4, item.kind === 'dining-table' ? 7 : 5, 4, dark)
      box(0, h - 4, 0, w, 4, d, color, 1.6)
      if (item.kind === 'coffee-table') box(0, h * 0.3, 0, w - 12, 2, d - 12, light)
      break
    case 'nightstand':
      legs(12, 4, 1, dark)
      box(0, 12, 0, w, h - 12, d - 2, color, 1.5)
      drawers(1, 2, 12)
      break
    case 'dresser':
      legs(10, 5, 1, dark)
      box(0, 10, 0, w, h - 10, d - 2, color, 1.5)
      drawers(2, 3, 10)
      break
    case 'wardrobe':
      box(0, 0, -1, w, h, d - 2, color, 1.5)
      for (const i of [-1, 1]) {
        box((i * w) / 4, 6, d / 2 - 1.2, w / 2 - 2, h - 9, 1.8, light, 0.5)
        box(i * 5, h * 0.42, d / 2 - 0.4, 1.6, 24, 1, METAL)
      }
      break
    case 'bookshelf': case 'low-shelf': {
      const rows = Math.max(2, Math.round(h / 38))
      const spines = ['#a4564c', '#5c7487', '#d3b069', '#6f8068', '#e6dfd2', '#7d5a72']
      box(0, 0, -d / 2 + 0.6, w, h, 1.2, dark)
      for (const i of [-1, 1]) box(i * (w / 2 - 1), 0, 0, 2, h, d)
      for (let r = 0; r <= rows; r++) {
        const y = (r * (h - 2)) / rows
        box(0, y, 0, w - 4, 2, d, color)
        if (r === rows) break
        let x = -w / 2 + 4
        const end = w / 2 - 8 - ((r * 17) % Math.round(w * 0.4))
        for (let n = r; x < end; n++) {
          const bw = 3 + (n % 3) * 1.3
          box(x + bw / 2, y + 2, -2, bw, (h / rows) * (0.58 + (n % 4) * 0.07), d * 0.62, spines[n % spines.length])
          x += bw + 0.3
        }
      }
      break
    }
    case 'wall-shelf':
      box(0, 0, 0, w, h, d, color, 0.6)
      box(-w * 0.28, h, 0, w * 0.18, 15, d * 0.5, '#a4564c')
      tube(w * 0.22, h, 0, Math.min(11, d * 0.5), 12, LINEN)
      break
    case 'tv-stand':
      legs(10, 4, 4, METAL)
      box(0, 10, 0, w, h - 10, d - 2, color, 1.2)
      for (const i of [-1, 0, 1]) box((i * w) / 3, 13, d / 2 - 1.2, w / 3 - 3, h - 17, 1.8, i ? light : dark, 0.4)
      break
    case 'tv-55': case 'tv-75':
      box(0, h * 0.25, -d / 2 + 1.5, w * 0.4, h * 0.5, 3, METAL)
      box(0, 0, 0, w, h, d - 4, color, 1)
      box(0, 1.5, d / 2 - 2.2, w - 3, h - 3, 1, SCREEN)
      break
    case 'monitor':
      box(0, 0, 0, w * 0.4, 1.5, d, METAL, 0.6)
      box(0, 1, -d * 0.2, 5, h * 0.5, 3, METAL)
      box(0, h * 0.22, 0, w, h * 0.78, 3, color, 0.8)
      box(0, h * 0.22 + 1, 1.4, w - 2, h * 0.78 - 2, 1, SCREEN)
      break
    case 'rug':
      box(0, 0, 0, w, h * 0.8, d, color, 0.3)
      box(0, h * 0.8, 0, w - 20, h * 0.1, d - 20, light)
      box(0, h * 0.9, 0, w - 28, h * 0.1, d - 28, color)
      break
    case 'floor-lamp':
      tube(0, 0, 0, w * 0.7, 3)
      tube(0, 3, 0, 2.6, h - 30)
      tube(0, h - 30, 0, w, 30, color, true)
      break
    case 'plant': {
      const pot = h * 0.28
      tube(0, 0, 0, w * 0.6, pot, color)
      tube(0, pot, 0, w * 0.52, 0.6, '#4b3a30')
      tube(0, pot, 0, 3, h * 0.3, '#6b5138')
      const green = ['#5b7d52', '#6b8f5e', '#4d6f49', '#769a66', '#5f8557']
      ;[[0, 0.6, 0, 0.62], [-0.2, 0.42, 0.1, 0.5], [0.2, 0.46, -0.12, 0.52], [0.08, 0.36, 0.22, 0.46], [-0.1, 0.5, -0.22, 0.48]]
        .forEach(([x, y, z, s], i) => out.push({ shape: 'ball', x: x * w, y: h * y, z: z * d, w: w * s, h: h * 0.36, d: d * s, color: green[i] }))
      break
    }
    case 'door':
      for (const i of [-1, 1]) box(i * (w / 2 - 2.5), 0, 0, 5, h, d, light)
      box(0, h - 5, 0, w, 5, d, light)
      box(0, 0, -1, w - 10, h - 5, 4, color)
      for (const y of [0.1, 0.52]) box(0, h * y, 1.2, w - 30, h * 0.36, 1, dark, 0.3)
      out.push({ shape: 'ball', x: w / 2 - 13, y: h * 0.47, z: d / 2 - 0.5, w: 6, h: 6, d: 6, color: '#c9a45c' })
      break
    case 'window':
      out.push({ shape: 'box', x: 0, y: 3, z: -2, w: w - 6, h: h - 6, d: 2, color: '#cfe3ec', glow: true })
      for (const i of [-1, 1]) {
        box(i * (w / 2 - 2.5), 0, 0, 5, h, d)
        box(0, i > 0 ? h - 5 : 0, 0, w, 5, d)
      }
      box(0, 0, 0, 3, h, d - 3)
      box(0, h / 2, 0, w, 3, d - 3)
      break
  }
  return out
}
