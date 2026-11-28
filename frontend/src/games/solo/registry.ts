import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

/**
 * Every game that can be played alone in the browser, by catalog slug. Each module default-exports a page
 * component rendered at `/games/:slug/solo`. Solo-only games (catalog `solo: true`) and the solo modes of
 * multiplayer games both live here.
 */
export const SOLO_GAMES: Record<string, LazyExoticComponent<ComponentType>> = {
  'border-hunt': lazy(() => import('../border-hunt/SoloBorderHunt')),
  'word-ladder': lazy(() => import('../word-ladder/SoloWordLadder')),
  'word-bridge': lazy(() => import('../word-bridge/SoloWordBridge')),
  'rare-orbit': lazy(() => import('../rare-orbit/SoloRareOrbit')),
  'number-guessing': lazy(() => import('../number-guessing/Codebreaker')),
  hangman: lazy(() => import('./hangman')),
  'daily-five': lazy(() => import('./daily-five')),
  'word-scramble': lazy(() => import('./word-scramble')),
  'number-merge': lazy(() => import('./number-merge')),
  'grid-logic': lazy(() => import('./grid-logic')),
  'mine-field': lazy(() => import('./mine-field')),
  'memory-match': lazy(() => import('./memory-match')),
  'sequence-recall': lazy(() => import('./sequence-recall')),
  'toggle-grid': lazy(() => import('./toggle-grid')),
}

export function hasSoloMode(slug: string): boolean {
  return Object.hasOwn(SOLO_GAMES, slug)
}
