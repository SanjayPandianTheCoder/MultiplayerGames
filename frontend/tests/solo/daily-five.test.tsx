import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, test } from 'vitest'
import { DailyFiveGame } from '../../src/games/solo/daily-five'
import {
  MAX_GUESSES,
  backspace,
  dailyAnswer,
  dayNumber,
  describeGuess,
  guessProblem,
  letterMarks,
  newBoard,
  parseSummary,
  practiceAnswer,
  scoreGuess,
  status,
  submitGuess,
  summarize,
  typeLetter,
  type Board,
} from '../../src/games/solo/daily-five/logic'
import { seededRandom } from '../../src/games/solo/random'
import { useSoloRecords } from '../../src/games/solo/records'
import { FIVE_LETTER_ANSWERS, FIVE_LETTER_GUESSES } from '../../src/games/solo/words/fiveLetter'

const marks = (guess: string, answer: string) =>
  scoreGuess(guess, answer)
    .map((m) => ({ correct: 'C', present: 'P', absent: '.' })[m])
    .join('')

describe('scoreGuess', () => {
  test('marks exact, present and absent letters', () => {
    expect(marks('CRANE', 'CRANE')).toBe('CCCCC')
    expect(marks('NACRE', 'CRANE')).toBe('PPPPC')
    expect(marks('MOIST', 'CRANE')).toBe('.....')
    expect(marks('crane', 'CRANE')).toBe('CCCCC')
  })

  test('a repeated guess letter is only present as often as the answer has it', () => {
    // One E in the answer, matched exactly at the end: the other Es are absent.
    expect(marks('EERIE', 'CRANE')).toBe('..P.C')
    expect(marks('GEESE', 'THOSE')).toBe('...CC')
    // One E in the answer, not in place: only the first E is present.
    expect(marks('EERIE', 'TREND')).toBe('P.P..')
  })

  test('exact matches take priority over earlier present letters', () => {
    // SPEED vs ABIDE: the E at index 2 is not in place; only one E in the answer and it's at index 4.
    expect(marks('SPEED', 'ABIDE')).toBe('..P.P')
    // LLAMA vs HELLO: answer has two Ls, neither in places 0 or 1 → both present.
    expect(marks('LLAMA', 'HELLO')).toBe('PP...')
    // ALLOW vs LOYAL: answer has one A and two Ls.
    expect(marks('ALLOW', 'LOYAL')).toBe('PPPP.')
  })

  test('an exact match uses up the copy before present letters are counted', () => {
    // Answer has one O at index 1; the guess has O at 1 (exact) and 3 → second O absent.
    expect(marks('BOOTS', 'ROBIN')).toBe('PC...')
    // Answer has two Es; guess has three.
    expect(marks('EEEEE', 'GEESE')).toBe('.CC.C')
    expect(marks('TEETH', 'THREE')).toBe('CPP.P')
  })
})

describe('daily answer', () => {
  test('is the same for a date and changes day to day', () => {
    expect(dailyAnswer('2026-11-27')).toBe(dailyAnswer('2026-11-27'))
    expect(dailyAnswer('2026-11-27')).not.toBe(dailyAnswer('2026-11-28'))
    expect(FIVE_LETTER_ANSWERS).toContain(dailyAnswer('2026-11-27'))
  })

  test('does not repeat until the whole list has been used', () => {
    const seen = new Set<string>()
    const start = Date.UTC(2026, 0, 1)
    for (let day = 0; day < FIVE_LETTER_ANSWERS.length; day++) {
      seen.add(dailyAnswer(new Date(start + day * 86_400_000).toISOString().slice(0, 10)))
    }
    expect(seen.size).toBe(FIVE_LETTER_ANSWERS.length)
  })

  test('counts days from the epoch, including dates before it', () => {
    expect(dayNumber('2025-01-01')).toBe(0)
    expect(dayNumber('2025-01-31')).toBe(30)
    expect(FIVE_LETTER_ANSWERS).toContain(dailyAnswer('2024-06-01'))
  })

  test('practice never repeats the previous word', () => {
    const random = seededRandom(7)
    let previous = practiceAnswer(random)
    for (let i = 0; i < 50; i++) {
      const next = practiceAnswer(random, previous, ['APPLE', 'GRAPE'])
      expect(next).not.toBe(previous)
      previous = next
    }
  })
})

