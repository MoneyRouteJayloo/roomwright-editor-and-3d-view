/** Parametric DIY furniture. One list of boards drives the 3D view, the cut list and the cost. */
export type BuildType = 'desk' | 'shelving' | 'media'
export type BoardMaterial = 'pine-ply' | 'birch-ply' | 'oak-ply' | 'mdf'

export interface BuildConfig {
  type: BuildType
  name: string
  w: number
  d: number
  h: number
  material: BoardMaterial
  /** Colour shown on screen: bare board, stain or paint. */
  color: string
  /** Shelves per bay. For a desk, shelves in the side cabinet (0 = no cabinet). */
  shelves: number
  bays: number
  back: boolean
  doors: boolean
}

export interface Board {
  name: string
  stock: 'board' | 'back'
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
}

const T = 1.8
const T_BACK = 0.6
const SHEET = { length: 244, width: 122 }
const KERF = 0.3

/** Placeholder US prices for a 4 × 8 ft sheet. */
export const MATERIALS: Record<BoardMaterial, { label: string; price: number; color: string; banding: boolean }> = {
  'pine-ply': { label: 'Pine plywood', price: 48, color: '#d3ab78', banding: true },
  'birch-ply': { label: 'Birch plywood', price: 82, color: '#e0c69c', banding: true },
  'oak-ply': { label: 'Oak plywood', price: 115, color: '#b88a58', banding: true },
  mdf: { label: 'MDF, for painting', price: 46, color: '#b7a48c', banding: false },
}

export const BUILD_LIMITS: Record<BuildType, { w: [number, number]; d: [number, number]; h: [number, number]; shelves: number; bays: number }> = {
  desk: { w: [90, 240], d: [45, 90], h: [60, 110], shelves: 3, bays: 1 },
  shelving: { w: [40, 240], d: [18, 60], h: [40, 240], shelves: 7, bays: 4 },
  media: { w: [90, 240], d: [30, 60], h: [35, 90], shelves: 2, bays: 4 },
}

export const BUILD_LABELS: Record<BuildType, string> = {
  desk: 'Desk', shelving: 'Shelving unit', media: 'Entertainment center',
}

export const BUILD_PRESETS: Record<BuildType, BuildConfig> = {
  desk: { type: 'desk', name: 'Workshop desk', w: 152, d: 66, h: 74, material: 'birch-ply', color: '#e0c69c', shelves: 2, bays: 1, back: true, doors: false },
  shelving: { type: 'shelving', name: 'Two-bay bookcase', w: 122, d: 30, h: 183, material: 'pine-ply', color: '#d3ab78', shelves: 4, bays: 2, back: true, doors: false },
  media: { type: 'media', name: 'Low media unit', w: 183, d: 42, h: 55, material: 'oak-ply', color: '#b88a58', shelves: 1, bays: 3, back: true, doors: true },
}

export function buildBoards(c: BuildConfig): Board[] {
  const out: Board[] = []
  const add = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, stock: Board['stock'] = 'board') =>
    out.push({ name, x, y, z, w, h, d, stock })

  if (c.type === 'desk') {
    const under = c.h - T
    const depth = c.d - 4
    const cabinet = c.shelves > 0 ? Math.min(40, c.w * 0.35) : 0
    add('Desktop', 0, under, 0, c.w, T, c.d)
    for (const side of [-1, 1]) add('Side panel', side * (c.w / 2 - 3 - T / 2), 0, 0, T, under, depth)
    const inner = c.w - 6 - 2 * T
    if (c.back) add('Back brace', 0, under - 30, -depth / 2 + T / 2, inner, 30, T)
    if (cabinet) {
      const left = -inner / 2
      const front = c.back ? T : 0
      add('Cabinet divider', left + cabinet + T / 2, 0, front / 2, T, under, depth - front)
      for (let i = 0; i < c.shelves; i++)
        add('Cabinet shelf', left + cabinet / 2, 8 + (i * (under - 8)) / c.shelves, front / 2, cabinet, T, depth - front)
    }
    return out
  }

  const base = c.type === 'media' ? 6 : 0
  const overlay = c.back ? T_BACK : 0
  const doors = c.type === 'media' && c.doors ? T : 0
  const depth = c.d - overlay - doors
  const z = (overlay - doors) / 2
  const inner = c.w - 2 * T
  const bottomY = base
  const topY = c.h - T
  for (const side of [-1, 1]) add('Side panel', side * (c.w / 2 - T / 2), 0, z, T, c.h, depth)
  add('Top', 0, topY, z, inner, T, depth)
  add('Bottom', 0, bottomY, z, inner, T, depth)
  if (base) add('Toe rail', 0, 0, z + depth / 2 - 4, inner, base, T)
  const gap = topY - bottomY - T
  const bay = (inner - (c.bays - 1) * T) / c.bays
  for (let i = 1; i < c.bays; i++) add('Divider', -inner / 2 + i * bay + (i - 0.5) * T, bottomY + T, z, T, gap, depth)
  const space = (gap - c.shelves * T) / (c.shelves + 1)
  for (let b = 0; b < c.bays; b++) {
    const x = -inner / 2 + bay / 2 + b * (bay + T)
    for (let s = 0; s < c.shelves; s++)
      add('Shelf', x, bottomY + T + space + s * (space + T), z - 0.5, bay, T, depth - 1)
    if (doors && (b === 0 || b === c.bays - 1)) add('Door', x, bottomY + T + 0.2, c.d / 2 - T / 2, bay - 0.4, gap - 0.4, T)
  }
  if (c.back) {
    // A back larger than a sheet in both directions is made from two or more panels side by side.
    const panels = Math.min(c.w, c.h - base) > SHEET.width ? Math.ceil(c.w / SHEET.width) : 1
    const pw = c.w / panels
    for (let i = 0; i < panels; i++) add('Back panel', -c.w / 2 + pw * (i + 0.5), base, -c.d / 2 + T_BACK / 2, pw, c.h - base, T_BACK, 'back')
  }
  return out
}

