import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { WordScrambleGame } from '../../src/games/solo/word-scramble'
import {
  RUN_SECONDS,
  SCRAMBLE_WORDS,
  START_LIVES,
  answer,
  canScramble,
  cleanAnswer,
  isCorrect,
  letterKey,
  reshuffle,
  scramble,
  skip,
  startRun,
  tick,
  usedTiles,
  wordScore,
} from '../../src/games/solo/word-scramble/logic'
import { seededRandom } from '../../src/games/solo/random'
import { useSoloRecords } from '../../src/games/solo/records'
import { COMMON_WORDS } from '../../src/games/solo/words/common'

describe('scramble', () => {
  test('never returns the word itself and keeps the same letters', () => {
    const random = seededRandom(42)
    for (const word of SCRAMBLE_WORDS) {
      const mixed = scramble(word, random)
      expect(mixed).not.toBe(word)
      expect(letterKey(mixed)).toBe(letterKey(word))
    }
  })

  test('falls back to a rotation when every shuffle comes back unchanged', () => {
    // A random source of 0.999… makes Fisher–Yates swap each item with itself.
    expect(scramble('abcd', () => 0.9999)).toBe('BCDA')
    expect(scramble('AAB', () => 0.9999)).not.toBe('AAB')
  })

  test('refuses words whose letters are all the same', () => {
    expect(canScramble('AAAA')).toBe(false)
    expect(canScramble('ABC')).toBe(false)
    expect(canScramble('ABCDEFGHI')).toBe(false)
    expect(canScramble('ICE CREAM')).toBe(false)
    expect(canScramble('plant')).toBe(true)
    expect(() => scramble('ZZZZ', Math.random)).toThrow()
  })
})

describe('answers and scoring', () => {
  test('match the target ignoring case and spaces', () => {
    expect(isCorrect(' plant ', 'PLANT')).toBe(true)
    expect(isCorrect('p l a n t', 'PLANT')).toBe(true)
    expect(isCorrect('PLANS', 'PLANT')).toBe(false)
    expect(cleanAnswer('a-b c!')).toBe('ABC')
  })

  test('longer words and faster answers score more', () => {
    expect(wordScore('BAKE', 30)).toEqual({ base: 100, bonus: 0, total: 100 })
    expect(wordScore('PLANT', 0).total).toBe(250)
    expect(wordScore('PLANT', 4).bonus).toBe(60)
    expect(wordScore('PLANT', 3.2).bonus).toBe(70)
    expect(wordScore('AIRPLANE', 12).total).toBe(350)
    expect(wordScore('CARROT', 0).base).toBeGreaterThan(wordScore('PLANT', 0).base)
  })

  test('tiles are used by typed letters, first free tile first', () => {
    expect(usedTiles('PALPT', 'p')).toEqual([true, false, false, false, false])
    expect(usedTiles('PALPT', 'PP')).toEqual([true, false, false, true, false])
    expect(usedTiles('PALPT', 'PPPZ')).toEqual([true, false, false, true, false])
  })
})

describe('run', () => {
  const random = seededRandom(3)

  test('a correct answer scores, extends the streak and deals a new word', () => {
    const run = startRun(random, ['PLANT', 'CLOUD'])
    expect(run.lives).toBe(START_LIVES)
    const first = run.round.word
    expect(answer(run, 'nope', 2, random)).toEqual({ run, correct: false })
    const { run: next, correct } = answer(run, first.toLowerCase(), 2, random)
    expect(correct).toBe(true)
    expect(next.score).toBe(wordScore(first, 2).total)
    expect(next.streak).toBe(1)
    expect(next.solved).toBe(1)
    expect(next.round.word).not.toBe(first)
    expect(next.round.shownAt).toBe(2)
  })

  test('skips cost a life, reset the streak and end the run at zero lives', () => {
    let run = startRun(random, ['PLANT', 'CLOUD'])
    run = answer(run, run.round.word, 1, random).run
    run = skip(run, 3, random)
    expect(run.lives).toBe(START_LIVES - 1)
    expect(run.streak).toBe(0)
    expect(run.bestStreak).toBe(1)
    run = skip(skip(run, 4, random), 5, random)
    expect(run.lives).toBe(0)
    expect(run.ended).toBe('lives')
    expect(skip(run, 6, random)).toBe(run)
    expect(answer(run, run.round.word, 6, random).correct).toBe(false)
  })

  test('ends when the clock runs out', () => {
    const run = startRun(random, ['PLANT'])
    expect(tick(run, RUN_SECONDS - 1)).toBe(run)
    expect(tick(run, RUN_SECONDS).ended).toBe('time')
  })

  test('reshuffles the deck when it runs out and never deals unscramblable words', () => {
    let run = startRun(random, ['PLANT', 'AAAA'])
    for (let i = 0; i < 5; i++) {
      expect(run.round.word).toBe('PLANT')
      run = answer(run, 'PLANT', i, random).run
    }
    expect(() => startRun(random, ['AAAA'])).toThrow()
  })

  test('reshuffle keeps the word and changes the order when it can', () => {
    const run = startRun(random, ['PLANT'])
    const mixed = reshuffle(run, random)
    expect(mixed.round.word).toBe('PLANT')
    expect(mixed.round.letters).not.toBe('PLANT')
    expect(letterKey(mixed.round.letters)).toBe(letterKey('PLANT'))
  })
})

test('the word list is family-sized and 4–8 letters', () => {
  expect(SCRAMBLE_WORDS.length).toBeGreaterThanOrEqual(250)
  expect(new Set(COMMON_WORDS).size).toBe(COMMON_WORDS.length)
  for (const word of SCRAMBLE_WORDS) expect(word).toMatch(/^[A-Z]{4,8}$/)
})

describe('page', () => {
  beforeEach(() => useSoloRecords.setState({ bests: {}, daily: {} }))
  afterEach(() => vi.useRealTimers())

  const renderGame = () =>
    render(
      <MemoryRouter>
        <WordScrambleGame random={seededRandom(9)} words={['PLANT']} />
      </MemoryRouter>,
    )

  test('solves by typing and by tapping, then ends after three skips', () => {
    renderGame()
    fireEvent.click(screen.getByRole('button', { name: 'Start run' }))

    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'plant' } })
    expect(screen.getByText(/Correct! PLANT \+/)).toBeTruthy()

    for (const letter of 'PLANT') {
      fireEvent.click(screen.getAllByRole('button', { name: letter })[0])
    }
    expect(screen.getByText('Streak').nextSibling?.textContent).toBe('2')

    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'PLA' } })
    fireEvent.submit(screen.getByLabelText('Your answer'))
    expect(screen.getByText('Use all the letters.')).toBeTruthy()

    for (let i = 0; i < START_LIVES; i++) fireEvent.click(screen.getByRole('button', { name: /^Skip/ }))
    expect(screen.getByRole('heading', { name: 'Out of lives' })).toBeTruthy()
    expect(screen.getByText('New personal best!')).toBeTruthy()
    expect(useSoloRecords.getState().bests['word-scramble/run']).toBeGreaterThan(0)
  })

  test('the run ends when the clock reaches zero', () => {
    vi.useFakeTimers()
    renderGame()
    fireEvent.click(screen.getByRole('button', { name: 'Start run' }))
    act(() => {
      vi.advanceTimersByTime((RUN_SECONDS + 1) * 1000)
    })
    expect(screen.getByRole('heading', { name: 'Time’s up!' })).toBeTruthy()
    // No points, so no personal best is recorded.
    expect(useSoloRecords.getState().bests['word-scramble/run']).toBeUndefined()
  })
})
