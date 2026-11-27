import type { ReactNode } from 'react'
import { WifiOff } from 'lucide-react'
import { Avatar } from '../../components/common/Avatar'
import type { GameSeat } from '../types'

interface PlayerCardProps {
  seat: GameSeat
  isMe: boolean
  active: boolean
  score?: ReactNode
  badge?: ReactNode
  compact?: boolean
}

function connectionNote(seat: GameSeat): string {
  if (seat.eliminated) return 'Left the match'
  if (!seat.online) return 'Reconnecting…'
  return ''
}

/** Seat card used by every game: avatar, name, turn highlight, connection state and score. */
export function PlayerCard({ seat, isMe, active, score, badge, compact = false }: Readonly<PlayerCardProps>) {
  const note = connectionNote(seat)
  const classes = [
    'playerCard',
    active ? 'active' : '',
    compact ? 'compact' : '',
    seat.eliminated ? 'out' : '',
  ]
  return (
    <section className={classes.join(' ').trim()} aria-label={`${seat.name}${isMe ? ' (you)' : ''}`}>
      <Avatar
        name={seat.name}
        avatar={seat.avatar}
        size={compact ? 'sm' : 'lg'}
        online={seat.online}
        active={active}
      />
      <div className="playerCardText">
        <b>
          {seat.name}
          {isMe && <small> · you</small>}
        </b>
        {note && (
          <small className="warn">
            <WifiOff size={12} aria-hidden /> {note}
          </small>
        )}
        {badge}
      </div>
      {score !== undefined && <strong className="playerScore">{score}</strong>}
    </section>
  )
}
