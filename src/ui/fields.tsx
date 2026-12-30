import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { Units } from '../domain/types'
import { formatLength, parseLength } from '../domain/units'
import { clamp } from '../domain/geometry'

interface TypedProps<T> {
  label: string
  value: T
  show(v: T): string
  read(text: string): T | null
  onCommit(v: T): void
  hint?: string
  disabled?: boolean
  inputMode?: 'numeric' | 'text' | 'decimal'
}

/** A text box that only passes on complete, valid values, on Enter or when it loses focus. */
export function TypedField<T>({ label, value, show, read, onCommit, hint, disabled, inputMode = 'text' }: TypedProps<T>) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const [bad, setBad] = useState(false)
  const shown = show(value)
  useEffect(() => { setDraft(null); setBad(false) }, [shown])
  const commit = () => {
    if (draft === null || draft === shown) return setDraft(null)
    const next = read(draft)
    if (next === null) return setBad(true)
    setBad(false)
    setDraft(null)
    onCommit(next)
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id} value={draft ?? shown} disabled={disabled} inputMode={inputMode} autoComplete="off" aria-invalid={bad}
        onFocus={(e) => e.target.select()} onChange={(e) => { setDraft(e.target.value); setBad(false) }} onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') { setDraft(null); setBad(false) }
        }}
      />
      {bad ? <small className="bad">{hint ?? 'Enter a number.'}</small> : null}
    </div>
  )
}

export function LengthField({ label, value, units, min, max, bare = 'in', onChange, disabled }: {
  label: string; value: number; units: Units; min: number; max: number; bare?: 'ft' | 'in'; onChange(cm: number): void; disabled?: boolean
}) {
  return (
    <TypedField label={label} value={value} show={(v) => formatLength(v, units)} disabled={disabled}
      read={(t) => { const v = parseLength(t, units, bare); return v === null ? null : clamp(v, min, max) }}
      hint={units === 'metric' ? 'Try 350 or 3.5 m.' : bare === 'ft' ? `Try 12' or 12' 6".` : `Try 30 or 2' 6".`}
      onCommit={onChange} />
  )
}

export function NumberField({ label, value, min = 0, max = 1e6, prefix = '', suffix = '', onChange }: {
  label: string; value: number; min?: number; max?: number; prefix?: string; suffix?: string; onChange(v: number): void
}) {
  return (
    <TypedField label={label} value={value} show={(v) => `${prefix}${Math.round(v * 100) / 100}${suffix}`} inputMode="decimal"
      read={(t) => { const s = t.replace(/[$°,\s]/g, ''); const n = Number(s); return s && Number.isFinite(n) ? clamp(n, min, max) : null }}
      onCommit={onChange} />
  )
}

export function ColorField({ label, value, swatches, onChange }: { label: string; value: string; swatches: string[]; onChange(hex: string): void }) {
  return (
    <fieldset className="colors">
      <legend>{label}</legend>
      <div>
        {swatches.map((c) => (
          <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`${label} ${c}`} aria-pressed={c === value} onClick={() => onChange(c)} />
        ))}
        <label className="swatch custom" title="Pick any color">
          <input type="color" value={value} aria-label={`${label}: custom color`} onChange={(e) => onChange(e.target.value)} />
        </label>
      </div>
    </fieldset>
  )
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange(v: T): void
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} title={o.title} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

export function Menu({ label, children, className = '' }: { label: ReactNode; children(close: () => void): ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    addEventListener('pointerdown', away)
    addEventListener('keydown', esc, true)
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', esc, true) }
  }, [open])
  return (
    <div className="menu" ref={box}>
      <button className={className} aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && <div className="menu-list">{children(() => setOpen(false))}</div>}
    </div>
  )
}
