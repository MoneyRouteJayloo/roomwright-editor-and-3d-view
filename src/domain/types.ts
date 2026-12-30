import type { BuildConfig } from './builds'
import type { FurnitureKind } from './catalog'

/** All lengths are stored in centimetres and all angles in degrees, clockwise seen from above. */
export type Units = 'imperial' | 'metric'
export type FloorFinish = 'planks' | 'tile' | 'plain'

export interface Room {
  width: number
  depth: number
  height: number
  wallColor: string
  floorColor: string
  floorFinish: FloorFinish
}

export interface Item {
  id: string
  kind: FurnitureKind | 'custom'
  name: string
  /** Centre of the item, measured from the room's top-left corner. */
  x: number
  y: number
  /** At 0 the back faces the top wall of the plan. */
  rotation: number
  w: number
  d: number
  h: number
  /** Height of the item's underside above the floor. */
  elevation: number
  color: string
  price: number
  /** Already owned, so left out of the budget total. */
  owned: boolean
  /** Only for kind "custom": the DIY design it came from. */
  build?: BuildConfig
}

export interface Point { x: number; y: number }
export interface Measurement { id: string; a: Point; b: Point }

/** The part of a project that undo and redo act on. */
export interface Design {
  units: Units
  room: Room
  items: Item[]
  measurements: Measurement[]
  budget: number
}

export interface Project {
  schema: 1
  id: string
  name: string
  createdAt: number
  updatedAt: number
  design: Design
}
