import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { Project } from '../domain/types'
import { formatArea, formatLength } from '../domain/units'
import { svgToPng } from '../services/files'
import { ItemShape, RoomFloor, itemTransform, stackOrder } from './PlanDrawing'

const FONT = 'Arial, Helvetica, sans-serif'

/** A clean picture of the plan with a title and dimensions, about 2000 px on its longer side. */
export async function planPng(project: Project): Promise<Blob> {
  const { room, items, units, measurements } = project.design
  const m = Math.max(room.width, room.depth) * 0.1 + 24
  const w = room.width + 2 * m
  const h = room.depth + 2 * m
  const scale = 2000 / Math.max(w, h)
  const size = m * 0.26
  const host = document.createElement('div')
  const root = createRoot(host)
  flushSync(() => root.render(
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${-m} ${-m} ${w} ${h}`} width={w * scale} height={h * scale} fontFamily={FONT}>
      <rect x={-m} y={-m} width={w} height={h} fill="#fff" />
      <RoomFloor room={room} />
      {stackOrder(items).map((i) => <g key={i.id} transform={itemTransform(i)}><ItemShape item={i} /></g>)}
      {measurements.map(({ id, a, b }) => (
        <g key={id}>
          <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="#111" strokeWidth="2" />
          <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 4} fontSize={size * 0.8} textAnchor="middle" stroke="#fff" strokeWidth="4" paintOrder="stroke">
            {formatLength(Math.hypot(a.x - b.x, a.y - b.y), units)}
          </text>
        </g>
      ))}
      <text x={0} y={-m * 0.42} fontSize={size * 1.3} fontWeight="700">{project.name}</text>
      <text x={room.width} y={-m * 0.42} fontSize={size} textAnchor="end">{formatArea(room, units)}</text>
      <text x={room.width / 2} y={room.depth + m * 0.6} fontSize={size} textAnchor="middle">{formatLength(room.width, units)}</text>
      <text transform={`translate(${-m * 0.4} ${room.depth / 2}) rotate(-90)`} fontSize={size} textAnchor="middle">{formatLength(room.depth, units)}</text>
    </svg>,
  ))
  try {
    return await svgToPng(host.querySelector('svg')!, Math.round(w * scale), Math.round(h * scale))
  } finally {
    root.unmount()
  }
}
