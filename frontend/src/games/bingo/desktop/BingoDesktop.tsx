import { TimerPill } from '../../../components/common/TimerPill'
import type { GameScreenProps } from '../../types'
import { BingoGrid } from '../components/BingoGrid'
import { CalledNumbers } from '../components/CalledNumbers'
import { LetterBar } from '../components/LetterBar'
import { OpponentProgress } from '../components/OpponentProgress'
import { SetupControls } from '../components/SetupControls'
import { useBingo } from '../hooks/useBingo'

/** Desktop: personal board in the centre, opponents on the left, called-number history on the right. */
export default function BingoDesktop(props: Readonly<GameScreenProps>) {
  const model = useBingo(props)
  return (
    <div className="bingoDesktop">
      <aside className="bingoSide">
        <h3>Opponents</h3>
        <OpponentProgress seats={props.seats} me={props.me} turn={props.view.turn} scores={model.scores} />
      </aside>
      <div className="bingoCenter">
        <div className="gameStatus">
          <b>{model.status}</b>
          {!model.setup && !props.readOnly && <TimerPill seconds={props.secondsLeft} />}
        </div>
        <LetterBar lines={model.myLines} />
        <BingoGrid model={model} />
        {model.setup && !props.readOnly && (
          <SetupControls
            model={model}
            seconds={props.secondsLeft}
            players={props.seats.length}
            busy={props.busy}
          />
        )}
      </div>
      <aside className="bingoSide">
        <CalledNumbers order={model.calledOrder} variant="panel" />
      </aside>
    </div>
  )
}
