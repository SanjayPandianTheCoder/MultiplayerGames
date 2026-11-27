import { useMemo, useState } from 'react'
import type { GameScreenProps } from '../../types'
import { checkWord, cleanWord, LADDER_MOVES, lettersInPlace, nextSteps, type LadderBoard } from '../types'

function statusText(readOnly: boolean, myTurn: boolean, partner: string): string {
  if (readOnly) return 'Puzzle finished'
  return myTurn ? 'Your turn: change one letter' : `Waiting for ${partner}`
}

/** Shared Word Ladder state for the desktop and mobile presentations. */
export function useWordLadder({ view, seats, readOnly, busy, send }: GameScreenProps) {
  const board = view.board as LadderBoard

  const partner = seats.find((seat) => seat.seat !== view.seat)?.name ?? 'your partner'
  const myTurn = !readOnly && view.turn === view.seat
  return useLadderInput(board, myTurn, partner, readOnly, busy, send)
}

export function useLadderInput(
  board: LadderBoard,
  myTurn: boolean,
  partner: string,
  readOnly: boolean,
  busy: boolean,
  send: GameScreenProps['send'],
) {
  const { chain, target, words } = board
  const current = chain.at(-1) ?? ''
  const [word, setWord] = useState('')
  const check = checkWord(word, current, words)
  const reachable = useMemo(() => new Set(nextSteps(words, current)), [words, current])

  const canType = myTurn && !busy
  const play = () => {
    if (!canType || !check.ok) return
    send({ kind: LADDER_MOVES.word, text: word })
    setWord('')
  }

  return {
    chain,
    target,
    words,
    current,
    partner,
    myTurn,
    finished: readOnly,
    word,
    setWord: (text: string) => setWord(cleanWord(text)),
    check,
    reachable,
    canType,
    canPlay: canType && check.ok,
    canUndo: canType && chain.length > 1,
    play,
    undo: () => send({ kind: LADDER_MOVES.undo }),
    moves: chain.length - 1,
    inPlace: lettersInPlace(current, target),
    status: statusText(readOnly, myTurn, partner),
  }
}

export type WordLadderModel = ReturnType<typeof useWordLadder>
