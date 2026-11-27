import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { SOLO_BESTS } from '../../src/games/solo/meta'
import type { Random } from '../../src/games/solo/random'
import { useSoloRecords } from '../../src/games/solo/records'
import { PADS, SequenceRecall } from '../../src/games/solo/sequence-recall'
import {
  BASE_TIMING,
  beginInput,
  extend,
  initialState,
  nextRound,
  PAD_COUNT,
  padForKey,
  phaseMessage,
  playbackSchedule,
  playbackTiming,
  press,
  ROUND_PAUSE_MS,
  startRun,
  type RecallState,
} from '../../src/games/solo/sequence-recall/logic'
import { PAD_FREQUENCIES, playErrorTone, playPadTone } from '../../src/games/solo/sequence-recall/tones'
import { usePreferences } from '../../src/stores/preferences'

/** A random source that returns the given pads in order, then repeats them. */
function padsRandom(pads: number[]): Random {
  let i = 0
  return () => (pads[i++ % pads.length] + 0.5) / PAD_COUNT
}

function inputState(sequence: number[], progress = 0, score = 0): RecallState {
  return { phase: 'input', sequence, progress, score, expected: null }
}

describe('sequence recall logic', () => {
  test('the score is submitted under the personal-best mode', () => {
    expect(SOLO_BESTS['sequence-recall'].map((spec) => spec.mode)).toEqual(['run'])
    expect(PADS).toHaveLength(PAD_COUNT)
    expect(PAD_FREQUENCIES).toHaveLength(PAD_COUNT)
  })

  test('extend appends one pad in range without changing the original', () => {
    const base = [0, 1]
    const longer = extend(base, padsRandom([3]))
    expect(longer).toEqual([0, 1, 3])
    expect(base).toEqual([0, 1])
    for (const value of [0, 0.249, 0.25, 0.999]) {
      const [pad] = extend([], () => value)
      expect(pad).toBeGreaterThanOrEqual(0)
      expect(pad).toBeLessThan(PAD_COUNT)
    }
  })

  test('a run starts by watching a one-step sequence', () => {
    const state = startRun(padsRandom([2]))
    expect(state).toEqual({ phase: 'watching', sequence: [2], progress: 0, score: 0, expected: null })
    expect(beginInput(state).phase).toBe('input')
    expect(beginInput(initialState)).toBe(initialState)
  })

  test('presses are ignored outside the player turn', () => {
    const watching = startRun(padsRandom([1]))
    expect(press(watching, 1)).toBe(watching)
    expect(press(initialState, 0)).toBe(initialState)
  })

  test('correct presses advance, and the last one completes the round', () => {
    const one = press(inputState([0, 2, 1]), 0)
    expect(one.phase).toBe('input')
    expect(one.progress).toBe(1)
    const two = press(one, 2)
    expect(two.progress).toBe(2)
    const done = press(two, 1)
    expect(done.phase).toBe('correct')
    expect(done.score).toBe(3)
    expect(press(done, 0)).toBe(done)
  })

  test('a wrong press ends the run and keeps the last completed length', () => {
    const over = press(inputState([0, 2, 1], 1, 2), 3)
    expect(over.phase).toBe('over')
    expect(over.score).toBe(2)
    expect(over.expected).toBe(2)
  })

  test('nextRound adds exactly one step after a completed round', () => {
    const done: RecallState = { phase: 'correct', sequence: [0, 1], progress: 2, score: 2, expected: null }
    const next = nextRound(done, padsRandom([3]))
    expect(next).toEqual({ phase: 'watching', sequence: [0, 1, 3], progress: 0, score: 2, expected: null })
    expect(nextRound(inputState([0]), padsRandom([1]))).toEqual(inputState([0]))
  })

  test('playback speeds up as the sequence grows, down to a floor', () => {
    const first = playbackTiming(1)
    expect(first).toEqual({ leadIn: BASE_TIMING.leadIn, on: BASE_TIMING.on, gap: BASE_TIMING.gap })
    const fifth = playbackTiming(5)
    expect(fifth.on).toBeLessThan(first.on)
    expect(fifth.gap).toBeLessThan(first.gap)
    for (let length = 2; length < 40; length++) {
      expect(playbackTiming(length).on).toBeLessThanOrEqual(playbackTiming(length - 1).on)
    }
    const long = playbackTiming(100)
    expect(long.on).toBe(BASE_TIMING.minOn)
    expect(long.gap).toBe(BASE_TIMING.minGap)
    expect(playbackTiming(1, 0.5).on).toBe(BASE_TIMING.on / 2)
  })

  test('the playback schedule lights each step then turns it off', () => {
    const timing = { leadIn: 100, on: 50, gap: 10 }
    const { events, done } = playbackSchedule([2, 2, 0], timing)
    expect(events).toEqual([
      { at: 100, pad: 2 },
      { at: 150, pad: null },
      { at: 160, pad: 2 },
      { at: 210, pad: null },
      { at: 220, pad: 0 },
      { at: 270, pad: null },
    ])
    expect(done).toBe(270)
    expect(playbackSchedule([], timing)).toEqual({ events: [], done: 100 })
  })

  test('phase messages', () => {
    expect(phaseMessage(initialState)).toBe('Press Start to begin.')
    expect(phaseMessage(startRun(padsRandom([0])))).toBe('Watch… 1 step.')
    expect(phaseMessage({ ...inputState([0, 1, 2, 3, 0]), phase: 'watching' })).toBe('Watch… 5 steps.')
    expect(phaseMessage(inputState([0, 1, 2, 3, 0], 2))).toBe('Your turn, step 3 of 5.')
    expect(phaseMessage({ ...inputState([0, 1]), phase: 'correct', score: 2 })).toBe(
      'Correct! Next round has 3 steps.',
    )
    expect(phaseMessage({ ...inputState([0, 1]), phase: 'over', score: 1 })).toBe(
      'Game over. Longest sequence: 1.',
    )
  })

  test('keys 1–4 map to pads', () => {
    expect(['1', '2', '3', '4'].map(padForKey)).toEqual([0, 1, 2, 3])
    for (const key of ['0', '5', '12', 'a', ' ', 'Enter', '1.5']) expect(padForKey(key)).toBeNull()
  })
})

