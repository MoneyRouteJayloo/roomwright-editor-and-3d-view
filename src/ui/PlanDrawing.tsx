import { memo, useId } from 'react'
import { isOpening } from '../domain/catalog'
import { partsOf, shade } from '../domain/parts'
import type { Item, Room } from '../domain/types'

export const WALL = 10

/** The room seen from above. Uses only SVG attributes, no CSS, so it also works for thumbnails and image export. */
export function RoomFloor({ room }: { room: Room }) {
  const id = 'floor' + useId().replace(/[^a-z0-9]/gi, '')
  const line = shade(room.floorColor, -0.16)
  return (
    <>
      <defs>
        {room.floorFinish === 'planks' && (
          <pattern id={id} width="180" height="42" patternUnits="userSpaceOnUse">
            <path d="M0 .4H180M0 21.4H180M60 0V21M150 21V42" stroke={line} strokeWidth=".8" fill="none" />
            <rect x="60" y="1" width="120" height="20" fill={line} opacity=".13" />
          </pattern>
        )}
        {room.floorFinish === 'tile' && (
          <pattern id={id} width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M0 .5H40M.5 0V40" stroke={line} strokeWidth="1" fill="none" />
          </pattern>
        )}
      </defs>
      <rect x={-WALL} y={-WALL} width={room.width + 2 * WALL} height={room.depth + 2 * WALL} fill={room.wallColor} />
      <rect width={room.width} height={room.depth} fill={room.floorColor} />
      {room.floorFinish !== 'plain' && <rect width={room.width} height={room.depth} fill={`url(#${id})`} />}
      <rect width={room.width} height={room.depth} fill="none" stroke="#000" strokeOpacity=".28" strokeWidth="1.5" />
    </>
  )
}

export const ItemShape = memo(function ItemShape({ item }: { item: Item }) {
  const { w, d } = item
  if (item.kind === 'door') {
    const r = w - 10
    return (
      <>
        <rect x={-w / 2} y={-d / 2 - WALL} width={w} height={WALL + 1} fill="#efe9df" />
        <path d={`M${-r / 2} ${-d / 2}V${r - d / 2}A${r} ${r} 0 0 0 ${r / 2} ${-d / 2}Z`} fill="#fff" fillOpacity=".12" stroke="#fff" strokeOpacity=".6" strokeWidth="1" strokeDasharray="5 4" />
        <rect x={-r / 2 - 2} y={-d / 2} width="4" height={r} fill={item.color} stroke={shade(item.color, -0.4)} strokeWidth=".6" />
      </>
    )
  }
  if (item.kind === 'window') {
    return (
      <>
        <rect x={-w / 2} y={-d / 2 - WALL} width={w} height={WALL + 2} fill="#cfe3ec" stroke="#5e7480" strokeWidth="1" />
        <path d={`M${-w / 2} ${-d / 2 - WALL / 2 + 1}H${w / 2}`} stroke="#5e7480" strokeWidth="1" />
      </>
    )
  }
  const parts = partsOf(item).sort((a, b) => a.y + a.h - (b.y + b.h))
  return (
    <>
      <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="transparent" />
      {parts.map((p, i) => p.shape === 'box'
        ? <rect key={i} x={p.x - p.w / 2} y={p.z - p.d / 2} width={p.w} height={p.d} rx={Math.min(p.round ?? 0, p.w / 2, p.d / 2)} fill={p.color} stroke={shade(p.color, -0.4)} strokeWidth=".7" />
        : <ellipse key={i} cx={p.x} cy={p.z} rx={p.w / 2} ry={p.d / 2} fill={p.color} stroke={shade(p.color, -0.4)} strokeWidth=".7" />)}
    </>
  )
})

export const itemTransform = (i: Item) => `translate(${i.x} ${i.y}) rotate(${i.rotation})`

/** Draw order: doors and windows, then from the lowest item to the highest. */
export const stackOrder = (items: Item[]) =>
  [...items].sort((a, b) => Number(isOpening(b.kind)) - Number(isOpening(a.kind)) || a.elevation + a.h - (b.elevation + b.h))

export function PlanThumb({ room, items, label }: { room: Room; items: Item[]; label: string }) {
  const pad = WALL + 6
  return (
    <svg className="plan-thumb" viewBox={`${-pad} ${-pad} ${room.width + 2 * pad} ${room.depth + 2 * pad}`} role="img" aria-label={label}>
      <RoomFloor room={room} />
      {stackOrder(items).map((i) => <g key={i.id} transform={itemTransform(i)}><ItemShape item={i} /></g>)}
    </svg>
  )
}
