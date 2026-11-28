import { Check, Hourglass, Sparkles } from 'lucide-react'
import { TimerPill } from '../../components/common/TimerPill'
import { PlayerCard } from '../shared/PlayerCard'
import { RoundBanner } from '../shared/RoundBanner'
import type { GameScreenProps } from '../types'
import { AltitudeTrack, AnswerForm, TierBadge, TopAnswers } from './components'
import { percent, tierKey, type OrbitPick, type RareOrbitView } from './types'

function PickLine({ pick }: Readonly<{ pick: OrbitPick | null }>) {
  if (!pick) return <span className="muted">No answer</span>
  if (!pick.valid) return <span className="muted">“{pick.text}” didn’t count</span>
  return (
    <span>
      <b>{pick.answer}</b> <small className="muted">{percent(pick.share)}</small>
    </span>
  )
}

function Reveal({ view, name }: Readonly<{ view: RareOrbitView; name: (seat: number) => string }>) {
  return (
    <section className="roReveal" aria-label="Answers this prompt">
      <table className="roResults">
        <caption className="srOnly">Everyone's answers</caption>
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Answer</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {view.picks.map((pick, seat) => (
            <tr key={seat}>
              <td>{name(seat)}</td>
              <td>
                <PickLine pick={pick} />
              </td>
              <td>
                {pick?.valid ? (
                  <>
                    <TierBadge tier={pick.tier} points={pick.points} />
                    {pick.bonus > 0 && (
                      <span className="roBonus">
                        <Sparkles size={13} aria-hidden /> solo orbit +{pick.bonus}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="roTier miss">+0</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <TopAnswers top={view.top} />
    </section>
  )
}

export default function RareOrbitScreen(props: Readonly<GameScreenProps>) {
  const { view, seats, secondsLeft, readOnly, busy, send } = props
  const game = view.board as RareOrbitView
  const name = (seat: number) => seats[seat]?.name ?? 'Player'
  const answering = game.phase === 'answer'
  const out = view.eliminated.includes(view.seat)
  const canAnswer = answering && !game.mine && !readOnly && !out && secondsLeft > 0
  const myScore = view.scores[view.seat] ?? 0
  const maxPoints = game.totalRounds * 100

  return (
    <section className="roGame" aria-label="Rare Orbit match">
      <RoundBanner text={`Prompt ${view.round}`} trigger={view.round} />
      <div className="roLayout">
        <AltitudeTrack points={myScore} maxPoints={maxPoints} />
        <div className="roMain">
          <header className="roHeader">
            <p className="roRound">
              Prompt {view.round} of {game.totalRounds} · {game.prompt.category} · {game.prompt.answerCount}{' '}
              correct answers
            </p>
            {!readOnly && answering && <TimerPill seconds={secondsLeft} />}
          </header>
          <h2 className="roPrompt">{game.prompt.text}</h2>

          {answering && !game.mine && (
            <AnswerForm enabled={canAnswer} busy={busy} onAnswer={(text) => send({ kind: 'answer', text })} />
          )}
          {game.mine && (
            <div className={`roMine ${game.mine.valid ? tierKey(game.mine.tier) : 'miss'}`} role="status">
              {game.mine.valid ? (
                <p className="roMineLine">
                  <b>{game.mine.answer}</b>
                  <span className="muted">about {percent(game.mine.share)} of players say this</span>
                  <TierBadge tier={game.mine.tier} points={game.mine.points} />
                </p>
              ) : (
                <>“{game.mine.text}” isn’t one of the accepted answers.</>
              )}
              {answering && <span className="muted"> Waiting for the others…</span>}
            </div>
          )}

          {!answering && <Reveal view={game} name={name} />}

          <div className="roRivals" aria-label="Players">
            {seats.map((seat) => (
              <PlayerCard
                key={seat.id}
                seat={seat}
                isMe={seat.seat === view.seat}
                active={answering && !!game.answered[seat.seat]}
                compact
                score={view.scores[seat.seat] ?? 0}
                badge={
                  answering ? (
                    <small className="muted">
                      {game.answered[seat.seat] ? (
                        <>
                          <Check size={12} aria-hidden /> Answered
                        </>
                      ) : (
                        <>
                          <Hourglass size={12} aria-hidden /> Thinking
                        </>
                      )}
                    </small>
                  ) : undefined
                }
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
