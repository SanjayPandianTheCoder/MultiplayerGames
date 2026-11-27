import { TimerPill } from '../../../components/common/TimerPill'
import type { GameScreenProps } from '../../types'
import { CodePad } from '../components/CodePad'
import { DuelSeat } from '../components/DuelSeat'
import { GuessLog } from '../components/GuessLog'
import { SecretPanel } from '../components/SecretPanel'
import { useNumberGuessing } from '../hooks/useNumberGuessing'

/** Desktop: your guesses on the left, code entry in the centre, your opponent's guesses on the right. */
export default function NumberGuessingDesktop(props: Readonly<GameScreenProps>) {
  const model = useNumberGuessing(props)
  const mine = props.seats[model.mySeat]
  const theirs = props.seats[model.theirSeat]
  return (
    <div className="duelDesktop">
      <div className="gameStatus" aria-live="polite">
        <b>{model.status}</b>
        {!props.readOnly && <TimerPill seconds={props.secondsLeft} />}
      </div>
      <div className="duelArena">
        <div className="duelColumn">
          {mine && <DuelSeat model={model} seat={mine} me={props.me} turn={props.view.turn} />}
          <GuessLog
            title="Your guesses"
            guesser={mine?.name ?? 'You'}
            guesses={model.myGuesses}
            empty={`Crack ${model.opponent}'s number. Your guesses appear here.`}
          />
        </div>
        <div className="duelCenter">
          <SecretPanel model={model} />
          <CodePad model={model} />
          {model.phase !== 'setup' && <p className="muted small duelHelp">{model.help}</p>}
        </div>
        <div className="duelColumn">
          {theirs && <DuelSeat model={model} seat={theirs} me={props.me} turn={props.view.turn} />}
          <GuessLog
            title={`${model.opponent}'s guesses`}
            guesser={theirs?.name ?? model.opponent}
            guesses={model.theirGuesses}
            empty="Guesses on your secret appear here."
            variant="theirs"
          />
        </div>
      </div>
    </div>
  )
}
