import { Users } from 'lucide-react'
import { PlayerCard } from '../../shared/PlayerCard'
import type { GameSeat } from '../../types'

interface LadderSeatProps {
  seat: GameSeat
  me: string
  turn: number
  readOnly: boolean
  compact?: boolean
}

/** Cooperative seat card: no score, just whose turn it is to add the next rung. */
export function LadderSeat({ seat, me, turn, readOnly, compact }: Readonly<LadderSeatProps>) {
  const active = !readOnly && turn === seat.seat
  return (
    <PlayerCard
      seat={seat}
      isMe={seat.id === me}
      active={active}
      compact={compact}
      badge={
        active ? (
          <small className="duelBadge ready">Choosing a word…</small>
        ) : (
          <small className="muted duelBadge">
            <Users size={12} aria-hidden /> Teammate
          </small>
        )
      }
    />
  )
}
