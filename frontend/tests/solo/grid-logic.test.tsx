import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import GridLogicPage from '../../src/games/solo/grid-logic'
import {
  CLUE_TARGETS,
  PEERS,
  cellLabel,
  countSolutions,
  eraseCell,
  findConflicts,
  generatePuzzle,
  generateSolution,
  isSolved,
  isValidSolution,
  moveSelection,
  placeDigit,
  solve,
  startPlay,
  toggleNote,
  undo,
  type Difficulty,
} from '../../src/games/solo/grid-logic/logic'
import { dailyRandom, seededRandom, todayKey } from '../../src/games/solo/random'
import { useSoloRecords } from '../../src/games/solo/records'

/** Playing a whole board through the DOM is slow when the full suite runs in parallel. */
const WHOLE_BOARD_TIMEOUT = 20_000

const SEEDS = [1, 42, 2026]

/** A known valid solution: row r is the base row shifted by 3r + floor(r / 3). */
const KNOWN = Array.from({ length: 81 }, (_, i) => {
  const r = Math.floor(i / 9)
  const c = i % 9
  return ((r * 3 + Math.floor(r / 3) + c) % 9) + 1
})

describe('solution generator', () => {
  test.each(SEEDS)('builds a complete valid grid for seed %i', (seed) => {
    const grid = generateSolution(seededRandom(seed))
    expect(grid).toHaveLength(81)
    expect(isValidSolution(grid)).toBe(true)
  })

  test('is deterministic for a seed and varies between seeds', () => {
    expect(generateSolution(seededRandom(7))).toEqual(generateSolution(seededRandom(7)))
    expect(generateSolution(seededRandom(7))).not.toEqual(generateSolution(seededRandom(8)))
  })
})

describe('solution counter', () => {
  test('counts complete, unique, ambiguous and broken grids', () => {
    expect(isValidSolution(KNOWN)).toBe(true)
    expect(countSolutions(KNOWN)).toBe(1)
    const oneGap = [...KNOWN]
    oneGap[40] = 0
    expect(countSolutions(oneGap)).toBe(1)
    expect(solve(oneGap)).toEqual(KNOWN)
    expect(countSolutions(new Array(81).fill(0))).toBe(2)
    expect(countSolutions(new Array(81).fill(0), 5)).toBe(5)
    const broken = [...oneGap]
    broken[1] = broken[0]
    expect(countSolutions(broken)).toBe(0)
    expect(solve(broken)).toBeNull()
  })

  test('finds a second solution when two digits can swap', () => {
    // With every 1 and 2 removed, swapping them everywhere is just as valid.
    const grid = KNOWN.map((digit) => (digit <= 2 ? 0 : digit))
    expect(countSolutions(grid)).toBe(2)
    expect(countSolutions(grid, 1)).toBe(1)
  })
})

describe('puzzle generator', () => {
  test.each(['easy', 'medium', 'hard'] as Difficulty[])(
    '%s puzzles are unique and match their solution',
    (level) => {
      for (const seed of SEEDS.slice(0, 2)) {
        const { puzzle, solution } = generatePuzzle(level, seededRandom(seed))
        expect(isValidSolution(solution)).toBe(true)
        expect(countSolutions(puzzle)).toBe(1)
        expect(solve(puzzle)).toEqual(solution)
        puzzle.forEach((digit, i) => {
          if (digit) expect(digit).toBe(solution[i])
        })
        const clues = puzzle.filter(Boolean).length
        expect(clues).toBeGreaterThanOrEqual(CLUE_TARGETS[level])
        if (level !== 'hard') expect(clues).toBe(CLUE_TARGETS[level])
        else expect(clues).toBeLessThan(CLUE_TARGETS.medium)
      }
    },
  )

  test('the same seed gives the same puzzle, so the daily is shared', () => {
    const a = generatePuzzle('medium', seededRandom(99))
    expect(generatePuzzle('medium', seededRandom(99))).toEqual(a)
    expect(generatePuzzle('medium', seededRandom(100)).puzzle).not.toEqual(a.puzzle)
    const daily = generatePuzzle('medium', dailyRandom('grid-logic', '2026-11-27'))
    expect(generatePuzzle('medium', dailyRandom('grid-logic', '2026-11-27'))).toEqual(daily)
    expect(generatePuzzle('medium', dailyRandom('grid-logic', '2026-11-28')).puzzle).not.toEqual(daily.puzzle)
  })
})

