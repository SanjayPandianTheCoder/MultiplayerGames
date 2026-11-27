import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import MineFieldPage from '../../src/games/solo/mine-field'
import {
  MODES,
  cellLabel,
  cellView,
  chord,
  countMines,
  createGame,
  flagCount,
  gameWithMines,
  minesLeft,
  moveFocus,
  neighbours,
  placeMines,
  reveal,
  toggleFlag,
  type Difficulty,
} from '../../src/games/solo/mine-field/logic'
import { seededRandom } from '../../src/games/solo/random'
import { useSoloRecords } from '../../src/games/solo/records'

const LEVELS: Difficulty[] = ['easy', 'medium', 'hard']

describe('board geometry', () => {
  test('neighbours include diagonals and stop at the edges', () => {
    expect(neighbours(0, 3, 3).sort()).toEqual([1, 3, 4])
    expect(neighbours(4, 3, 3)).toHaveLength(8)
    expect(neighbours(5, 3, 3).sort()).toEqual([1, 2, 4, 7, 8])
    expect(neighbours(3, 2, 4).sort()).toEqual([2, 6, 7])
  })

  test('counts mines touching each cell', () => {
    // . * .
    // . . .
    // * . *
    const mines = [false, true, false, false, false, false, true, false, true]
    expect(countMines(mines, 3, 3)).toEqual([1, 0, 1, 2, 3, 2, 0, 2, 0])
  })

  test('keyboard focus stops at the edges', () => {
    expect(moveFocus(0, 'ArrowUp', 9, 9)).toBe(0)
    expect(moveFocus(0, 'ArrowLeft', 9, 9)).toBe(0)
    expect(moveFocus(0, 'ArrowRight', 9, 9)).toBe(1)
    expect(moveFocus(0, 'ArrowDown', 9, 9)).toBe(9)
    expect(moveFocus(80, 'ArrowDown', 9, 9)).toBe(80)
    expect(moveFocus(12, 'Home', 9, 9)).toBe(9)
    expect(moveFocus(12, 'End', 9, 9)).toBe(17)
  })
})

describe('mine placement', () => {
  test.each(LEVELS)('%s: the first reveal and its neighbours are always safe', (level) => {
    const config = MODES[level]
    const total = config.rows * config.cols
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const first of [0, config.cols - 1, Math.floor(total / 2), total - 1]) {
        const game = reveal(createGame(config, seed), first)
        expect(game.status).toBe('playing')
        expect(game.mineAt.filter(Boolean)).toHaveLength(config.mines)
        expect(game.mineAt[first]).toBe(false)
        for (const n of neighbours(first, config.rows, config.cols)) expect(game.mineAt[n]).toBe(false)
        // A safe zone means the first cell is a zero and opens an area.
        expect(game.counts[first]).toBe(0)
        expect(game.cells.filter((s) => s === 'revealed').length).toBeGreaterThan(1)
      }
    }
  })

  test('placement is deterministic for a seeded source and varies by seed', () => {
    const a = placeMines(MODES.hard, 40, seededRandom(11))
    expect(placeMines(MODES.hard, 40, seededRandom(11))).toEqual(a)
    expect(placeMines(MODES.hard, 40, seededRandom(12))).not.toEqual(a)
    const game = createGame(MODES.medium, 77)
    expect(reveal(game, 5).mineAt).toEqual(reveal(createGame(MODES.medium, 77), 5).mineAt)
    expect(reveal(game, 5, seededRandom(1)).mineAt).toEqual(placeMines(MODES.medium, 5, seededRandom(1)))
  })

  test('a crowded board only keeps the first cell itself safe', () => {
    const mines = placeMines({ rows: 3, cols: 3, mines: 8 }, 4, seededRandom(3))
    expect(mines.filter(Boolean)).toHaveLength(8)
    expect(mines[4]).toBe(false)
  })
})

