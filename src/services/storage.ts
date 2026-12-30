import { STORAGE_PREFIX } from '../config'
import type { BuildConfig } from '../domain/builds'
import { readBuild, readProject } from '../domain/design'
import type { Project } from '../domain/types'

export interface SavedBuild { id: string; updatedAt: number; config: BuildConfig }

/**
 * Everything the app needs from a place to keep data. It is async on purpose: a cloud version
 * (Supabase, Firebase, your own API) can replace the browser version without touching the screens.
 */
export interface Collection<T extends { id: string }> {
  list(): Promise<T[]>
  get(id: string): Promise<T | null>
  save(value: T): Promise<void>
  remove(id: string): Promise<void>
}

/** Used when the browser refuses storage, such as in some private windows. */
class MemoryStorage {
  private map = new Map<string, string>()
  getItem = (k: string) => this.map.get(k) ?? null
  setItem = (k: string, v: string) => void this.map.set(k, v)
  removeItem = (k: string) => void this.map.delete(k)
  keys = () => [...this.map.keys()]
}

function openStore() {
  try {
    const probe = `${STORAGE_PREFIX}:probe`
    localStorage.setItem(probe, '1')
    localStorage.removeItem(probe)
    return {
      persistent: true,
      getItem: (k: string) => localStorage.getItem(k),
      setItem: (k: string, v: string) => localStorage.setItem(k, v),
      removeItem: (k: string) => localStorage.removeItem(k),
      keys: () => Object.keys(localStorage),
    }
  } catch {
    return Object.assign(new MemoryStorage(), { persistent: false })
  }
}

const store = openStore()
export const storageIsPersistent = store.persistent

function browserCollection<T extends { id: string; updatedAt: number }>(name: string, read: (raw: unknown) => T | null): Collection<T> {
  const prefix = `${STORAGE_PREFIX}:${name}:`
  const load = (key: string) => {
    try { return read(JSON.parse(store.getItem(key) ?? 'null')) } catch { return null }
  }
  return {
    async list() {
      return store.keys().filter((k) => k.startsWith(prefix)).map(load)
        .filter((v): v is Awaited<T> => !!v).sort((a, b) => b.updatedAt - a.updatedAt)
    },
    async get(id) { return load(prefix + id) },
    async save(value) { store.setItem(prefix + value.id, JSON.stringify(value)) },
    async remove(id) { store.removeItem(prefix + id) },
  }
}

export const projects = browserCollection<Project>('project', readProject)

export const builds = browserCollection<SavedBuild>('build', (raw) => {
  const value = raw as SavedBuild | null
  const config = readBuild(value?.config)
  return value && config ? { id: String(value.id), updatedAt: Number(value.updatedAt) || 0, config } : null
})
