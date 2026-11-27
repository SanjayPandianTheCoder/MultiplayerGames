import { TimerPill } from '../../../components/common/TimerPill'
import { RoundBanner } from '../../shared/RoundBanner'
import type { GameScreenProps } from '../../types'
import { Grid } from '../components/Grid'
import { SeatCard } from '../components/SeatCard'
import { useDropFour } from '../hooks/useDropFour'

/** Desktop: the grid in the centre with a player card on either side. Hover aims, click drops. */
export default function DropFourDesktop(props: Readonly<GameScreenProps>) {
  const model = useDropFour(props)
  const [left, right] = props.seats
  return (
    <div className="dropDesktop">
      <div className="gameStatus">
        <b>{model.status}</b>
        <span className="muted">{model.seriesLabel}</span>
        {!props.readOnly && <TimerPill seconds={props.secondsLeft} />}
      </div>
      <div className="tttArena">
        {left && <SeatCard model={model} seat={left} me={props.me} turn={props.view.turn} />}
        <div className="boardStage">
          <Grid model={model} />
          <RoundBanner text={`Round ${model.round}`} trigger={model.round} />
        </div>
        {right && <SeatCard model={model} seat={right} me={props.me} turn={props.view.turn} />}
      </div>
    </div>
  )
}