describe('revealing', () => {
  // 4×4 with mines at 3 and 12:
  // . . . *
  // . . . .
  // . . . .
  // * . . .
  const field = () => gameWithMines(4, 4, [3, 12])

  test('flood fill opens zeros and stops at numbers', () => {
    const game = reveal(field(), 5)
    // Every safe cell connects through zeros, so one reveal clears the field.
    expect(game.status).toBe('won')
    expect(game.cells[3]).toBe('flagged')
    expect(game.cells[12]).toBe('flagged')
    const corner = gameWithMines(4, 4, [5])
    const opened = reveal(corner, 15)
    expect(opened.cells.filter((s) => s === 'revealed')).toHaveLength(12)
    // The cells behind the ring of numbers around the mine stay hidden.
    expect([0, 1, 4, 5].map((i) => opened.cells[i])).toEqual(['hidden', 'hidden', 'hidden', 'hidden'])
    expect(opened.status).toBe('playing')
  })

  test('a number cell opens alone', () => {
    const game = reveal(field(), 2)
    expect(game.cells.filter((s) => s === 'revealed')).toEqual(['revealed'])
    expect(cellLabel(game, 2)).toBe('Row 1, column 3, 1 mine nearby')
  })

  test('revealing a mine loses and shows mines and wrong flags', () => {
    let game = toggleFlag(field(), 0) // wrong flag
    game = toggleFlag(game, 12) // right flag
    game = reveal(game, 3)
    expect(game.status).toBe('lost')
    expect(game.exploded).toBe(3)
    expect(cellView(game, 3)).toBe('exploded')
    expect(cellView(game, 0)).toBe('wrongFlag')
    expect(cellView(game, 12)).toBe('flag')
    expect(cellLabel(game, 3)).toBe('Row 1, column 4, mine, exploded')
    expect(cellLabel(game, 0)).toBe('Row 1, column 1, flagged, no mine')
    // Nothing changes after the game ends.
    expect(reveal(game, 5)).toBe(game)
    expect(toggleFlag(game, 5)).toBe(game)
  })

  test('shows unflagged mines when lost', () => {
    const game = reveal(gameWithMines(3, 3, [0, 8]), 0)
    expect(cellView(game, 8)).toBe('mine')
    expect(cellView(game, 4)).toBe('hidden')
  })

  test('wins once every safe cell is open', () => {
    let game = gameWithMines(1, 3, [1])
    game = reveal(game, 0)
    expect(game.status).toBe('playing')
    game = reveal(game, 2)
    expect(game.status).toBe('won')
    expect(game.cells[1]).toBe('flagged')
  })

  test('flags block reveals, can be removed, and count against mines', () => {
    let game = toggleFlag(field(), 0)
    expect(flagCount(game)).toBe(1)
    expect(minesLeft(game)).toBe(1)
    expect(reveal(game, 0)).toBe(game)
    expect(cellLabel(game, 0)).toBe('Row 1, column 1, flagged')
    game = toggleFlag(toggleFlag(toggleFlag(game, 1), 4), 6)
    expect(minesLeft(game)).toBe(-2)
    game = toggleFlag(game, 0)
    expect(game.cells[0]).toBe('hidden')
    const opened = reveal(field(), 2)
    expect(toggleFlag(opened, 2)).toBe(opened)
  })

  test('a flag placed before the first reveal does not start the game', () => {
    const flagged = toggleFlag(createGame(MODES.easy, 1), 0)
    expect(reveal(flagged, 0)).toBe(flagged)
    expect(flagged.status).toBe('ready')
  })
})

describe('chording', () => {
  // 3×3 with mines at 0 and 2; the middle cell (4) shows 2.
  const field = () => reveal(gameWithMines(3, 3, [0, 2]), 4)

  test('does nothing until the flags match the number', () => {
    let game = field()
    expect(game.counts[4]).toBe(2)
    expect(chord(game, 4)).toBe(game)
    game = toggleFlag(game, 0)
    expect(reveal(game, 4)).toBe(game)
  })

  test('opens the other neighbours when the flags are right', () => {
    const game = reveal(toggleFlag(toggleFlag(field(), 0), 2), 4)
    expect(game.status).toBe('won')
    expect(game.cells.filter((s) => s === 'revealed')).toHaveLength(7)
  })

  test('a wrong flag makes chording open a mine', () => {
    const game = reveal(toggleFlag(toggleFlag(field(), 0), 1), 4)
    expect(game.status).toBe('lost')
    expect(game.exploded).toBe(2)
    expect(cellView(game, 1)).toBe('wrongFlag')
  })

  test('zeros and hidden cells do not chord', () => {
    const game = reveal(gameWithMines(3, 3, [0, 1]), 8)
    expect(game.counts[8]).toBe(0)
    expect(chord(game, 8)).toBe(game)
    expect(chord(game, 0)).toBe(game)
  })
})

