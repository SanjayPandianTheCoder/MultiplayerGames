export interface LetterSwap {
  seat: number
  from: string
  to: string
}

/** Projection from the last-word engine (ARCHITECTURE.md). Letters are per seat; "" means no letter. */
export interface LastWordView {
  phase: 'pick' | 'find' | 'reveal'
  lives: number[]
  maxLives: number
  alive: boolean[]
  picked: boolean[]
  myLetter: string | null
  /** Revealed once everyone has picked. */
  letters: string[]
  swaps: LetterSwap[]
  answered: boolean[]
  myWord: string | null
  /** Filled in at the reveal. */
  words: (string | null)[]
  lostLife: boolean[]
  examples: string[]
}

export const MIN_LENGTH = 3
export const MAX_LENGTH = 15
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** The letters in play, each with the seat that picked it. */
export function tiles(letters: string[]): { seat: number; letter: string }[] {
  return letters.flatMap((letter, seat) => (letter.length === 1 ? [{ seat, letter }] : []))
}

/**
 * Which tiles the typed word already covers. A letter picked twice needs two occurrences, so each occurrence in
 * the word can only cover one tile.
 */
export function covered(word: string, letters: string[]): boolean[] {
  const counts = new Map<string, number>()
  for (const c of word.toLowerCase()) counts.set(c, (counts.get(c) ?? 0) + 1)
  return tiles(letters).map(({ letter }) => {
    const left = counts.get(letter) ?? 0
    if (left === 0) return false
    counts.set(letter, left - 1)
    return true
  })
}

export function normalizeWord(text: string): string | null {
  const word = text.trim().toLowerCase()
  return /^[a-z]+$/.test(word) && word.length >= MIN_LENGTH && word.length <= MAX_LENGTH ? word : null
}

/** A reason the client can see without asking the server, or null (the server still checks the dictionary). */
export function wordProblem(text: string, letters: string[]): string | null {
  const word = normalizeWord(text)
  if (!word) return `Enter one word of ${MIN_LENGTH}–${MAX_LENGTH} letters.`
  const missing = tiles(letters).filter((_, i) => !covered(word, letters)[i])
  if (missing.length > 0) return `Still missing ${missing.map((t) => t.letter.toUpperCase()).join(', ')}.`
  return null
}
