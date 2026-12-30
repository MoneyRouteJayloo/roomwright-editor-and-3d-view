import { BUILD_LIMITS, MATERIALS, estimateBuild, type BuildConfig } from './builds'
import { CATALOG, isKind, isOpening, type FurnitureKind } from './catalog'
import { clamp, clampToRoom, findSpot, normaliseAngle, settle } from './geometry'
import type { Design, Item, Measurement, Point, Project, Room } from './types'

export const LIMITS = { room: [120, 1500], height: [180, 600], size: [1, 600], items: 300 } as const

export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => (n % 36).toString(36)).join('')

export function createItem(kind: FurnitureKind, patch: Partial<Item> = {}): Item {
  const e = CATALOG[kind]
  return {
    id: newId(), kind, name: e.label, x: 0, y: 0, rotation: 0, w: e.w, d: e.d, h: e.h,
    elevation: e.elevation ?? 0, color: e.color, price: e.price, owned: false, ...patch,
  }
}

export function createCustomItem(build: BuildConfig): Item {
  return {
    id: newId(), kind: 'custom', name: build.name, x: 0, y: 0, rotation: 0, w: build.w, d: build.d, h: build.h,
    elevation: 0, color: build.color, price: Math.round(estimateBuild(build).total), owned: false, build,
  }
}

export function createProject(name: string, room: Partial<Room>, rest: Partial<Omit<Design, 'room'>> = {}): Project {
  const now = Date.now()
  return {
    schema: 1, id: newId(), name, createdAt: now, updatedAt: now,
    design: {
      units: 'imperial', items: [], measurements: [], budget: 2000, ...rest,
      room: { width: 366, depth: 396, height: 244, wallColor: '#d8cfc4', floorColor: '#b98e62', floorFinish: 'planks', ...room },
    },
  }
}

// ---- Edits. Each takes a design and returns a new one, which is what makes undo simple. ----

export const addItem = (item: Item, at?: Point) => (d: Design): Design => ({
  ...d, items: [...d.items, at ? settle({ ...item, ...at }, d.room) : findSpot(item, d.items, d.room)],
})

export const updateItem = (id: string, patch: Partial<Item>) => (d: Design): Design => ({
  ...d, items: d.items.map((i) => (i.id === id ? settle({ ...i, ...patch }, d.room) : i)),
})

export const rotateItem = (id: string, by: number) => (d: Design): Design => {
  const item = d.items.find((i) => i.id === id)
  if (!item) return d
  if (!isWallItem(item)) return updateItem(id, { rotation: normaliseAngle(item.rotation + by) })(d)
  // A wall item has nowhere to turn, so turning it moves it to the next wall round the room.
  const { width, depth } = d.room
  const steps = Math.sign(by) || 1
  const next = normaliseAngle(item.rotation + steps * 90)
  const along = item.rotation % 180 === 0 ? item.x / width : item.y / depth
  const at = {
    0: { x: along * width, y: 0 }, 90: { x: width, y: along * depth },
    180: { x: along * width, y: depth }, 270: { x: 0, y: along * depth },
  }[next as 0]
  return updateItem(id, at)(d)
}

export const removeItem = (id: string) => (d: Design): Design => ({
  ...d, items: d.items.filter((i) => i.id !== id), measurements: d.measurements.filter((m) => m.id !== id),
})

export const duplicateItem = (id: string, copyId: string) => (d: Design): Design => {
  const item = d.items.find((i) => i.id === id)
  if (!item) return d
  const near = settle({ ...item, id: copyId, x: item.x + 20, y: item.y + 20 }, d.room)
  return { ...d, items: [...d.items, near] }
}

export const updateRoom = (patch: Partial<Room>) => (d: Design): Design => {
  const room = { ...d.room, ...patch }
  return { ...d, room, items: d.items.map((i) => clampToRoom(keepOnWall(i, room), room)) }
}

const isWallItem = (item: Item) => item.kind !== 'custom' && !!CATALOG[item.kind].wall

/** When the room changes size, things on the right or bottom wall travel with that wall. */
function keepOnWall(item: Item, to: Room): Item {
  if (!isWallItem(item)) return item
  if (item.rotation === 90) return { ...item, x: to.width }
  if (item.rotation === 180) return { ...item, y: to.depth }
  return item
}

// ---- Budget ----

export interface BudgetLine { key: string; name: string; size: Pick<Item, 'w' | 'd'>; qty: number; price: number; total: number; owned: boolean; ids: string[] }

