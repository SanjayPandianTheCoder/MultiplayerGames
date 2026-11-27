import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { NumberMergeGame } from '../../src/games/solo/number-merge'
import {
  biggestTile,
  canMove,
  emptyBoard,
  move,
  slide,
  slideLine,
  spawnTile,
  startGame,
  swipeDirection,
  undo,
  type Board,
} from '../../src/games/solo/number-merge/logic'
import { seededRandom, type Random } from '../../src/games/solo/random'
import { useSoloRecords } from '../../src/games/solo/records'

const grid = (rows: number[][]): number[] => rows.flat()

/** Replays the given values in order, then repeats them. */
function sequence(...values: number[]): Random {
  let i = 0
  return () => values[i++ % values.length]
}

/** A full board with no equal neighbours. */
const STUCK = grid([
  [2, 4, 2, 4],
  [4, 2, 4, 2],
  [2, 4, 2, 4],
  [4, 2, 4, 2],
])

beforeEach(() => {
  useSoloRecords.setState({ bests: {}, daily: {} })
})

beforeAll(() => {
  // jsdom has no PointerEvent; a MouseEvent with the pointer fields is enough for swipes.
  if (typeof window.PointerEvent === 'undefined') {
    class TestPointerEvent extends MouseEvent {
      pointerId: number
      pointerType: string
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init)
        this.pointerId = init.pointerId ?? 1
        this.pointerType = init.pointerType ?? 'touch'
      }
    }
    Object.assign(window, { PointerEvent: TestPointerEvent })
  }
})

describe('slideLine', () => {
  test('merges pairs from the leading edge, each tile at most once', () => {
    expect(slideLine([2, 2, 2, 2])).toEqual({
      line: [4, 4, 0, 0],
      gained: 8,
      merged: [true, true, false, false],
    })
    expect(slideLine([2, 2, 4, 4]).line).toEqual([4, 8, 0, 0])
    expect(slideLine([2, 2, 4, 4]).gained).toBe(12)
    expect(slideLine([4, 4, 8, 0]).line).toEqual([8, 8, 0, 0])
    expect(slideLine([2, 2, 2, 0]).line).toEqual([4, 2, 0, 0])
    expect(slideLine([8, 0, 0, 8]).line).toEqual([16, 0, 0, 0])
  })

  test('slides through gaps without merging different tiles', () => {
    expect(slideLine([0, 0, 0, 2])).toEqual({
      line: [2, 0, 0, 0],
      gained: 0,
      merged: [false, false, false, false],
    })
    expect(slideLine([2, 0, 4, 0]).line).toEqual([2, 4, 0, 0])
    expect(slideLine([2, 4, 8, 16]).line).toEqual([2, 4, 8, 16])
  })
})

describe('slide', () => {
  const board = grid([
    [2, 2, 2, 2],
    [0, 4, 0, 4],
    [2, 0, 2, 0],
    [8, 8, 4, 4],
  ])

  test('slides left', () => {
    const result = slide(board, 'left')
    expect(result.board).toEqual(
      grid([
        [4, 4, 0, 0],
        [8, 0, 0, 0],
        [4, 0, 0, 0],
        [16, 8, 0, 0],
      ]),
    )
    expect(result.gained).toBe(44)
    expect(result.moved).toBe(true)
    expect(result.merged).toEqual([0, 1, 4, 8, 12, 13])
  })

  test('slides right', () => {
    const result = slide(board, 'right')
    expect(result.board).toEqual(
      grid([
        [0, 0, 4, 4],
        [0, 0, 0, 8],
        [0, 0, 0, 4],
        [0, 0, 16, 8],
      ]),
    )
    expect(result.gained).toBe(44)
    expect(result.merged).toEqual([2, 3, 7, 11, 14, 15])
  })

  test('slides up', () => {
    const result = slide(board, 'up')
    expect(result.board).toEqual(
      grid([
        [4, 2, 4, 2],
        [8, 4, 4, 8],
        [0, 8, 0, 0],
        [0, 0, 0, 0],
      ]),
    )
    expect(result.gained).toBe(16)
    expect(result.merged).toEqual([0, 2, 7])
  })

  test('slides down', () => {
    const result = slide(board, 'down')
    expect(result.board).toEqual(
      grid([
        [0, 0, 0, 0],
        [0, 2, 0, 0],
        [4, 4, 4, 2],
        [8, 8, 4, 8],
      ]),
    )
    expect(result.gained).toBe(16)
    expect(result.merged).toEqual([8, 10, 15])
  })

  test('a column of four equal tiles makes two tiles, not one', () => {
    const column = grid([
      [2, 0, 0, 0],
      [2, 0, 0, 0],
      [2, 0, 0, 0],
      [2, 0, 0, 0],
    ])
    expect(slide(column, 'down').board.filter((v) => v !== 0)).toEqual([4, 4])
  })

  test('detects slides that change nothing', () => {
    const top = grid([
      [2, 4, 8, 16],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ])
    expect(slide(top, 'left').moved).toBe(false)
    expect(slide(top, 'right').moved).toBe(false)
    expect(slide(top, 'up').moved).toBe(false)
    expect(slide(top, 'down').moved).toBe(true)
    expect(slide(top, 'left').board).toEqual(top)
  })
})

