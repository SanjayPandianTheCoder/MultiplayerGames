import { shuffle, type Random } from '../random'

/** 81 cells in row order. 0 is an empty cell, 1–9 a digit. */
export type Grid = number[]

export type Difficulty = 'easy' | 'medium' | 'hard'

export const SIZE = 9
export const CELLS = SIZE * SIZE

/** How many givens each difficulty aims for. Hard may stop above its target when no clue can be removed. */
export const CLUE_TARGETS: Record<Difficulty, number> = { easy: 40, medium: 32, hard: 26 }

const ALL = 0b1111111110 // bits 1..9

export const rowOf = (index: number) => Math.floor(index / SIZE)
export const colOf = (index: number) => index % SIZE
export const boxOf = (index: number) => Math.floor(rowOf(index) / 3) * 3 + Math.floor(colOf(index) / 3)

/** Every cell sharing a row, column or box with `index`, excluding the cell itself. */
export const PEERS: readonly (readonly number[])[] = Array.from({ length: CELLS }, (_, index) => {
  const peers: number[] = []
  for (let other = 0; other < CELLS; other++) {
    if (other === index) continue
    if (rowOf(other) === rowOf(index) || colOf(other) === colOf(index) || boxOf(other) === boxOf(index))
      peers.push(other)
  }
  return peers
})

function bitCount(mask: number): number {
  let count = 0
  for (let m = mask; m; m &= m - 1) count++
  return count
}

function digitsOf(mask: number): number[] {
  const digits: number[] = []
  for (let digit = 1; digit <= SIZE; digit++) if (mask & (1 << digit)) digits.push(digit)
  return digits
}

/** Row, column and box masks of the digits already used. Returns null when the grid breaks a rule. */
function usedMasks(grid: readonly number[]) {
  const rows = new Array<number>(SIZE).fill(0)
  const cols = new Array<number>(SIZE).fill(0)
  const boxes = new Array<number>(SIZE).fill(0)
  for (let index = 0; index < CELLS; index++) {
    const digit = grid[index]
    if (!digit) continue
    const bit = 1 << digit
    const r = rowOf(index)
    const c = colOf(index)
    const b = boxOf(index)
    if ((rows[r] | cols[c] | boxes[b]) & bit) return null
    rows[r] |= bit
    cols[c] |= bit
    boxes[b] |= bit
  }
  return { rows, cols, boxes }
}

/**
 * Depth-first search that always branches on the empty cell with the fewest candidates. `visit` is called with
 * each complete grid and returns true to stop. `order` can shuffle the candidates, e.g. to build a random grid.
 */
function search(
  grid: number[],
  visit: (grid: number[]) => boolean,
  order: (digits: number[]) => number[] = (digits) => digits,
): void {
  const masks = usedMasks(grid)
  if (!masks) return
  const { rows, cols, boxes } = masks
  const step = (): boolean => {
    let best = -1
    let bestMask = 0
    let bestCount = 10
    for (let index = 0; index < CELLS; index++) {
      if (grid[index]) continue
      const mask = ALL & ~(rows[rowOf(index)] | cols[colOf(index)] | boxes[boxOf(index)])
      const count = bitCount(mask)
      if (count === 0) return false
      if (count < bestCount) {
        best = index
        bestMask = mask
        bestCount = count
        if (count === 1) break
      }
    }
    if (best === -1) return visit(grid)
    const r = rowOf(best)
    const c = colOf(best)
    const b = boxOf(best)
    for (const digit of order(digitsOf(bestMask))) {
      const bit = 1 << digit
      grid[best] = digit
      rows[r] |= bit
      cols[c] |= bit
      boxes[b] |= bit
      const stop = step()
      rows[r] &= ~bit
      cols[c] &= ~bit
      boxes[b] &= ~bit
      grid[best] = 0
      if (stop) return true
    }
    return false
  }
  step()
}

/** Number of solutions, counting no further than `limit` (2 is enough to tell unique from ambiguous). */
export function countSolutions(grid: readonly number[], limit = 2): number {
  let count = 0
  search([...grid], () => ++count >= limit)
  return count
}

/** The first solution found, or null when the grid can't be completed. */
export function solve(grid: readonly number[]): Grid | null {
  let found: Grid | null = null
  search([...grid], (complete) => {
    found = [...complete]
    return true
  })
  return found
}

/** A random complete, valid grid. */
export function generateSolution(random: Random): Grid {
  let found: Grid | null = null
  search(
    new Array<number>(CELLS).fill(0),
    (complete) => {
      found = [...complete]
      return true
    },
    (digits) => shuffle(digits, random),
  )
  if (!found) throw new Error('Could not build a grid')
  return found
}

export interface Puzzle {
  /** Givens, with 0 for cells the player fills. */
  puzzle: Grid
  solution: Grid
}

/**
 * Builds a random solution and removes clues in random order, keeping each removal only while the puzzle still
 * has exactly one solution, until the difficulty's clue target is reached.
 */