describe('conflicts', () => {
  test('flags repeats in a row, a column and a box, and nothing else', () => {
    const grid = new Array(81).fill(0)
    grid[0] = 5
    grid[8] = 5 // same row
    grid[9 * 4 + 2] = 7
    grid[9 * 8 + 2] = 7 // same column
    grid[9 * 6 + 6] = 3
    grid[9 * 8 + 8] = 3 // same box
    grid[9 * 4 + 4] = 9 // alone
    const conflicts = findConflicts(grid)
    const flagged = conflicts.flatMap((hit, i) => (hit ? [i] : []))
    expect(flagged).toEqual([0, 8, 38, 60, 74, 80])
  })

  test('peers cover row, column and box without the cell itself', () => {
    expect(PEERS[0]).toHaveLength(20)
    expect(PEERS[0]).not.toContain(0)
    expect(PEERS[0]).toEqual(expect.arrayContaining([8, 72, 10, 20]))
  })

  test('a grid is solved only when complete and conflict-free', () => {
    expect(isSolved(KNOWN)).toBe(true)
    const gap = [...KNOWN]
    gap[3] = 0
    expect(isSolved(gap)).toBe(false)
    const wrong = [...KNOWN]
    ;[wrong[0], wrong[1]] = [wrong[1], wrong[0]]
    expect(isSolved(wrong)).toBe(false)
  })
})

describe('play state', () => {
  const puzzle = [...KNOWN]
  puzzle[0] = 0
  puzzle[1] = 0
  puzzle[10] = 0

  test('places, toggles off and protects givens', () => {
    let state = startPlay(puzzle)
    expect(placeDigit(state, 2, 4)).toBe(state) // given
    state = placeDigit(state, 0, 1)
    expect(state.values[0]).toBe(1)
    state = placeDigit(state, 0, 1)
    expect(state.values[0]).toBe(0)
    expect(state.history).toHaveLength(2)
  })

  test('notes, peer note cleanup, erase and undo', () => {
    let state = startPlay(puzzle)
    state = toggleNote(state, 1, 2)
    state = toggleNote(state, 1, 5)
    state = toggleNote(state, 10, 2)
    expect(cellLabel(state, 1, false)).toBe('Row 1, column 2, notes 2 and 5')
    state = placeDigit(state, 0, 2)
    // Placing 2 clears 2 from the notes of every peer.
    expect(cellLabel(state, 1, false)).toBe('Row 1, column 2, notes 5')
    expect(state.notes[10]).toBe(0)
    expect(toggleNote(state, 0, 3)).toBe(state) // holds a digit
    state = eraseCell(state, 0)
    expect(state.values[0]).toBe(0)
    state = eraseCell(state, 1)
    expect(state.notes[1]).toBe(0)
    expect(eraseCell(state, 1)).toBe(state) // nothing to erase
    state = undo(undo(state))
    expect(state.values[0]).toBe(2)
    state = undo(state)
    expect(state.values[0]).toBe(0)
    expect(state.notes[10]).toBe(1 << 2)
    while (state.history.length) state = undo(state)
    expect(undo(state)).toBe(state)
  })

  test('labels cells for screen readers', () => {
    const state = placeDigit(startPlay(puzzle), 1, 8)
    expect(cellLabel(state, 0, false)).toBe('Row 1, column 1, empty')
    expect(cellLabel(state, 2, false)).toBe(`Row 1, column 3, given ${KNOWN[2]}`)
    expect(cellLabel(state, 1, true)).toBe('Row 1, column 2, 8, conflict')
  })

  test('arrow keys wrap around the grid', () => {
    expect(moveSelection(0, 'ArrowLeft')).toBe(8)
    expect(moveSelection(0, 'ArrowUp')).toBe(72)
    expect(moveSelection(80, 'ArrowRight')).toBe(72)
    expect(moveSelection(80, 'ArrowDown')).toBe(8)
    expect(moveSelection(40, 'x')).toBe(40)
  })
})

