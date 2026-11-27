import { shuffle, type Random } from '../random'
import { COMMON_WORDS, LONG_WORDS, PHRASES } from '../words/common'

export const MAX_LIVES = 6

/** Solo Hangman words: everyday words of five letters or more, longer words and short phrases. */
export const HANGMAN_WORDS: readonly string[] = [
  ...COMMON_WORDS.filter((word) => word.length >= 5),
  ...LONG_WORDS,
  ...PHRASES,
]

export type Phase = 'guess' | 'solved' | 'lost'

export interface HangmanRun {
  deck: string[]
  next: number
  word: string
  /** Letters guessed that are in the word. */
  guessed: string
  /** Letters guessed that aren't, plus nothing for wrong solves (those only cost a life). */
  wrong: string
  lives: number
  /** Words solved in a row this run. */
  streak: number
  phase: Phase
}

/** Normalises text for comparison: uppercase, letters and single spaces only. */
export function normalize(text: string): string {
  return text
    .toUpperCase()
    .replace(/[^A-Z ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The word with unguessed letters as "_"; spaces show from the start. */
export function pattern(word: string, guessed: string): string {
  return [...word].map((char) => (char === ' ' || guessed.includes(char) ? char : '_')).join('')
}

export function isComplete(word: string, guessed: string): boolean {
  return !pattern(word, guessed).includes('_')
}

function deal(run: Pick<HangmanRun, 'deck' | 'next'>, random: Random) {
  let { deck, next } = run
  if (next >= deck.length) {
    deck = shuffle(deck, random)
    next = 0
  }
  return { deck, next: next + 1, word: deck[next] }
}

export function startRun(random: Random, words: readonly string[] = HANGMAN_WORDS): HangmanRun {
  const playable = [...new Set(words.map(normalize).filter((word) => /[A-Z]/.test(word)))]
  if (playable.length === 0) throw new Error('No words to play')
  return {
    ...deal({ deck: shuffle(playable, random), next: 0 }, random),
    guessed: '',
    wrong: '',
    lives: MAX_LIVES,
    streak: 0,
    phase: 'guess',
  }
}

function solved(run: HangmanRun, guessed: string): HangmanRun {
  return { ...run, guessed, phase: 'solved', streak: run.streak + 1 }
}

/** Guesses one letter. Repeats and non-letters are ignored. */
export function guessLetter(run: HangmanRun, letter: string): HangmanRun {
  const upper = letter.toUpperCase()
  if (run.phase !== 'guess' || !/^[A-Z]$/.test(upper)) return run
  if (run.guessed.includes(upper) || run.wrong.includes(upper)) return run
  if (run.word.includes(upper)) {
    const guessed = run.guessed + upper
    return isComplete(run.word, guessed) ? solved(run, guessed) : { ...run, guessed }
  }
  const lives = run.lives - 1
  return { ...run, wrong: run.wrong + upper, lives, phase: lives <= 0 ? 'lost' : 'guess' }
}

/** Tries the whole word. Right fills it in; wrong costs a life. Empty attempts are ignored. */
export function solveAttempt(run: HangmanRun, text: string): { run: HangmanRun; correct: boolean } {
  const attempt = normalize(text)
  if (run.phase !== 'guess' || !attempt) return { run, correct: false }
  if (attempt === run.word || attempt.replace(/ /g, '') === run.word.replace(/ /g, '')) {
    const guessed = [...new Set(run.word.replace(/ /g, ''))].join('')
    return { run: solved(run, guessed), correct: true }
  }
  const lives = run.lives - 1
  return { run: { ...run, lives, phase: lives <= 0 ? 'lost' : 'guess' }, correct: false }
}

/** After a solved word: the next word with full lives, keeping the streak. */
export function nextWord(run: HangmanRun, random: Random): HangmanRun {
  if (run.phase !== 'solved') return run
  return { ...run, ...deal(run, random), guessed: '', wrong: '', lives: MAX_LIVES, phase: 'guess' }
}
