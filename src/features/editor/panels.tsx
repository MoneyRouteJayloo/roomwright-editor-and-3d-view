import { Copy, RotateCw, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { CATALOG, CATEGORIES, KINDS, isOpening, type FurnitureKind } from '../../domain/catalog'
import { LIMITS, addItem, budgetOf, createItem, duplicateItem, newId, removeItem, rotateItem, updateItem, updateRoom } from '../../domain/design'
import { distance, normaliseAngle } from '../../domain/geometry'
import type { Design, Item, Units } from '../../domain/types'
import { formatArea, formatLength, formatMoney } from '../../domain/units'
import { useEditor } from '../../state/editorStore'
import { ColorField, LengthField, NumberField, Segmented, TypedField } from '../../ui/fields'
import { ItemShape } from '../../ui/PlanDrawing'
import { showToast } from '../../ui/toast'
import { DRAG_TYPE, isFixedToWall } from './PlanEditor'

const WALLS = ['#efe9df', '#d8cfc4', '#c9b5a6', '#b9c0b2', '#a9b8bf', '#6d6480', '#5a4a4c', '#a8604c']
const FLOORS = ['#d9b98c', '#b98e62', '#a87f58', '#6b5a52', '#c9c4bc', '#8d8a88', '#7a8088', '#3f3a3d']
const FURNITURE = ['#efeae1', '#c9b8a0', '#a8794f', '#5f4634', '#7a8b80', '#5b6f86', '#a86f5c', '#c08a4e', '#7d5a8c', '#33343a']

const samples = Object.fromEntries(KINDS.map((k) => [k, createItem(k)])) as Record<FurnitureKind, Item>

export function addToRoom(kind: FurnitureKind) {
  const { edit, select, project } = useEditor.getState()
  if ((project?.design.items.length ?? 0) >= LIMITS.items) return showToast(`A room can hold ${LIMITS.items} items.`)
  const item = createItem(kind)
  edit(addItem(item))
  select(item.id)
}

export function CatalogPanel({ units, onAdded }: { units: Units; onAdded?(): void }) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const found = KINDS.filter((k) => {
    const e = CATALOG[k]
    return !q || `${e.label} ${e.category} ${'search' in e ? e.search : ''}`.toLowerCase().includes(q)
  })
  return (
    <div className="catalog">
      <div className="search">
        <Search size={16} aria-hidden />
        <input type="search" placeholder="Find furniture" aria-label="Find furniture" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {CATEGORIES.map((c) => {
        const kinds = found.filter((k) => CATALOG[k].category === c)
        return kinds.length > 0 && (
          <section key={c}>
            <h3>{c}</h3>
            <div className="catalog-grid">
              {kinds.map((k) => {
                const e = CATALOG[k]
                const pad = Math.max(e.w, e.d) * 0.08 + (isOpening(k) ? 12 : 0)
                const tall = k === 'door' ? e.w : e.d
                return (
                  <button key={k} draggable title={`Add ${e.label.toLowerCase()}`}
                    onDragStart={(ev) => { ev.dataTransfer.setData(DRAG_TYPE, k); ev.dataTransfer.effectAllowed = 'copy' }}
                    onClick={() => { addToRoom(k); onAdded?.() }}>
                    <svg viewBox={`${-e.w / 2 - pad} ${-e.d / 2 - pad} ${e.w + 2 * pad} ${tall + 2 * pad}`} aria-hidden><ItemShape item={samples[k]} /></svg>
                    <span>{e.label}</span>
                    <small>{formatLength(e.w, units)} × {formatLength(isOpening(k) || e.wall ? e.h : e.d, units)}</small>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
      {found.length === 0 && <p className="quiet">Nothing matches “{query}”. Try a shorter word such as “chair”.</p>}
    </div>
  )
}

export function itemActions(id: string) {
  const { edit, select } = useEditor.getState()
  return {
    rotate: (by = 90) => edit(rotateItem(id, by)),
    duplicate: () => { const copy = newId(); edit(duplicateItem(id, copy)); select(copy) },
    remove: () => edit(removeItem(id)),
  }
}

export function ItemPanel({ design, clash }: { design: Design; clash: boolean }) {
  const { selectedId, edit } = useEditor()
  const item = design.items.find((i) => i.id === selectedId)
  const tape = design.measurements.find((m) => m.id === selectedId)
  const { units } = design
  if (tape) {
    return (
      <div className="panel-body">
        <h2>Measurement</h2>
        <p className="big-number tape-ink">{formatLength(distance(tape.a, tape.b), units)}</p>
        <button className="danger" onClick={itemActions(tape.id).remove}><Trash2 size={16} />Remove</button>
      </div>
    )
  }
  if (!item) return <div className="panel-body"><p className="quiet">Nothing is selected. Pick an item in the plan or the 3D view to change its size, color or price.</p></div>
  const set = (patch: Partial<Item>, key = '') => edit(updateItem(item.id, patch), key && `${key}:${item.id}`)
  const act = itemActions(item.id)
  const custom = item.kind === 'custom'
  const [min, max] = LIMITS.size
  return (
    <div className="panel-body" key={item.id}>
      <TypedField label="Name" value={item.name} show={(v) => v} read={(t) => t.trim().slice(0, 80) || null} hint="Enter a name." onCommit={(name) => set({ name })} />
      <div className="actions">
        <button onClick={() => act.rotate()}><RotateCw size={16} />{isFixedToWall(item) ? 'Next wall' : 'Rotate'}</button>
        <button onClick={act.duplicate}><Copy size={16} />Duplicate</button>
        <button className="danger" onClick={act.remove}><Trash2 size={16} />Remove</button>
      </div>
      {clash && <p className="warn">This overlaps another item.</p>}
      <div className="row3">
        <LengthField label="Width" value={item.w} units={units} min={min} max={max} disabled={custom} onChange={(w) => set({ w })} />
        <LengthField label="Depth" value={item.d} units={units} min={min} max={max} disabled={custom} onChange={(d) => set({ d })} />
        <LengthField label="Height" value={item.h} units={units} min={min} max={max} disabled={custom} onChange={(h) => set({ h })} />
      </div>
      {custom && <p className="quiet">This is a DIY build. Change its size in the DIY builder, then add it again.</p>}
      <div className="row3">
        <LengthField label="Off floor" value={item.elevation} units={units} min={0} max={design.room.height} onChange={(elevation) => set({ elevation })} />
        {!isFixedToWall(item) && <NumberField label="Angle" value={Math.round(item.rotation)} min={-360} max={360} suffix="°" onChange={(r) => set({ rotation: normaliseAngle(r) })} />}
      </div>
      <ColorField label="Color" value={item.color} swatches={FURNITURE} onChange={(color) => set({ color }, 'color')} />
      {!isOpening(item.kind) && (
        <>
          <NumberField label={custom ? 'Estimated materials' : 'Price'} value={item.price} prefix="$" onChange={(price) => set({ price })} />
          <label className="check"><input type="checkbox" checked={item.owned} onChange={(e) => set({ owned: e.target.checked })} />I already own this</label>
        </>
      )}
    </div>
  )
}

export function RoomPanel({ design }: { design: Design }) {
  const edit = useEditor((s) => s.edit)
  const { room, units, measurements } = design
  const [min, max] = LIMITS.room
  return (
    <div className="panel-body">
      <div className="row3">
        <LengthField label="Width" bare="ft" value={room.width} units={units} min={min} max={max} onChange={(width) => edit(updateRoom({ width }))} />
        <LengthField label="Length" bare="ft" value={room.depth} units={units} min={min} max={max} onChange={(depth) => edit(updateRoom({ depth }))} />
        <LengthField label="Ceiling" bare="ft" value={room.height} units={units} min={LIMITS.height[0]} max={LIMITS.height[1]} onChange={(height) => edit(updateRoom({ height }))} />
      </div>
      <p className="quiet">Floor area: {formatArea(room, units)}</p>
      <Segmented label="Units" value={units} onChange={(u) => edit((d) => ({ ...d, units: u }))}
        options={[{ value: 'imperial', label: 'Feet and inches' }, { value: 'metric', label: 'Centimeters' }]} />
      <ColorField label="Walls" value={room.wallColor} swatches={WALLS} onChange={(wallColor) => edit(updateRoom({ wallColor }), 'wall')} />
      <ColorField label="Floor" value={room.floorColor} swatches={FLOORS} onChange={(floorColor) => edit(updateRoom({ floorColor }), 'floor')} />
      <Segmented label="Floor finish" value={room.floorFinish} onChange={(floorFinish) => edit(updateRoom({ floorFinish }))}
        options={[{ value: 'planks', label: 'Planks' }, { value: 'tile', label: 'Tile' }, { value: 'plain', label: 'Plain' }]} />
      {measurements.length > 0 && (
        <button onClick={() => edit((d) => ({ ...d, measurements: [] }))}><Trash2 size={16} />Clear {measurements.length} measurement{measurements.length > 1 ? 's' : ''}</button>
      )}
    </div>
  )
}

export function BudgetPanel({ design }: { design: Design }) {
  const { edit, select, selectedId } = useEditor()
  const { lines, total, left } = budgetOf(design)
  const share = design.budget ? Math.min(100, (total / design.budget) * 100) : total ? 100 : 0
  return (
    <div className="panel-body budget">
      <div className="totals">
        <p className="big-number">{formatMoney(total)}</p>
        <p className={left < 0 ? 'over' : 'quiet'}>{left < 0 ? `${formatMoney(-left)} over budget` : `${formatMoney(left)} left`}</p>
      </div>
      <div className="meter" role="img" aria-label={`${Math.round(share)} percent of the budget used`}><i className={left < 0 ? 'is-over' : ''} style={{ width: `${share}%` }} /></div>
      <NumberField label="Budget" value={design.budget} prefix="$" max={1e7} onChange={(budget) => edit((d) => ({ ...d, budget }))} />
      <ul>
        {lines.map((l) => (
          <li key={l.key}>
            <button aria-pressed={!!selectedId && l.ids.includes(selectedId)} onClick={() => select(l.ids[(l.ids.indexOf(selectedId ?? '') + 1) % l.ids.length])}>
              <span>{l.qty > 1 && <b>{l.qty} × </b>}{l.name}</span>
              <span>{l.owned ? 'Owned' : formatMoney(l.total)}</span>
            </button>
          </li>
        ))}
      </ul>
      {lines.length === 0
        ? <p className="quiet">Your furniture list builds itself as you add items.</p>
        : <p className="quiet">Prices are rough placeholders. Select an item to enter the real one.</p>}
    </div>
  )
}
