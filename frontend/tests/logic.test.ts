import { shipCells, isValidLayout, moveShip, rotateShip } from '../src/games/hidden-fleet/types'
import { describe, expect, test } from 'vitest'
import { secondsUntil } from '../src/hooks/useCountdown'
import { applyFilters, DEFAULT_FILTERS } from '../src/pages/explore/filters'
import { kickOutcome } from '../src/games/penalty-shootout/types'
import { bestFor, cleanCode, codeHint, isValidCode } from '../src/games/number-guessing/types'
import { markForCell, symbolForSeat } from '../src/games/tic-tac-toe/hooks/useTicTacToe'
import {
  changedLetters,
  checkWord,
  cleanWord,
  isOneStep,
  lettersInPlace,
  nextSteps,
} from '../src/games/word-ladder/types'
import { formatDuration, outcomeFor, playerRange, winRate } from '../src/utils/format'
import { newActionId } from '../src/utils/id'
import { makeGame } from './fixtures'

describe('formatting helpers', () => {
  test('formats ranges, durations and rates', () => {
    expect(playerRange(2, 4)).toBe('2–4 players')
    expect(formatDuration(42)).toBe('42s')
    expect(formatDuration(125)).toBe('2m 05s')
    expect(winRate(1, 3)).toBe('33%')
    expect(winRate(0, 0)).toBe('0%')
  })

  test('derives the outcome from the server result only', () => {
    expect(outcomeFor({ reason: 'Completed', winners: ['a', 'b'] }, 'b')).toBe('Victory')
    expect(outcomeFor({ reason: 'Completed', winners: ['a'] }, 'b')).toBe('Defeat')
    expect(outcomeFor({ reason: 'Abandoned', winners: [] }, 'b')).toBe('Draw')
    expect(outcomeFor({ reason: 'Cancelled', winners: [] }, 'b')).toBe('Cancelled')
  })
})

describe('server-clock countdown', () => {
  test('re-bases the deadline on the server clock offset', () => {
    const now = Date.parse('2026-01-01T00:00:00Z')
    const deadline = '2026-01-01T00:00:10Z'
    expect(secondsUntil(deadline, 0, now)).toBe(10)
    expect(secondsUntil(deadline, 4000, now)).toBe(6)
    expect(secondsUntil(deadline, 20000, now)).toBe(0)
    expect(secondsUntil(undefined, 0, now)).toBe(0)
  })
})

describe('explore filters', () => {
  const games = [
    makeGame({ id: 'a', name: 'Alpha', minutes: 2, order: 2, playerCounts: [2], min: 2, max: 2 }),
    makeGame({ id: 'b', name: 'Bravo', minutes: 8, order: 1, category: 'Sports', available: false }),
  ]

  test('filters by player count, duration and availability', () => {
    expect(applyFilters(games, { ...DEFAULT_FILTERS, players: '4' }).map((g) => g.id)).toEqual(['b'])
    expect(applyFilters(games, { ...DEFAULT_FILTERS, duration: 'short' }).map((g) => g.id)).toEqual(['a'])
    expect(applyFilters(games, { ...DEFAULT_FILTERS, availableOnly: true }).map((g) => g.id)).toEqual(['a'])
  })

  test('sorts by popularity from live activity', () => {
    const activity = { a: { online: 0, played: 1 }, b: { online: 0, played: 9 } }
    const sorted = applyFilters(games, { ...DEFAULT_FILTERS, sort: 'Most popular' }, activity)
    expect(sorted.map((g) => g.id)).toEqual(['b', 'a'])
    expect(applyFilters(games, DEFAULT_FILTERS).map((g) => g.id)).toEqual(['b', 'a'])
  })
})

describe('game presentation helpers', () => {
  test('tic-tac-toe marks follow the server symbols', () => {
    const board = { cells: [1, 2, 0], starter: 1, line: [], symbols: ['O', 'X'] as ('X' | 'O')[] }
    expect(markForCell(board, 1)).toBe('O')
    expect(markForCell(board, 2)).toBe('X')
    expect(markForCell(board, 0)).toBe('')
    expect(symbolForSeat({ ...board, symbols: undefined }, 1)).toBe('X')
  })

  test('penalty outcomes', () => {
    expect(kickOutcome({ shooter: 0, shot: 1, save: 2, goal: true })).toBe('Goal!')
    expect(kickOutcome({ shooter: 0, shot: 1, save: 1, goal: false })).toBe('Saved!')
    expect(kickOutcome({ shooter: 0, shot: -1, save: 1, goal: false })).toBe('Missed!')
  })

  test('number guessing codes match the server range', () => {
    expect(cleanCode('0a12b345')).toBe('1234')
    expect(isValidCode('1000')).toBe(true)
    expect(isValidCode('0999')).toBe(false)
    expect(isValidCode('123')).toBe(false)
    expect(codeHint('12')).toBe('2 more digits')
    expect(codeHint('123')).toBe('1 more digit')
    expect(codeHint('1234')).toBeNull()
    const history = [
      { seat: 0, number: 1234, correct: 1 },
      { seat: 1, number: 5678, correct: 3 },
      { seat: 0, number: 1235, correct: 2 },
    ]
    expect(bestFor(history, 0)).toBe(2)
    expect(bestFor(history, 1)).toBe(3)
    expect(bestFor([], 0)).toBe(0)
  })

  test('word ladder steps mirror the server rules', () => {
    const words = ['cold', 'cord', 'card', 'ward', 'warm', 'word']
    expect(changedLetters('cold', 'cord')).toEqual([2])
    expect(isOneStep('cold', 'cord')).toBe(true)
    expect(isOneStep('cold', 'card')).toBe(false)
    expect(nextSteps(words, 'cord')).toEqual(['cold', 'card', 'word'])
    expect(lettersInPlace('ward', 'warm')).toBe(3)
    expect(cleanWord('Co1rD!x')).toBe('cord')
    expect(checkWord('', 'cold', words)).toEqual({ ok: false, message: '' })
    expect(checkWord('co', 'cold', words).message).toBe('2 more letters')
    expect(checkWord('card', 'cold', words).message).toBe('Change exactly one letter.')
    expect(checkWord('bold', 'cold', words).message).toBe('Not in the puzzle dictionary.')
    expect(checkWord('cord', 'cold', words).ok).toBe(true)
  })

  test('action ids are unique v4 UUIDs', () => {
    const id = newActionId()
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(newActionId()).not.toBe(id)
  })
})

describe('Hidden Fleet layout', () => {
  const fleet = [0, 0, 8, 0, 16, 0, 24, 0, 32, 0]
  test('cells respect row and column boundaries', () => {
    expect(shipCells(4, 0, 4)).toEqual([4, 5, 6, 7])
    expect(shipCells(5, 0, 4)).toEqual([])
    expect(shipCells(39, 1, 4)).toEqual([39, 47, 55, 63])
    expect(shipCells(47, 1, 4)).toEqual([])
  })
  test('moves and rotations reject collisions and preserve the input', () => {
    expect(isValidLayout(fleet)).toBe(true)
    expect(isValidLayout(fleet.slice(2))).toBe(false)
    expect(rotateShip(fleet, 0)).toBeNull()
    expect(moveShip(fleet, 1, 2)).toBeNull()
    const moved = moveShip(fleet, 0, 4)!
    expect(rotateShip(moved, 0)?.slice(0, 2)).toEqual([4, 1])
    expect(fleet[0]).toBe(0)
    expect(rotateShip(moveShip(fleet, 0, 60)!, 0)).toBeNull()
  })
})
