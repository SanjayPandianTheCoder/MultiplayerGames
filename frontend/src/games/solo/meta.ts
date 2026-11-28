/** Whether a bigger or a smaller score is the better one. */
export type Better = 'higher' | 'lower'

/** `time` values are whole seconds; `number` values are shown as they are. */
export type ScoreFormat = 'number' | 'time'

/** One personal best a solo game keeps, e.g. the fastest Hard solve. */
export interface BestSpec {
  /** Key the game submits scores under (`submitScore(game, mode, value)`). */
  mode: string
  label: string
  better: Better
  format: ScoreFormat
}

const fewest = (mode: string, label: string, format: ScoreFormat = 'number'): BestSpec => ({
  mode,
  label,
  better: 'lower',
  format,
})
const most = (mode: string, label: string): BestSpec => ({ mode, label, better: 'higher', format: 'number' })

/**
 * Personal bests per solo game slug. This is the contract between a game and the records store: a game
 * submits scores under these modes, and the game page lists them.
 */
export const SOLO_BESTS: Record<string, BestSpec[]> = {
  'border-hunt': [fewest('daily', 'Fewest guesses (daily)'), fewest('practice', 'Fewest guesses (practice)')],
  'rare-orbit': [most('daily', 'Highest climb (daily)'), most('practice', 'Highest climb (practice)')],
  'word-bridge': [fewest('daily', 'Fewest words (daily)'), fewest('practice', 'Fewest words (practice)')],
  'daily-five': [fewest('daily', 'Fewest guesses (daily)'), fewest('practice', 'Fewest guesses (practice)')],
  'word-scramble': [most('run', 'Best run')],
  'number-merge': [most('score', 'Best score'), most('tile', 'Biggest tile')],
  'grid-logic': [
    fewest('daily', 'Fastest daily', 'time'),
    fewest('easy', 'Fastest easy', 'time'),
    fewest('medium', 'Fastest medium', 'time'),
    fewest('hard', 'Fastest hard', 'time'),
  ],
  'mine-field': [
    fewest('easy', 'Fastest easy', 'time'),
    fewest('medium', 'Fastest medium', 'time'),
    fewest('hard', 'Fastest hard', 'time'),
  ],
  'memory-match': [
    fewest('small', 'Fewest moves (6 pairs)'),
    fewest('medium', 'Fewest moves (8 pairs)'),
    fewest('large', 'Fewest moves (12 pairs)'),
  ],
  'sequence-recall': [most('run', 'Longest sequence')],
  'toggle-grid': [
    fewest('daily', 'Fewest taps (daily)'),
    fewest('size-3', 'Fewest taps (3×3)'),
    fewest('size-4', 'Fewest taps (4×4)'),
    fewest('size-5', 'Fewest taps (5×5)'),
  ],
  hangman: [most('streak', 'Longest streak')],
}

export function bestSpec(game: string, mode: string): BestSpec | undefined {
  return SOLO_BESTS[game]?.find((spec) => spec.mode === mode)
}

export function formatScore(format: ScoreFormat, value: number): string {
  if (format === 'number') return value.toLocaleString()
  const minutes = Math.floor(value / 60)
  const seconds = String(Math.floor(value % 60)).padStart(2, '0')
  return `${minutes}:${seconds}`
}
