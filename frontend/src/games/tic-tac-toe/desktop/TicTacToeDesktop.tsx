import { TimerPill } from '../../../components/common/TimerPill'
import { RoundBanner } from '../../shared/RoundBanner'
import type { GameScreenProps } from '../../types'
import { Board } from '../components/Board'
import { SeatCard } from '../components/SeatCard'
import { useTicTacToe } from '../hooks/useTicTacToe'

/** Desktop: large centred board with a player card on either side. */
export default function TicTacToeDesktop(props: Readonly<GameScreenProps>) {
  const model = useTicTacToe(props)
  const [left, right] = props.seats
  return (
    <div className="tttDesktop">
      <div className="gameStatus">
        <b>{model.status}</b>
        <span className="muted">{model.seriesLabel}</span>
        {!props.readOnly && <TimerPill seconds={props.secondsLeft} />}
      </div>
      <div className="tttArena">
        {left && <SeatCard model={model} seat={left} me={props.me} turn={props.view.turn} />}
        <div className="boardStage">
          <Board model={model} />
          <RoundBanner text={`Round ${model.round}`} trigger={model.round} />
        </div>
        {right && <SeatCard model={model} seat={right} me={props.me} turn={props.view.turn} />}
      </div>
    </div>
  )
}
