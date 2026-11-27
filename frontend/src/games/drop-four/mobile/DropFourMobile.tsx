import { TimerPill } from '../../../components/common/TimerPill'
import { RoundBanner } from '../../shared/RoundBanner'
import type { GameScreenProps } from '../../types'
import { Grid } from '../components/Grid'
import { SeatCard } from '../components/SeatCard'
import { useDropFour } from '../hooks/useDropFour'

/** Mobile: compact player cards, the grid, then status. Tap a column to aim and tap it again to drop. */
export default function DropFourMobile(props: Readonly<GameScreenProps>) {
  const model = useDropFour(props)
  const hint = model.myTurn && model.aim !== null ? 'Tap the column again to drop' : model.seriesLabel
  return (
    <div className="dropMobile">
      <div className="seatRow">
        {props.seats.map((seat) => (
          <SeatCard key={seat.id} model={model} seat={seat} me={props.me} turn={props.view.turn} compact />
        ))}
      </div>
      <div className="boardStage">
        <Grid model={model} confirmTap />
        <RoundBanner text={`Round ${model.round}`} trigger={model.round} />
      </div>
      <div className="gameStatus mobileControls">
        <div>
          <b>{model.status}</b>
          <small className="muted">{hint}</small>
        </div>
        {!props.readOnly && <TimerPill seconds={props.secondsLeft} />}
      </div>
    </div>
  )
}
