import { describe, expect, it } from 'vitest'
import { BUILD_LIMITS, BUILD_PRESETS, buildBoards, countSheets, estimateBuild, type BuildType } from '../src/domain/builds'
import { CATALOG, KINDS } from '../src/domain/catalog'
import { addItem, budgetOf, createCustomItem, createItem, createProject, readProject, rotateItem, updateItem, updateRoom } from '../src/domain/design'
import { boxesOverlap, dragTo, findCollisions, footprint } from '../src/domain/geometry'
import { partsOf } from '../src/domain/parts'
import { TEMPLATES, projectFromTemplate } from '../src/domain/templates'
import { formatLength, parseLength } from '../src/domain/units'

describe('units', () => {
  it.each([
    [`12'`, 365.76], [`12' 6"`, 381], ['12ft 6in', 381], ['5′ 4½″', 163.83], ['30"', 76.2], ['3.5 m', 350], ['200 cm', 200],
  ])('reads %s', (text, cm) => expect(parseLength(text, 'imperial')).toBeCloseTo(cm, 2))
  it('reads bare numbers in the expected unit', () => {
    expect(parseLength('12', 'imperial', 'ft')).toBeCloseTo(365.76)
    expect(parseLength('12', 'imperial', 'in')).toBeCloseTo(30.48)
    expect(parseLength('350', 'metric')).toBe(350)
  })
  it.each(['', 'abc', '-4', `5' x`, '1.2.3'])('rejects %j', (t) => expect(parseLength(t, 'imperial')).toBeNull())
  it('formats and carries inches into feet', () => {
    expect(formatLength(365.76, 'imperial')).toBe('12′')
    expect(formatLength(365.5, 'imperial')).toBe('12′')
    expect(formatLength(163.83, 'imperial')).toBe('5′ 4½″')
    expect(formatLength(1.27, 'imperial')).toBe('½″')
    expect(formatLength(0, 'imperial')).toBe('0″')
  })
  it('round-trips every half inch', () => {
    for (let h = 1; h < 500; h++) expect(parseLength(formatLength(h * 1.27, 'imperial'), 'imperial')).toBeCloseTo(h * 1.27)
  })
})

describe('placement', () => {
  const { room } = createProject('t', { width: 400, depth: 300 }).design
  it('measures a turned item', () => {
    const f = footprint({ w: 100, d: 50, rotation: 90 })
    expect(f.width).toBeCloseTo(50)
    expect(f.depth).toBeCloseTo(100)
  })
  it('never lets a drag leave the room', () => {
    const sofa = createItem('sofa', { rotation: 90 })
    for (const to of [{ x: -500, y: -500 }, { x: 900, y: 900 }]) {
      const s = dragTo(sofa, to, room, 2.54)
      const f = footprint(s)
      expect(s.x - f.width / 2).toBeGreaterThanOrEqual(-1e-6)
      expect(s.y + f.depth / 2).toBeLessThanOrEqual(300 + 1e-6)
    }
  })
  it('puts wall items on the nearest wall, backs to it', () => {
    const tv = createItem('tv-55')
    expect(dragTo(tv, { x: 390, y: 150 }, room, 1)).toMatchObject({ rotation: 90, x: 396 })
    expect(dragTo(tv, { x: 200, y: 290 }, room, 1)).toMatchObject({ rotation: 180, y: 296 })
  })
  it('sees overlap between rotated boxes but not touching ones', () => {
    const a = { x: 0, y: 0, w: 100, d: 100, rotation: 0 }
    expect(boxesOverlap(a, { ...a, x: 100 })).toBe(false)
    expect(boxesOverlap(a, { ...a, x: 90 })).toBe(true)
    expect(boxesOverlap(a, { ...a, x: 115, rotation: 45 })).toBe(true)
    expect(boxesOverlap(a, { ...a, x: 100, y: 100, rotation: 45 })).toBe(false)
  })
  it('gives new items a clear spot', () => {
    let d = createProject('t', { width: 500, depth: 500 }).design
    for (const k of ['sofa', 'armchair', 'desk', 'plant', 'tv-55', 'door'] as const) d = addItem(createItem(k))(d)
    expect(findCollisions(d.items).size).toBe(0)
  })
  it('turning a wall item visits all four walls', () => {
    let d = addItem(createItem('window'), { x: 200, y: 0 })(createProject('t', { width: 400, depth: 300 }).design)
    const id = d.items[0].id
    const seen = [d.items[0].rotation]
    for (let i = 0; i < 3; i++) { d = rotateItem(id, 90)(d); seen.push(d.items[0].rotation) }
    expect(seen).toEqual([0, 90, 180, 270])
  })
  it('shrinking or growing the room keeps doors on their wall and furniture inside', () => {
    const start = projectFromTemplate(TEMPLATES[2]).design
    for (const size of [{ width: 300, depth: 300 }, { width: 900, depth: 900 }]) {
      const d = updateRoom(size)(start)
      expect(d.items.map((i) => i.rotation)).toEqual(start.items.map((i) => i.rotation))
      for (const i of d.items) {
        const f = footprint(i)
        if (f.width < d.room.width) expect(i.x + f.width / 2).toBeLessThanOrEqual(d.room.width + 1e-6)
      }
    }
  })
})

