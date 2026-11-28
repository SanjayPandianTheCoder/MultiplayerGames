import lexicon from './fiveLetter.json'

const toWords = (lines: readonly string[]) =>
  lines.flatMap((line) => line.trim().split(/\s+/)).map((word) => word.toUpperCase())

/** Common five-letter answers and additional valid guesses, shared with multiplayer. */
export const FIVE_LETTER_ANSWERS: readonly string[] = toWords(lexicon.answers)
export const FIVE_LETTER_GUESSES: ReadonlySet<string> = new Set([
  ...FIVE_LETTER_ANSWERS,
  ...toWords(lexicon.extra),
])