export function budgetOf(d: Design) {
  const lines = new Map<string, BudgetLine>()
  for (const i of d.items) {
    if (isOpening(i.kind)) continue
    const key = [i.kind, i.name, i.price, i.owned, i.w, i.d].join('|')
    const line = lines.get(key) ?? { key, name: i.name, size: { w: i.w, d: i.d }, qty: 0, price: i.price, total: 0, owned: i.owned, ids: [] }
    line.qty++
    line.ids.push(i.id)
    line.total = i.owned ? 0 : line.qty * i.price
    lines.set(key, line)
  }
  const list = [...lines.values()]
  const total = list.reduce((n, l) => n + l.total, 0)
  return { lines: list, total, left: d.budget - total }
}

// ---- Reading saved or imported files. Nothing in the file is trusted. ----

type Loose = Record<string, unknown>
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback
const text = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v.slice(0, 80) : fallback)
const color = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback)
const safeId = (v: unknown) => (typeof v === 'string' && /^[a-z0-9]{4,40}$/.test(v) ? v : newId())

export function readBuild(raw: unknown): BuildConfig | null {
  if (!isObject(raw) || typeof raw.type !== 'string' || !Object.hasOwn(BUILD_LIMITS, raw.type)) return null
  const type = raw.type as BuildConfig['type']
  const lim = BUILD_LIMITS[type]
  const material = (typeof raw.material === 'string' && Object.hasOwn(MATERIALS, raw.material) ? raw.material : 'pine-ply') as BuildConfig['material']
  return {
    type, material, name: text(raw.name, 'Custom build'),
    w: num(raw.w, ...lim.w, lim.w[0]), d: num(raw.d, ...lim.d, lim.d[0]), h: num(raw.h, ...lim.h, lim.h[0]),
    color: color(raw.color, MATERIALS[material].color),
    shelves: Math.round(num(raw.shelves, 0, lim.shelves, 0)), bays: Math.round(num(raw.bays, 1, lim.bays, 1)),
    back: raw.back !== false, doors: raw.doors === true,
  }
}

function readItem(raw: unknown, room: Room): Item | null {
  if (!isObject(raw)) return null
  const build = raw.kind === 'custom' ? readBuild(raw.build) : null
  if (!isKind(raw.kind) && !build) return null
  const base = build ? createCustomItem(build) : createItem(raw.kind as FurnitureKind)
  const [min, max] = LIMITS.size
  return settle({
    ...base,
    id: safeId(raw.id), name: text(raw.name, base.name),
    x: num(raw.x, 0, room.width, room.width / 2), y: num(raw.y, 0, room.depth, room.depth / 2),
    rotation: normaliseAngle(num(raw.rotation, -3600, 3600, 0)),
    ...(build ? {} : { w: num(raw.w, min, max, base.w), d: num(raw.d, min, max, base.d), h: num(raw.h, min, max, base.h) }),
    elevation: num(raw.elevation, 0, LIMITS.height[1], base.elevation),
    color: color(raw.color, base.color), price: num(raw.price, 0, 1e6, base.price), owned: raw.owned === true,
  }, room)
}

/** Returns a clean project, or null if the data is not one of ours. */
export function readProject(raw: unknown): Project | null {
  if (!isObject(raw) || raw.schema !== 1 || !isObject(raw.design) || !isObject(raw.design.room)) return null
  const blank = createProject('Untitled room', {})
  const r = raw.design.room
  const base = blank.design.room
  const room: Room = {
    width: num(r.width, ...LIMITS.room, base.width), depth: num(r.depth, ...LIMITS.room, base.depth),
    height: num(r.height, ...LIMITS.height, base.height),
    wallColor: color(r.wallColor, base.wallColor), floorColor: color(r.floorColor, base.floorColor),
    floorFinish: r.floorFinish === 'tile' || r.floorFinish === 'plain' ? r.floorFinish : 'planks',
  }
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, LIMITS.items) : [])
  const seen = new Set<string>()
  const unique = <T extends { id: string }>(thing: T): T => {
    const out = seen.has(thing.id) ? { ...thing, id: newId() } : thing
    seen.add(out.id)
    return out
  }
  const point = (v: unknown): Point | null =>
    isObject(v) ? { x: num(v.x, 0, room.width, 0), y: num(v.y, 0, room.depth, 0) } : null
  return {
    schema: 1, id: safeId(raw.id), name: text(raw.name, blank.name),
    createdAt: num(raw.createdAt, 0, 1e14, blank.createdAt), updatedAt: num(raw.updatedAt, 0, 1e14, blank.updatedAt),
    design: {
      units: raw.design.units === 'metric' ? 'metric' : 'imperial', room,
      budget: num(raw.design.budget, 0, 1e7, blank.design.budget),
      items: list(raw.design.items).map((i) => readItem(i, room)).filter((i): i is Item => !!i).map(unique),
      measurements: list(raw.design.measurements).flatMap((m): Measurement[] => {
        const a = isObject(m) && point(m.a)
        const b = isObject(m) && point(m.b)
        return a && b ? [unique({ id: safeId((m as Loose).id), a, b })] : []
      }),
    },
  }
}
