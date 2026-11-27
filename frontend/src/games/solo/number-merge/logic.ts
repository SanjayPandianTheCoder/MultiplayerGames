import type { Random } from '../random'

/** Tiles per side. */
export const SIZE = 4
/** Reaching this tile earns a celebration; play carries on. */
export const GOAL = 2048
/** Chance that a new tile is a 2 rather than a 4. */
export const TWO_CHANCE = 0.9
/** Shortest pointer travel, in CSS pixels, that counts as a swipe. */
export const SWIPE_MIN = 30

/** Row-major cells; 0 is an empty cell. */
export type Board = readonly number[]
export type Direction = 'up' | 'down' | 'left' | 'right'
export const DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right']

export function emptyBoard(): number[] {
  return Array<number>(SIZE * SIZE).fill(0)
}

export interface LineSlide {
  line: number[]
  gained: number
  /** True where the cell holds a tile made by a merge on this slide. */
  merged: boolean[]
}

/** Slides one line toward its first cell. Each tile merges at most once. */
export function slideLine(line: readonly number[]): LineSlide {
  const tiles = line.filter((value) => value !== 0)
  const out: number[] = []
  const merged: boolean[] = []
  let gained = 0
  for (let i = 0; i < tiles.length; i++) {
    if (i + 1 < tiles.length && tiles[i] === tiles[i + 1]) {
      const value = tiles[i] * 2
      out.push(value)
      merged.push(true)
      gained += value
      i++
    } else {
      out.push(tiles[i])
      merged.push(false)
    }
  }
  while (out.length < line.length) {
    out.push(0)
    merged.push(false)
  }
  return { line: out, gained, merged }
}

/** Board indices of line `k`, ordered from the edge the tiles move toward. */
function lineIndices(direction: Direction, k: number): number[] {
  const steps = Array.from({ length: SIZE }, (_, i) => i)
  switch (direction) {
    case 'left':
      return steps.map((c) => k * SIZE + c)
    case 'right':
      return steps.map((c) => k * SIZE + (SIZE - 1 - c))
    case 'up':
      return steps.map((r) => r * SIZE + k)
    case 'down':
      return steps.map((r) => (SIZE - 1 - r) * SIZE + k)
  }
}

export interface Slide {
  board: number[]
  gained: number
  /** False when the slide changes nothing; such a slide isn't a move. */
  moved: boolean
  /** Board indices holding freshly merged tiles. */
  merged: number[]
}

export function slide(board: Board, direction: Direction): Slide {
  const next = [...board]
  const merged: number[] = []
  let gained = 0
  for (let k = 0; k < SIZE; k++) {
    const indices = lineIndices(direction, k)
    const result = slideLine(indices.map((i) => board[i]))
    gained += result.gained
    indices.forEach((index, position) => {
      next[index] = result.line[position]
      if (result.merged[position]) merged.push(index)
    })
  }
  const moved = next.some((value, i) => value !== board[i])
  return { board: next, gained, moved, merged: merged.sort((a, b) => a - b) }
}

export function emptyCells(board: Board): number[] {
  return board.flatMap((value, index) => (value === 0 ? [index] : []))
}

/** Drops a 2 (or sometimes a 4) into a random empty cell. Null when the board is full. */
export function spawnTile(board: Board, random: Random): { board: number[]; index: number } | null {
  const empty = emptyCells(board)
  if (empty.length === 0) return null
  const index = empty[Math.min(empty.length - 1, Math.floor(random() * empty.length))]
  const next = [...board]
  next[index] = random() < TWO_CHANCE ? 2 : 4
  return { board: next, index }
}

/** True while at least one slide would change the board. */
export function canMove(board: Board): boolean {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const value = board[r * SIZE + c]
      if (value === 0) return true
      if (c + 1 < SIZE && board[r * SIZE + c + 1] === value) return true
      if (r + 1 < SIZE && board[(r + 1) * SIZE + c] === value) return true
    }
  }
  return false
}

export function biggestTile(board: Board): number {
  return Math.max(0, ...board)
}

/** Direction of a swipe from its pointer travel, or null when it's too short to count. */
export function swipeDirection(dx: number, dy: number, min: number = SWIPE_MIN): Direction | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < min) return null
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}

interface Snapshot {
  board: number[]
  score: number
  moves: number
}

export interface MergeGame extends Snapshot {
  /** The position before the last slide, while an undo is still available. */
  previous: Snapshot | null
  /** Where the last new tile landed. */
  spawned: number | null
  /** Cells merged by the last slide. */
  merged: number[]
  /** Points earned by the last slide. */
  gained: number
  over: boolean
}

/** A fresh game with two starting tiles, or the given board as it is (handy for tests). */
export function startGame(random: Random, board?: Board): MergeGame {
  let cells = board ? [...board] : emptyBoard()
  let spawned: number | null = null
  if (!board) {
    for (let i = 0; i < 2; i++) {
      const drop = spawnTile(cells, random)
      if (!drop) break
      cells = drop.board
      spawned = drop.index
    }
  }
  return {
    board: cells,
    score: 0,
    moves: 0,
    previous: null,
    spawned,
    merged: [],
    gained: 0,
    over: !canMove(cells),
  }
}

/** Plays one slide. Returns the same object when the slide changes nothing or the game is over. */
export function move(game: MergeGame, direction: Direction, random: Random): MergeGame {
  if (game.over) return game
  const result = slide(game.board, direction)
  if (!result.moved) return game
  const drop = spawnTile(result.board, random)
  const board = drop?.board ?? result.board
  return {
    board,
    score: game.score + result.gained,
    moves: game.moves + 1,
    previous: { board: game.board, score: game.score, moves: game.moves },
    spawned: drop?.index ?? null,
    merged: result.merged,
    gained: result.gained,
    over: !canMove(board),
  }
}

/** Takes back the last slide. Only one step: undos can't be chained, and a finished game stays finished. */
export function undo(game: MergeGame): MergeGame {
  if (!game.previous || game.over) return game
  return { ...game.previous, previous: null, spawned: null, merged: [], gained: 0, over: false }
}
