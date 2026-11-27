import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, test } from 'vitest'
import { ToggleGridGame } from '../../src/games/solo/toggle-grid'
import {
  applyTaps,
  dailyPuzzle,
  generatePuzzle,
  isSolved,
  litCount,
  neighbourhood,
  quietPatterns,
  solve,
  stepFocus,
  toggle,
  type Lights,
} from '../../src/games/solo/toggle-grid/logic'
import { seededRandom } from '../../src/games/solo/random'
import { useSoloRecords } from '../../src/games/solo/records'

const sorted = (cells: number[]) => [...cells].sort((a, b) => a - b)
const off = (size: number) => Array<boolean>(size * size).fill(false)
const fromTaps = (size: number, taps: number[]) => applyTaps(off(size), size, taps)

/** Brute-force fewest taps, using bitmasks so 4×4 (65,536 tap sets) stays quick. */
function bruteMinimum(lights: Lights, size: number): number | null {
  const n = size * size
  const effects = Array.from({ length: n }, (_, i) =>
    neighbourhood(size, i).reduce((m, c) => m | (1 << c), 0),
  )
  const target = lights.reduce((m, lit, i) => (lit ? m | (1 << i) : m), 0)
  let best: number | null = null
  for (let set = 0; set < 1 << n; set++) {
    let board = 0
    let count = 0
    for (let i = 0; i < n; i++) {
      if (set & (1 << i)) {
        board ^= effects[i]
        count++
      }
    }
    if (board === target && (best === null || count < best)) best = count
  }
  return best
}

beforeEach(() => {
  useSoloRecords.setState({ bests: {}, daily: {} })
})

describe('toggle neighbourhood', () => {
  test('corners, edges and the centre', () => {
    expect(sorted(neighbourhood(3, 0))).toEqual([0, 1, 3])
    expect(sorted(neighbourhood(3, 2))).toEqual([1, 2, 5])
    expect(sorted(neighbourhood(3, 6))).toEqual([3, 6, 7])
    expect(sorted(neighbourhood(3, 8))).toEqual([5, 7, 8])
    expect(sorted(neighbourhood(3, 1))).toEqual([0, 1, 2, 4])
    expect(sorted(neighbourhood(3, 3))).toEqual([0, 3, 4, 6])
    expect(sorted(neighbourhood(3, 4))).toEqual([1, 3, 4, 5, 7])
    expect(sorted(neighbourhood(5, 24))).toEqual([19, 23, 24])
    expect(sorted(neighbourhood(5, 9))).toEqual([4, 8, 9, 14])
    expect(sorted(neighbourhood(4, 5))).toEqual([1, 4, 5, 6, 9])
  })

  test('a tap flips exactly its neighbourhood and undoes itself', () => {
    const once = toggle(off(5), 5, 0)
    expect(once.flatMap((lit, i) => (lit ? [i] : []))).toEqual([0, 1, 5])
    expect(isSolved(toggle(once, 5, 0))).toBe(true)
    const mixed = toggle(toggle(off(4), 4, 5), 4, 6)
    expect(mixed.flatMap((lit, i) => (lit ? [i] : []))).toEqual([1, 2, 4, 7, 9, 10])
    expect(litCount(mixed)).toBe(6)
  })
})