describe('Grid Logic page', () => {
  beforeEach(() => {
    useSoloRecords.setState({ bests: {}, daily: {} })
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const renderPage = () =>
    render(
      <MemoryRouter>
        <GridLogicPage />
      </MemoryRouter>,
    )
  const cellButtons = () =>
    screen.getAllByRole('gridcell').map((cell) => cell.querySelector('button') as HTMLButtonElement)
  const padButtons = () => within(screen.getByRole('group', { name: 'Digits' })).getAllByRole('button')

  test(
    'solves a practice puzzle with the pad, flags conflicts, undoes and records the best time',
    { timeout: WHOLE_BOARD_TIMEOUT },
    () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.25)
      renderPage()
      fireEvent.click(screen.getByRole('radio', { name: 'Easy' }))
      const { puzzle, solution } = generatePuzzle('easy', seededRandom(Math.floor(0.25 * 2 ** 32)))
      const cells = cellButtons()
      const pad = padButtons()
      expect(cells).toHaveLength(81)
      const given = puzzle.findIndex(Boolean)
      expect(cells[given].getAttribute('aria-label')).toBe(
        `Row ${Math.floor(given / 9) + 1}, column ${(given % 9) + 1}, given ${puzzle[given]}`,
      )
      const empties = puzzle.flatMap((digit, i) => (digit ? [] : [i]))
      expect(screen.getByText(String(empties.length))).toBeTruthy()

      // A digit that repeats a given in the same row is highlighted, and undo removes it.
      const first = empties[0]
      const clash = PEERS[first].find((peer) => puzzle[peer])!
      fireEvent.click(cells[first])
      fireEvent.click(pad[puzzle[clash] - 1])
      expect(cells[first].getAttribute('aria-label')).toMatch(/, conflict$/)
      expect(cells[first].className).toContain('conflict')
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
      expect(cells[first].getAttribute('aria-label')).toMatch(/, empty$/)

      for (const index of empties) {
        fireEvent.click(cells[index])
        fireEvent.click(pad[solution[index] - 1])
      }
      expect(screen.getByRole('heading', { name: 'Grid solved' })).toBeTruthy()
      expect(screen.getByText('New personal best!')).toBeTruthy()
      expect(useSoloRecords.getState().bests['grid-logic/easy']).toBe(0)
      expect((pad[0] as HTMLButtonElement).disabled).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'New puzzle' }))
      expect(screen.queryByRole('heading', { name: 'Grid solved' })).toBeNull()
    },
  )

  test(
    'plays the daily by keyboard, saves it, and offers a replay that keeps the saved result',
    { timeout: WHOLE_BOARD_TIMEOUT },
    () => {
      const date = todayKey()
      const { puzzle, solution } = generatePuzzle('medium', dailyRandom('grid-logic', date))
      const view = renderPage()
      expect(screen.getByRole('radio', { name: 'Daily' }).getAttribute('aria-checked')).toBe('true')
      const cells = cellButtons()
      const empties = puzzle.flatMap((digit, i) => (digit ? [] : [i]))

      // Pencil notes with N, then the arrow keys move the selection.
      fireEvent.click(cells[empties[0]])
      fireEvent.keyDown(window, { key: 'n' })
      expect(screen.getByRole('button', { name: 'Pencil' }).getAttribute('aria-pressed')).toBe('true')
      fireEvent.keyDown(window, { key: '2' })
      fireEvent.keyDown(window, { key: '5' })
      expect(cells[empties[0]].getAttribute('aria-label')).toMatch(/notes 2 and 5$/)
      fireEvent.keyDown(window, { key: 'Delete' })
      expect(cells[empties[0]].getAttribute('aria-label')).toMatch(/empty$/)
      fireEvent.keyDown(window, { key: 'N' })
      fireEvent.keyDown(window, { key: 'ArrowRight' })
      const right = empties[0] - (empties[0] % 9) + (((empties[0] % 9) + 1) % 9)
      expect(cells[right].parentElement?.getAttribute('aria-selected')).toBe('true')

      for (const index of empties) {
        fireEvent.click(cells[index])
        fireEvent.keyDown(window, { key: String(solution[index]) })
      }
      expect(screen.getByRole('heading', { name: 'Daily grid solved' })).toBeTruthy()
      expect(useSoloRecords.getState().daily[`grid-logic/${date}`]).toEqual({ won: true, score: 0 })
      expect(useSoloRecords.getState().bests['grid-logic/daily']).toBe(0)
      view.unmount()

      // Coming back shows the saved result; a replay doesn't overwrite it.
      useSoloRecords.setState((s) => ({
        daily: { ...s.daily, [`grid-logic/${date}`]: { won: true, score: 125 } },
      }))
      renderPage()
      expect(screen.getByRole('heading', { name: "Today's grid is solved" })).toBeTruthy()
      expect(screen.getByText('2:05')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Replay puzzle' }))
      const again = cellButtons()
      for (const index of empties) {
        fireEvent.click(again[index])
        fireEvent.keyDown(window, { key: String(solution[index]) })
      }
      expect(screen.getByRole('heading', { name: 'Replay solved' })).toBeTruthy()
      expect(useSoloRecords.getState().daily[`grid-logic/${date}`].score).toBe(125)
    },
  )

  test('the clock runs while playing', () => {
    vi.useFakeTimers()
    try {
      renderPage()
      act(() => {
        vi.advanceTimersByTime(3100)
      })
      expect(screen.getByText('0:03')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })
})
