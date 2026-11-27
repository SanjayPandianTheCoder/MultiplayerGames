/** Projection from the bingo engine: only the viewer's own board is ever included. */
export interface BingoBoard {
  cells: number[]
  confirmed: boolean[]
  called: number[]
  lines?: number[][]
}

export const BINGO_MOVES = {
  shuffle: 'shuffle',
  confirm: 'confirm',
  call: 'call',
} as const

export const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O']

/** Numbers 1–25 on a 5×5 board. */
export const BINGO_NUMBERS = 25
