import { randomInt, type Random } from '../random'

export const PAD_COUNT = 4

/**
 * idle: before the first run. watching: the sequence plays back and input is off. input: the player repeats it.
 * correct: the round was repeated in full and the next one is about to start. over: a wrong pad ended the run.
 */
export type Phase = 'idle' | 'watching' | 'input' | 'correct' | 'over'

export interface RecallState {
  phase: Phase
  /** Pad indexes 0–3, in the order they light up. */
  sequence: number[]
  /** How many steps of the current sequence the player has repeated this round. */
  progress: number
  /** Longest sequence repeated in full this run: the score. */
  score: number
  /** On game over: the pad that should have been pressed. */
  expected: number | null
}

export const initialState: RecallState = {
  phase: 'idle',
  sequence: [],
  progress: 0,
  score: 0,
  expected: null,
}

/** Appends one random pad to a sequence. */
export function extend(sequence: readonly number[], random: Random): number[] {
  return [...sequence, randomInt(PAD_COUNT, random)]
}

/** Starts a fresh run with a one-step sequence. */
export function startRun(random: Random): RecallState {
  return { phase: 'watching', sequence: extend([], random), progress: 0, score: 0, expected: null }
}

/** Playback has finished; the player's turn begins. */
export function beginInput(state: RecallState): RecallState {
  return state.phase === 'watching' ? { ...state, phase: 'input', progress: 0 } : state
}

/** The player presses a pad. Ignored outside the player's turn. */
export function press(state: RecallState, pad: number): RecallState {
  if (state.phase !== 'input') return state
  const expected = state.sequence[state.progress]
  if (pad !== expected) return { ...state, phase: 'over', expected }
  const progress = state.progress + 1
  if (progress < state.sequence.length) return { ...state, progress }
  return { ...state, progress, phase: 'correct', score: state.sequence.length }
}

/** After a completed round: add a step and play the longer sequence. */
export function nextRound(state: RecallState, random: Random): RecallState {
  if (state.phase !== 'correct') return state
  return { ...state, phase: 'watching', sequence: extend(state.sequence, random), progress: 0 }
}

export interface Timing {
  /** Pause before playback starts. */
  leadIn: number
  /** How long each pad stays lit during playback. */
  on: number
  /** Dark gap between pads, so repeats of the same pad are visible. */
  gap: number
}

/** Base timings; playback speeds up as the sequence grows. */
export const BASE_TIMING = { leadIn: 700, on: 560, gap: 220, minOn: 260, minGap: 90, speedUp: 0.07 }

/** Pause after a completed round before the next playback. */
export const ROUND_PAUSE_MS = 800

/** How long a pad flashes when the player presses it. */
export const PRESS_FLASH_MS = 200

/**
 * Playback timing for a sequence of `length` steps. Each step past the first trims the lit time and gap by
 * `speedUp` (7%), down to a floor so long sequences stay readable.
 */
export function playbackTiming(length: number, scale = 1): Timing {
  const factor = Math.pow(1 - BASE_TIMING.speedUp, Math.max(0, length - 1))
  return {
    leadIn: Math.round(BASE_TIMING.leadIn * scale),
    on: Math.round(Math.max(BASE_TIMING.minOn, BASE_TIMING.on * factor) * scale),
    gap: Math.round(Math.max(BASE_TIMING.minGap, BASE_TIMING.gap * factor) * scale),
  }
}

export interface PlaybackEvent {
  /** Milliseconds from the start of playback. */
  at: number
  /** Pad to light, or null to turn all pads off. */
  pad: number | null
}

/**
 * The full playback schedule for a sequence: a light and a dark event per step, then a final event that hands
 * over to the player (`done`).
 */
export function playbackSchedule(
  sequence: readonly number[],
  timing: Timing,
): { events: PlaybackEvent[]; done: number } {
  const events: PlaybackEvent[] = []
  let at = timing.leadIn
  for (const pad of sequence) {
    events.push({ at, pad })
    events.push({ at: at + timing.on, pad: null })
    at += timing.on + timing.gap
  }
  return { events, done: sequence.length === 0 ? at : at - timing.gap }
}

/** Live-region text for the current phase. */
export function phaseMessage(state: RecallState): string {
  const length = state.sequence.length
  switch (state.phase) {
    case 'idle':
      return 'Press Start to begin.'
    case 'watching':
      return `Watch… ${length} ${length === 1 ? 'step' : 'steps'}.`
    case 'input':
      return `Your turn, step ${state.progress + 1} of ${length}.`
    case 'correct':
      return `Correct! Next round has ${length + 1} steps.`
    case 'over':
      return `Game over. Longest sequence: ${state.score}.`
  }
}

/** Maps the keys 1–4 to pad indexes. */
export function padForKey(key: string): number | null {
  const n = Number(key)
  return Number.isInteger(n) && n >= 1 && n <= PAD_COUNT && key.length === 1 ? n - 1 : null
}
