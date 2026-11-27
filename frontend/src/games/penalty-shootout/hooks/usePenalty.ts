import { useEffect, useRef, useState } from 'react'
import { TIMING } from '../../../config/timing'
import { playSound } from '../../../services/sound'
import type { GameScreenProps } from '../../types'
import { NO_CHOICE, ZONE_MOVE, type Kick, type PenaltyBoard, type Role } from '../types'

function promptFor(locked: boolean, role: Role): string {
  if (locked) return 'Choice locked. Waiting for your opponent.'
  if (role === 'Shooter') return 'Aim your shot'
  return 'Choose your dive'
}

function historyOf(board: PenaltyBoard): Kick[] {
  if (board.history) return board.history
  return board.lastKick ? [board.lastKick] : []
}

/** True for a short period after each new kick so the reveal animation can play. */
function useReveal(kickCount: number, lastKick: Kick | undefined): boolean {
  const [revealing, setRevealing] = useState(false)
  const latestKick = useRef(lastKick)
  latestKick.current = lastKick
  useEffect(() => {
    const kick = latestKick.current
    if (kickCount === 0 || !kick) return undefined
    setRevealing(true)
    playSound(kick.goal ? 'goal' : 'save')
    const timer = window.setTimeout(() => setRevealing(false), TIMING.kickRevealMs)
    return () => window.clearTimeout(timer)
  }, [kickCount])
  return revealing
}

/** Shared Penalty Shootout state for both presentations. */
export function usePenalty({ view, readOnly, busy, send }: GameScreenProps) {
  const board = view.board as PenaltyBoard
  const role: Role = view.turn === view.seat ? 'Shooter' : 'Goalkeeper'
  const history = historyOf(board)
  const lastKick = history.at(-1) ?? board.lastKick ?? undefined
  const [pick, setPick] = useState({ round: view.round, zone: NO_CHOICE })
  const myPick = pick.round === view.round ? pick.zone : NO_CHOICE
  const revealing = useReveal(history.length, lastKick)

  const choose = (zone: number) => {
    setPick({ round: view.round, zone })
    send({ kind: ZONE_MOVE, value: zone })
  }

  return {
    role,
    myPick,
    choose,
    canChoose: !board.locked && !readOnly && !busy,
    prompt: promptFor(board.locked, role),
    opponentLocked: board.opponentLocked ?? false,
    history,
    lastKick,
    kickCount: history.length,
    revealing,
    suddenDeath: board.suddenDeath ?? false,
    attempts: view.settings.attempts,
    scores: view.scores,
    shooterSeat: view.turn,
    round: view.round,
  }
}

export type PenaltyModel = ReturnType<typeof usePenalty>
