import type { Units } from './types'

const INCH = 2.54

/** 193 -> 6′ 4″ or 193 cm */
export function formatLength(cm: number, units: Units): string {
  if (units === 'metric') return `${Math.round(cm * 10) / 10} cm`
  const halves = Math.round((cm / INCH) * 2)
  const feet = Math.floor(halves / 24)
  const rest = halves - feet * 24
  const whole = Math.floor(rest / 2)
  const half = rest % 2 ? '½' : ''
  const inches = whole || !half ? `${whole}${half}` : half
  if (!feet) return `${inches}″`
  return rest ? `${feet}′ ${inches}″` : `${feet}′`
}

/**
 * Reads what a person types into a length box and returns centimetres, or null.
 * `bare` says what a plain number means in imperial mode.
 */
export function parseLength(text: string, units: Units, bare: 'ft' | 'in' = 'in'): number | null {
  const s = text.trim().toLowerCase().replace(/[′’‘]/g, "'").replace(/[″”“]|''/g, '"')
    .replace(/(\d)\s*½/g, '$1.5').replace(/½/g, '0.5').replace(/,/g, '.')
  if (!s) return null
  const num = '(\\d+(?:\\.\\d+)?|\\.\\d+)'
  let m = s.match(new RegExp(`^${num}\\s*(cm|mm|m)$`))
  if (m) return Number(m[1]) * { cm: 1, mm: 0.1, m: 100 }[m[2] as 'cm']
  m = s.match(new RegExp(`^${num}\\s*(?:'|ft|feet|foot)\\s*(?:${num}\\s*(?:"|in|inch|inches)?)?$`))
  if (m) return (Number(m[1]) * 12 + Number(m[2] ?? 0)) * INCH
  m = s.match(new RegExp(`^${num}\\s*(?:"|in|inch|inches)$`))
  if (m) return Number(m[1]) * INCH
  m = s.match(new RegExp(`^${num}$`))
  if (!m) return null
  if (units === 'metric') return Number(m[1])
  return Number(m[1]) * (bare === 'ft' ? 12 : 1) * INCH
}

export function formatArea(room: { width: number; depth: number }, units: Units): string {
  const m2 = (room.width * room.depth) / 10_000
  return units === 'metric' ? `${m2.toFixed(1)} m²` : `${Math.round(m2 * 10.7639)} sq ft`
}

export const formatMoney = (amount: number) =>
  amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: Number.isInteger(amount) ? 0 : 2 })
