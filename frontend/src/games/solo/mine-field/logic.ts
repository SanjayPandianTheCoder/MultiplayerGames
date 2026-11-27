import { seededRandom, shuffle, type Random } from '../random'

export type Difficulty = 'easy' | 'medium' | 'hard'

export interface FieldConfig {
  rows: number
  cols: number
  mines: number
}

export const MODES: Record<Difficulty, FieldConfig> = {
  easy: { rows: 9, cols: 9, mines: 10 },
  medium: { rows: 12, cols: 12, mines: 24 },
  hard: { rows: 16, cols: 16, mines: 40 },
}

export type CellState = 'hidden' | 'revealed' | 'flagged'

/** `ready` until the first reveal places the mines. */
export type Status = 'ready' | 'playing' | 'won' | 'lost'

export interface MineGame extends FieldConfig {
  /** Seed for placing mines on the first reveal. */
  seed: number
  /** Empty until the first reveal. */
  mineAt: boolean[]
  /** Mines touching each cell, diagonals included. */
  counts: number[]
  cells: CellState[]
  status: Status
  /** The mine that ended the game. */
  exploded: number | null
}

export function neighbours(index: number, rows: number, cols: number): number[] {
  const r = Math.floor(index / cols)
  const c = index % cols
  const result: number[] = []
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue
      const nr = r + dr
      const nc = c + dc
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) result.push(nr * cols + nc)
    }
  }
  return result
}

/**
 * Places `count` mines anywhere except the first revealed cell and its neighbours (or, on a board too crowded
 * for that, anywhere except the cell itself).
 */
export function placeMines(config: FieldConfig, safeIndex: number, random: Random): boolean[] {
  const { rows, cols, mines } = config
  const total = rows * cols
  const zone = new Set([safeIndex, ...neighbours(safeIndex, rows, cols)])
  const excluded = total - zone.size >= mines ? zone : new Set([safeIndex])
  const candidates = Array.from({ length: total }, (_, i) => i).filter((i) => !excluded.has(i))
  const chosen = shuffle(candidates, random).slice(0, mines)
  const mineAt = new Array<boolean>(total).fill(false)
  for (const index of chosen) mineAt[index] = true
  return mineAt
}

export function countMines(mineAt: readonly boolean[], rows: number, cols: number): number[] {
  return mineAt.map((_, index) => neighbours(index, rows, cols).filter((n) => mineAt[n]).length)
}

export function createGame(config: FieldConfig, seed: number): MineGame {
  const total = config.rows * config.cols
  return {
    ...config,
    seed,
    mineAt: [],
    counts: [],
    cells: new Array<CellState>(total).fill('hidden'),
    status: 'ready',
    exploded: null,
  }
}

/** A game whose mines are already placed, e.g. for tests or a known layout. */
export function gameWithMines(rows: number, cols: number, mineIndexes: readonly number[]): MineGame {
  const mineAt = new Array<boolean>(rows * cols).fill(false)
  for (const index of mineIndexes) mineAt[index] = true
  return {
    ...createGame({ rows, cols, mines: mineIndexes.length }, 0),
    mineAt,
    counts: countMines(mineAt, rows, cols),
    status: 'playing',
  }
}

const isOver = (game: MineGame) => game.status === 'won' || game.status === 'lost'

/** Opens cells breadth-first from `starts`, spreading through cells with no neighbouring mines. */
function flood(game: MineGame, cells: CellState[], starts: readonly number[]): void {
  const queue = [...starts]
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head]
    if (cells[index] !== 'hidden' || game.mineAt[index]) continue
    cells[index] = 'revealed'
    if (game.counts[index] !== 0) continue
    for (const n of neighbours(index, game.rows, game.cols)) if (cells[n] === 'hidden') queue.push(n)
  }
}

function settle(game: MineGame, cells: CellState[], exploded: number | null): MineGame {
  if (exploded !== null) return { ...game, cells, status: 'lost', exploded }
  const safeLeft = cells.some((state, index) => state !== 'revealed' && !game.mineAt[index])
  if (safeLeft) return { ...game, cells, status: 'playing' }
  // Every safe cell is open: flag the remaining mines for a tidy finished board.
  const flagged = cells.map((state, index) => (game.mineAt[index] ? 'flagged' : state))
  return { ...game, cells: flagged, status: 'won' }
}

