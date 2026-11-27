import { Avatar } from '../../../components/common/Avatar'
import type { GameSeat } from '../../types'
import type { PenaltyModel } from '../hooks/usePenalty'
import type { Kick } from '../types'

function attemptClass(kick: Kick | undefined): string {
  if (!kick) return 'attempt'
  return kick.goal ? 'attempt scored' : 'attempt missed'
}

function attemptLabel(kick: Kick | undefined): string {
  if (!kick) return 'Not taken'
  return kick.goal ? 'Goal' : 'No goal'
}

function AttemptDots({ kicks, regulation }: Readonly<{ kicks: Kick[]; regulation: number }>) {
  const slots = Array.from({ length: Math.max(regulation, kicks.length) }, (_, index) => index)
  return (
    <ol className="attempts">
      {slots.map((slot) => (
        <li
          key={slot}
          className={attemptClass(kicks[slot])}
          aria-label={`Kick ${slot + 1}: ${attemptLabel(kicks[slot])}`}
        />
      ))}
    </ol>
  )
}

interface ScoreboardProps {
  model: PenaltyModel
  seats: GameSeat[]
  me: string
  compact?: boolean
}

export function Scoreboard({ model, seats, me, compact = false }: Readonly<ScoreboardProps>) {
  return (
    <section className={compact ? 'scoreboard compact' : 'scoreboard'} aria-label="Scoreboard">
      {seats.map((seat) => (
        <div key={seat.id} className={model.shooterSeat === seat.seat ? 'scoreRow shooting' : 'scoreRow'}>
          <Avatar name={seat.name} avatar={seat.avatar} size="sm" online={seat.online} />
          <b className="scoreName">
            {seat.name}
            {seat.id === me && <small> · you</small>}
          </b>
          <AttemptDots
            kicks={model.history.filter((kick) => kick.shooter === seat.seat)}
            regulation={model.attempts}
          />
          <strong className="scoreValue">{model.scores[seat.seat] ?? 0}</strong>
        </div>
      ))}
    </section>
  )
}
