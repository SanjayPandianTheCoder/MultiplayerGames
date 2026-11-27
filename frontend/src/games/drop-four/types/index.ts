/** Projection from the drop-four engine (ARCHITECTURE.md). */
export interface DropBoard {
  /** Row-major, row 0 at the top. 0 = empty, 1 = seat 0, 2 = seat 1. */
  cells: number[]
  columns: number
  rows: number
  starter: number
  /** Winning cells (four or more in a line), or empty. */
  line: number[]
  /** The most recently filled cell, or -1. */
  lastCell: number
  columnsFull: boolean[]
}

export const DROP_KIND = 'drop'

/** Disc colour names per seat, used for labels; colours themselves live in drop-four.css. */
export const DISC_NAMES = ['Coral', 'Sky'] as const

/** The row a disc dropped into `column` would land in, or -1 when the column is full. */
export function landingRow(board: Pick<DropBoard, 'cells' | 'columns' | 'rows'>, column: number): number {
  for (let row = board.rows - 1; row >= 0; row--) {
    if (board.cells[row * board.columns + column] === 0) return row
  }
  return -1
}

/** How many discs a column holds. */
export function columnCount(board: Pick<DropBoard, 'cells' | 'columns' | 'rows'>, column: number): number {
  let count = 0
  for (let row = 0; row < board.rows; row++) {
    if (board.cells[row * board.columns + column] !== 0) count++
  }
  return count
}
