import { budgetOf } from '../domain/design'
import type { Project } from '../domain/types'
import { formatLength } from '../domain/units'

interface HostDownloads { save(file: { filename: string; data: Blob }): Promise<unknown> }
type Host = { use?(name: 'downloads'): Promise<HostDownloads | null> }

/**
 * Offers a file to the person. On a normal website this is an ordinary browser download.
 * Inside a claude.ai preview, downloads go through the preview's own save prompt.
 */
export async function saveFile(filename: string, data: Blob): Promise<boolean> {
  const host = (window as { claude?: Host }).claude
  if (host?.use) {
    try {
      const downloads = await host.use('downloads')
      if (!downloads) return false
      await downloads.save({ filename, data })
      return true
    } catch { return false }
  }
  const url = URL.createObjectURL(data)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}

export const fileName = (name: string, ending: string) =>
  `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'room'}${ending}`

export const projectBlob = (p: Project) => new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' })

/** Quotes a value, and stops a spreadsheet from running a name that looks like a formula. */
const cell = (v: string | number) => {
  const s = typeof v === 'string' && /^[=+\-@\t]/.test(v) ? `'${v}` : String(v)
  return `"${s.replace(/"/g, '""')}"`
}
export const csvBlob = (rows: (string | number)[][]) =>
  new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })

export function shoppingListBlob(p: Project) {
  const { lines, total, left } = budgetOf(p.design)
  const size = (n: number) => formatLength(n, p.design.units)
  return csvBlob([
    ['Item', 'Width', 'Depth', 'Quantity', 'Price each (USD)', 'Total (USD)', 'Already owned'],
    ...lines.map((l) => [l.name, size(l.size.w), size(l.size.d), l.qty, l.price, l.total, l.owned ? 'yes' : 'no']),
    ['Total', '', '', '', '', total, ''], ['Budget', '', '', '', '', p.design.budget, ''], ['Left', '', '', '', '', left, ''],
  ])
}

/** Draws an SVG element into a PNG. */
export async function svgToPng(svg: SVGSVGElement, width: number, height: number): Promise<Blob> {
  const source = new XMLSerializer().serializeToString(svg)
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source)
  await img.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('No image'))), 'image/png'))
}

/** Set by the 3D view while it is on screen. */
export const capture3d: { current: (() => Promise<Blob | null>) | null } = { current: null }
