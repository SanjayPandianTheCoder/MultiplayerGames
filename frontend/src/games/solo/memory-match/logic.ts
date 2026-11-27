import { shuffle, type Random } from '../random'

export type BoardSize = 'small' | 'medium' | 'large'

export interface SizeSpec {
  pairs: number
  columns: number
  label: string
}

/** Board sizes. The keys are the personal-best modes in `SOLO_BESTS['memory-match']`. */
export const SIZES: Record<BoardSize, SizeSpec> = {
  small: { pairs: 6, columns: 4, label: '6 pairs' },
  medium: { pairs: 8, columns: 4, label: '8 pairs' },
  large: { pairs: 12, columns: 6, label: '12 pairs' },
}

export const SIZE_ORDER: readonly BoardSize[] = ['small', 'medium', 'large']

/** How long a mismatched pair stays face up before flipping back. */
export const MISMATCH_DELAY_MS = 800

export interface MemoryState {
  /** Face id per card position. Each face appears exactly twice. */
  cards: number[]
  /** Positions whose pair has been found. */
  matched: boolean[]
  /** Face-up positions that are not matched yet: none, one, or a mismatched pair waiting to flip back. */
  open: number[]
  /** Pairs flipped so far. */
  moves: number
}

/**
 * Picks `pairs` distinct faces out of `faceCount` and returns a shuffled deck holding each twice.
 * Faces are ids into the caller's face list.
 */
export function createDeck(pairs: number, faceCount: number, random: Random): number[] {
  if (pairs > faceCount) throw new RangeError(`Need ${pairs} faces, only ${faceCount} available`)
  const faces = shuffle(
    Array.from({ length: faceCount }, (_, i) => i),
    random,
  ).slice(0, pairs)
  return shuffle([...faces, ...faces], random)
}

export function newGame(size: BoardSize, faceCount: number, random: Random): MemoryState {
  const cards = createDeck(SIZES[size].pairs, faceCount, random)
  return { cards, matched: cards.map(() => false), open: [], moves: 0 }
}

/** True while a mismatched pair is showing; further flips wait until it is hidden. */
export function isBlocked(state: MemoryState): boolean {
  return state.open.length === 2
}

export function isFaceUp(state: MemoryState, index: number): boolean {
  return state.matched[index] || state.open.includes(index)
}

export function canFlip(state: MemoryState, index: number): boolean {
  return (
    index >= 0 &&
    index < state.cards.length &&
    !isBlocked(state) &&
    !isFaceUp(state, index) &&
    !isComplete(state)
  )
}

export type FlipOutcome = 'ignored' | 'first' | 'match' | 'mismatch'

/** Flips one card. Returns the same state object when the flip isn't allowed. */
export function flip(state: MemoryState, index: number): MemoryState {
  if (!canFlip(state, index)) return state
  if (state.open.length === 0) return { ...state, open: [index] }
  const first = state.open[0]
  const moves = state.moves + 1
  if (state.cards[first] === state.cards[index]) {
    const matched = [...state.matched]
    matched[first] = true
    matched[index] = true
    return { ...state, matched, open: [], moves }
  }
  return { ...state, open: [first, index], moves }
}

/** What a flip did, comparing the state before and after. */
export function flipOutcome(before: MemoryState, after: MemoryState): FlipOutcome {
  if (before === after) return 'ignored'
  if (after.moves === before.moves) return 'first'
  return after.open.length === 2 ? 'mismatch' : 'match'
}

/** Turns a mismatched pair face down again. */
export function hideMismatch(state: MemoryState): MemoryState {
  return isBlocked(state) ? { ...state, open: [] } : state
}

export function pairsFound(state: MemoryState): number {
  return state.matched.filter(Boolean).length / 2
}

export function isComplete(state: MemoryState): boolean {
  return state.matched.length > 0 && state.matched.every(Boolean)
}

/** True once the first card has been flipped, which starts the clock. */
export function hasStarted(state: MemoryState): boolean {
  return state.moves > 0 || state.open.length > 0
}

/**
 * Where keyboard focus goes from `index` for a navigation key in a grid of `count` cards laid out in
 * `columns` columns. Returns null for keys that don't move focus. Movement stops at the edges.
 */
export function moveFocus(index: number, key: string, columns: number, count: number): number | null {
  const row = Math.floor(index / columns)
  const col = index % columns
  const lastRow = Math.floor((count - 1) / columns)
  switch (key) {
    case 'ArrowLeft':
      return col > 0 ? index - 1 : index
    case 'ArrowRight':
      return col < columns - 1 && index + 1 < count ? index + 1 : index
    case 'ArrowUp':
      return row > 0 ? index - columns : index
    case 'ArrowDown':
      return row < lastRow && index + columns < count ? index + columns : index
    case 'Home':
      return row * columns
    case 'End':
      return Math.min(row * columns + columns - 1, count - 1)
    default:
      return null
  }
}
