import { TimerPill } from '../../../components/common/TimerPill'
import type { GameScreenProps } from '../../types'
import { Dictionary } from '../components/Dictionary'
import { LadderHeader } from '../components/LadderHeader'
import { LadderSeat } from '../components/LadderSeat'
import { LadderTrack } from '../components/LadderTrack'
import { WordInput } from '../components/WordInput'
import { useWordLadder } from '../hooks/useWordLadder'

/** Desktop: the ladder and word entry in the centre, the team and the puzzle dictionary alongside. */
export default function WordLadderDesktop(props: Readonly<GameScreenProps>) {
  const model = useWordLadder(props)
  return (
    <div className="ladderDesktop">
      <div className="ladderMain">
        <div className="gameStatus" aria-live="polite">
          <b>{model.status}</b>
          {!props.readOnly && <TimerPill seconds={props.secondsLeft} />}
        </div>
        <LadderHeader model={model} />
        <LadderTrack model={model} />
        <WordInput model={model} readOnly={props.readOnly} />
      </div>
      <aside className="ladderSide">
        {props.seats.map((seat) => (
          <LadderSeat
            key={seat.id}
            seat={seat}
            me={props.me}
            turn={props.view.turn}
            readOnly={props.readOnly}
          />
        ))}
        <Dictionary model={model} />
      </aside>
    </div>
  )
}
