import type { FurnitureKind } from './catalog'
import { createItem, createProject } from './design'
import type { Item, Project, Room } from './types'

interface Template {
  id: string
  name: string
  blurb: string
  budget: number
  room: Partial<Room>
  /** kind, x, y, rotation, changes */
  items: [FurnitureKind, number, number, number, Partial<Item>?][]
}

export const TEMPLATES: Template[] = [
  {
    id: 'bedroom', name: 'Bedroom', blurb: 'Queen bed, matching nightstands and plenty of storage.', budget: 2200,
    room: { width: 366, depth: 396, wallColor: '#c9b5a6', floorColor: '#b98e62' },
    items: [
      ['rug', 183, 175, 0, { color: '#d9cbb8' }], ['bed-queen', 183, 105, 0, { color: '#8f6f7c' }],
      ['nightstand', 77, 21, 0], ['nightstand', 289, 21, 0],
      ['dresser', 342, 240, 90], ['wardrobe', 300, 366, 180], ['plant', 30, 290, 0],
      ['window', 4, 170, 270], ['door', 80, 392, 180],
    ],
  },
  {
    id: 'gaming', name: 'Gaming room', blurb: 'Two-monitor desk, racing chair and a couch for the TV.', budget: 3000,
    room: { width: 366, depth: 335, wallColor: '#6d6480', floorColor: '#6b5a52' },
    items: [
      ['rug', 205, 215, 0, { w: 200, color: '#4e4a63' }], ['desk-large', 183, 37.5, 0],
      ['monitor', 150, 22, 0], ['monitor', 216, 22, 0], ['gaming-chair', 183, 110, 180],
      ['bookshelf', 42, 16, 0, { color: '#55505c' }], ['wall-shelf', 320, 12, 0],
      ['loveseat', 45, 200, 270, { color: '#7d5a8c' }], ['coffee-table', 150, 215, 90, { color: '#4b4650' }],
      ['tv-stand', 345, 195, 90, { color: '#3f3b45' }], ['tv-55', 362, 195, 90],
      ['plant', 30, 307, 0], ['door', 285, 331, 180],
    ],
  },
  {
    id: 'living', name: 'Living room', blurb: 'A couch and armchair gathered around a 75 inch TV.', budget: 3500,
    room: { width: 488, depth: 427, wallColor: '#b9c0b2', floorColor: '#c09a6e' },
    items: [
      ['rug', 244, 215, 0, { w: 300, d: 210 }], ['sofa', 244, 300, 180], ['coffee-table', 244, 200, 0],
      ['armchair', 85, 190, 270], ['tv-stand', 244, 21, 0], ['tv-75', 244, 4, 0],
      ['nightstand', 108, 300, 180, { name: 'Side table' }], ['floor-lamp', 380, 300, 0],
      ['bookshelf', 472, 120, 90], ['plant', 45, 45, 0], ['window', 4, 300, 270], ['door', 420, 423, 180],
    ],
  },
  {
    id: 'office', name: 'Office', blurb: 'A desk under the window, a wall of books and a reading corner.', budget: 1500,
    room: { width: 335, depth: 305, wallColor: '#a9b8bf', floorColor: '#a87f58' },
    items: [
      ['rug', 170, 190, 0, { w: 200, d: 140, color: '#b56b54' }], ['desk', 167, 35, 0], ['monitor', 167, 22, 0],
      ['office-chair', 167, 106, 180], ['bookshelf', 16, 150, 270], ['bookshelf', 16, 232, 270],
      ['armchair', 285, 245, 90], ['floor-lamp', 310, 178, 0], ['plant', 300, 40, 0],
      ['window', 167, 4, 0], ['door', 120, 301, 180],
    ],
  },
]

export function projectFromTemplate(t: Template): Project {
  return createProject(t.name, t.room, {
    budget: t.budget,
    items: t.items.map(([kind, x, y, rotation, patch]) => createItem(kind, { x, y, rotation, ...patch })),
  })
}