export function generatePuzzle(difficulty: Difficulty, random: Random): Puzzle {
  const solution = generateSolution(random)
  const puzzle = [...solution]
  const target = CLUE_TARGETS[difficulty]
  let clues = CELLS
  for (const index of shuffle(
    Array.from({ length: CELLS }, (_, i) => i),
    random,
  )) {
    if (clues <= target) break
    const digit = puzzle[index]
    puzzle[index] = 0
    if (countSolutions(puzzle, 2) === 1) clues--
    else puzzle[index] = digit
  }
  return { puzzle, solution }
}

/** True for every filled cell whose digit repeats in its row, column or box. */
export function findConflicts(grid: readonly number[]): boolean[] {
  return grid.map((digit, index) => digit !== 0 && PEERS[index].some((peer) => grid[peer] === digit))
}

/** Complete and breaking no rule. */
export function isSolved(grid: readonly number[]): boolean {
  return grid.every((digit) => digit !== 0) && findConflicts(grid).every((conflict) => !conflict)
}

/** True when `grid` is a complete valid solution. */
export function isValidSolution(grid: readonly number[]): boolean {
  return grid.length === CELLS && grid.every((d) => d >= 1 && d <= SIZE) && isSolved(grid)
}

// ---------- Play state ----------

interface Snapshot {
  values: Grid
  /** Pencil notes per cell as a bitmask of digits (bit n = digit n). */
  notes: number[]
}

export interface PlayState extends Snapshot {
  /** Givens can't be changed. */
  given: boolean[]
  history: Snapshot[]
}

const HISTORY_LIMIT = 300

export function startPlay(puzzle: readonly number[]): PlayState {
  return {
    values: [...puzzle],
    notes: new Array<number>(CELLS).fill(0),
    given: puzzle.map((digit) => digit !== 0),
    history: [],
  }
}

function commit(state: PlayState, values: Grid, notes: number[]): PlayState {
  const history = [...state.history, { values: state.values, notes: state.notes }].slice(-HISTORY_LIMIT)
  return { ...state, values, notes, history }
}

/** Puts a digit in a cell (typing the same digit again clears it) and drops that digit from its peers' notes. */
export function placeDigit(state: PlayState, index: number, digit: number): PlayState {
  if (state.given[index]) return state
  const values = [...state.values]
  const notes = [...state.notes]
  if (values[index] === digit) {
    values[index] = 0
  } else {
    values[index] = digit
    notes[index] = 0
    for (const peer of PEERS[index]) notes[peer] &= ~(1 << digit)
  }
  return commit(state, values, notes)
}

/** Adds or removes a pencil note. Cells holding a digit keep their digit and ignore notes. */
export function toggleNote(state: PlayState, index: number, digit: number): PlayState {
  if (state.given[index] || state.values[index] !== 0) return state
  const notes = [...state.notes]
  notes[index] ^= 1 << digit
  return commit(state, state.values, notes)
}

/** Clears a cell's digit, or its notes when it has no digit. */
export function eraseCell(state: PlayState, index: number): PlayState {
  if (state.given[index]) return state
  if (state.values[index] !== 0) {
    const values = [...state.values]
    values[index] = 0
    return commit(state, values, state.notes)
  }
  if (state.notes[index] === 0) return state
  const notes = [...state.notes]
  notes[index] = 0
  return commit(state, state.values, notes)
}

export function undo(state: PlayState): PlayState {
  const previous = state.history.at(-1)
  if (!previous) return state
  return { ...state, ...previous, history: state.history.slice(0, -1) }
}

export function noteDigits(mask: number): number[] {
  return digitsOf(mask)
}

function joinList(items: readonly (string | number)[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

/** Screen-reader label, e.g. "Row 3, column 5, notes 2 and 5". */
export function cellLabel(state: PlayState, index: number, conflict: boolean): string {
  const where = `Row ${rowOf(index) + 1}, column ${colOf(index) + 1}`
  const digit = state.values[index]
  let what: string
  if (state.given[index]) what = `given ${digit}`
  else if (digit) what = String(digit)
  else if (state.notes[index]) what = `notes ${joinList(noteDigits(state.notes[index]))}`
  else what = 'empty'
  return `${where}, ${what}${conflict ? ', conflict' : ''}`
}

/** Moves a selection with the arrow keys, wrapping around the edges. */
export function moveSelection(index: number, key: string): number {
  const r = rowOf(index)
  const c = colOf(index)
  switch (key) {
    case 'ArrowUp':
      return ((r + SIZE - 1) % SIZE) * SIZE + c
    case 'ArrowDown':
      return ((r + 1) % SIZE) * SIZE + c
    case 'ArrowLeft':
      return r * SIZE + ((c + SIZE - 1) % SIZE)
    case 'ArrowRight':
      return r * SIZE + ((c + 1) % SIZE)
    default:
      return index
  }
}
