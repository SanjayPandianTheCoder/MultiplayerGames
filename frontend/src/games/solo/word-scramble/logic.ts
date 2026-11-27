import { shuffle, type Random } from '../random'
import { COMMON_WORDS } from '../words/common'

export const RUN_SECONDS = 90
export const START_LIVES = 3
/** Answers faster than this earn a bonus, shrinking each second. */
export const BONUS_WINDOW = 10
export const BONUS_PER_SECOND = 10

const BASE_BY_LENGTH: Record<number, number> = { 4: 100, 5: 150, 6: 200, 7: 275, 8: 350 }

/** Words that can be scrambled: 4–8 letters, A–Z only, and not made of one repeated letter. */
export function canScramble(word: string): boolean {
  return /^[A-Z]{4,8}$/i.test(word) && new Set(word.toUpperCase()).size > 1
}

export const SCRAMBLE_WORDS: readonly string[] = COMMON_WORDS.filter(canScramble)

/** Letter count signature, so anagrams compare equal. */
export function letterKey(word: string): string {
  return [...word.toUpperCase()].sort().join('')
}

/**
 * Shuffles the letters of a word into an order that is never the word itself. Throws for words whose letters
 * can't be rearranged (all the same letter), which `canScramble` keeps out of play.
 */
export function scramble(word: string, random: Random): string {
  const upper = word.toUpperCase()
  if (new Set(upper).size < 2) throw new Error(`"${word}" can't be scrambled`)
  for (let attempt = 0; attempt < 20; attempt++) {
    const mixed = shuffle([...upper], random).join('')
    if (mixed !== upper) return mixed
  }
  // Unlucky shuffles: rotating by one always differs, since the word has two different letters.
  return upper.slice(1) + upper[0]
}

/** Normalises typed text: trims, uppercases and drops spaces. */
export function cleanAnswer(text: string): string {
  return text.toUpperCase().replace(/[^A-Z]/g, '')
}

/** True when the answer is the target word, ignoring case and spacing. */
export function isCorrect(answer: string, target: string): boolean {
  return cleanAnswer(answer) === target.toUpperCase()
}

/** Points for a solved word: a base by length plus a bonus for answering within the bonus window. */
export function wordScore(
  word: string,
  secondsTaken: number,
): { base: number; bonus: number; total: number } {
  const base = BASE_BY_LENGTH[word.length] ?? Math.max(50, word.length * 45)
  const bonus = Math.max(0, Math.ceil(BONUS_WINDOW - Math.max(0, secondsTaken))) * BONUS_PER_SECOND
  return { base, bonus, total: base + bonus }
}

export interface Round {
  word: string
  letters: string
  /** Seconds into the run when this word appeared. */
  shownAt: number
}

export type EndReason = 'time' | 'lives'

export interface Run {
  deck: string[]
  next: number
  round: Round
  score: number
  streak: number
  bestStreak: number
  solved: number
  lives: number
  ended: EndReason | null
  /** Last scoring result, for the "+150" flash. */
  lastPoints: number | null
}

function deal(run: Pick<Run, 'deck' | 'next'>, random: Random, at: number) {
  let { deck, next } = run
  if (next >= deck.length) {
    deck = shuffle(deck, random)
    next = 0
  }
  const word = deck[next]
  return { deck, next: next + 1, round: { word, letters: scramble(word, random), shownAt: at } }
}

export function startRun(random: Random, words: readonly string[] = SCRAMBLE_WORDS): Run {
  const playable = words.map((w) => w.toUpperCase()).filter(canScramble)
  if (playable.length === 0) throw new Error('No words to scramble')
  const dealt = deal({ deck: shuffle(playable, random), next: 0 }, random, 0)
  return {
    ...dealt,
    score: 0,
    streak: 0,
    bestStreak: 0,
    solved: 0,
    lives: START_LIVES,
    ended: null,
    lastPoints: null,
  }
}

/** Checks an answer at `now` seconds into the run. A wrong answer changes nothing. */
export function answer(run: Run, text: string, now: number, random: Random): { run: Run; correct: boolean } {
  if (run.ended || !isCorrect(text, run.round.word)) return { run, correct: false }
  const points = wordScore(run.round.word, now - run.round.shownAt).total
  const streak = run.streak + 1
  return {
    correct: true,
    run: {
      ...run,
      ...deal(run, random, now),
      score: run.score + points,
      streak,
      bestStreak: Math.max(run.bestStreak, streak),
      solved: run.solved + 1,
      lastPoints: points,
    },
  }
}

/** Gives up on the word: costs a life, resets the streak and deals the next word unless the run is over. */
export function skip(run: Run, now: number, random: Random): Run {
  if (run.ended) return run
  const lives = run.lives - 1
  if (lives <= 0) return { ...run, lives: 0, streak: 0, ended: 'lives', lastPoints: null }
  return { ...run, ...deal(run, random, now), lives, streak: 0, lastPoints: null }
}

/** Ends the run when the clock runs out. */
export function tick(run: Run, now: number): Run {
  if (run.ended || now < RUN_SECONDS) return run
  return { ...run, ended: 'time' }
}

/** New letter order for the current word, still never the word itself. */
export function reshuffle(run: Run, random: Random): Run {
  if (run.ended) return run
  let letters = run.round.letters
  for (let attempt = 0; attempt < 10 && letters === run.round.letters; attempt++) {
    letters = scramble(run.round.word, random)
  }
  return { ...run, round: { ...run.round, letters } }
}

/**
 * Which scrambled tiles the typed text has used, matching each typed letter to the first free tile with that
 * letter. Letters that don't fit any free tile are ignored.
 */
export function usedTiles(letters: string, typed: string): boolean[] {
  const used = Array.from({ length: letters.length }, () => false)
  for (const char of cleanAnswer(typed)) {
    const index = [...letters].findIndex((letter, i) => letter === char && !used[i])
    if (index >= 0) used[index] = true
  }
  return used
}
