import { useSyncExternalStore } from 'react'
import { MOBILE_BREAKPOINT } from '../config/constants'

const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT}px)`

function mediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null
  return window.matchMedia(MOBILE_QUERY)
}

function subscribe(onChange: () => void): () => void {
  const query = mediaQuery()
  if (query) {
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

function isMobileNow(): boolean {
  const query = mediaQuery()
  if (query) return query.matches
  return typeof window !== 'undefined' && window.innerWidth <= MOBILE_BREAKPOINT
}

export interface Viewport {
  isMobile: boolean
  isDesktop: boolean
}

/** Reactive viewport class. Shared business logic stays mounted when this flips; only presentation changes. */
export function useViewport(): Viewport {
  const isMobile = useSyncExternalStore(subscribe, isMobileNow, () => false)
  return { isMobile, isDesktop: !isMobile }
}