describe('sequence recall tones', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    usePreferences.setState({ sound: false })
  })

  test('stay silent without sound, or without Web Audio', () => {
    const ctor = vi.fn()
    vi.stubGlobal('AudioContext', ctor)
    usePreferences.setState({ sound: false })
    playPadTone(0, 300)
    expect(ctor).not.toHaveBeenCalled()
    vi.stubGlobal('AudioContext', undefined)
    usePreferences.setState({ sound: true })
    expect(() => {
      playPadTone(1, 300)
      playErrorTone()
    }).not.toThrow()
  })

  test("play each pad's own note when sound is on", () => {
    const frequencies: number[] = []
    const param = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
    class FakeContext {
      currentTime = 0
      state = 'running'
      destination = {}
      createOscillator() {
        const node = {
          type: 'sine',
          frequency: {
            set value(v: number) {
              frequencies.push(v)
            },
          },
          connect: (next: unknown) => next,
          start: vi.fn(),
          stop: vi.fn(),
        }
        return node
      }
      createGain() {
        return { gain: param, connect: (next: unknown) => next }
      }
      resume() {
        return Promise.resolve()
      }
    }
    vi.stubGlobal('AudioContext', FakeContext)
    usePreferences.setState({ sound: true })
    playPadTone(2, 300)
    playPadTone(9, 300)
    expect(frequencies).toEqual([PAD_FREQUENCIES[2]])
  })
})

