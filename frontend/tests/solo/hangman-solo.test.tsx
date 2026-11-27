import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, test } from 'vitest'
import { HangmanSoloGame } from '../../src/games/solo/hangman'
import {
  HANGMAN_WORDS,
  MAX_LIVES,
  guessLetter,
  isComplete,
  nextWord,
  normalize,
  pattern,
  solveAttempt,
  startRun,
  type HangmanRun,
} from '../../src/games/solo/hangman/logic'
import { seededRandom } from '../../src/games/solo/random'
import { useSoloRecords } from '../../src/games/solo/records'

const random = seededRandom(5)
const guessAll = (run: HangmanRun, letters: string) => [...letters].reduce(guessLetter, run)

describe('pattern', () => {
  test('hides unguessed letters and always shows spaces', () => {
    expect(pattern('ICE CREAM', '')).toBe('___ _____')
    expect(pattern('ICE CREAM', 'EC')).toBe('_CE C_E__')
    expect(isComplete('ICE CREAM', 'ICERAM')).toBe(true)
    expect(isComplete('ICE CREAM', 'ICERA')).toBe(false)
  })

  test('normalize keeps letters and single spaces', () => {
    expect(normalize('  ice   cream! ')).toBe('ICE CREAM')
  })
})

describe('letters', () => {
  test('hits fill the word, misses pop a balloon, repeats are free', () => {
    let run = startRun(random, ['PUZZLE'])
    expect(run.lives).toBe(MAX_LIVES)
    run = guessLetter(run, 'z')
    expect(run.guessed).toBe('Z')
    expect(pattern(run.word, run.guessed)).toBe('__ZZ__')
    run = guessLetter(run, 'Q')
    expect(run.wrong).toBe('Q')
    expect(run.lives).toBe(MAX_LIVES - 1)
    expect(guessLetter(run, 'Q')).toBe(run)
    expect(guessLetter(run, 'Z')).toBe(run)
    expect(guessLetter(run, '1')).toBe(run)
  })

  test('the last letter solves the word and extends the streak', () => {
    const run = guessAll(startRun(random, ['PUZZLE']), 'PUZLE')
    expect(run.phase).toBe('solved')
    expect(run.streak).toBe(1)
    expect(guessLetter(run, 'A')).toBe(run)
  })

  test('six misses lose the run', () => {
    const run = guessAll(startRun(random, ['PUZZLE']), 'ABCDFG')
    expect(run.lives).toBe(0)
    expect(run.phase).toBe('lost')
  })
})

describe('solving', () => {
  test('a right solve ignores case and spacing', () => {
    const { run, correct } = solveAttempt(startRun(random, ['ICE CREAM']), ' ice  cream ')
    expect(correct).toBe(true)
    expect(run.phase).toBe('solved')
    expect(isComplete(run.word, run.guessed)).toBe(true)
    expect(solveAttempt(startRun(random, ['ICE CREAM']), 'icecream').correct).toBe(true)
  })

  test('a wrong solve costs a life and can end the run', () => {
    let run = startRun(random, ['PUZZLE'])
    const wrong = solveAttempt(run, 'PICKLE')
    expect(wrong.correct).toBe(false)
    expect(wrong.run.lives).toBe(MAX_LIVES - 1)
    expect(wrong.run.wrong).toBe('')
    expect(solveAttempt(run, '   ').run).toBe(run)
    for (let i = 0; i < MAX_LIVES; i++) run = solveAttempt(run, 'PICKLE').run
    expect(run.phase).toBe('lost')
  })
})

describe('run', () => {
  test('next word refills lives, keeps the streak and cycles the deck', () => {
    let run = startRun(random, ['APPLE', 'GRAPE'])
    const seen = new Set<string>()
    for (let i = 0; i < 4; i++) {
      seen.add(run.word)
      run = solveAttempt(guessLetter(run, 'Z'), run.word).run
      expect(run.streak).toBe(i + 1)
      run = nextWord(run, random)
      expect(run.lives).toBe(MAX_LIVES)
      expect(run.guessed + run.wrong).toBe('')
      expect(run.phase).toBe('guess')
    }
    expect(seen).toEqual(new Set(['APPLE', 'GRAPE']))
    expect(nextWord(run, random)).toBe(run)
  })

  test('the word list mixes words and phrases', () => {
    expect(HANGMAN_WORDS.length).toBeGreaterThan(200)
    expect(HANGMAN_WORDS).toContain('ICE CREAM')
    for (const word of HANGMAN_WORDS) expect(word).toMatch(/^[A-Z]+( [A-Z]+)*$/)
    expect(() => startRun(random, ['123'])).toThrow()
  })
})

describe('page', () => {
  beforeEach(() => useSoloRecords.setState({ bests: {}, daily: {} }))

  test('solves a phrase by keyboard, then loses the next word and records the streak', () => {
    render(
      <MemoryRouter>
        <HangmanSoloGame random={seededRandom(1)} words={['ICE CREAM']} />
      </MemoryRouter>,
    )
    expect(
      screen.getByLabelText('Word: blank, blank, blank, space, blank, blank, blank, blank, blank'),
    ).toBeTruthy()

    for (const key of 'icream') fireEvent.keyDown(window, { key })
    expect(screen.getByRole('heading', { name: /Solved!/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Next word/ }))

    fireEvent.click(screen.getByRole('button', { name: 'Letter Q' }))
    expect(screen.getByText('No Q. Pop!')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Letter Q, not in the word' })).toBeTruthy()
    expect(screen.getByRole('img', { name: '5 of 6 balloons left' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Solve the word/ }))
    fireEvent.change(screen.getByLabelText('Solve the word'), { target: { value: 'hot dog' } })
    fireEvent.click(screen.getByRole('button', { name: 'Solve' }))
    expect(screen.getByRole('img', { name: '4 of 6 balloons left' })).toBeTruthy()

    for (const key of 'zxwvu') fireEvent.keyDown(window, { key })
    expect(screen.getByRole('heading', { name: 'Out of balloons' })).toBeTruthy()
    expect(screen.getByText('New personal best!')).toBeTruthy()
    expect(useSoloRecords.getState().bests['hangman/streak']).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: 'New run' }))
    expect(screen.getByText('Streak').nextSibling?.textContent).toBe('0')
  })
})
