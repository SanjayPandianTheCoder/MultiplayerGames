import { PlayerCard } from '../../shared/PlayerCard'
import type { GameSeat } from '../../types'
import type { DropFourModel } from '../hooks/useDropFour'
import { DISC_NAMES } from '../types'

interface SeatCardProps {
  model: DropFourModel
  seat: GameSeat
  me: string
  turn: number
  compact?: boolean
}

export function SeatCard({ model, seat, me, turn, compact }: Readonly<SeatCardProps>) {
  const color = DISC_NAMES[seat.seat] ?? DISC_NAMES[0]
  return (
    <PlayerCard
      seat={seat}
      isMe={seat.id === me}
      active={turn === seat.seat}
      compact={compact}
      score={model.scores[seat.seat] ?? 0}
      badge={
        <span className="dropBadge">
          <span className={`dropDisc seat${seat.seat}`} aria-hidden /> {color} discs
        </span>
      }
    />
  )
}