describe('board', () => {
  const play = (board: Board, word: string) => {
    let b = board
    for (const letter of word) b = typeLetter(b, letter)
    return submitGuess(b)
  }

  test('types, deletes and caps at five letters', () => {
    let b = newBoard('crane')
    expect(b.answer).toBe('CRANE')
    for (const letter of 'abcdefg') b = typeLetter(b, letter)
    expect(b.current).toBe('ABCDE')
    b = backspace(backspace(b))
    expect(b.current).toBe('ABC')
    expect(typeLetter(b, '1').current).toBe('ABC')
  })

  test('rejects short and unknown words politely without using a guess', () => {
    const short = play(newBoard('CRANE'), 'CRA')
    expect(short.error).toMatch(/not enough letters/i)
    expect(short.board.guesses).toEqual([])
    const unknown = play(newBoard('CRANE'), 'QZXVK')
    expect(unknown.error).toBe('Sorry, “QZXVK” isn’t in the word list.')
    expect(guessProblem('crane')).toBeNull()
  })

  test('wins on the answer and loses after six misses', () => {
    const won = play(newBoard('CRANE'), 'CRANE').board
    expect(status(won)).toBe('won')
    expect(typeLetter(won, 'A')).toBe(won)

    let lost = newBoard('CRANE')
    for (let i = 0; i < MAX_GUESSES; i++) lost = play(lost, 'MOIST').board
    expect(status(lost)).toBe('lost')
    expect(submitGuess(lost).board).toBe(lost)
  })

  test('keyboard marks keep the best result per letter', () => {
    const keys = letterMarks(['NACRE', 'CRANE'], 'CRANE')
    expect(keys.get('C')).toBe('correct')
    expect(keys.get('E')).toBe('correct')
    const partial = letterMarks(['EERIE'], 'CRANE')
    expect(partial.get('E')).toBe('correct')
    expect(partial.get('I')).toBe('absent')
  })

  test('summaries round-trip without revealing letters', () => {
    const detail = summarize(['MOIST', 'NACRE', 'CRANE'], 'CRANE')
    expect(detail).toBe('AAAAA PPPPC CCCCC')
    expect(parseSummary(detail)[1]).toEqual(['present', 'present', 'present', 'present', 'correct'])
    expect(parseSummary(undefined)).toEqual([])
  })

  test('describes guesses for screen readers', () => {
    expect(describeGuess('CRATE', 'CRANE')).toBe(
      'CRATE: C, correct position; R, correct position; A, correct position; T, not in the word; E, correct position',
    )
  })
})

describe('word lists', () => {
  test('are five uppercase letters, unique, and big enough', () => {
    expect(FIVE_LETTER_ANSWERS.length).toBeGreaterThanOrEqual(300)
    expect(new Set(FIVE_LETTER_ANSWERS).size).toBe(FIVE_LETTER_ANSWERS.length)
    expect(FIVE_LETTER_GUESSES.size).toBeGreaterThanOrEqual(1500)
    for (const word of FIVE_LETTER_GUESSES) expect(word).toMatch(/^[A-Z]{5}$/)
    for (const word of FIVE_LETTER_ANSWERS) expect(FIVE_LETTER_GUESSES.has(word)).toBe(true)
  })
})

describe('page', () => {
  const DATE = '2026-11-27'

  beforeEach(() => {
    useSoloRecords.setState({ bests: {}, daily: {} })
    localStorage.clear()
  })

  const renderGame = () =>
    render(
      <MemoryRouter>
        <DailyFiveGame date={DATE} random={seededRandom(1)} />
      </MemoryRouter>,
    )

  const typeWord = (word: string) => {
    for (const letter of word) fireEvent.keyDown(window, { key: letter.toLowerCase() })
    fireEvent.keyDown(window, { key: 'Enter' })
  }

  test('plays the daily with the keyboard, saves it and shows the result on revisit', () => {
    const answer = dailyAnswer(DATE)
    const wrong = answer === 'MOIST' ? 'CRANE' : 'MOIST'
    const first = renderGame()

    typeWord('ZZ')
    expect(screen.getByText(/not enough letters/i)).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Backspace' })
    fireEvent.keyDown(window, { key: 'Backspace' })

    typeWord(wrong)
    expect(screen.getByRole('listitem', { name: `Guess 1, ${describeGuess(wrong, answer)}` })).toBeTruthy()

    // On-screen keyboard works too.
    for (const letter of answer)
      fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${letter}\\b`) })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Enter' }))

    expect(screen.getByRole('heading', { name: 'Solved!' })).toBeTruthy()
    expect(screen.getByText(/in 2 guesses/)).toBeTruthy()
    expect(screen.getByText('New personal best!')).toBeTruthy()
    expect(useSoloRecords.getState().daily[`daily-five/${DATE}`]).toMatchObject({ won: true, score: 2 })
    expect(useSoloRecords.getState().bests['daily-five/daily']).toBe(2)

    first.unmount()
    renderGame()
    expect(screen.getByRole('heading', { name: 'Solved!' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Keyboard' })).toBeNull()
    expect(screen.getByText(/Daily streak: 1 day\./)).toBeTruthy()
  })

  test('rejects unknown words and offers fresh practice words', () => {
    renderGame()
    fireEvent.click(screen.getByRole('radio', { name: 'Practice' }))
    typeWord('QZXVK')
    expect(screen.getByText('Sorry, “QZXVK” isn’t in the word list.')).toBeTruthy()
    expect(screen.getByText('6')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'New word' }))
    expect(screen.queryByText(/isn’t in the word list/)).toBeNull()
  })
})
