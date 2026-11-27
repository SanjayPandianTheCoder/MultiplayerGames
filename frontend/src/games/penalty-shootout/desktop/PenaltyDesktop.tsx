import { PlayerCard } from '../../shared/PlayerCard'
import type { GameScreenProps } from '../../types'
import { RoleBar, SuddenDeathBanner } from '../components/RoleBar'
import { Scoreboard } from '../components/Scoreboard'
import { Stadium } from '../components/Stadium'
import { usePenalty } from '../hooks/usePenalty'

function roleOf(seat: number, shooterSeat: number): string {
  return seat === shooterSeat ? 'Shooter' : 'Goalkeeper'
}

/** Desktop: large stadium with player statistics and match information in a side panel. */
export default function PenaltyDesktop(props: Readonly<GameScreenProps>) {
  const model = usePenalty(props)
  return (
    <div className="penaltyDesktop">
      <div className="penaltyMain">
        <SuddenDeathBanner active={model.suddenDeath} />
        <RoleBar model={model} seconds={props.secondsLeft} readOnly={props.readOnly} />
        <Stadium model={model} />
      </div>
      <aside className="penaltySide">
        <Scoreboard model={model} seats={props.seats} me={props.me} />
        {props.seats.map((seat) => (
          <PlayerCard
            key={seat.id}
            seat={seat}
            isMe={seat.id === props.me}
            active={seat.seat === model.shooterSeat}
            badge={<small className="muted">{roleOf(seat.seat, model.shooterSeat)}</small>}
          />
        ))}
        <p className="muted small">
          {model.attempts} penalties each{model.suddenDeath ? ' · sudden death in progress' : ''}
        </p>
      </aside>
    </div>
  )
}
