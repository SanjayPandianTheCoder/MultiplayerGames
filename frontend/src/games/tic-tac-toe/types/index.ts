export type Mark = 'X' | 'O'

/** Projection from the tic-tac-toe engine (ARCHITECTURE.md). */
export interface GridBoard {
  /** 0 = empty, 1 = seat 0, 2 = seat 1. */
  cells: number[]
  starter: number
  line: number[]
  symbols?: Mark[]
}

export const CELL_KIND = 'cell'
