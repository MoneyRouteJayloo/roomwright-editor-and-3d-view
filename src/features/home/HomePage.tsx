import { Copy, FileUp, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LIMITS, budgetOf, createProject, newId, readProject, updateRoom } from '../../domain/design'
import { TEMPLATES, projectFromTemplate } from '../../domain/templates'
import type { Project, Units } from '../../domain/types'
import { formatArea, formatLength, formatMoney } from '../../domain/units'
import { projects } from '../../services/storage'
import { go } from '../../state/route'
import { LengthField, Segmented } from '../../ui/fields'
import { PlanThumb } from '../../ui/PlanDrawing'
import { SiteHeader } from '../../ui/SiteHeader'
import { showToast } from '../../ui/toast'

const starters = [
  ...TEMPLATES.map((t) => ({ id: t.id, name: t.name, blurb: t.blurb, project: projectFromTemplate(t) })),
  { id: 'empty', name: 'Empty room', blurb: 'Bare walls and a floor, ready for your own furniture.', project: createProject('My room', {}) },
]

export function HomePage() {
  const [saved, setSaved] = useState<Project[] | null>(null)
  const refresh = () => void projects.list().then(setSaved)
  useEffect(refresh, [])
  return (
    <>
      <SiteHeader current="home" />
      <main className="home">
        <NewRoom />
        <SavedDesigns saved={saved} refresh={refresh} />
        <section className="band diy-band">
          <div>
            <h2>Build it yourself</h2>
            <p>Set the size of a desk, shelving unit or entertainment center and get a cut list with a material estimate. Then place it in your room.</p>
            <a className="button" href="#builder">Open the DIY builder</a>
          </div>
        </section>
      </main>
    </>
  )
}

function NewRoom() {
  const [starter, setStarter] = useState(starters[2])
  const [draft, setDraft] = useState(starter.project)
  const { room, units } = draft.design
  const [min, max] = LIMITS.room
  const change = (patch: Parameters<typeof updateRoom>[0]) => setDraft((d) => ({ ...d, design: updateRoom(patch)(d.design) }))
  const create = async () => {
    const now = Date.now()
    const project = { ...draft, id: newId(), createdAt: now, updatedAt: now }
    try { await projects.save(project); go(`design-${project.id}`) } catch { showToast('This browser has no space left to save a new design.') }
  }
  return (
    <section className="new-room">
      <div className="setup">
        <h1>Plan the room, then build it</h1>
        <p className="lead">Pick a starting point, set your real dimensions, and move in the furniture.</p>
        <div className="starters" role="group" aria-label="Starting point">
          {starters.map((s) => (
            <button key={s.id} aria-pressed={s === starter} onClick={() => {
              setStarter(s)
              setDraft((d) => ({ ...s.project, design: { ...s.project.design, units: d.design.units } }))
            }}>
              <PlanThumb room={s.project.design.room} items={s.project.design.items} label="" />{s.name}
            </button>
          ))}
        </div>
        <Segmented<Units> label="Units" value={units} onChange={(u) => setDraft((d) => ({ ...d, design: { ...d.design, units: u } }))}
          options={[{ value: 'imperial', label: 'Feet and inches' }, { value: 'metric', label: 'Centimeters' }]} />
        <div className="row3">
          <LengthField label="Width" bare="ft" value={room.width} units={units} min={min} max={max} onChange={(width) => change({ width })} />
          <LengthField label="Length" bare="ft" value={room.depth} units={units} min={min} max={max} onChange={(depth) => change({ depth })} />
          <LengthField label="Ceiling" bare="ft" value={room.height} units={units} min={LIMITS.height[0]} max={LIMITS.height[1]} onChange={(height) => change({ height })} />
        </div>
        <button className="primary large" onClick={create}>Open in the editor</button>
      </div>
      <figure>
        <PlanThumb room={room} items={draft.design.items} label={`Plan of the ${starter.name.toLowerCase()}`} />
        <figcaption>{starter.blurb} {formatArea(room, units)}.</figcaption>
      </figure>
    </section>
  )
}

function SavedDesigns({ saved, refresh }: { saved: Project[] | null; refresh(): void }) {
  const file = useRef<HTMLInputElement>(null)
  const ids = useMemo(() => new Set(saved?.map((p) => p.id)), [saved])

  const importFile = async (f: File | undefined) => {
    if (!f) return
    let project: Project | null = null
    try { if (f.size < 5e6) project = readProject(JSON.parse(await f.text())) } catch { /* reported below */ }
    if (!project) return showToast('That is not a design file made by this app.')
    if (ids.has(project.id)) project = { ...project, id: newId(), name: `${project.name} (imported)` }
    try { await projects.save({ ...project, updatedAt: Date.now() }); go(`design-${project.id}`) } catch { showToast('This browser has no space left to save the design.') }
  }
  const remove = async (p: Project) => {
    await projects.remove(p.id)
    refresh()
    showToast(`Deleted “${p.name}”.`, { label: 'Undo', run: () => void projects.save(p).then(refresh) })
  }
  const copy = async (p: Project) => {
    try { await projects.save({ ...p, id: newId(), name: `${p.name} copy`, updatedAt: Date.now() }); refresh() } catch { showToast('This browser has no space left to save a copy.') }
  }

  return (
    <section className="band">
      <header>
        <h2>Your designs</h2>
        <button onClick={() => file.current?.click()}><FileUp size={16} />Open a design file</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Design file" onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = '' }} />
      </header>
      {saved?.length === 0 && <p className="quiet">Rooms you create are saved in this browser and listed here.</p>}
      <div className="cards">
        {saved?.map((p) => (
          <article key={p.id}>
            <a href={`#design-${p.id}`}>
              <PlanThumb room={p.design.room} items={p.design.items} label="" />
              <h3>{p.name}</h3>
              <p>{formatLength(p.design.room.width, p.design.units)} × {formatLength(p.design.room.depth, p.design.units)}, {formatMoney(budgetOf(p.design).total)}</p>
            </a>
            <div className="card-tools">
              <button className="icon-button" aria-label={`Duplicate ${p.name}`} onClick={() => copy(p)}><Copy size={16} /></button>
              <button className="icon-button" aria-label={`Delete ${p.name}`} onClick={() => remove(p)}><Trash2 size={16} /></button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
