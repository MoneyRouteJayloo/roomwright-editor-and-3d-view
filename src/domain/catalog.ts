export type Category = 'Beds' | 'Seating' | 'Tables & desks' | 'Storage' | 'Screens' | 'Decor' | 'Doors & windows'

export interface CatalogEntry {
  label: string
  category: Category
  w: number
  d: number
  h: number
  color: string
  /** Rough placeholder price in US dollars, not a quote from any shop. */
  price: number
  elevation?: number
  /** Always sits against the nearest wall. */
  wall?: boolean
  /** Lies flat, so other items may stand on it. */
  flat?: boolean
  /** A seat that may slide under a surface. */
  tucks?: boolean
  /** A surface with open space under it. */
  open?: boolean
  search?: string
}

const entries = {
  'bed-queen': { label: 'Queen bed', category: 'Beds', w: 160, d: 210, h: 105, color: '#8c9aa8', price: 550 },
  'bed-king': { label: 'King bed', category: 'Beds', w: 200, d: 212, h: 110, color: '#a58f86', price: 750 },
  'bed-twin': { label: 'Twin bed', category: 'Beds', w: 102, d: 198, h: 95, color: '#7e9484', price: 280 },
  sofa: { label: 'Three-seat couch', category: 'Seating', w: 218, d: 94, h: 82, color: '#7a8b80', price: 850, search: 'sofa' },
  loveseat: { label: 'Loveseat', category: 'Seating', w: 155, d: 90, h: 82, color: '#a86f5c', price: 550, search: 'couch sofa' },
  armchair: { label: 'Armchair', category: 'Seating', w: 84, d: 86, h: 80, color: '#c08a4e', price: 320, search: 'chair' },
  'office-chair': { label: 'Office chair', category: 'Seating', w: 64, d: 64, h: 112, color: '#3f444c', price: 180, tucks: true, search: 'desk' },
  'gaming-chair': { label: 'Gaming chair', category: 'Seating', w: 68, d: 68, h: 130, color: '#a83e45', price: 260, tucks: true, search: 'desk' },
  'dining-chair': { label: 'Dining chair', category: 'Seating', w: 46, d: 52, h: 86, color: '#a8794f', price: 90, tucks: true },
  desk: { label: 'Desk', category: 'Tables & desks', w: 140, d: 70, h: 74, color: '#b98a5a', price: 220, open: true, search: 'table' },
  'desk-large': { label: 'Large desk', category: 'Tables & desks', w: 160, d: 75, h: 74, color: '#3d3a40', price: 340, open: true, search: 'gaming table' },
  'dining-table': { label: 'Dining table', category: 'Tables & desks', w: 160, d: 90, h: 75, color: '#9c6f47', price: 420, open: true },
  'coffee-table': { label: 'Coffee table', category: 'Tables & desks', w: 110, d: 60, h: 42, color: '#a87b50', price: 160, open: true },
  nightstand: { label: 'Nightstand', category: 'Tables & desks', w: 48, d: 42, h: 55, color: '#a87b50', price: 85, search: 'side table bedside' },
  bookshelf: { label: 'Bookshelf', category: 'Storage', w: 80, d: 32, h: 190, color: '#b08a60', price: 130, search: 'shelves bookcase' },
  'low-shelf': { label: 'Low shelf', category: 'Storage', w: 120, d: 34, h: 80, color: '#d9d2c5', price: 110, search: 'shelves bookcase' },
  'wall-shelf': { label: 'Wall shelf', category: 'Storage', w: 90, d: 24, h: 4, color: '#b08a60', price: 35, elevation: 140, wall: true, search: 'shelves floating' },
  dresser: { label: 'Dresser', category: 'Storage', w: 120, d: 48, h: 85, color: '#a07850', price: 300, search: 'drawers' },
  wardrobe: { label: 'Wardrobe', category: 'Storage', w: 120, d: 60, h: 200, color: '#d9d2c5', price: 420, search: 'closet' },
  'tv-stand': { label: 'TV stand', category: 'Screens', w: 180, d: 42, h: 50, color: '#7a5a41', price: 240, search: 'television media console entertainment' },
  'tv-55': { label: 'Television, 55 inch', category: 'Screens', w: 123, d: 8, h: 71, color: '#1c1d21', price: 420, elevation: 95, wall: true, search: 'tv' },
  'tv-75': { label: 'Television, 75 inch', category: 'Screens', w: 167, d: 8, h: 96, color: '#1c1d21', price: 850, elevation: 85, wall: true, search: 'tv' },
  monitor: { label: 'Desk monitor', category: 'Screens', w: 62, d: 20, h: 45, color: '#1c1d21', price: 220, elevation: 74, search: 'computer screen' },
  rug: { label: 'Rug', category: 'Decor', w: 240, d: 170, h: 1.2, color: '#c9b8a0', price: 180, flat: true, search: 'carpet' },
  'floor-lamp': { label: 'Floor lamp', category: 'Decor', w: 40, d: 40, h: 158, color: '#ead9b8', price: 75, search: 'light' },
  plant: { label: 'Potted plant', category: 'Decor', w: 50, d: 50, h: 120, color: '#c27f5f', price: 60 },
  door: { label: 'Door', category: 'Doors & windows', w: 81, d: 8, h: 203, color: '#e4ddd0', price: 0, wall: true },
  window: { label: 'Window', category: 'Doors & windows', w: 120, d: 8, h: 120, color: '#f0ece4', price: 0, elevation: 90, wall: true },
} satisfies Record<string, CatalogEntry>

export type FurnitureKind = keyof typeof entries
export const CATALOG: Record<FurnitureKind, CatalogEntry> = entries
export const KINDS = Object.keys(entries) as FurnitureKind[]
export const CATEGORIES: Category[] = ['Beds', 'Seating', 'Tables & desks', 'Storage', 'Screens', 'Decor', 'Doors & windows']

export const isKind = (value: unknown): value is FurnitureKind =>
  typeof value === 'string' && Object.hasOwn(entries, value)

export function entryOf(kind: FurnitureKind | 'custom'): CatalogEntry | undefined {
  return kind === 'custom' ? undefined : CATALOG[kind]
}

/** Doors and windows belong to the room, so they are not counted as furniture. */
export const isOpening = (kind: string) => kind === 'door' || kind === 'window'
