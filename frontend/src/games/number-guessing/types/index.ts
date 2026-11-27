/** One guess and how many of its digits sit in the right place in the opponent's secret. */
export interface Guess {
  seat: number
  number: number
  correct: number
}

/**
 * Projection from the number-guessing engine. The viewer only ever receives their own secret;
 * both secrets (`secrets`) are revealed once the match has a result.
 */
export interface DuelBoard {
  own: number
  locked: boolean
  opponentLocked: boolean
  secrets: number[] | null
  history: Guess[]
}

export const DUEL_MOVES = {
  secret: 'secret',
  guess: 'guess',
} as const

/** Secrets and guesses are 1000–9999. */
export const CODE_LENGTH = 4

const CODE_PATTERN = /^[1-9]\d{3}$/

export function isValidCode(text: string): boolean {
  return CODE_PATTERN.test(text)
}

/** Keep digits only, drop leading zeros (codes start at 1000) and cap the length. */
export function cleanCode(text: string): string {
  return text.replace(/\D/g, '').replace(/^0+/, '').slice(0, CODE_LENGTH)
}

/** Short helper text under the code field, or null when nothing needs saying. */
export function codeHint(text: string): string | null {
  if (text === '' || text.length === CODE_LENGTH) return null
  const missing = CODE_LENGTH - text.length
  return `${missing} more digit${missing === 1 ? '' : 's'}`
}

/** Best "digits in place" a seat has achieved so far. */
export function bestFor(history: Guess[], seat: number): number {
  return history.reduce((best, guess) => (guess.seat === seat ? Math.max(best, guess.correct) : best), 0)
}
