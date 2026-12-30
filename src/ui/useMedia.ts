import { useSyncExternalStore } from 'react'

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (fn) => { const m = matchMedia(query); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn) },
    () => matchMedia(query).matches,
  )
}
export const PHONE = '(max-width: 860px)'
