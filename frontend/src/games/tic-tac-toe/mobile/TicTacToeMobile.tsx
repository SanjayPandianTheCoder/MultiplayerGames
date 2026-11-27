import { TimerPill } from '../../../components/common/TimerPill'
import { RoundBanner } from '../../shared/RoundBanner'
import type { GameScreenProps } from '../../types'
import { Board } from '../components/Board'
import { SeatCard } from '../components/SeatCard'
import { useTicTacToe } from '../hooks/useTicTacToe'

/** Mobile: compact player cards above, board in the centre, turn and timer controls below. */
export default function TicTacToeMobile(props: Readonly<GameScreenProps>) {
  const model = useTicTacToe(props)
  return (
    <div className="tttMobile">
      <div className="seatRow">
        {props.seats.map((seat) => (
          <SeatCard key={seat.id} model={model} seat={seat} me={props.me} turn={props.view.turn} compact />
        ))}
      </div>
      <div className="boardStage">
        <Board model={model} />
        <RoundBanner text={`Round ${model.round}`} trigger={model.round} />
      </div>
      <div className="gameStatus mobileControls">
        <div>
          <b>{model.status}</b>
          <small className="muted">{model.seriesLabel}</small>
        </div>
        {!props.readOnly && <TimerPill seconds={props.secondsLeft} />}
      </div>
    </div>
  )
}
