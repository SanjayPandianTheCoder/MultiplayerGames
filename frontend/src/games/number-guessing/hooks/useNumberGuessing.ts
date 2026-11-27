import { useState } from 'react'
import type { GameScreenProps } from '../../types'
import { bestFor, cleanCode, codeHint, DUEL_MOVES, isValidCode, type DuelBoard } from '../types'

export type DuelPhase = 'setup' | 'guessing' | 'finished'

function phaseOf(readOnly: boolean, turn: number): DuelPhase {
  if (readOnly) return 'finished'
  return turn < 0 ? 'setup' : 'guessing'
}

interface StatusInput {
  phase: DuelPhase
  locked: boolean
  myTurn: boolean
  finalReply: boolean
  opponent: string
}

function statusText({ phase, locked, myTurn, finalReply, opponent }: StatusInput): string {
  if (phase === 'finished') return 'Match finished'
  if (phase === 'setup')
    return locked ? 'Secret locked. Waiting for your opponent.' : 'Choose your secret number'
  if (finalReply)
    return myTurn ? 'Final reply: crack it to force a draw' : `You cracked it! ${opponent} gets a final reply`
  return myTurn ? `Your turn: guess ${opponent}'s number` : `${opponent} is guessing your number`
}

function hintText(phase: DuelPhase): string {
  if (phase === 'setup') return 'Pick a number from 1000 to 9999. Your opponent will try to crack it.'
  return 'Each guess reveals how many digits are in the right place, but not which ones.'
}

/** Shared Number Guessing state for the desktop and mobile presentations. */
export function useNumberGuessing({ view, seats, readOnly, busy, send }: GameScreenProps) {
  const board = view.board as DuelBoard
  const mySeat = view.seat
  const theirSeat = 1 - mySeat
  const opponent = seats[theirSeat]?.name ?? 'Opponent'
  const phase = phaseOf(readOnly, view.turn)
  const myTurn = phase === 'guessing' && view.turn === mySeat
  // Seat 0 guesses first; if they crack the code, seat 1 still gets one reply to level the match.
  const finalReply = phase === 'guessing' && (view.scores[0] ?? 0) > 0
  const [code, setCode] = useState('')

  const canEdit = !busy && (phase === 'setup' ? !board.locked : myTurn)
  const canSubmit = canEdit && isValidCode(code)

  const submit = () => {
    if (!canSubmit) return
    send({ kind: phase === 'setup' ? DUEL_MOVES.secret : DUEL_MOVES.guess, value: Number(code) })
    setCode('')
  }

  return {
    phase,
    mySeat,
    theirSeat,
    opponent,
    myTurn,
    finalReply,
    locked: board.locked,
    opponentLocked: board.opponentLocked,
    ownSecret: board.own,
    revealed: board.secrets,
    history: board.history,
    myGuesses: board.history.filter((guess) => guess.seat === mySeat),
    theirGuesses: board.history.filter((guess) => guess.seat === theirSeat),
    best: (seat: number) => bestFor(board.history, seat),
    isLockedSeat: (seat: number) => (seat === mySeat ? board.locked : board.opponentLocked),
    code,
    setCode: (text: string) => setCode(cleanCode(text)),
    hint: codeHint(code),
    canEdit,
    canSubmit,
    submit,
    status: statusText({ phase, locked: board.locked, myTurn, finalReply, opponent }),
    help: hintText(phase),
  }
}

export type NumberGuessingModel = ReturnType<typeof useNumberGuessing>
