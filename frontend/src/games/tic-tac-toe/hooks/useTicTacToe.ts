import { useCallback } from 'react'
import { turnText } from '../../shared/turn'
import type { GameScreenProps } from '../../types'
import { CELL_KIND, type GridBoard, type Mark } from '../types'

/** X always belongs to the round's starter; the server sends `symbols`, this is only a fallback. */
export function symbolForSeat(board: GridBoard, seat: number): Mark {
  const fromServer = board.symbols?.[seat]
  if (fromServer) return fromServer
  return seat === board.starter ? 'X' : 'O'
}

export function markForCell(board: GridBoard, value: number): Mark | '' {
  if (value === 0) return ''
  return symbolForSeat(board, value - 1)
}

/** Shared state for the desktop and mobile Tic Tac Toe presentations. */
export function useTicTacToe({ view, seats, readOnly, busy, send }: GameScreenProps) {
  const board = view.board as GridBoard
  const mySeat = view.seat
  const myTurn = view.turn === mySeat && !readOnly
  const bestOf = view.settings.bestOf
  const play = useCallback((index: number) => send({ kind: CELL_KIND, value: index }), [send])
  return {
    board,
    mySeat,
    myTurn,
    canPlay: (index: number) => myTurn && !busy && board.cells[index] === 0,
    play,
    bestOf,
    round: view.round,
    scores: view.scores,
    status: turnText(view.turn, mySeat, seats, readOnly),
    seriesLabel: bestOf > 1 ? `Best of ${bestOf} · Round ${view.round}` : 'Single match',
  }
}

export type TicTacToeModel = ReturnType<typeof useTicTacToe>