describe('solver', () => {
  test('a solved board needs no taps', () => {
    for (const size of [3, 4, 5]) expect(solve(off(size), size)).toEqual([])
  })

  test('3×3 has a unique solution: the taps that made the board', () => {
    const random = seededRandom(11)
    for (let round = 0; round < 40; round++) {
      const taps = Array.from({ length: 9 }, (_, i) => i).filter(() => random() < 0.5)
      expect(solve(fromTaps(3, taps), 3)).toEqual(taps)
    }
  })

  test.each([3, 4, 5])('solutions clear %i×%i boards', (size) => {
    const random = seededRandom(size * 101)
    for (let round = 0; round < 40; round++) {
      const taps = Array.from({ length: size * size }, (_, i) => i).filter(() => random() < 0.5)
      const lights = fromTaps(size, taps)
      const solution = solve(lights, size)
      expect(solution).not.toBeNull()
      expect(isSolved(applyTaps(lights, size, solution ?? []))).toBe(true)
      expect(solution!.length).toBeLessThanOrEqual(taps.length)
    }
  })

  test('solutions are the shortest possible on 3×3 and 4×4', () => {
    const random = seededRandom(5)
    for (const size of [3, 4]) {
      for (let round = 0; round < 6; round++) {
        const taps = Array.from({ length: size * size }, (_, i) => i).filter(() => random() < 0.5)
        const lights = fromTaps(size, taps)
        expect(solve(lights, size)?.length).toBe(bruteMinimum(lights, size))
      }
    }
  })

  test('the nullspace has the known dimension and its patterns change nothing', () => {
    expect(quietPatterns(3)).toEqual([])
    expect(quietPatterns(4)).toHaveLength(4)
    expect(quietPatterns(5)).toHaveLength(2)
    for (const size of [4, 5]) {
      for (const pattern of quietPatterns(size)) {
        expect(pattern.length).toBeGreaterThan(0)
        expect(isSolved(fromTaps(size, pattern))).toBe(true)
      }
    }
  })

  test('on singular 5×5 boards the shortest of all equivalent solutions is chosen', () => {
    const [a, b] = quietPatterns(5)
    const xor = (x: number[], y: number[]) =>
      sorted(x.filter((i) => !y.includes(i)).concat(y.filter((i) => !x.includes(i))))
    const random = seededRandom(99)
    for (let round = 0; round < 40; round++) {
      const taps = Array.from({ length: 25 }, (_, i) => i).filter(() => random() < 0.5)
      const lights = fromTaps(5, taps)
      const solution = solve(lights, 5)!
      expect(isSolved(applyTaps(lights, 5, solution))).toBe(true)
      for (const alternative of [xor(solution, a), xor(solution, b), xor(xor(solution, a), b)]) {
        expect(isSolved(applyTaps(lights, 5, alternative))).toBe(true)
        expect(solution.length).toBeLessThanOrEqual(alternative.length)
      }
    }
  })

  test('boards outside the reachable set have no solution', () => {
    const [pattern] = quietPatterns(5)
    const lights = off(5)
    lights[pattern[0]] = true
    expect(solve(lights, 5)).toBeNull()
    const four = off(4)
    four[quietPatterns(4)[0][0]] = true
    expect(solve(four, 4)).toBeNull()
  })
})

describe('puzzle generator', () => {
  test.each([3, 4, 5])('%i×%i puzzles are unsolved, solvable and not trivial', (size) => {
    for (let seed = 1; seed <= 60; seed++) {
      const puzzle = generatePuzzle(size, seededRandom(seed))
      expect(puzzle.size).toBe(size)
      expect(puzzle.lights).toHaveLength(size * size)
      expect(isSolved(puzzle.lights)).toBe(false)
      const solution = solve(puzzle.lights, size)
      expect(solution).not.toBeNull()
      expect(isSolved(applyTaps(puzzle.lights, size, solution!))).toBe(true)
      expect(puzzle.minimum).toBe(solution!.length)
      expect(puzzle.minimum).toBeGreaterThanOrEqual(size)
    }
  })

  test('the same seed gives the same puzzle; the daily depends only on the date', () => {
    expect(generatePuzzle(4, seededRandom(8))).toEqual(generatePuzzle(4, seededRandom(8)))
    expect(dailyPuzzle('2026-11-27')).toEqual(dailyPuzzle('2026-11-27'))
    expect(dailyPuzzle('2026-11-27').lights).not.toEqual(dailyPuzzle('2026-11-28').lights)
    expect(dailyPuzzle('2026-11-27').size).toBe(5)
  })
})

test('arrow keys move focus within the grid', () => {
  expect(stepFocus(4, 0, 'ArrowUp')).toBe(0)
  expect(stepFocus(4, 0, 'ArrowLeft')).toBe(0)
  expect(stepFocus(4, 0, 'ArrowRight')).toBe(1)
  expect(stepFocus(4, 0, 'ArrowDown')).toBe(4)
  expect(stepFocus(4, 15, 'ArrowDown')).toBe(15)
  expect(stepFocus(4, 15, 'ArrowRight')).toBe(15)
  expect(stepFocus(4, 6, 'Home')).toBe(4)
  expect(stepFocus(4, 6, 'End')).toBe(7)
})