describe('Sequence Recall page', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useSoloRecords.setState({ bests: {}, daily: {} })
    usePreferences.setState({ reducedMotion: false, sound: false })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const pad = (n: number) => screen.getByRole('button', { name: new RegExp(`^Pad ${n},`) })
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

  /** Lets the playback of a sequence of `length` steps run to the player's turn. */
  function watch(length: number) {
    advance(playbackSchedule(Array(length).fill(0), playbackTiming(length)).done)
  }

  function renderGame(pads: number[]) {
    return render(
      <MemoryRouter>
        <SequenceRecall random={padsRandom(pads)} />
      </MemoryRouter>,
    )
  }

  test('plays back, takes input by click and key, grows and ends on a mistake', () => {
    renderGame([1, 3, 0])
    expect(screen.getByText('Press Start to begin.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.getByText('Watch… 1 step.')).toBeTruthy()
    expect(pad(2).getAttribute('aria-disabled')).toBe('true')
    // Input is ignored while watching.
    fireEvent.click(pad(2))
    expect(screen.getByText('Watch… 1 step.')).toBeTruthy()
    advance(playbackTiming(1).leadIn)
    expect(pad(2).classList.contains('srLit')).toBe(true)
    watch(1)
    expect(pad(2).classList.contains('srLit')).toBe(false)
    expect(screen.getByText('Your turn, step 1 of 1.')).toBeTruthy()
    expect(pad(2).getAttribute('aria-disabled')).toBe('false')

    fireEvent.click(pad(2))
    expect(screen.getByText('Correct! Next round has 2 steps.')).toBeTruthy()
    advance(ROUND_PAUSE_MS)
    expect(screen.getByText('Watch… 2 steps.')).toBeTruthy()
    watch(2)
    expect(screen.getByText('Your turn, step 1 of 2.')).toBeTruthy()
    fireEvent.keyDown(window, { key: '2' })
    expect(screen.getByText('Your turn, step 2 of 2.')).toBeTruthy()
    fireEvent.keyDown(window, { key: '4' })
    expect(screen.getByText('Correct! Next round has 3 steps.')).toBeTruthy()
    expect(screen.getByText('Score').nextElementSibling?.textContent).toBe('2')

    advance(ROUND_PAUSE_MS)
    watch(3)
    fireEvent.click(pad(2))
    fireEvent.click(pad(4))
    fireEvent.click(pad(2)) // expected pad 1
    expect(screen.getByRole('heading', { name: 'Sequence broken' })).toBeTruthy()
    expect(screen.getByText('Longest sequence: 2 steps.')).toBeTruthy()
    expect(screen.getByText('The next pad was 1, the teal circle.')).toBeTruthy()
    expect(screen.getByText('New personal best!')).toBeTruthy()
    expect(useSoloRecords.getState().bests['sequence-recall/run']).toBe(2)
    expect(screen.getByText('Best').nextElementSibling?.textContent).toBe('2')

    // Play again starts a fresh one-step run.
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.getByText('Watch… 1 step.')).toBeTruthy()
    expect(screen.getByText('Score').nextElementSibling?.textContent).toBe('0')
  })

  test('a mistake on the first round records no score', () => {
    renderGame([0])
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    watch(1)
    fireEvent.keyDown(window, { key: '3' })
    expect(screen.getByText('No full sequence this time.')).toBeTruthy()
    expect(screen.queryByText('New personal best!')).toBeNull()
    expect(useSoloRecords.getState().bests['sequence-recall/run']).toBeUndefined()
  })

  test('keys do nothing before the player turn', () => {
    renderGame([0])
    fireEvent.keyDown(window, { key: '1' })
    expect(screen.getByText('Press Start to begin.')).toBeTruthy()
  })

  test('clears its timers when unmounted mid-playback', () => {
    const { unmount } = renderGame([0])
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  test('marks the pad board for reduced motion', () => {
    usePreferences.setState({ reducedMotion: true })
    renderGame([0])
    expect(screen.getByRole('group', { name: 'Pads' }).classList.contains('srReduced')).toBe(true)
  })
})
