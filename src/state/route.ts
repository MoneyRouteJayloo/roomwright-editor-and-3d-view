import { useSyncExternalStore } from 'react'

/** Plain #names, so the site works on any static host with no server rules. */
export type Route = { page: 'home' } | { page: 'design'; id: string } | { page: 'builder' }

function parse(hash: string): Route {
  const name = hash.replace(/^#/, '')
  if (name === 'builder') return { page: 'builder' }
  const m = name.match(/^design-([a-z0-9]+)$/)
  return m ? { page: 'design', id: m[1] } : { page: 'home' }
}

let current = parse(location.hash)
let currentHash = location.hash
const subscribe = (fn: () => void) => {
  addEventListener('hashchange', fn)
  return () => removeEventListener('hashchange', fn)
}
const snapshot = () => {
  if (location.hash !== currentHash) { currentHash = location.hash; current = parse(currentHash) }
  return current
}
export const useRoute = () => useSyncExternalStore(subscribe, snapshot)
export const go = (name: string) => { location.hash = name }
