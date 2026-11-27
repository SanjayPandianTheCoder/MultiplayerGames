import { useMemo, useState } from 'react'
import { turnText } from '../../shared/turn'
import type { GameScreenProps } from '../../types'
import { BINGO_MOVES, type BingoBoard } from '../types'

const NO_SELECTION = -1

function swap(cells: number[], a: number, b: number): number[] {
  const copy = [...cells]
  ;[copy[a], copy[b]] = [copy[b], copy[a]]
  return copy
}

function setupMessage(locked: boolean): string {
  if (locked) return 'Board locked. Waiting for the other players.'
  return 'Tap two squares to swap their numbers, then confirm your board.'
}

/** Board arrangement during setup: tap two cells to swap them. */
interface DraftState {
  source: string
  draft: number[]
  selected: number
}

function useDraft(cells: number[]) {
  const source = cells.join(',')
  const [state, setState] = useState<DraftState>({ source, draft: cells, selected: NO_SELECTION })
  // Reset during render when the server board changes (e.g. after Shuffle), per React's guidance
  // for deriving state from props.
  if (state.source !== source) setState({ source, draft: cells, selected: NO_SELECTION })
  const tap = (index: number) => {
    setState((current) => {
      if (current.selected === NO_SELECTION) return { ...current, selected: index }
      return { ...current, draft: swap(current.draft, index, current.selected), selected: NO_SELECTION }
    })
  }
  return { draft: state.draft, selected: state.selected, tap }
}

/** Shared Bingo state for both presentations. */
export function useBingo({ view, seats, readOnly, busy, send }: GameScreenProps) {
  const board = view.board as BingoBoard
  const mySeat = view.seat
  const setup = view.turn < 0
  const locked = board.confirmed[mySeat] ?? false
  const myTurn = !setup && view.turn === mySeat && !readOnly
  const { draft, selected, tap } = useDraft(board.cells)
  const called = useMemo(() => new Set(board.called), [board.called])
  const lineCells = useMemo(() => new Set((board.lines ?? []).flat()), [board.lines])

  const pressCell = (index: number) => {
    if (setup) {
      tap(index)
      return
    }
    send({ kind: BINGO_MOVES.call, value: board.cells[index] })
  }

  const cellDisabled = (index: number): boolean => {
    if (readOnly || busy) return true
    if (setup) return locked
    return !myTurn || called.has(board.cells[index])
  }

  return {
    setup,
    locked,
    myTurn,
    cells: setup ? draft : board.cells,
    selected,
    called,
    calledOrder: board.called,
    lastCalled: board.called.at(-1),
    lineCells,
    myLines: view.scores[mySeat] ?? 0,
    scores: view.scores,
    pressCell,
    cellDisabled,
    shuffle: () => send({ kind: BINGO_MOVES.shuffle }),
    confirm: () => send({ kind: BINGO_MOVES.confirm, board: draft }),
    confirmedCount: board.confirmed.filter(Boolean).length,
    status: setup ? setupMessage(locked) : turnText(view.turn, mySeat, seats, readOnly),
  }
}

export type BingoModel = ReturnType<typeof useBingo>
