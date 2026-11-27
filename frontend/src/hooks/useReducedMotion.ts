import { useSyncExternalStore } from 'react'
import { usePreferences } from '../stores/preferences'

const QUERY = '(prefers-reduced-motion: reduce)'

function query(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null
  return window.matchMedia(QUERY)
}

function subscribe(onChange: () => void): () => void {
  const list = query()
  if (!list) return () => undefined
  list.addEventListener('change', onChange)
  return () => list.removeEventListener('change', onChange)
}

/** True when the OS asks for reduced motion or the player turned animations off in Settings. */
export function useReducedMotion(): boolean {
  const system = useSyncExternalStore(
    subscribe,
    () => query()?.matches ?? false,
    () => false,
  )
  const preference = usePreferences((s) => s.reducedMotion)
  return system || preference
}
