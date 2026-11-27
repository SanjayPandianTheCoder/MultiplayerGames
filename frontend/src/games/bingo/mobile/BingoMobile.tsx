import { TimerPill } from '../../../components/common/TimerPill'
import type { GameScreenProps } from '../../types'
import { BingoGrid } from '../components/BingoGrid'
import { CalledNumbers } from '../components/CalledNumbers'
import { LetterBar } from '../components/LetterBar'
import { OpponentProgress } from '../components/OpponentProgress'
import { SetupControls } from '../components/SetupControls'
import { useBingo } from '../hooks/useBingo'

/** Mobile: compact opponent chips, full-width touch board, called numbers as a scrolling strip. */
export default function BingoMobile(props: Readonly<GameScreenProps>) {
  const model = useBingo(props)
  return (
    <div className="bingoMobile">
      <OpponentProgress
        seats={props.seats}
        me={props.me}
        turn={props.view.turn}
        scores={model.scores}
        compact
      />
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
      {!model.setup && <CalledNumbers order={model.calledOrder} variant="strip" />}
    </div>
  )
}
