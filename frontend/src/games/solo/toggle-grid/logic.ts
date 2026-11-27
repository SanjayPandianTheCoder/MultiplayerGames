import { dailyRandom, type Random } from '../random'

/** Row-major cells; true is a lit cell. */
export type Lights = readonly boolean[]

export interface Puzzle {
  size: number
  lights: boolean[]
  /** Fewest taps that solve the puzzle. */
  minimum: number
}

/** The cell itself plus the cells directly above, below, left and right of it that exist. */
export function neighbourhood(size: number, index: number): number[] {
  const row = Math.floor(index / size)
  const col = index % size
  const cells = [index]
  if (row > 0) cells.push(index - size)
  if (row < size - 1) cells.push(index + size)
  if (col > 0) cells.push(index - 1)
  if (col < size - 1) cells.push(index + 1)
  return cells
}

/** One tap: flips the chosen cell and its orthogonal neighbours. */
export function toggle(lights: Lights, size: number, index: number): boolean[] {
  const next = [...lights]
  for (const cell of neighbourhood(size, index)) next[cell] = !next[cell]
  return next
}

export function applyTaps(lights: Lights, size: number, taps: readonly number[]): boolean[] {
  return taps.reduce<boolean[]>((board, tap) => toggle(board, size, tap), [...lights])
}

export function isSolved(lights: Lights): boolean {
  return lights.every((lit) => !lit)
}

export function litCount(lights: Lights): number {
  return lights.filter(Boolean).length
}

/** Nullspaces larger than this are not searched exhaustively (never the case up to 5×5). */
const MAX_FREE = 16

interface Reduced {
  /** Augmented rows in reduced row echelon form; the last entry is the right-hand side. */
  rows: number[][]
  /** Pivot column of each leading row. */
  pivots: number[]
  /** Columns without a pivot: taps that can be chosen freely. */
  free: number[]
}

/**
 * Gaussian elimination over GF(2) for "which taps turn these lights off". Tapping is its own inverse and the
 * order doesn't matter, so the puzzle is the linear system A·x = b where A[j][i] is 1 when tapping i flips j.
 */
function reduce(lights: Lights, size: number): Reduced {
  const n = size * size
  const rows = Array.from({ length: n }, (_, j) => {
    const row = Array<number>(n + 1).fill(0)
    for (const i of neighbourhood(size, j)) row[i] = 1
    row[n] = lights[j] ? 1 : 0
    return row
  })
  const pivots: number[] = []
  let r = 0
  for (let c = 0; c < n && r < n; c++) {
    let p = r
    while (p < n && rows[p][c] === 0) p++
    if (p === n) continue
    ;[rows[r], rows[p]] = [rows[p], rows[r]]
    for (let k = 0; k < n; k++) {
      if (k !== r && rows[k][c] === 1) {
        for (let m = 0; m <= n; m++) rows[k][m] ^= rows[r][m]
      }
    }
    pivots.push(c)
    r++
  }
  const pivotSet = new Set(pivots)
  const free = Array.from({ length: n }, (_, c) => c).filter((c) => !pivotSet.has(c))
  return { rows, pivots, free }
}

/**
 * The fewest taps that turn every light off, as sorted cell indices, or null when the board can't be solved.
 * Boards whose system is singular (4×4 and 5×5 have a nullspace) have several solutions; every combination of
 * the free taps is tried and the shortest wins.
 */
export function solve(lights: Lights, size: number): number[] | null {
  const n = size * size
  const { rows, pivots, free } = reduce(lights, size)
  for (let k = pivots.length; k < n; k++) if (rows[k][n] === 1) return null
  const choices = free.length <= MAX_FREE ? 1 << free.length : 1
  let best: number[] | null = null
  for (let mask = 0; mask < choices; mask++) {
    const x = Array<number>(n).fill(0)
    free.forEach((col, bit) => (x[col] = (mask >> bit) & 1))
    pivots.forEach((col, r) => {
      let value = rows[r][n]
      for (const f of free) if (rows[r][f] === 1 && x[f] === 1) value ^= 1
      x[col] = value
    })
    const taps = x.flatMap((on, i) => (on ? [i] : []))
    if (!best || taps.length < best.length) best = taps
  }
  return best
}

/** A basis of tap patterns that change nothing (the nullspace). Empty when every board has one solution. */
export function quietPatterns(size: number): number[][] {
  const n = size * size
  const { rows, pivots, free } = reduce(Array<boolean>(n).fill(false), size)
  return free.map((f) => {
    const taps = new Set([f])
    pivots.forEach((col, r) => {
      if (rows[r][f] === 1) taps.add(col)
    })
    return [...taps].sort((a, b) => a - b)
  })
}

/**
 * A solvable puzzle: starts from all lights off and applies random taps, so a solution always exists. Boards
 * that are already off, or solvable in fewer taps than the grid's width, are thrown away and drawn again.
 */
export function generatePuzzle(size: number, random: Random): Puzzle {
  const n = size * size
  for (;;) {
    let lights = Array<boolean>(n).fill(false)
    for (let i = 0; i < n; i++) if (random() < 0.5) lights = toggle(lights, size, i)
    if (isSolved(lights)) continue
    const minimum = solve(lights, size)?.length ?? 0
    if (minimum >= size) return { size, lights, minimum }
  }
}

export const DAILY_SIZE = 5

/** Today's shared puzzle: the same 5×5 board for every player on a given date. */
export function dailyPuzzle(date: string): Puzzle {
  return generatePuzzle(DAILY_SIZE, dailyRandom('toggle-grid', date))
}

/** Index reached by an arrow key from `index`, staying inside the grid. */
export function stepFocus(size: number, index: number, key: string): number {
  const row = Math.floor(index / size)
  const col = index % size
  switch (key) {
    case 'ArrowUp':
      return row > 0 ? index - size : index
    case 'ArrowDown':
      return row < size - 1 ? index + size : index
    case 'ArrowLeft':
      return col > 0 ? index - 1 : index
    case 'ArrowRight':
      return col < size - 1 ? index + 1 : index
    case 'Home':
      return row * size
    case 'End':
      return row * size + size - 1
    default:
      return index
  }
}