describe('board state', () => {
  test('canMove finds empty cells and equal neighbours', () => {
    expect(canMove(STUCK)).toBe(false)
    expect(canMove(emptyBoard())).toBe(true)
    const horizontal = [...STUCK]
    horizontal[1] = 2
    expect(canMove(horizontal)).toBe(true)
    const vertical = [...STUCK]
    vertical[12] = 2
    expect(canMove(vertical)).toBe(true)
    const gap = [...STUCK]
    gap[5] = 0
    expect(canMove(gap)).toBe(true)
  })

  test('biggestTile', () => {
    expect(biggestTile(emptyBoard())).toBe(0)
    expect(biggestTile(STUCK)).toBe(4)
  })

  test('spawnTile uses the injected randomness for the cell and the value', () => {
    const board = grid([
      [2, 0, 2, 2],
      [2, 2, 2, 2],
      [2, 2, 2, 2],
      [2, 2, 2, 0],
    ])
    expect(spawnTile(board, sequence(0, 0.5))).toEqual({ board: withCell(board, 1, 2), index: 1 })
    expect(spawnTile(board, sequence(0.99, 0.95))).toEqual({ board: withCell(board, 15, 4), index: 15 })
    expect(spawnTile(STUCK, sequence(0))).toBeNull()
  })

  test('new tiles are 2s about nine times in ten', () => {
    const random = seededRandom(7)
    let fours = 0
    for (let i = 0; i < 2000; i++) {
      const drop = spawnTile(emptyBoard(), random)
      if (drop && drop.board[drop.index] === 4) fours++
    }
    expect(fours).toBeGreaterThan(120)
    expect(fours).toBeLessThan(290)
  })

  test('swipeDirection needs a minimum distance and picks the main axis', () => {
    expect(swipeDirection(10, 5)).toBeNull()
    expect(swipeDirection(60, 20)).toBe('right')
    expect(swipeDirection(-60, 20)).toBe('left')
    expect(swipeDirection(10, 45)).toBe('down')
    expect(swipeDirection(10, -45)).toBe('up')
  })
})

function withCell(board: Board, index: number, value: number): number[] {
  const next = [...board]
  next[index] = value
  return next
}

describe('game flow', () => {
  test('a new game starts with two small tiles', () => {
    const game = startGame(seededRandom(3))
    const tiles = game.board.filter((v) => v !== 0)
    expect(tiles).toHaveLength(2)
    expect(tiles.every((v) => v === 2 || v === 4)).toBe(true)
    expect(game.score).toBe(0)
    expect(game.over).toBe(false)
  })

  test('moves score merges, spawn a tile, and ignore slides that change nothing', () => {
    const start = startGame(
      sequence(0),
      grid([
        [2, 2, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ]),
    )
    expect(move(start, 'up', sequence(0))).toBe(start)
    const next = move(start, 'right', sequence(0))
    expect(next.board[3]).toBe(4)
    expect(next.board[0]).toBe(2)
    expect(next.spawned).toBe(0)
    expect(next.score).toBe(4)
    expect(next.gained).toBe(4)
    expect(next.moves).toBe(1)
    expect(next.merged).toEqual([3])
  })

  test('undo takes back one slide and cannot be chained', () => {
    const random = sequence(0)
    const start = startGame(random, withCell(emptyBoard(), 0, 2))
    const one = move(start, 'right', random)
    const two = move(one, 'down', random)
    const back = undo(two)
    expect(back.board).toEqual(one.board)
    expect(back.score).toBe(one.score)
    expect(back.moves).toBe(1)
    expect(back.previous).toBeNull()
    expect(undo(back)).toBe(back)
    expect(undo(start)).toBe(start)
  })

  test('the game ends when no slide can change the board', () => {
    const almost = grid([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 8, 8],
    ])
    const start = startGame(sequence(0), almost)
    expect(start.over).toBe(false)
    const end = move(start, 'left', sequence(0))
    expect(end.board.slice(12)).toEqual([4, 2, 16, 2])
    expect(end.over).toBe(true)
    expect(move(end, 'right', sequence(0))).toBe(end)
    expect(undo(end)).toBe(end)
    expect(startGame(sequence(0), STUCK).over).toBe(true)
  })
})

