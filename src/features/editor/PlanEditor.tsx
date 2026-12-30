import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { entryOf, isKind } from '../../domain/catalog'
import { addItem, createItem, newId, updateItem } from '../../domain/design'
import { clamp, corners, distance, dragTo, footprint, normaliseAngle } from '../../domain/geometry'
import type { Design, Item, Point } from '../../domain/types'
import { formatLength } from '../../domain/units'
import { useEditor } from '../../state/editorStore'
import { ItemShape, RoomFloor, WALL, itemTransform, stackOrder } from '../../ui/PlanDrawing'

interface View { x: number; y: number; scale: number } // plan point at the centre, and pixels per cm

type Action =
  | { type: 'pan'; from: Point; view: View; moved: boolean }
  | { type: 'drag'; id: string; offset: Point; from: Point; started: boolean }
  | { type: 'rotate'; id: string }
  | { type: 'measure'; from: Point }
  | { type: 'pinch'; gap: number; middle: Point; view: View }

export const DRAG_TYPE = 'application/x-furniture'
const TAPE = '#f5cf4a'
const ACCENT = '#f0906f'

export function PlanEditor({ design, collisions }: { design: Design; collisions: Set<string> }) {
  const { room, items, units, measurements } = design
  const { selectedId, tool, edit, select, beginGesture, endGesture, cancelGesture } = useEditor()
  const svg = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })
  const action = useRef<Action | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const [tape, setTape] = useState<{ a: Point; b: Point } | null>(null)
  const [hover, setHover] = useState<Point | null>(null)

  const fit = useCallback(() => {
    if (!size.w) return
    const margin = Math.min(size.w, size.h) < 420 ? 34 : 62
    setView({
      x: room.width / 2, y: room.depth / 2,
      scale: Math.max(0.1, Math.min((size.w - 2 * margin) / (room.width + 2 * WALL), (size.h - 2 * margin) / (room.depth + 2 * WALL))),
    })
  }, [size.w, size.h, room.width, room.depth])

  useLayoutEffect(() => {
    const el = svg.current!
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  useLayoutEffect(fit, [fit])

  const px = 1 / view.scale // one screen pixel, in cm
  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const toPlan = (p: Point, v = view): Point => ({ x: v.x + (p.x - size.w / 2) / v.scale, y: v.y + (p.y - size.h / 2) / v.scale })

  const zoomAt = useCallback((p: Point, factor: number) => setView((v) => {
    const scale = clamp(v.scale * factor, 0.15, 12)
    const dx = p.x - size.w / 2
    const dy = p.y - size.h / 2
    return { scale, x: v.x + dx / v.scale - dx / scale, y: v.y + dy / v.scale - dy / scale }
  }), [size.w, size.h])

  useEffect(() => { // React's own wheel listener cannot stop the page from scrolling
    const el = svg.current!
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(local(e), Math.exp(-clamp(e.deltaY, -80, 80) * 0.0035)) }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoomAt])

  useEffect(() => { if (tool !== 'measure') { setTape(null); setHover(null) } }, [tool])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setTape(null)
      if (useEditor.getState().gestureStart) { cancelGesture(); action.current = null }
    }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [cancelGesture])

  const targets = useMemo(() => [
    { x: 0, y: 0 }, { x: room.width, y: 0 }, { x: 0, y: room.depth }, { x: room.width, y: room.depth },
    ...items.flatMap(corners),
  ], [items, room.width, room.depth])

  /** The tape hooks onto corners first, then walls. Shift keeps it level. */
  const snapPoint = (raw: Point, from: Point | null, level: boolean): Point => {
    let p = { ...raw }
    if (level && from) {
      if (Math.abs(p.x - from.x) > Math.abs(p.y - from.y)) p.y = from.y
      else p.x = from.x
    }
    const reach = 11 * px
    const near = targets.filter((t) => distance(t, p) < reach && !(level && from && t.x !== from.x && t.y !== from.y))
    if (near.length) p = near.reduce((a, b) => (distance(a, raw) <= distance(b, raw) ? a : b))
    const wall = (v: number, max: number) => (Math.abs(v) < reach ? 0 : Math.abs(v - max) < reach ? max : v)
    return near.length ? { ...p } : { x: clamp(wall(p.x, room.width), 0, room.width), y: clamp(wall(p.y, room.depth), 0, room.depth) }
  }

  const finishTape = (a: Point, b: Point) => {
    if (distance(a, b) > 1) edit((d) => ({ ...d, measurements: [...d.measurements, { id: newId(), a, b }] }))
    setTape(null)
  }

  const down = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button === 2) return
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    svg.current!.setPointerCapture(e.pointerId)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur() // commits any half-typed field
    if (pointers.current.size === 2) {
      if (useEditor.getState().gestureStart) cancelGesture()
      const [a, b] = [...pointers.current.values()]
      setTape(null)
      action.current = { type: 'pinch', gap: distance(a, b), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view }
      return
    }
    const target = e.target as Element
    const at = toPlan(p)
    if (e.button === 1) { action.current = { type: 'pan', from: p, view, moved: true }; return }
    if (tool === 'measure') {
      const point = snapPoint(at, tape?.a ?? null, e.shiftKey)
      if (tape) { finishTape(tape.a, point); return }
      setTape({ a: point, b: point })
      action.current = { type: 'measure', from: p }
      return
    }
    if (target.closest('[data-rotate]') && selectedId) {
      beginGesture()
      action.current = { type: 'rotate', id: selectedId }
      return
    }
    const id = target.closest('[data-item]')?.getAttribute('data-item')
    const item = items.find((i) => i.id === id)
    if (item) {
      select(item.id)
      action.current = { type: 'drag', id: item.id, offset: { x: item.x - at.x, y: item.y - at.y }, from: p, started: false }
      return
    }
    const tapeId = target.closest('[data-tape]')?.getAttribute('data-tape')
    if (tapeId) { select(tapeId); return }
    action.current = { type: 'pan', from: p, view, moved: false }
  }

  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const p = local(e)
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p)
    const act = action.current
    const at = toPlan(p)
    if (tool === 'measure' && !(act?.type === 'pinch' || act?.type === 'pan')) {
      const point = snapPoint(at, tape?.a ?? null, e.shiftKey)
      setHover(point)
      if (tape) setTape({ a: tape.a, b: point })
      return
    }
    if (!act) return
    if (act.type === 'pan') {
      if (!act.moved && distance(p, act.from) < 4) return
      act.moved = true
      setView({ ...act.view, x: act.view.x - (p.x - act.from.x) / act.view.scale, y: act.view.y - (p.y - act.from.y) / act.view.scale })
    } else if (act.type === 'pinch' && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const scale = clamp((act.view.scale * distance(a, b)) / Math.max(act.gap, 1), 0.15, 12)
      const anchor = toPlan(act.middle, act.view)
      setView({ scale, x: anchor.x - (middle.x - size.w / 2) / scale, y: anchor.y - (middle.y - size.h / 2) / scale })
    } else if (act.type === 'drag') {
      if (!act.started) {
        if (distance(p, act.from) < 4) return
        act.started = true
        beginGesture()
      }
      const grid = units === 'metric' ? 1 : 2.54
      const to = { x: at.x + act.offset.x, y: at.y + act.offset.y }
      edit((d) => ({ ...d, items: d.items.map((i) => (i.id === act.id ? dragTo(i, to, d.room, grid, e.altKey ? 0 : 9 * Math.min(1, px * 1.5)) : i)) }))
    } else if (act.type === 'rotate') {
      const item = useEditor.getState().project?.design.items.find((i) => i.id === act.id)
      if (!item) return
      const angle = (Math.atan2(at.y - item.y, at.x - item.x) * 180) / Math.PI + 90
      const step = e.shiftKey ? 1 : 15
      edit(updateItem(act.id, { rotation: normaliseAngle(Math.round(angle / step) * step) }))
    }
  }

  const up = (e: RPointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId)
    const act = action.current
    action.current = null
    if (!act) return
    if (act.type === 'measure' && tape && distance(local(e), act.from) > 6) finishTape(tape.a, tape.b)
    if (act.type === 'pan' && !act.moved && e.type === 'pointerup') select(null)
    if (e.type === 'pointercancel') cancelGesture()
    else endGesture()
  }

  const drop = (e: React.DragEvent) => {
    const kind = e.dataTransfer.getData(DRAG_TYPE)
    if (!isKind(kind)) return
    e.preventDefault()
    const item = createItem(kind)
    edit(addItem(item, toPlan(local(e))))
    select(item.id)
  }

  const selected = items.find((i) => i.id === selectedId)
  const half = { x: size.w / 2 / view.scale, y: size.h / 2 / view.scale }
  const grid = units === 'metric' ? 50 : 30.48
  const label = (text: string, x: number, y: number, key?: string, turn = 0) => {
    const w = (text.length * 6.6 + 12) * px
    return (
      <g key={key} transform={`translate(${x} ${y}) rotate(${turn})`} pointerEvents="none">
        <rect x={-w / 2} y={-10 * px} width={w} height={20 * px} rx={4 * px} fill={TAPE} />
        <text y={4.3 * px} fontSize={12 * px} fontWeight={600} textAnchor="middle" fill="#1b181d">{text}</text>
      </g>
    )
  }

  return (
    <>
      <svg ref={svg} className="plan" data-tool={tool} aria-label="Room plan, seen from above"
        viewBox={`${view.x - half.x} ${view.y - half.y} ${2 * half.x || 1} ${2 * half.y || 1}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onPointerLeave={() => setHover(null)}
        onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault() }} onDrop={drop}>
        <defs>
          <pattern id="canvas-grid" width={grid} height={grid} patternUnits="userSpaceOnUse">
            <circle cx={0.01} cy={0.01} r={1.4 * px} fill="#4a434d" />
            <circle cx={grid} cy={0} r={1.4 * px} fill="#4a434d" /><circle cx={0} cy={grid} r={1.4 * px} fill="#4a434d" /><circle cx={grid} cy={grid} r={1.4 * px} fill="#4a434d" />
          </pattern>
        </defs>
        {grid * view.scale > 9 && <rect x={view.x - half.x} y={view.y - half.y} width={2 * half.x} height={2 * half.y} fill="url(#canvas-grid)" />}
        <RoomFloor room={room} />
        {stackOrder(items).map((i) => (
          <g key={i.id} data-item={i.id} transform={itemTransform(i)} className="plan-item">
            <title>{i.name}</title>
            <ItemShape item={i} />
            {collisions.has(i.id) && <rect className="clash" x={-i.w / 2} y={-i.d / 2} width={i.w} height={i.d} fill="#ff5a4d" fillOpacity=".16" stroke="#ff5a4d" strokeWidth={1.5 * px} strokeDasharray={`${5 * px} ${3 * px}`} />}
          </g>
        ))}

        <g className="room-size" fontSize={13 * px} fill="#cfc6cf" textAnchor="middle" pointerEvents="none">
          <text x={room.width / 2} y={-WALL - 12 * px}>{formatLength(room.width, units)}</text>
          <text transform={`translate(${-WALL - 12 * px} ${room.depth / 2}) rotate(-90)`}>{formatLength(room.depth, units)}</text>
        </g>

        {selected && <Clearances item={selected} room={room} px={px} label={(cm, x, y, k) => label(formatLength(cm, units), x, y, k)} />}
        {selected && (
          <g transform={itemTransform(selected)} pointerEvents="none">
            <rect x={-selected.w / 2 - 3 * px} y={-selected.d / 2 - 3 * px} width={selected.w + 6 * px} height={selected.d + 6 * px} fill="none" stroke={ACCENT} strokeWidth={2 * px} rx={2 * px} />
            {!isFixedToWall(selected) && (
              <g data-rotate pointerEvents="all" className="rotate-handle">
                <path d={`M0 ${-selected.d / 2 - 3 * px}V${-selected.d / 2 - 22 * px}`} stroke={ACCENT} strokeWidth={2 * px} />
                <circle cy={-selected.d / 2 - 28 * px} r={20 * px} fill="transparent" />
                <circle cy={-selected.d / 2 - 28 * px} r={7.5 * px} fill="#1b181d" stroke={ACCENT} strokeWidth={2.5 * px} />
              </g>
            )}
          </g>
        )}

        {[...measurements.map((m) => ({ ...m, live: false })), ...(tape ? [{ id: 'live', ...tape, live: true }] : [])].map((m) => {
          const length = distance(m.a, m.b)
          const on = m.id === selectedId
          return (
            <g key={m.id} data-tape={m.live ? undefined : m.id} className="tape">
              <path d={`M${m.a.x} ${m.a.y}L${m.b.x} ${m.b.y}`} stroke="transparent" strokeWidth={16 * px} />
              <path d={`M${m.a.x} ${m.a.y}L${m.b.x} ${m.b.y}`} stroke="#1b181d" strokeWidth={5 * px} opacity=".55" />
              <path d={`M${m.a.x} ${m.a.y}L${m.b.x} ${m.b.y}`} stroke={TAPE} strokeWidth={(on ? 4 : 2.5) * px} />
              {[m.a, m.b].map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={(on ? 6 : 4) * px} fill={TAPE} stroke="#1b181d" strokeWidth={px} />)}
              {length * view.scale > 14 && label(formatLength(length, units), (m.a.x + m.b.x) / 2, (m.a.y + m.b.y) / 2)}
            </g>
          )
        })}
        {tool === 'measure' && hover && <circle cx={hover.x} cy={hover.y} r={6 * px} fill="none" stroke={TAPE} strokeWidth={2 * px} pointerEvents="none" />}
      </svg>
      <div className="zoom">
        <button aria-label="Zoom out" onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 0.8)}>−</button>
        <button onClick={fit}>Fit</button>
        <button aria-label="Zoom in" onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1.25)}>+</button>
      </div>
    </>
  )
}

export const isFixedToWall = (i: Item) => !!entryOf(i.kind)?.wall

/** Distance from the selected item to each wall, which is what people check most often. */
function Clearances({ item, room, px, label }: {
  item: Item; room: Design['room']; px: number; label(cm: number, x: number, y: number, key: string): React.ReactNode
}) {
  const f = footprint(item)
  const [l, r, t, b] = [item.x - f.width / 2, item.x + f.width / 2, item.y - f.depth / 2, item.y + f.depth / 2]
  const lines: [string, number, number, number, number][] = [
    ['l', 0, item.y, l, item.y], ['r', r, item.y, room.width, item.y], ['t', item.x, 0, item.x, t], ['b', item.x, b, item.x, room.depth],
  ]
  return (
    <g className="clearance" pointerEvents="none">
      {lines.map(([k, x1, y1, x2, y2]) => {
        const length = Math.hypot(x2 - x1, y2 - y1)
        if (length < 2 || length < 46 * px) return null
        const top = k === 't' ? 14 * px : 0 // leaves room for the rotate handle
        return (
          <g key={k}>
            <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke={TAPE} strokeWidth={1.4 * px} strokeDasharray={`${4 * px} ${4 * px}`} />
            {label(length, (x1 + x2) / 2, (y1 + y2) / 2 - top, k)}
          </g>
        )
      })}
    </g>
  )
}
