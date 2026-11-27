import { useState } from 'react'
import { TimerPill } from '../../../components/common/TimerPill'
import type { GameScreenProps } from '../../types'
import { CodePad } from '../components/CodePad'
import { DuelSeat } from '../components/DuelSeat'
import { GuessLog } from '../components/GuessLog'
import { SecretPanel } from '../components/SecretPanel'
import { useNumberGuessing } from '../hooks/useNumberGuessing'

type LogTab = 'mine' | 'theirs'

/** Mobile: compact player cards, one guess log at a time, and a thumb-friendly keypad docked below. */
export default function NumberGuessingMobile(props: Readonly<GameScreenProps>) {
  const model = useNumberGuessing(props)
  const [tab, setTab] = useState<LogTab>('mine')
  const mine = props.seats[model.mySeat]
  const theirs = props.seats[model.theirSeat]
  const tabs: { key: LogTab; label: string; count: number }[] = [
    { key: 'mine', label: 'Your guesses', count: model.myGuesses.length },
    { key: 'theirs', label: `${model.opponent}'s`, count: model.theirGuesses.length },
  ]
  return (
    <div className="duelMobile">
      <div className="seatRow">
        {props.seats.map((seat) => (
          <DuelSeat key={seat.id} model={model} seat={seat} me={props.me} turn={props.view.turn} compact />
        ))}
      </div>
      <div className="gameStatus mobileControls" aria-live="polite">
        <b>{model.status}</b>
        {!props.readOnly && <TimerPill seconds={props.secondsLeft} />}
      </div>
      <SecretPanel model={model} />
      {model.phase !== 'setup' && (
        <>
          <div className="segmented" role="tablist" aria-label="Guess history">
            {tabs.map((item) => (
              <button
                type="button"
                role="tab"
                key={item.key}
                aria-selected={tab === item.key}
                className={tab === item.key ? 'active' : ''}
                onClick={() => setTab(item.key)}
              >
                {item.label} · {item.count}
              </button>
            ))}
          </div>
          {tab === 'mine' ? (
            <GuessLog
              title="Your guesses"
              guesser={mine?.name ?? 'You'}
              guesses={model.myGuesses}
              empty={`Crack ${model.opponent}'s number. Your guesses appear here.`}
            />
          ) : (
            <GuessLog
              title={`${model.opponent}'s guesses`}
              guesser={theirs?.name ?? model.opponent}
              guesses={model.theirGuesses}
              empty="Guesses on your secret appear here."
              variant="theirs"
            />
          )}
        </>
      )}
      <div className="duelDock">
        <CodePad model={model} keypad />
      </div>
    </div>
  )
}