describe('Number Merge page', () => {
  const renderGame = (initial: Board, random: Random = sequence(0)) =>
    render(
      <MemoryRouter>
        <NumberMergeGame initial={initial} random={random} />
      </MemoryRouter>,
    )

  test('keyboard slides, labelled tiles and a single undo', () => {
    renderGame(
      grid([
        [2, 2, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ]),
    )
    expect(screen.getByRole('img', { name: 'Row 1, column 2, 2' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByRole('img', { name: 'Row 1, column 4, 4' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Row 1, column 1, 2' })).toBeTruthy()
    const undoButton = screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement
    fireEvent.click(undoButton)
    expect(screen.getByRole('img', { name: 'Row 1, column 2, 2' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Row 1, column 4, empty' })).toBeTruthy()
    expect(undoButton.disabled).toBe(true)
    fireEvent.keyDown(window, { key: 's' })
    expect(screen.getByRole('img', { name: 'Row 4, column 1, 2' })).toBeTruthy()
  })

  test('on-screen buttons and swipes slide the board', () => {
    renderGame(withCell(emptyBoard(), 5, 2))
    fireEvent.click(screen.getByRole('button', { name: 'Slide right' }))
    expect(screen.getByRole('img', { name: 'Row 2, column 4, 2' })).toBeTruthy()
    const board = screen.getByRole('group', { name: 'Board, 4 by 4' })
    fireEvent.pointerDown(board, { clientX: 200, clientY: 100, pointerId: 1 })
    fireEvent.pointerUp(board, { clientX: 205, clientY: 220, pointerId: 1 })
    expect(screen.getByRole('img', { name: 'Row 4, column 4, 2' })).toBeTruthy()
    fireEvent.pointerDown(board, { clientX: 200, clientY: 100, pointerId: 1 })
    fireEvent.pointerUp(board, { clientX: 210, clientY: 104, pointerId: 1 })
    expect(screen.getByRole('img', { name: 'Row 4, column 4, 2' })).toBeTruthy()
  })

  test('game over records the score and biggest tile', () => {
    renderGame(
      grid([
        [2, 4, 2, 4],
        [4, 2, 4, 2],
        [2, 4, 2, 4],
        [4, 2, 8, 8],
      ]),
    )
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByRole('heading', { name: 'No more slides' })).toBeTruthy()
    expect(screen.getByText('New personal best!')).toBeTruthy()
    expect(useSoloRecords.getState().bests).toEqual({ 'number-merge/score': 16, 'number-merge/tile': 16 })
    expect((screen.getByRole('button', { name: 'Slide up' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.queryByRole('heading', { name: 'No more slides' })).toBeNull()
    expect(
      screen.getAllByRole('img').filter((cell) => !cell.getAttribute('aria-label')?.endsWith('empty')),
    ).toHaveLength(2)
  })

  test('celebrates the goal tile and keeps playing', () => {
    renderGame(withCell(withCell(emptyBoard(), 0, 1024), 1, 1024))
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByText('2048 reached!')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Keep going' }))
    expect(screen.queryByText('2048 reached!')).toBeNull()
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(screen.getByRole('img', { name: 'Row 4, column 1, 2048' })).toBeTruthy()
  })

  test('starting a new game mid-run still records the run', () => {
    renderGame(withCell(withCell(emptyBoard(), 0, 4), 1, 4))
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    fireEvent.click(screen.getByRole('button', { name: 'New game' }))
    expect(useSoloRecords.getState().bests['number-merge/score']).toBe(8)
  })
})
