import { Download, RotateCcw, Save, Trash2 } from 'lucide-react'
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { BUILD_LABELS, BUILD_LIMITS, BUILD_PRESETS, MATERIALS, estimateBuild, type BoardMaterial, type BuildConfig, type BuildType } from '../../domain/builds'
import { addItem, createCustomItem, createProject, newId } from '../../domain/design'
import type { Project, Units } from '../../domain/types'
import { formatLength, formatMoney } from '../../domain/units'
import { csvBlob, fileName, saveFile } from '../../services/files'
import { builds, projects, type SavedBuild } from '../../services/storage'
import { go } from '../../state/route'
import { ColorField, LengthField, Segmented, TypedField } from '../../ui/fields'
import { SiteHeader } from '../../ui/SiteHeader'
import { showToast } from '../../ui/toast'

const BuildView3D = lazy(() => import('./BuildView3D'))
const DRAFT = 'draft'
const FINISHES = ['#e0c69c', '#d3ab78', '#b88a58', '#7a5335', '#f0ebe2', '#33343a', '#5f7a70', '#5b6f86', '#a8604c']

export function BuilderPage() {
  const [build, setBuild] = useState<BuildConfig>(BUILD_PRESETS.media)
  const [units, setUnits] = useState<Units>('imperial')
  const [saved, setSaved] = useState<SavedBuild[]>([])
  const [rooms, setRooms] = useState<Project[]>([])
  const [target, setTarget] = useState('')
  const [ready, setReady] = useState(false)
  const estimate = useMemo(() => estimateBuild(build), [build])
  const limits = BUILD_LIMITS[build.type]

  const refresh = () => void builds.list().then((all) => setSaved(all.filter((b) => b.id !== DRAFT)))
  useEffect(() => {
    refresh()
    void projects.list().then((all) => { setRooms(all); setTarget(all[0]?.id ?? ''); if (all[0]) setUnits(all[0].design.units) })
    void builds.get(DRAFT).then((d) => { if (d) setBuild(d.config); setReady(true) })
  }, [])
  useEffect(() => { // an unfinished build is still here next time
    if (ready) builds.save({ id: DRAFT, updatedAt: Date.now(), config: build }).catch(() => {})
  }, [build, ready])

  const set = (patch: Partial<BuildConfig>) => setBuild((b) => ({ ...b, ...patch }))
  const size = (cm: number) => formatLength(cm, units)

  const save = async () => {
    try {
      await builds.save({ id: newId(), updatedAt: Date.now(), config: build })
      refresh()
      showToast(`Saved “${build.name}”.`)
    } catch { showToast('This browser would not save it.') }
  }
  const remove = async (b: SavedBuild) => {
    await builds.remove(b.id)
    refresh()
    showToast(`Deleted “${b.config.name}”.`, { label: 'Undo', run: () => void builds.save(b).then(refresh) })
  }
  const place = async () => {
    try {
      const room = (target && (await projects.get(target))) || createProject('My room', {}, { units })
      const design = addItem(createCustomItem(build))(room.design)
      await projects.save({ ...room, design, updatedAt: Date.now() })
      go(`design-${room.id}`)
    } catch { showToast('This browser has no space left to save the room.') }
  }
  const exportList = async () => {
    const ok = await saveFile(fileName(build.name, '-cut-list.csv'), csvBlob([
      [build.name, BUILD_LABELS[build.type], `${size(build.w)} wide`, `${size(build.d)} deep`, `${size(build.h)} high`], [],
      ['Part', 'Quantity', 'Length', 'Width', 'Thickness (mm)'],
      ...estimate.cuts.map((c) => [c.name, c.qty, size(c.length), size(c.width), Math.round(c.thickness * 10)]), [],
      ['Material', 'Quantity', 'Unit', 'Price each (USD)', 'Total (USD)'],
      ...estimate.materials.map((m) => [m.name, m.qty, m.unit, m.price, m.total]), ['Estimated total', '', '', '', estimate.total],
    ]))
    showToast(ok ? 'File ready.' : 'The file was not saved.')
  }

  return (
    <div className="builder-page">
      <SiteHeader current="builder" />
      <main className="builder">
        <section className="build-form" aria-label="Build settings">
          <h1>DIY builder</h1>
          <Segmented<BuildType> label="What to build" value={build.type} onChange={(type) => { if (type !== build.type) setBuild(BUILD_PRESETS[type]) }}
            options={[{ value: 'desk', label: 'Desk' }, { value: 'shelving', label: 'Shelving' }, { value: 'media', label: 'Entertainment' }]} />
          <TypedField label="Name" value={build.name} show={(v) => v} read={(t) => t.trim().slice(0, 80) || null} hint="Enter a name." onCommit={(name) => set({ name })} />
          <Segmented<Units> label="Units" value={units} onChange={setUnits} options={[{ value: 'imperial', label: 'Feet and inches' }, { value: 'metric', label: 'Centimeters' }]} />
          <div className="row3">
            <LengthField label="Width" value={build.w} units={units} min={limits.w[0]} max={limits.w[1]} onChange={(w) => set({ w })} />
            <LengthField label="Depth" value={build.d} units={units} min={limits.d[0]} max={limits.d[1]} onChange={(d) => set({ d })} />
            <LengthField label="Height" value={build.h} units={units} min={limits.h[0]} max={limits.h[1]} onChange={(h) => set({ h })} />
          </div>
          <p className="quiet">Up to {size(limits.w[1])} wide, {size(limits.d[1])} deep and {size(limits.h[1])} high.</p>
          <div className="steppers">
            {limits.bays > 1 && <Stepper label="Bays" value={build.bays} min={1} max={limits.bays} onChange={(bays) => set({ bays })} />}
            <Stepper label={build.type === 'desk' ? 'Side cabinet shelves' : 'Shelves in each bay'} value={build.shelves} min={0} max={limits.shelves} onChange={(shelves) => set({ shelves })} />
          </div>
          <div>
            <label className="check"><input type="checkbox" checked={build.back} onChange={(e) => set({ back: e.target.checked })} />{build.type === 'desk' ? 'Back brace' : 'Back panel'}</label>
            {build.type === 'media' && <label className="check"><input type="checkbox" checked={build.doors} onChange={(e) => set({ doors: e.target.checked })} />Doors on the outer bays</label>}
          </div>
          <div className="field">
            <label htmlFor="material">Material</label>
            <select id="material" value={build.material} onChange={(e) => { const material = e.target.value as BoardMaterial; set({ material, color: MATERIALS[material].color }) }}>
              {Object.entries(MATERIALS).map(([k, m]) => <option key={k} value={k}>{m.label}, about {formatMoney(m.price)} a sheet</option>)}
            </select>
          </div>
          <ColorField label="Finish color" value={build.color} swatches={FINISHES} onChange={(color) => set({ color })} />
          <button onClick={() => setBuild(BUILD_PRESETS[build.type])}><RotateCcw size={16} />Start this design over</button>
        </section>

        <section className="build-view">
          <div className="build-stage"><Suspense fallback={<p className="loading-3d">Loading the 3D view…</p>}><BuildView3D build={build} /></Suspense></div>
          <div className="place">
            <div className="field">
              <label htmlFor="target">Put it in</label>
              <select id="target" value={target} onChange={(e) => setTarget(e.target.value)}>
                {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                <option value="">A new empty room</option>
              </select>
            </div>
            <button className="primary" onClick={place}>Add to room</button>
            <button onClick={save}><Save size={16} />Save build</button>
          </div>
        </section>

        <section className="build-list" aria-label="Materials and cuts">
          <div className="totals">
            <p className="big-number">{formatMoney(estimate.total)}</p>
            <p className="quiet">Estimated materials, before tax and tools. Prices are placeholders.</p>
          </div>
          {estimate.advice.map((a) => <p className="warn" key={a}>{a}</p>)}
          <h2>Cut list</h2>
          <table>
            <thead><tr><th>Part</th><th>Qty</th><th>Length</th><th>Width</th></tr></thead>
            <tbody>{estimate.cuts.map((c, i) => <tr key={i}><td>{c.name}</td><td>{c.qty}</td><td>{size(c.length)}</td><td>{size(c.width)}</td></tr>)}</tbody>
          </table>
          <h2>Materials</h2>
          <table>
            <thead><tr><th>Item</th><th>Qty</th><th>Cost</th></tr></thead>
            <tbody>{estimate.materials.map((m) => <tr key={m.name}><td>{m.name}<small>{m.unit}</small></td><td>{m.qty}</td><td>{formatMoney(m.total)}</td></tr>)}</tbody>
          </table>
          <button onClick={exportList}><Download size={16} />Export the lists</button>
          <p className="quiet">This is an early estimate, not a construction plan. Sizes are rounded to the nearest half inch, and joints, load limits and saw layout are not worked out. Check every measurement before you cut.</p>
        </section>

        {saved.length > 0 && (
          <section className="saved-builds">
            <h2>Saved builds</h2>
            <ul>
              {saved.map((b) => (
                <li key={b.id}>
                  <button onClick={() => { setBuild(b.config); scrollTo({ top: 0 }) }}><b>{b.config.name}</b><small>{size(b.config.w)} × {size(b.config.d)} × {size(b.config.h)}</small></button>
                  <button className="icon-button" aria-label={`Delete ${b.config.name}`} onClick={() => remove(b)}><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  )
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange(v: number): void }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button className="icon-button" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output>{value}</output>
      <button className="icon-button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  )
}
