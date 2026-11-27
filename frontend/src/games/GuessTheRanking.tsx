import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, LockKeyhole } from 'lucide-react'
import { TimerPill } from '../components/common/TimerPill'
import type { GameScreenProps } from './types'
import './ranking.css'

interface Prompt {
  topic: string
  items: string[]
}
interface Reveal {
  ranker: number
  prompt: Prompt
  orders: (number[] | null)[]
  points: number[]
}
interface RankingBoard {
  ranker: number
  prompt: Prompt
  revealing: boolean
  own: number[] | null
  locked: boolean[]
  history: Reveal[]
}

function OrderEditor({
  items,
  own,
  busy,
  submit,
}: Readonly<{
  items: string[]
  own: number[] | null
  busy: boolean
  submit: (order: number[]) => void
}>) {
  const [draft, setDraft] = useState(() => items.map((_, i) => i))
  function shift(index: number, offset: number) {
    const next = [...draft]
    const other = index + offset
    ;[next[index], next[other]] = [next[other], next[index]]
    setDraft(next)
  }
  return (
    <>
      <ol className="rankingOrder">
        {(own ?? draft).map((id, i) => (
          <li key={id}>
            <b className="rankingPosition">{i + 1}</b>
            <strong>{items[id]}</strong>
            {!own && (
              <span>
                <button
                  className="ghost iconButton"
                  disabled={busy || i === 0}
                  aria-label={'Move ' + items[id] + ' up'}
                  onClick={() => shift(i, -1)}
                >
                  <ArrowUp size={18} />
                </button>
                <button
                  className="ghost iconButton"
                  disabled={busy || i === items.length - 1}
                  aria-label={'Move ' + items[id] + ' down'}
                  onClick={() => shift(i, 1)}
                >
                  <ArrowDown size={18} />
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {own ? (
        <p role="status">
          <Check size={16} /> Order locked
        </p>
      ) : (
        <button className="primary" disabled={busy} onClick={() => submit(draft)}>
          <LockKeyhole size={16} /> Lock order
        </button>
      )}
    </>
  )
}

export default function GuessTheRanking({ view, seats, readOnly, secondsLeft, busy, send }: GameScreenProps) {
  const board = view.board as RankingBoard
  const name = (seat: number) => seats.find((player) => player.seat === seat)?.name ?? 'Player'
  const ranker = name(board.ranker)
  const collecting = !board.revealing && !readOnly
  const mine = view.seat === board.ranker
  const active = seats.filter((s) => !s.eliminated)
  return (
    <section className="panel rankingGame" aria-label="Guess the Ranking">
      <header className="gameStatus">
        <b>
          Round {view.round} of {view.players.length}
        </b>
        {!readOnly && (
          <TimerPill seconds={secondsLeft} label={board.revealing ? 'Next round in' : 'Time to lock'} />
        )}
      </header>
      {collecting && (
        <>
          <h2>{board.prompt.topic}</h2>
          <p>
            {mine
              ? 'Rank your favorites, favorite first.'
              : 'Predict how ' + ranker + ' will rank these, favorite first.'}
          </p>
          {!view.eliminated.includes(view.seat) && (
            <OrderEditor
              key={view.round}
              items={board.prompt.items}
              own={board.own}
              busy={busy}
              submit={(order) => send({ kind: 'order', board: order })}
            />
          )}
          <p className="muted" aria-live="polite">
            {active.filter((s) => board.locked[s.seat]).length} of {active.length} locked
          </p>
        </>
      )}
      {[...board.history].reverse().map((round) => {
        const answer = round.orders[round.ranker]
        return (
          <details
            className="rankingReveal"
            key={round.ranker}
            open={board.revealing && board.ranker === round.ranker}
          >
            <summary>
              Round {round.ranker + 1} · {name(round.ranker)} · {round.prompt.topic}
            </summary>
            {answer ? (
              <>
                <h3>{name(round.ranker)}’s ranking</h3>
                <ol>
                  {answer.map((id) => (
                    <li key={id}>{round.prompt.items[id]}</li>
                  ))}
                </ol>
                <h3>Predictions</h3>
                {round.orders.map((order, seat) =>
                  seat === round.ranker ? null : (
                    <p key={seat}>
                      <b>
                        {name(seat)} · +{round.points[seat]}
                      </b>
                      <br />
                      {order?.map((id) => round.prompt.items[id]).join(' → ') ?? 'No prediction'}
                    </p>
                  ),
                )}
              </>
            ) : (
              <p>The ranker missed this round. No points awarded.</p>
            )}
          </details>
        )
      })}
    </section>
  )
}
