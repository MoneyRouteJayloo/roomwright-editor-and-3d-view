import { ArrowLeft, Copy, Download, MousePointer2, Plus, ReceiptText, Redo2, RotateCw, Ruler, Save, Sofa, SlidersHorizontal, SquareDashed, Trash2, Undo2, X } from 'lucide-react'
import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react'
import { findCollisions } from '../../domain/geometry'
import { updateItem } from '../../domain/design'
import type { Project } from '../../domain/types'
import { capture3d, fileName, projectBlob, saveFile, shoppingListBlob } from '../../services/files'
import { projects, storageIsPersistent } from '../../services/storage'
import { flushSave, useEditor, type View } from '../../state/editorStore'
import { Menu, Segmented } from '../../ui/fields'
import { showToast } from '../../ui/toast'
import { PHONE, useMedia } from '../../ui/useMedia'
import { PlanEditor } from './PlanEditor'
import { BudgetPanel, CatalogPanel, ItemPanel, RoomPanel, itemActions } from './panels'

const RoomView3D = lazy(() => import('./RoomView3D'))

export function EditorPage({ id }: { id: string }) {
  const project = useEditor((s) => s.project)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let live = true
    setMissing(false)
    void projects.get(id).then((p) => {
      if (!live) return
      if (p) useEditor.getState().open(p)
      else setMissing(true)
    })
    return () => { live = false; useEditor.getState().close() }
  }, [id])
  if (missing) {
    return (
      <main className="missing">
        <h1>That design is not on this device</h1>
        <p>Designs are kept in the browser they were made in. If you exported a file, you can open it from the home page.</p>
        <a className="button primary" href="#home">Go to the home page</a>
      </main>
    )
  }
  return project?.id === id ? <Workspace project={project} /> : <main className="missing" aria-busy="true" />
}

type Panel = 'add' | 'item' | 'room' | 'budget'

function Workspace({ project }: { project: Project }) {
  const phone = useMedia(PHONE)
  const { selectedId, tool, view, setView, setTool, rename } = useEditor()
  const [tab, setTab] = useState<Exclude<Panel, 'add'>>('room')
  const [sheet, setSheet] = useState<Panel | null>(null)
  const [frame, setFrame] = useState(0)
  const { design } = project
  const collisions = useMemo(() => findCollisions(design.items), [design.items])
  useShortcuts()
  useEffect(() => { if (selectedId) setTab((t) => (t === 'budget' ? t : 'item')) }, [selectedId])

  const shown: View = phone && view === 'split' ? 'plan' : view
  const selectedItem = design.items.find((i) => i.id === selectedId)
  const panel = (which: Panel): ReactNode => ({
    add: <CatalogPanel units={design.units} onAdded={phone ? () => setSheet(null) : undefined} />,
    item: <ItemPanel design={design} clash={!!selectedId && collisions.has(selectedId)} />,
    room: <RoomPanel design={design} />,
    budget: <BudgetPanel design={design} />,
  })[which]

  return (
    <div className="editor">
      <header className="topbar">
        <a className="icon-button" href="#home" aria-label="Back to home"><ArrowLeft size={18} /></a>
        <input className="project-name" aria-label="Design name" value={project.name} maxLength={80}
          onChange={(e) => rename(e.target.value)} onBlur={(e) => { if (!e.target.value.trim()) rename('Untitled room') }} />
        <SaveNote />
        <History />
        <div className="spacer" />
        <Segmented label="View" value={shown} onChange={setView} options={[
          { value: 'plan', label: 'Plan' }, ...(phone ? [] : [{ value: 'split' as View, label: 'Split' }]), { value: '3d', label: '3D' },
        ]} />
        {!phone && <button onClick={saveNow} title="Save (Ctrl+S)"><Save size={16} />Save</button>}
        <ExportMenu project={project} phone={phone} />
      </header>

      {!phone && <aside className="left" aria-label="Furniture catalog">{panel('add')}</aside>}

      <main className={`stage show-${shown}`}>
        {shown !== '3d' && (
          <section className="pane">
            <div className="tools">
              <Segmented label="Tool" value={tool} onChange={setTool} options={[
                { value: 'select', label: <><MousePointer2 size={16} /><span>Select</span></>, title: 'Select and move (V)' },
                { value: 'measure', label: <><Ruler size={16} /><span>Measure</span></>, title: 'Measure (M)' },
              ]} />
            </div>
            <PlanEditor design={design} collisions={collisions} />
            {tool === 'measure' && <p className="tip">Drag between two points, or tap each one. It hooks onto corners and walls.</p>}
            {tool === 'select' && collisions.size > 0 && <p className="tip clash-tip">{collisions.size} items overlap. They are marked in red.</p>}
          </section>
        )}
        {shown !== 'plan' && (
          <section className="pane">
            <Suspense fallback={<p className="loading-3d">Loading the 3D view…</p>}><RoomView3D frame={frame} /></Suspense>
            <div className="zoom"><button onClick={() => setFrame(frame + 1)}>Reset view</button></div>
          </section>
        )}
        {phone && selectedItem && !sheet && (
          <div className="quick" role="toolbar" aria-label={selectedItem.name}>
            <button onClick={() => itemActions(selectedItem.id).rotate()}><RotateCw size={18} />Rotate</button>
            <button onClick={itemActions(selectedItem.id).duplicate}><Copy size={18} />Copy</button>
            <button onClick={() => setSheet('item')}><SlidersHorizontal size={18} />Edit</button>
            <button className="danger" onClick={itemActions(selectedItem.id).remove}><Trash2 size={18} />Remove</button>
          </div>
        )}
      </main>

      {!phone && (
        <aside className="right" aria-label="Properties">
          <Segmented label="Properties" value={tab} onChange={(v: Exclude<Panel, 'add'>) => setTab(v)} options={[
            { value: 'item', label: 'Item' }, { value: 'room', label: 'Room' }, { value: 'budget', label: 'Budget' },
          ]} />
          {panel(tab)}
        </aside>
      )}

      {phone && sheet && (
        <div className="sheet" role="dialog" aria-label={{ add: 'Add furniture', item: 'Edit item', room: 'Room', budget: 'Budget' }[sheet]}>
          <header><h2>{{ add: 'Add furniture', item: 'Edit item', room: 'Room', budget: 'Budget and list' }[sheet]}</h2>
            <button className="icon-button" aria-label="Close" onClick={() => setSheet(null)}><X size={20} /></button></header>
          <div>{panel(sheet)}</div>
        </div>
      )}
      {phone && (
        <nav className="tabbar" aria-label="Editor">
          {([['add', 'Add', Plus], ['item', 'Item', Sofa], ['room', 'Room', SquareDashed], ['budget', 'Budget', ReceiptText]] as const).map(([k, text, Icon]) => (
            <button key={k} aria-pressed={sheet === k} onClick={() => setSheet(sheet === k ? null : k)}><Icon size={20} />{text}</button>
          ))}
        </nav>
      )}
    </div>
  )
}

