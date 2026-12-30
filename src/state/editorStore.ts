import { create } from 'zustand'
import type { Design, Project } from '../domain/types'
import { projects } from '../services/storage'

const HISTORY = 100
const MERGE_MS = 900

export type Tool = 'select' | 'measure'
export type View = 'plan' | 'split' | '3d'
type Edit = (design: Design) => Design

interface EditorState {
  project: Project | null
  past: Design[]
  future: Design[]
  selectedId: string | null
  tool: Tool
  view: View
  saveState: 'saved' | 'saving' | 'error'
  /** The design as it was when a drag began. While set, edits do not add undo steps. */
  gestureStart: Design | null

  open(project: Project): void
  close(): void
  /** Edits with the same key in quick succession, such as dragging a colour, share one undo step. */
  edit(change: Edit, mergeKey?: string): void
  beginGesture(): void
  endGesture(): void
  cancelGesture(): void
  undo(): void
  redo(): void
  rename(name: string): void
  select(id: string | null): void
  setTool(tool: Tool): void
  setView(view: View): void
}

let lastMerge = { key: '', at: 0 }

export const useEditor = create<EditorState>((set, get) => {
  const put = (design: Design, rest: Partial<EditorState> = {}) => {
    const { project, selectedId } = get()
    if (!project) return
    const exists = [...design.items, ...design.measurements].some((t) => t.id === selectedId)
    set({ project: { ...project, design, updatedAt: Date.now() }, selectedId: exists ? selectedId : null, ...rest })
  }
  const empty = { past: [], future: [], selectedId: null, gestureStart: null, tool: 'select' as const }

  return {
    project: null, ...empty, view: 'split', saveState: 'saved',

    open: (project) => { lastMerge = { key: '', at: 0 }; set({ project, ...empty, saveState: 'saved' }) },
    close: () => { void flushSave(); set({ project: null, ...empty }) },

    edit: (change, mergeKey = '') => {
      const { project, past, gestureStart } = get()
      if (!project) return
      const before = project.design
      const after = change(before)
      if (after === before) return
      if (gestureStart) return put(after)
      const now = Date.now()
      const merge = mergeKey !== '' && mergeKey === lastMerge.key && now - lastMerge.at < MERGE_MS
      lastMerge = { key: mergeKey, at: now }
      put(after, { past: merge ? past : [...past, before].slice(-HISTORY), future: [] })
    },

    beginGesture: () => { const { project } = get(); if (project) set({ gestureStart: project.design }) },
    endGesture: () => {
      const { project, gestureStart, past } = get()
      if (!project || !gestureStart) return
      lastMerge = { key: '', at: 0 }
      const changed = JSON.stringify(gestureStart) !== JSON.stringify(project.design)
      set({ gestureStart: null, ...(changed ? { past: [...past, gestureStart].slice(-HISTORY), future: [] } : {}) })
    },
    cancelGesture: () => { const { gestureStart } = get(); if (gestureStart) put(gestureStart, { gestureStart: null }) },

    undo: () => {
      const { project, past, future, gestureStart } = get()
      if (!project || !past.length || gestureStart) return
      lastMerge = { key: '', at: 0 }
      put(past[past.length - 1], { past: past.slice(0, -1), future: [project.design, ...future] })
    },
    redo: () => {
      const { project, past, future, gestureStart } = get()
      if (!project || !future.length || gestureStart) return
      lastMerge = { key: '', at: 0 }
      put(future[0], { past: [...past, project.design], future: future.slice(1) })
    },

    rename: (name) => { const { project } = get(); if (project) set({ project: { ...project, name, updatedAt: Date.now() } }) },
    select: (selectedId) => set({ selectedId }),
    setTool: (tool) => set({ tool, ...(tool === 'measure' ? { selectedId: null } : {}) }),
    setView: (view) => set({ view }),
  }
})

// ---- Autosave: every change is written shortly after it is made. ----

let timer: ReturnType<typeof setTimeout> | undefined
let unsaved: Project | null = null

export async function flushSave(): Promise<boolean> {
  clearTimeout(timer)
  const value = unsaved
  if (!value) return useEditor.getState().saveState !== 'error'
  try {
    await projects.save(value)
    if (unsaved === value) unsaved = null
    if (!unsaved) useEditor.setState({ saveState: 'saved' })
    return true
  } catch {
    useEditor.setState({ saveState: 'error' })
    return false
  }
}

useEditor.subscribe((state, previous) => {
  if (!state.project || state.project === previous.project || state.project.id !== previous.project?.id) return
  unsaved = state.project
  if (state.saveState !== 'saving') useEditor.setState({ saveState: 'saving' })
  clearTimeout(timer)
  timer = setTimeout(flushSave, 400)
})

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => void flushSave())
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flushSave() })
}