describe('catalog and templates', () => {
  it.each(KINDS)('%s fits inside its stated size', (kind) => {
    const e = CATALOG[kind]
    for (const s of [1, 0.7, 1.6]) {
      const box = { w: e.w * s, d: e.d * s, h: e.h * s }
      const parts = partsOf({ kind, ...box, color: e.color })
      expect(parts.length).toBeGreaterThan(0)
      for (const p of parts) {
        expect(Math.min(p.w, p.h, p.d), JSON.stringify(p)).toBeGreaterThan(0)
        expect(Math.abs(p.x) + p.w / 2).toBeLessThanOrEqual(box.w / 2 + 3)
        expect(Math.abs(p.z) + p.d / 2).toBeLessThanOrEqual(box.d / 2 + 3)
        if (kind !== 'wall-shelf') expect(p.y + p.h).toBeLessThanOrEqual(box.h + 3)
      }
    }
  })
  it.each(TEMPLATES.map((t) => [t.name, t] as const))('%s has no overlaps and stays inside', (_, t) => {
    const { items, room } = projectFromTemplate(t).design
    const hits = findCollisions(items)
    expect(items.filter((i) => hits.has(i.id)).map((i) => i.name)).toEqual([])
    for (const i of items) expect(dragTo(i, i, room, 0.001, 0).x).toBeCloseTo(i.x, 1)
  })
})

describe('budget', () => {
  it('groups, skips doors and leaves out owned items', () => {
    let d = createProject('t', {}, { budget: 500 }).design
    d = addItem(createItem('nightstand'))(d)
    d = addItem(createItem('nightstand'))(d)
    d = addItem(createItem('door'))(d)
    d = addItem(createItem('bed-queen'))(d)
    expect(budgetOf(d)).toMatchObject({ total: 720, left: -220 })
    d = updateItem(d.items[3].id, { owned: true })(d)
    expect(budgetOf(d)).toMatchObject({ total: 170, left: 330 })
    expect(budgetOf(d).lines).toHaveLength(2)
  })
})

describe('reading files', () => {
  it('round-trips a project', () => {
    const p = projectFromTemplate(TEMPLATES[1])
    p.design = addItem(createCustomItem(BUILD_PRESETS.shelving))(p.design)
    expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
  })
  it.each([null, 4, [], {}, { schema: 2 }, { schema: 1, design: {} }])('refuses %j', (v) => expect(readProject(v)).toBeNull())
  it('repairs bad values', () => {
    const p = readProject({ schema: 1, id: '../x', name: 5, design: { room: { width: 1e9, depth: 'x', wallColor: 'url(evil)' },
      items: [{ kind: 'sofa', x: NaN, color: 'red', price: -5 }, { kind: 'constructor' }, null, { kind: 'custom' }], measurements: [{ a: 1 }] } })!
    expect(p.design.room).toMatchObject({ width: 1500, depth: 396, wallColor: '#d8cfc4' })
    expect(p.design.items).toHaveLength(1)
    expect(p.design.items[0]).toMatchObject({ kind: 'sofa', color: CATALOG.sofa.color, price: 0 })
    expect(p.id).toMatch(/^[a-z0-9]{10}$/)
  })
})

describe('DIY builds', () => {
  it('stays inside its size, uses positive boards that fit a sheet, at every extreme', () => {
    for (const type of Object.keys(BUILD_LIMITS) as BuildType[]) {
      const l = BUILD_LIMITS[type]
      for (const w of l.w) for (const d of l.d) for (const h of l.h) for (const shelves of [0, l.shelves]) for (const bays of [1, l.bays]) for (const on of [true, false]) {
        const c = { ...BUILD_PRESETS[type], w, d, h, shelves, bays, back: on, doors: on }
        for (const b of buildBoards(c)) {
          const at = `${JSON.stringify(c)} ${JSON.stringify(b)}`
          expect(Math.min(b.w, b.h, b.d), at).toBeGreaterThan(0)
          expect(Math.abs(b.x) + b.w / 2, at).toBeLessThanOrEqual(w / 2 + 1e-6)
          expect(Math.abs(b.z) + b.d / 2, at).toBeLessThanOrEqual(d / 2 + 1e-6)
          expect(b.y, at).toBeGreaterThanOrEqual(0)
          expect(b.y + b.h, at).toBeLessThanOrEqual(h + 1e-6)
        }
        const e = estimateBuild(c)
        for (const cut of e.cuts) { expect(cut.length).toBeLessThanOrEqual(244); expect(cut.width).toBeLessThanOrEqual(122) }
        expect(e.total).toBeGreaterThan(0)
      }
    }
  })
  it('counts sheets', () => {
    const cut = { name: 'x', thickness: 1.8, stock: 'board' as const }
    expect(countSheets([])).toBe(0)
    expect(countSheets([{ ...cut, qty: 1, length: 244, width: 122 }])).toBe(1)
    expect(countSheets([{ ...cut, qty: 2, length: 244, width: 60 }])).toBe(1)
    expect(countSheets([{ ...cut, qty: 3, length: 244, width: 60 }])).toBe(2)
  })
})
