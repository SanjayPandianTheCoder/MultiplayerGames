import { hashSeed, pick, seededRandom, shuffle, type Random } from '../random'
import { FIVE_LETTER_ANSWERS, FIVE_LETTER_GUESSES } from '../words/fiveLetter'

export const WORD_LENGTH = 5
export const MAX_GUESSES = 6

/** How one letter of a guess compares with the answer. */
export type Mark = 'correct' | 'present' | 'absent'
export interface ScoredGuess {
  word: string
  marks: Mark[]
}

export type Status = 'playing' | 'won' | 'lost'

/** Day zero of the daily sequence. Each later UTC date moves one step through the shuffled answer list. */
const EPOCH = Date.UTC(2025, 0, 1)
const DAY_MS = 86_400_000

/**
 * Marks a guess against the answer, handling repeated letters: exact matches are taken first, then each
 * remaining letter is "present" only while the answer still has an unmatched copy of it.
 */
export function scoreGuess(guess: string, answer: string): Mark[] {
  const g = guess.toUpperCase()
  const a = answer.toUpperCase()
  const marks: Mark[] = Array.from({ length: g.length }, () => 'absent')
  const remaining = new Map<string, number>()
  for (let i = 0; i < g.length; i++) {
    if (g[i] === a[i]) marks[i] = 'correct'
    else remaining.set(a[i], (remaining.get(a[i]) ?? 0) + 1)
  }
  for (let i = 0; i < g.length; i++) {
    if (marks[i] === 'correct') continue
    const left = remaining.get(g[i]) ?? 0
    if (left > 0) {
      marks[i] = 'present'
      remaining.set(g[i], left - 1)
    }
  }
  return marks
}

/** Whole days from the epoch to a YYYY-MM-DD date (UTC). */
export function dayNumber(date: string): number {
  return Math.floor((Date.parse(`${date}T00:00:00Z`) - EPOCH) / DAY_MS)
}

/**
 * The answer for a UTC date. The list is shuffled once with a fixed seed and walked one word per day, so
 * every player gets the same word and no word repeats until the whole list has been used.
 */
export function dailyAnswer(date: string, answers: readonly string[] = FIVE_LETTER_ANSWERS): string {
  const order = shuffle(answers, seededRandom(hashSeed('daily-five:order')))
  const n = order.length
  return order[((dayNumber(date) % n) + n) % n]
}

/** A random answer for practice, avoiding `previous` so a new game never repeats the last word. */
export function practiceAnswer(
  random: Random,
  previous?: string,
  answers: readonly string[] = FIVE_LETTER_ANSWERS,
): string {
  const pool = answers.length > 1 ? answers.filter((word) => word !== previous) : answers
  return pick(pool, random)
}

export interface Board {
  answer: string
  guesses: string[]
  /** Letters typed for the next guess. */
  current: string
}

export function newBoard(answer: string, guesses: string[] = []): Board {
  return { answer: answer.toUpperCase(), guesses, current: '' }
}

export function status(board: Board): Status {
  if (board.guesses.at(-1) === board.answer) return 'won'
  return board.guesses.length >= MAX_GUESSES ? 'lost' : 'playing'
}

export function typeLetter(board: Board, letter: string): Board {
  if (status(board) !== 'playing' || board.current.length >= WORD_LENGTH) return board
  if (!/^[a-z]$/i.test(letter)) return board
  return { ...board, current: board.current + letter.toUpperCase() }
}

export function backspace(board: Board): Board {
  if (status(board) !== 'playing' || board.current === '') return board
  return { ...board, current: board.current.slice(0, -1) }
}

/** Why a guess can't be played, or null when it can. */
export function guessProblem(guess: string, valid: ReadonlySet<string> = FIVE_LETTER_GUESSES): string | null {
  if (guess.length < WORD_LENGTH) return 'Not enough letters yet. Words have five letters.'
  if (!valid.has(guess.toUpperCase())) return `Sorry, “${guess.toUpperCase()}” isn’t in the word list.`
  return null
}

/** Plays the typed letters as a guess. Returns the new board, or the board unchanged with an error. */
export function submitGuess(
  board: Board,
  valid: ReadonlySet<string> = FIVE_LETTER_GUESSES,
): { board: Board; error: string | null } {
  if (status(board) !== 'playing') return { board, error: null }
  const error = guessProblem(board.current, valid)
  if (error) return { board, error }
  return { board: { ...board, guesses: [...board.guesses, board.current], current: '' }, error: null }
}

const RANK: Record<Mark, number> = { absent: 0, present: 1, correct: 2 }

/** The best mark each letter has earned so far, for colouring the on-screen keyboard. */
export function letterMarks(guesses: readonly string[], answer: string): Map<string, Mark> {
  return marksForRows(guesses.map((word) => ({ word, marks: scoreGuess(word, answer) })))
}

export function marksForRows(guesses: readonly ScoredGuess[]): Map<string, Mark> {
  const marks = new Map<string, Mark>()
  for (const { word, marks: row } of guesses) {
    row.forEach((mark, i) => {
      const letter = word[i].toUpperCase()
      const known = marks.get(letter)
      if (!known || RANK[mark] > RANK[known]) marks.set(letter, mark)
    })
  }
  return marks
}

const CODE: Record<Mark, string> = { correct: 'C', present: 'P', absent: 'A' }
const FROM_CODE: Record<string, Mark> = { C: 'correct', P: 'present', A: 'absent' }

/** Compact summary of a finished board without its letters, e.g. "APAAC CCCCC", saved with a daily result. */
export function summarize(guesses: readonly string[], answer: string): string {
  return guesses
    .map((guess) =>
      scoreGuess(guess, answer)
        .map((mark) => CODE[mark])
        .join(''),
    )
    .join(' ')
}

/** Reads a summary back into rows of marks. Unknown characters are ignored. */
export function parseSummary(detail: string | undefined): Mark[][] {
  if (!detail) return []
  return detail
    .split(' ')
    .filter(Boolean)
    .map((row) => [...row].map((code) => FROM_CODE[code]).filter((mark): mark is Mark => !!mark))
}

const SPOKEN: Record<Mark, string> = {
  correct: 'correct position',
  present: 'in the word, wrong position',
  absent: 'not in the word',
}

/** Screen-reader text for one scored letter, e.g. "A, correct position". */
export function describeMark(letter: string, mark: Mark): string {
  return `${letter}, ${SPOKEN[mark]}`
}

/** Screen-reader text for a whole scored guess. */
export function describeGuess(guess: string, answer: string): string {
  return describeScoredGuess({ word: guess, marks: scoreGuess(guess, answer) })
}

export function describeScoredGuess({ word, marks }: ScoredGuess): string {
  return `${word}: ${[...word].map((letter, i) => describeMark(letter, marks[i])).join('; ')}`
}
