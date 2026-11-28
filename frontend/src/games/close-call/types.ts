/** One guess. `rank` is 0 for the secret itself, 1–1000 for its nearest words and null further away. */
export interface CloseGuess {
  word: string
  score: number
  rank: number | null
  order: number
}

/** What everyone can see about a seat while guessing: never the words themselves. */
export interface CloseRival {
  guessCount: number
  bestScore: number | null
  bestRank: number | null
  /** Finishing place this round; 0 = not found yet. */
  place: number
}

/** Projection from the close-call engine (ARCHITECTURE.md). */
export interface CloseCallBoard {
  phase: 'guess' | 'reveal'
  totalRounds: number
  /** The viewer's own guesses this round, in the order made. */
  guesses: CloseGuess[]
  found: boolean
  maxGuesses: number
  /** Scores of the secret's 1st, 10th and 1000th nearest words, for calibration. */
  scale: { top: number; tenth: number; thousandth: number }
  rivals: CloseRival[]
  /** Revealed with the rest of the fields below once the round ends. */
  secret: string | null
  nearest: { word: string; score: number }[]
  best: (string | null)[]
  roundPoints: number[]
}

export type Heat = 'found' | 'scorching' | 'hot' | 'warm' | 'cold'

export const HEAT_LABEL: Record<Heat, string> = {
  found: 'Found it',
  scorching: 'Scorching',
  hot: 'Hot',
  warm: 'Warm',
  cold: 'Cold',
}

export const MAX_WORD_LENGTH = 15
const WORD = /^[a-z]{1,15}$/

export function heat(rank: number | null): Heat {
  if (rank === null) return 'cold'
  if (rank === 0) return 'found'
  if (rank <= 10) return 'scorching'
  if (rank <= 100) return 'hot'
  return 'warm'
}

/** Meter fill in percent: the top-1000 band fills 10–100% by rank; colder words share the first 10%. */
export function meterWidth(rank: number | null, score: number, thousandth: number): number {
  if (rank === 0) return 100
  if (rank !== null) return 10 + ((1000 - rank) / 999) * 90
  if (thousandth <= 0) return 0
  return Math.max(0, Math.min(10, (score / thousandth) * 10))
}

/** Closest first; ties keep the order they were guessed in. */
export function sortGuesses(guesses: CloseGuess[]): CloseGuess[] {
  return [...guesses].sort((a, b) => b.score - a.score || a.order - b.order)
}

/** Trimmed lowercase word, or null when it isn't a single word of plain letters. */
export function normalizeWord(text: string): string | null {
  const word = text.trim().toLowerCase()
  return WORD.test(word) ? word : null
}

export function rankText(rank: number | null): string {
  if (rank === null) return 'Not in the top 1000'
  if (rank === 0) return 'The secret word'
  return `#${rank} closest`
}

export function placeText(place: number): string {
  const suffix = place === 1 ? 'st' : place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'
  return `${place}${suffix}`
}
