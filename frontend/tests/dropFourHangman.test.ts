import { describe, expect, test } from 'vitest'
import { columnCount, landingRow } from '../src/games/drop-four/types'
import { describeEvent, describePattern, letterState, wordTiles } from '../src/games/hangman/types'

describe('drop four helpers', () => {
  const empty = { cells: Array<number>(42).fill(0), columns: 7, rows: 6 }

  test('discs land in the lowest free row', () => {
    expect(landingRow(empty, 3)).toBe(5)
    const cells = [...empty.cells]
    cells[5 * 7 + 3] = 1
    cells[4 * 7 + 3] = 2
    expect(landingRow({ ...empty, cells }, 3)).toBe(3)
    expect(columnCount({ ...empty, cells }, 3)).toBe(2)
  })

  test('a full column has no landing row', () => {
    const cells = empty.cells.map((_, i) => (i % 7 === 0 ? 1 : 0))
    expect(landingRow({ ...empty, cells }, 0)).toBe(-1)
    expect(columnCount({ ...empty, cells }, 0)).toBe(6)
  })
})

describe('hangman helpers', () => {
  test('letter state follows the guessed and wrong lists', () => {
    const board = { guessed: 'AE', wrong: 'Q' }
    expect(letterState(board, 'A')).toBe('correct')
    expect(letterState(board, 'Q')).toBe('wrong')
    expect(letterState(board, 'Z')).toBe('open')
  })

  test('guessers see blanks; the setter sees unguessed letters marked', () => {
    const guesser = wordTiles({ pattern: 'P_ZZ_E', word: null })
    expect(guesser.map((t) => (t.hidden ? '_' : t.char)).join('')).toBe('P_ZZ_E')
    expect(guesser.some((t) => t.unguessed)).toBe(false)

    const setter = wordTiles({ pattern: 'P_ZZ_E', word: 'PUZZLE' })
    expect(setter.map((t) => t.char).join('')).toBe('PUZZLE')
    expect(setter.filter((t) => t.unguessed).map((t) => t.char)).toEqual(['U', 'L'])
    expect(wordTiles({ pattern: 'A_ B', word: null })[2].space).toBe(true)
  })

  test('describes the pattern and feed for screen readers', () => {
    expect(describePattern('P_ Z')).toBe('P, blank, space, Z')
    expect(describeEvent({ seat: 1, kind: 'letter', text: 'Z', correct: true, points: 20 }, 'Ben')).toBe(
      'Ben found Z (+20)',
    )
    expect(describeEvent({ seat: 1, kind: 'solve', text: 'PICKLE', correct: false, points: 0 }, 'Ben')).toBe(
      'Ben tried “PICKLE”. Pop!',
    )
    expect(describeEvent({ seat: 0, kind: 'setter', text: null, correct: true, points: 40 }, 'Asha')).toBe(
      'Asha kept the word secret (+40)',
    )
  })
})
