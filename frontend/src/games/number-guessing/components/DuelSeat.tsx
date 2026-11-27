import { Check, Hourglass } from 'lucide-react'
import { PlayerCard } from '../../shared/PlayerCard'
import type { GameSeat } from '../../types'
import { CODE_LENGTH } from '../types'
import type { NumberGuessingModel } from '../hooks/useNumberGuessing'

interface DuelSeatProps {
  model: NumberGuessingModel
  seat: GameSeat
  me: string
  turn: number
  compact?: boolean
}

function SetupBadge({ locked }: Readonly<{ locked: boolean }>) {
  return locked ? (
    <small className="duelBadge ready">
      <Check size={12} aria-hidden /> Secret locked
    </small>
  ) : (
    <small className="duelBadge">
      <Hourglass size={12} aria-hidden /> Choosing a secret…
    </small>
  )
}

/** Player card showing setup readiness, then the best digits-in-place reached so far. */
export function DuelSeat({ model, seat, me, turn, compact }: Readonly<DuelSeatProps>) {
  const setup = model.phase === 'setup'
  return (
    <PlayerCard
      seat={seat}
      isMe={seat.id === me}
      active={!setup && turn === seat.seat && model.phase !== 'finished'}
      compact={compact}
      score={setup ? undefined : `${model.best(seat.seat)}/${CODE_LENGTH}`}
      badge={
        setup ? (
          <SetupBadge locked={model.isLockedSeat(seat.seat)} />
        ) : (
          <small className="muted">Best match</small>
        )
      }
    />
  )
}