function SaveNote() {
  const state = useEditor((s) => s.saveState)
  if (!storageIsPersistent) return <span className="save-note bad" title="This browser is blocking storage. Export a file to keep your work.">Not saved: storage is blocked</span>
  return <span className={`save-note ${state === 'error' ? 'bad' : ''}`} role="status">{{ saved: 'Saved on this device', saving: 'Saving…', error: 'Could not save. Export a file.' }[state]}</span>
}

function History() {
  const { past, future, undo, redo } = useEditor()
  return (
    <div className="pair">
      <button className="icon-button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!past.length} onClick={undo}><Undo2 size={18} /></button>
      <button className="icon-button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!future.length} onClick={redo}><Redo2 size={18} /></button>
    </div>
  )
}

async function saveNow() {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
  const ok = await flushSave()
  showToast(ok && storageIsPersistent ? 'Saved on this device.' : 'This browser would not save it. Use Export to keep a copy.')
}

function ExportMenu({ project, phone }: { project: Project; phone: boolean }) {
  const view = useEditor((s) => s.view)
  const send = async (ending: string, make: () => Promise<Blob | null> | Blob) => {
    try {
      const blob = await make()
      const ok = blob && (await saveFile(fileName(project.name, ending), blob))
      showToast(ok ? 'File ready.' : 'The file was not saved.')
    } catch { showToast('That export did not work. Please try again.') }
  }
  return (
    <Menu className={phone ? 'icon-button' : 'primary'} label={<><Download size={16} aria-hidden /><span className={phone ? 'sr' : ''}>Export</span></>}>
      {(close) => {
        const pick = (ending: string, make: () => Promise<Blob | null> | Blob) => () => { close(); void send(ending, make) }
        return (
          <>
            <button onClick={pick('-plan.png', async () => (await import('../../ui/exportPlan')).planPng(project))}><b>Plan image</b><small>PNG with dimensions</small></button>
            <button disabled={view === 'plan' || (phone && view !== '3d')} onClick={pick('-3d.png', async () => (await capture3d.current?.()) ?? null)}><b>3D image</b><small>{view === 'plan' || (phone && view !== '3d') ? 'Open the 3D view first' : 'PNG from the current angle'}</small></button>
            <button onClick={pick('-shopping-list.csv', () => shoppingListBlob(project))}><b>Furniture list</b><small>CSV for Excel or Sheets</small></button>
            <button onClick={pick('.json', () => projectBlob(project))}><b>Design file</b><small>Open it again here or on another device</small></button>
          </>
        )
      }}
    </Menu>
  )
}

function useShortcuts() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const s = useEditor.getState()
      const el = e.target as HTMLElement
      const typing = el.matches?.('input:not([type=checkbox]):not([type=color]), textarea, select')
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 's') { e.preventDefault(); void saveNow(); return }
      if (typing) return
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); return }
      if (mod && k === 'y') { e.preventDefault(); s.redo(); return }
      if (mod && k === 'd' && s.selectedId) {
        e.preventDefault()
        if (s.project?.design.items.some((i) => i.id === s.selectedId)) itemActions(s.selectedId).duplicate()
        return
      }
      if (mod || e.altKey) return
      if (k === 'v') s.setTool('select')
      if (k === 'm') s.setTool('measure')
      if (k === 'escape') s.select(null)
      if (!s.selectedId || s.gestureStart) return
      if (k === 'delete' || k === 'backspace') { e.preventDefault(); itemActions(s.selectedId).remove() }
      if (k === 'r') itemActions(s.selectedId).rotate(e.shiftKey ? -90 : 90)
      const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]
      const item = s.project?.design.items.find((i) => i.id === s.selectedId)
      if (step && item) {
        e.preventDefault()
        const by = (s.project!.design.units === 'metric' ? 1 : 2.54) * (e.shiftKey ? 10 : 1)
        s.edit(updateItem(item.id, { x: item.x + step[0] * by, y: item.y + step[1] * by }), `nudge:${item.id}`)
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
}

