/** Projection from the word-ladder engine: the shared chain, the goal and the puzzle dictionary. */
export interface LadderBoard {
  chain: string[]
  target: string
  words: string[]
}

export const LADDER_MOVES = {
  word: 'word',
  undo: 'undo',
} as const

export const WORD_LENGTH = 4

/** Indices where two equal-length words differ. */
export function changedLetters(from: string, to: string): number[] {
  const indices: number[] = []
  for (let index = 0; index < Math.max(from.length, to.length); index++) {
    if (from[index] !== to[index]) indices.push(index)
  }
  return indices
}

/** Mirrors the server rule: same length and exactly one letter changed. */
export function isOneStep(from: string, to: string): boolean {
  return from.length === to.length && changedLetters(from, to).length === 1
}

/** Dictionary words one letter away from `from`. */
export function nextSteps(words: string[], from: string): string[] {
  return words.filter((word) => isOneStep(from, word))
}

/** Letters already matching the target in the same position. */
export function lettersInPlace(word: string, target: string): number {
  let count = 0
  for (let index = 0; index < target.length; index++) if (word[index] === target[index]) count++
  return count
}

export interface WordCheck {
  ok: boolean
  /** Why the word cannot be played yet; empty when there is nothing to say. */
  message: string
}

/** Live client-side check so players see problems before the server rejects the move. */
export function checkWord(word: string, from: string, words: string[]): WordCheck {
  if (word === '') return { ok: false, message: '' }
  if (word.length < WORD_LENGTH) return { ok: false, message: `${WORD_LENGTH - word.length} more letters` }
  if (word === from) return { ok: false, message: 'Change one letter of the current word.' }
  if (!isOneStep(from, word)) return { ok: false, message: 'Change exactly one letter.' }
  if (!words.includes(word)) return { ok: false, message: 'Not in the puzzle dictionary.' }
  return { ok: true, message: 'Valid step' }
}

/** Letters only, lower case, four at most. */
export function cleanWord(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .slice(0, WORD_LENGTH)
}