/** Reveals neighbours of a number whose flags are complete. A wrong flag means a mine gets opened. */
export function chord(game: MineGame, index: number): MineGame {
  if (game.status !== 'playing' || game.cells[index] !== 'revealed') return game
  const around = neighbours(index, game.rows, game.cols)
  const flags = around.filter((n) => game.cells[n] === 'flagged').length
  const count = game.counts[index]
  if (count === 0 || flags !== count) return game
  const targets = around.filter((n) => game.cells[n] === 'hidden')
  if (targets.length === 0) return game
  const cells = [...game.cells]
  const hit = targets.find((n) => game.mineAt[n]) ?? null
  if (hit !== null) return settle(game, cells, hit)
  flood(game, cells, targets)
  return settle(game, cells, null)
}

/**
 * Reveals a cell. The first reveal places the mines (never on or next to it). Revealing an open number chords.
 * Flagged cells are left alone.
 */
export function reveal(game: MineGame, index: number, random?: Random): MineGame {
  if (isOver(game) || index < 0 || index >= game.cells.length) return game
  if (game.cells[index] === 'flagged') return game
  let current = game
  if (current.status === 'ready') {
    const mineAt = placeMines(current, index, random ?? seededRandom(current.seed))
    current = {
      ...current,
      mineAt,
      counts: countMines(mineAt, current.rows, current.cols),
      status: 'playing',
    }
  }
  if (current.cells[index] === 'revealed') return chord(current, index)
  const cells = [...current.cells]
  if (current.mineAt[index]) return settle(current, cells, index)
  flood(current, cells, [index])
  return settle(current, cells, null)
}

export function toggleFlag(game: MineGame, index: number): MineGame {
  if (isOver(game)) return game
  const state = game.cells[index]
  if (state === 'revealed' || state === undefined) return game
  const cells = [...game.cells]
  cells[index] = state === 'flagged' ? 'hidden' : 'flagged'
  return { ...game, cells }
}

export function flagCount(game: MineGame): number {
  return game.cells.filter((state) => state === 'flagged').length
}

/** Mines minus flags; can go negative when too many flags are placed. */
export function minesLeft(game: MineGame): number {
  return game.mines - flagCount(game)
}

export type CellView = 'hidden' | 'flag' | 'number' | 'mine' | 'exploded' | 'wrongFlag'

/** What a cell shows, including the mines and wrong flags uncovered when the game is lost. */
export function cellView(game: MineGame, index: number): CellView {
  const state = game.cells[index]
  if (game.status === 'lost') {
    if (index === game.exploded) return 'exploded'
    if (state === 'flagged') return game.mineAt[index] ? 'flag' : 'wrongFlag'
    if (game.mineAt[index]) return 'mine'
  }
  if (state === 'flagged') return 'flag'
  if (state === 'revealed') return 'number'
  return 'hidden'
}

/** Screen-reader label, e.g. "Row 2, column 7, 3 mines nearby". */
export function cellLabel(game: MineGame, index: number): string {
  const where = `Row ${Math.floor(index / game.cols) + 1}, column ${(index % game.cols) + 1}`
  const view = cellView(game, index)
  const count = game.counts[index] ?? 0
  const what: Record<CellView, string> = {
    hidden: 'hidden',
    flag: 'flagged',
    number: count === 0 ? 'clear' : `${count} ${count === 1 ? 'mine' : 'mines'} nearby`,
    mine: 'mine',
    exploded: 'mine, exploded',
    wrongFlag: 'flagged, no mine',
  }
  return `${where}, ${what[view]}`
}

/** Moves keyboard focus with the arrow keys, stopping at the edges. */
export function moveFocus(index: number, key: string, rows: number, cols: number): number {
  const r = Math.floor(index / cols)
  const c = index % cols
  switch (key) {
    case 'ArrowUp':
      return r > 0 ? index - cols : index
    case 'ArrowDown':
      return r < rows - 1 ? index + cols : index
    case 'ArrowLeft':
      return c > 0 ? index - 1 : index
    case 'ArrowRight':
      return c < cols - 1 ? index + 1 : index
    case 'Home':
      return r * cols
    case 'End':
      return r * cols + cols - 1
    default:
      return index
  }
}