export interface CutLine { name: string; qty: number; length: number; width: number; thickness: number; stock: Board['stock'] }

export function cutList(boards: Board[]): CutLine[] {
  const lines = new Map<string, CutLine>()
  for (const b of boards) {
    const [thickness, width, length] = [b.w, b.h, b.d].sort((p, q) => p - q)
    const key = [b.name, length.toFixed(1), width.toFixed(1), b.stock].join('|')
    const line = lines.get(key)
    if (line) line.qty++
    else lines.set(key, { name: b.name, qty: 1, length, width, thickness, stock: b.stock })
  }
  return [...lines.values()]
}

/**
 * Counts 4 × 8 ft sheets by laying the parts out in strips, widest first.
 * It allows for the saw cut. Real layouts may do slightly better or worse.
 */
export function countSheets(cuts: CutLine[]): number {
  const sheets: { used: number; strips: { height: number; used: number }[] }[] = []
  const parts = cuts.flatMap((c) => Array.from({ length: c.qty }, () => c)).sort((a, b) => b.width - a.width || b.length - a.length)
  for (const p of parts) {
    const len = p.length + KERF
    const wid = p.width + KERF
    const strip = sheets.flatMap((s) => s.strips).find((s) => s.height >= wid && s.used + len <= SHEET.length + KERF)
    if (strip) { strip.used += len; continue }
    let sheet = sheets.find((s) => s.used + wid <= SHEET.width + KERF)
    if (!sheet) sheets.push((sheet = { used: 0, strips: [] }))
    sheet.used += wid
    sheet.strips.push({ height: wid, used: len })
  }
  return sheets.length
}

export interface MaterialLine { name: string; qty: number; unit: string; price: number; total: number }

export interface BuildEstimate { cuts: CutLine[]; materials: MaterialLine[]; total: number; advice: string[] }

export function estimateBuild(c: BuildConfig): BuildEstimate {
  const boards = buildBoards(c)
  const cuts = cutList(boards)
  const main = cuts.filter((l) => l.stock === 'board')
  const back = cuts.filter((l) => l.stock === 'back')
  const material = MATERIALS[c.material]
  const materials: MaterialLine[] = []
  const add = (name: string, qty: number, unit: string, price: number) => {
    if (qty > 0) materials.push({ name, qty, unit, price, total: qty * price })
  }
  const pieces = main.reduce((n, l) => n + l.qty, 0)
  const faces = cuts.reduce((n, l) => n + l.qty * l.length * l.width * 2, 0) / 10_000
  const frontEdges = main.reduce((n, l) => n + l.qty * l.length, 0)
  const doorCount = boards.filter((b) => b.name === 'Door').length

  add(`${material.label}, 3/4 in (18 mm)`, countSheets(main), 'sheet, 4 × 8 ft', material.price)
  add('Plywood back, 1/4 in (6 mm)', countSheets(back), 'sheet, 4 × 8 ft', 26)
  add('Wood screws, 1 5/8 in', Math.ceil((pieces * 6) / 100), 'box of 100', 9)
  add('Wood glue', 1, 'bottle', 7)
  if (material.banding) add('Iron-on edge banding', Math.ceil(frontEdges / 760), '25 ft roll', 8)
  add('Concealed hinges', doorCount, 'pair', 7)
  add('Door pulls', doorCount, 'each', 4)
  add('Paint or clear finish, two coats', Math.ceil((faces * 2) / 9), 'quart', 22)
  add('Sandpaper, mixed grits', 1, 'pack', 10)

  const advice: string[] = []
  const span = Math.max(0, ...boards.filter((b) => b.name === 'Shelf').map((b) => b.w))
  if (span > 80) advice.push('The shelves are long enough to sag under books. Add a bay to shorten them.')
  if (c.type === 'desk' && c.w > 160) advice.push('A desktop this wide may bow in the middle. Plan on a center leg or a steel support.')
  if (c.type === 'desk' && !c.back) advice.push('Without the back brace this desk can rock from side to side.')
  if (c.type !== 'desk' && !c.back) advice.push('Without a back panel this unit can lean sideways. Fix it to the wall.')
  if (c.h > 100 && c.type === 'shelving') advice.push('Anchor tall shelving to wall studs so that it cannot tip over.')
  return { cuts, materials, total: materials.reduce((n, m) => n + m.total, 0), advice }
}