describe('Toggle Grid page', () => {
  const DATE = '2026-11-27'
  const renderGame = (seed = 1) =>
    render(
      <MemoryRouter>
        <ToggleGridGame date={DATE} random={seededRandom(seed)} />
      </MemoryRouter>,
    )
  const cells = (size: number) => [
    ...screen.getByLabelText(`Puzzle, ${size} by ${size}`).querySelectorAll<HTMLButtonElement>('button'),
  ]

  test('solving the daily records it, then shows the saved result with a replay', () => {
    const puzzle = dailyPuzzle(DATE)
    const solution = solve(puzzle.lights, 5)!
    const view = renderGame()
    const first = cells(5)[0]
    expect(first.getAttribute('aria-pressed')).toBe(String(puzzle.lights[0]))
    expect(first.getAttribute('aria-label')).toBe(`Row 1, column 1, ${puzzle.lights[0] ? 'lit' : 'off'}`)
    for (const tap of solution) fireEvent.click(cells(5)[tap])
    expect(screen.getByRole('heading', { name: 'All lights off!' })).toBeTruthy()
    expect(
      screen.getByText(`You used ${solution.length} taps. The fewest possible is ${puzzle.minimum}.`),
    ).toBeTruthy()
    expect(screen.getByText('New personal best!')).toBeTruthy()
    expect(useSoloRecords.getState().bests['toggle-grid/daily']).toBe(solution.length)
    expect(useSoloRecords.getState().daily[`toggle-grid/${DATE}`]).toEqual({
      won: true,
      score: solution.length,
    })
    view.unmount()

    renderGame()
    expect(screen.getByRole('heading', { name: "Today's puzzle is solved" })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Replay for fun' }))
    fireEvent.click(cells(5)[0])
    fireEvent.click(cells(5)[0])
    for (const tap of solution) fireEvent.click(cells(5)[tap])
    expect(screen.getByRole('heading', { name: 'Replay solved' })).toBeTruthy()
    expect(useSoloRecords.getState().daily[`toggle-grid/${DATE}`].score).toBe(solution.length)
    expect(useSoloRecords.getState().bests['toggle-grid/daily']).toBe(solution.length)
  })

  test('practice sizes, keyboard play and hints that skip the personal best', () => {
    renderGame(3)
    fireEvent.click(screen.getByRole('radio', { name: '3×3' }))
    const grid = cells(3)
    expect(grid).toHaveLength(9)
    expect(grid.map((cell) => cell.tabIndex)).toEqual([0, -1, -1, -1, -1, -1, -1, -1, -1])
    grid[0].focus()
    fireEvent.keyDown(grid[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(grid[1])
    fireEvent.keyDown(grid[1], { key: 'ArrowDown' })
    expect(document.activeElement).toBe(grid[4])
    expect(grid[4].tabIndex).toBe(0)

    // Tap the centre twice (a no-op overall), then follow hints to the end.
    const before = grid[4].getAttribute('aria-pressed')
    fireEvent.click(grid[4])
    expect(grid[4].getAttribute('aria-pressed')).not.toBe(before)
    fireEvent.click(grid[4])
    let guard = 0
    while (!screen.queryByRole('heading', { name: 'Solved with hints' }) && guard++ < 20) {
      fireEvent.click(screen.getByRole('button', { name: 'Hint' }))
      const hinted = cells(3).find((cell) => cell.getAttribute('aria-label')?.endsWith(', hint'))
      expect(hinted).toBeTruthy()
      fireEvent.click(hinted!)
    }
    expect(screen.getByRole('heading', { name: 'Solved with hints' })).toBeTruthy()
    expect(screen.queryByText('New personal best!')).toBeNull()
    expect(useSoloRecords.getState().bests['toggle-grid/size-3']).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'New puzzle' }))
    expect(cells(3).some((cell) => cell.getAttribute('aria-pressed') === 'true')).toBe(true)
  })

  test('restart puts the board back the way it started', () => {
    renderGame(4)
    fireEvent.click(screen.getByRole('radio', { name: '4×4' }))
    const pressed = () => cells(4).map((cell) => cell.getAttribute('aria-pressed'))
    const start = pressed()
    fireEvent.click(cells(4)[5])
    expect(pressed()).not.toEqual(start)
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(pressed()).toEqual(start)
  })
})
