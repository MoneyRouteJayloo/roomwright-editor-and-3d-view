import { entryOf } from './catalog'
import type { Item, Point, Room } from './types'

const RAD = Math.PI / 180
export const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)
export const normaliseAngle = (deg: number) => ((deg % 360) + 360) % 360
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

type Box = Pick<Item, 'x' | 'y' | 'w' | 'd' | 'rotation'>

/** Size of the upright rectangle that encloses a rotated item. */
export function footprint(item: Pick<Item, 'w' | 'd' | 'rotation'>) {
  const c = Math.abs(Math.cos(item.rotation * RAD))
  const s = Math.abs(Math.sin(item.rotation * RAD))
  const tidy = (n: number) => Math.round(n * 1e6) / 1e6 // sin(270°) is not quite -1
  return { width: tidy(item.w * c + item.d * s), depth: tidy(item.w * s + item.d * c) }
}

export function corners(item: Box): Point[] {
  const c = Math.cos(item.rotation * RAD)
  const s = Math.sin(item.rotation * RAD)
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const lx = (i * item.w) / 2
    const ly = (j * item.d) / 2
    return { x: item.x + lx * c - ly * s, y: item.y + lx * s + ly * c }
  })
}

/** Keeps an item inside the walls, or centres it if it is larger than the room. */
export function clampToRoom<T extends Item>(item: T, room: Room): T {
  const f = footprint(item)
  const fit = (v: number, size: number, max: number) =>
    size >= max ? max / 2 : clamp(v, size / 2, max - size / 2)
  return { ...item, x: fit(item.x, f.width, room.width), y: fit(item.y, f.depth, room.depth) }
}

/** Puts a wall-mounted item flat against whichever wall is nearest. */
export function snapToWall<T extends Item>(item: T, room: Room): T {
  const walls = [
    { gap: item.y, rotation: 0, x: item.x, y: item.d / 2 },
    { gap: room.width - item.x, rotation: 90, x: room.width - item.d / 2, y: item.y },
    { gap: room.depth - item.y, rotation: 180, x: item.x, y: room.depth - item.d / 2 },
    { gap: item.x, rotation: 270, x: item.d / 2, y: item.y },
  ]
  const { rotation, x, y } = walls.reduce((best, wall) => (wall.gap < best.gap ? wall : best))
  return clampToRoom({ ...item, rotation, x, y }, room)
}

/** The one rule for "is this position allowed": used by every move, resize, rotate and import. */
export function settle<T extends Item>(item: T, room: Room): T {
  return entryOf(item.kind)?.wall ? snapToWall(item, room) : clampToRoom(item, room)
}

/** A move made by dragging: rounds to the grid, and clicks onto a wall when close to it. */
export function dragTo<T extends Item>(item: T, to: Point, room: Room, grid: number, reach = 9): T {
  const f = footprint(item)
  const axis = (v: number, size: number, max: number) => {
    if (v - size / 2 < reach) return size / 2
    if (max - (v + size / 2) < reach) return max - size / 2
    return Math.round(v / grid) * grid
  }
  return settle({ ...item, x: axis(to.x, f.width, room.width), y: axis(to.y, f.depth, room.depth) }, room)
}

/** Separating-axis test for two rotated rectangles. Touching edges do not count. */
export function boxesOverlap(a: Box, b: Box): boolean {
  const ca = corners(a)
  const cb = corners(b)
  for (const angle of [a.rotation, a.rotation + 90, b.rotation, b.rotation + 90]) {
    const ux = Math.cos(angle * RAD)
    const uy = Math.sin(angle * RAD)
    const pa = ca.map((p) => p.x * ux + p.y * uy)
    const pb = cb.map((p) => p.x * ux + p.y * uy)
    if (Math.max(...pa) <= Math.min(...pb) + 0.5 || Math.max(...pb) <= Math.min(...pa) + 0.5) return false
  }
  return true
}

export function itemsCollide(a: Item, b: Item): boolean {
  const ea = entryOf(a.kind)
  const eb = entryOf(b.kind)
  if (ea?.flat || eb?.flat) return false
  const surface = (item: Item, open?: boolean) => open || item.build?.type === 'desk'
  if ((ea?.tucks && surface(b, eb?.open)) || (eb?.tucks && surface(a, ea?.open))) return false
  const verticalGap = a.elevation >= b.elevation + b.h - 0.5 || b.elevation >= a.elevation + a.h - 0.5
  return !verticalGap && boxesOverlap(a, b)
}

/** Ids of every item that shares space with another one. */
export function findCollisions(items: Item[]): Set<string> {
  const hits = new Set<string>()
  items.forEach((a, i) => items.slice(i + 1).forEach((b) => {
    if (itemsCollide(a, b)) hits.add(a.id).add(b.id)
  }))
  return hits
}

/** Looks for a clear spot near the middle of the room for a new item. */
export function findSpot<T extends Item>(item: T, items: Item[], room: Room): T {
  const middle = { x: room.width / 2, y: room.depth / 2 }
  const spots: Point[] = []
  for (let x = 0; x <= room.width; x += 20) for (let y = 0; y <= room.depth; y += 20) spots.push({ x, y })
  spots.sort((a, b) => distance(a, middle) - distance(b, middle))
  for (const spot of [middle, ...spots]) {
    const placed = settle({ ...item, ...spot }, room)
    if (!items.some((other) => itemsCollide(placed, other))) return placed
  }
  return settle({ ...item, ...middle }, room)
}
