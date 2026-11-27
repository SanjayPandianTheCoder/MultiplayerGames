import { TimerPill } from '../../../components/common/TimerPill'
import type { GameScreenProps } from '../../types'
import { Dictionary } from '../components/Dictionary'
import { LadderHeader } from '../components/LadderHeader'
import { LadderSeat } from '../components/LadderSeat'
import { LadderTrack } from '../components/LadderTrack'
import { WordInput } from '../components/WordInput'
import { useWordLadder } from '../hooks/useWordLadder'

/** Mobile: compact team row and goal, a scrolling ladder, and the word entry docked at the bottom. */
export default function WordLadderMobile(props: Readonly<GameScreenProps>) {
  const model = useWordLadder(props)
  return (
    <div className="ladderMobile">
      <div className="seatRow">
        {props.seats.map((seat) => (
          <LadderSeat
            key={seat.id}
            seat={seat}
            me={props.me}
            turn={props.view.turn}
            readOnly={props.readOnly}
            compact
          />
        ))}
      </div>
      <div className="gameStatus mobileControls" aria-live="polite">
        <b>{model.status}</b>
        {!props.readOnly && <TimerPill seconds={props.secondsLeft} />}
      </div>
      <LadderHeader model={model} compact />
      <LadderTrack model={model} />
      <Dictionary model={model} collapsible />
      <div className="ladderDock">
        <WordInput model={model} readOnly={props.readOnly} />
      </div>
    </div>
  )
}
