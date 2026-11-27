/** One line of the guess feed (ARCHITECTURE.md). */
export interface HangmanEvent {
  seat: number
  kind: 'letter' | 'solve' | 'timeout' | 'setter'
  text: string | null
  correct: boolean
  points: number
}

/** Projection from the hangman engine. `word` is null for guessers until the reveal. */
export interface HangmanBoard {
  phase: 'choose' | 'guess' | 'reveal'
  setter: number
  totalTurns: number
  choices: string[]
  word: string | null
  /** The word with unguessed letters as "_"; spaces are always shown. */
  pattern: string
  guessed: string
  wrong: string
  livesLeft: number
  maxLives: number
  log: HangmanEvent[]
  canSolve: boolean
  ending: 'solved' | 'failed' | 'skipped' | null
}

export const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'] as const

export type LetterState = 'correct' | 'wrong' | 'open'

export function letterState(board: Pick<HangmanBoard, 'guessed' | 'wrong'>, letter: string): LetterState {
  if (board.guessed.includes(letter)) return 'correct'
  if (board.wrong.includes(letter)) return 'wrong'
  return 'open'
}

export interface Tile {
  char: string
  /** Hidden from this viewer (shown as a blank). */
  hidden: boolean
  /** Shown only because the viewer is the setter or the word was revealed, not because it was guessed. */
  unguessed: boolean
  space: boolean
}

/**
 * Tiles for the word display. Guessers see the pattern; the setter (and everyone after the reveal) sees the
 * whole word, with letters nobody guessed marked so the progress stays visible.
 */
export function wordTiles(board: Pick<HangmanBoard, 'pattern' | 'word'>): Tile[] {
  return [...board.pattern].map((char, index) => {
    const full = board.word?.[index]
    const blank = char === '_'
    return {
      char: blank ? (full ?? '') : char,
      hidden: blank && !full,
      unguessed: blank && !!full,
      space: char === ' ',
    }
  })
}

/** Screen-reader description of the word, e.g. "P, blank, Z, Z, blank, blank". */
export function describePattern(pattern: string): string {
  return [...pattern].map((char) => (char === '_' ? 'blank' : char === ' ' ? 'space' : char)).join(', ')
}

/** One feed line, given the player's display name. */
export function describeEvent(event: HangmanEvent, name: string): string {
  switch (event.kind) {
    case 'letter':
      return event.correct
        ? `${name} found ${event.text} (+${event.points})`
        : `${name} guessed ${event.text}. Pop!`
    case 'solve':
      return event.correct ? `${name} solved it (+${event.points})` : `${name} tried “${event.text}”. Pop!`
    case 'timeout':
      return `${name} ran out of time`
    case 'setter':
      return `${name} kept the word secret (+${event.points})`
  }
}
