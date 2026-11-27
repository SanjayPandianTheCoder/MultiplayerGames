import { PlayerCard } from '../../shared/PlayerCard'
import type { GameSeat } from '../../types'
import { symbolForSeat, type TicTacToeModel } from '../hooks/useTicTacToe'

interface SeatCardProps {
  model: TicTacToeModel
  seat: GameSeat
  me: string
  turn: number
  compact?: boolean
}

export function SeatCard({ model, seat, me, turn, compact }: Readonly<SeatCardProps>) {
  const symbol = symbolForSeat(model.board, seat.seat)
  return (
    <PlayerCard
      seat={seat}
      isMe={seat.id === me}
      active={turn === seat.seat}
      compact={compact}
      score={model.scores[seat.seat] ?? 0}
      badge={
        <span className={`symbolBadge mark${symbol}`} aria-label={`Plays ${symbol}`}>
          {symbol}
        </span>
      }
    />
  )
}
