import { PlayerCard } from '../../shared/PlayerCard'
import type { GameSeat } from '../../types'
import { LetterBar } from './LetterBar'

interface OpponentProgressProps {
  seats: GameSeat[]
  me: string
  turn: number
  scores: number[]
  compact?: boolean
}

/** Opponents' completed-line counts. Their boards are never sent to this client. */
export function OpponentProgress({
  seats,
  me,
  turn,
  scores,
  compact = false,
}: Readonly<OpponentProgressProps>) {
  const opponents = seats.filter((seat) => seat.id !== me)
  return (
    <div className={compact ? 'opponents compact' : 'opponents'}>
      {opponents.map((seat) => (
        <PlayerCard
          key={seat.id}
          seat={seat}
          isMe={false}
          active={turn === seat.seat}
          compact={compact}
          badge={<LetterBar lines={scores[seat.seat] ?? 0} size="sm" label={`${seat.name}'s progress`} />}
        />
      ))}
    </div>
  )
}