describe('Mine Field page', () => {
  const SEED = Math.floor(0.5 * 2 ** 32)

  beforeEach(() => {
    useSoloRecords.setState({ bests: {}, daily: {} })
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  const renderPage = () =>
    render(
      <MemoryRouter>
        <MineFieldPage />
      </MemoryRouter>,
    )
  const cellButtons = () =>
    screen.getAllByRole('gridcell').map((cell) => cell.querySelector('button') as HTMLButtonElement)
  const minesLeftText = () => screen.getByText('Mines left').nextElementSibling?.textContent

  test('first click is safe, right-click flags, and clearing the field records the time', () => {
    renderPage()
    const cells = cellButtons()
    expect(cells).toHaveLength(81)
    expect(cells[40].getAttribute('aria-label')).toBe('Row 5, column 5, hidden')
    fireEvent.click(cells[40])
    const expected = reveal(createGame(MODES.easy, SEED), 40)
    expect(cells[40].getAttribute('aria-label')).toBe(cellLabel(expected, 40))

    const mine = expected.mineAt.indexOf(true)
    fireEvent.contextMenu(cells[mine])
    expect(cells[mine].getAttribute('aria-label')).toMatch(/flagged$/)
    expect(minesLeftText()).toBe('9')
    // Clicking a flagged cell leaves it alone.
    fireEvent.click(cells[mine])
    expect(cells[mine].getAttribute('aria-label')).toMatch(/flagged$/)

    expected.mineAt.forEach((isMine, index) => {
      if (!isMine && cells[index].getAttribute('aria-label')?.endsWith('hidden'))
        fireEvent.click(cells[index])
    })
    expect(screen.getByRole('heading', { name: 'Field cleared' })).toBeTruthy()
    expect(useSoloRecords.getState().bests['mine-field/easy']).toBeDefined()
    expect(minesLeftText()).toBe('0')
  })

  test('hitting a mine ends the game and offers a retry', () => {
    renderPage()
    const cells = cellButtons()
    fireEvent.click(cells[0])
    const expected = reveal(createGame(MODES.easy, SEED), 0)
    const mine = expected.mineAt.indexOf(true)
    fireEvent.click(cells[mine])
    expect(screen.getByRole('heading', { name: 'You hit a mine' })).toBeTruthy()
    expect(cells[mine].getAttribute('aria-label')).toMatch(/mine, exploded$/)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(cellButtons()[0].getAttribute('aria-label')).toBe('Row 1, column 1, hidden')
  })

  test('flag mode, keyboard play and long-press', () => {
    vi.useFakeTimers()
    renderPage()
    let cells = cellButtons()
    expect(cells[0].tabIndex).toBe(0)
    expect(cells[1].tabIndex).toBe(-1)

    fireEvent.click(screen.getByRole('radio', { name: 'Flag' }))
    fireEvent.click(cells[10])
    expect(cells[10].getAttribute('aria-label')).toMatch(/flagged$/)
    fireEvent.click(screen.getByRole('radio', { name: 'Reveal' }))

    // Arrows move a roving focus, F flags and Enter reveals.
    cells[0].focus()
    fireEvent.keyDown(cells[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cells[1])
    expect(cells[1].tabIndex).toBe(0)
    fireEvent.keyDown(cells[1], { key: 'f' })
    expect(cells[1].getAttribute('aria-label')).toMatch(/flagged$/)
    fireEvent.keyDown(cells[1], { key: 'F' })
    fireEvent.keyDown(cells[1], { key: 'ArrowDown' })
    fireEvent.keyDown(cells[1], { key: 'ArrowDown' })
    expect(document.activeElement).toBe(cells[19])
    fireEvent.keyDown(cells[19], { key: 'ArrowRight' })
    fireEvent.keyDown(cells[19], { key: 'ArrowRight' })
    fireEvent.keyDown(cells[19], { key: 'ArrowRight' })
    fireEvent.keyDown(cells[19], { key: 'ArrowDown' })
    fireEvent.keyDown(cells[19], { key: 'ArrowDown' })
    expect(document.activeElement).toBe(cells[40])
    fireEvent.keyDown(cells[40], { key: 'Enter' })
    expect(cells[40].getAttribute('aria-label')).not.toMatch(/hidden$/)

    // The clock starts with the first reveal.
    act(() => {
      vi.advanceTimersByTime(2100)
    })
    expect(screen.getByText('0:02')).toBeTruthy()

    // A long press flags and swallows the click that follows it.
    cells = cellButtons()
    const target = cells.findIndex((cell) => cell.getAttribute('aria-label')?.endsWith('hidden'))
    fireEvent.pointerDown(cells[target], { pointerType: 'touch', clientX: 5, clientY: 5 })
    act(() => {
      vi.advanceTimersByTime(500)
    })
    fireEvent.pointerUp(cells[target])
    fireEvent.click(cells[target])
    expect(cells[target].getAttribute('aria-label')).toMatch(/flagged$/)
  })

  test('changing difficulty builds a bigger board', () => {
    renderPage()
    fireEvent.click(screen.getByRole('radio', { name: 'Hard 16×16' }))
    expect(cellButtons()).toHaveLength(256)
    expect(screen.getByRole('grid', { name: 'Mine field, 16 by 16, 40 mines' })).toBeTruthy()
    expect(minesLeftText()).toBe('40')
  })
})
