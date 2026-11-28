import { Link2, PartyPopper } from 'lucide-react'
import { TimerPill } from '../../components/common/TimerPill'
import { PlayerCard } from '../shared/PlayerCard'
import { RoundBanner } from '../shared/RoundBanner'
import type { GameScreenProps } from '../types'
import { BridgeForm, BridgeGraph, Chain } from './BridgeGraph'
import { pathWords, progressWidth, wordCount, type BridgeRival, type WordBridgeView } from './types'

function placeText(place: number): string {
  const suffix = ['th', 'st', 'nd', 'rd'][place] ?? 'th'
  return `${place}${suffix}`
}

function words(count: number): string {
  return `${count} ${count === 1 ? 'word' : 'words'}`
}

function rivalSummary(rival: BridgeRival): string {
  if (rival.place > 0) return `Connected · ${placeText(rival.place)} · ${words(rival.wordCount)}`
  if (rival.wordCount === 0) return 'No words yet'
  return `${words(rival.wordCount)} · closest ${rival.progress.toFixed(1)}`
}

function Reveal({ view, name }: Readonly<{ view: WordBridgeView; name: (seat: number) => string }>) {
  return (
    <section className="wbReveal" aria-label="Round results">
      <p className="muted">One of the shortest bridges</p>
      <Chain words={[view.start, ...view.bridge, view.target]} label="Shortest bridge" />
      <table className="wbResults">
        <caption className="srOnly">Bridges this round</caption>
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Bridge</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {view.boards.map((board, seat) => (
            <tr key={seat}>
              <td>
                {name(seat)}
                <small className="muted"> · {words(wordCount(board))}</small>
              </td>
              <td>
                {board.connected ? (
                  <Chain words={pathWords(board)} label={`${name(seat)}'s bridge`} />
                ) : (
                  <span className="muted">Didn’t connect</span>
                )}
              </td>
              <td className="wbPoints">+{view.roundPoints[seat] ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export default function WordBridgeScreen(props: Readonly<GameScreenProps>) {
  const { view, seats, secondsLeft, readOnly, busy, send } = props
  const game = view.board as WordBridgeView
  const name = (seat: number) => seats[seat]?.name ?? 'Player'
  const building = game.phase === 'build'
  const mine = game.board
  const out = view.eliminated.includes(view.seat)
  const canAdd = building && !mine.connected && !readOnly && !out && secondsLeft > 0
  const used = wordCount(mine)

  let title = 'Build your bridge'
  if (!building) title = mine.connected ? 'Bridge complete!' : 'Time’s up'
  else if (mine.connected) title = 'Bridge complete! Waiting for the others'

  return (
    <section className="wbGame" aria-label="Word Bridge match">
      <RoundBanner text={`Puzzle ${view.round}`} trigger={view.round} />
      <header className="wbHeader">
        <div>
          <p className="wbRound">
            <Link2 size={15} aria-hidden /> Puzzle {view.round} of {game.totalRounds} · <b>{game.start}</b> to{' '}
            <b>{game.target}</b>
          </p>
          <h2>
            {mine.connected && <PartyPopper size={22} aria-hidden />} {title}
          </h2>
        </div>
        {!readOnly && <TimerPill seconds={secondsLeft} />}
      </header>

      <div className="wbRivals" aria-label="Players">
        {seats.map((seat) => {
          const rival = game.rivals[seat.seat]
          if (!rival) return null
          return (
            <PlayerCard
              key={seat.id}
              seat={seat}
              isMe={seat.seat === view.seat}
              active={rival.place > 0}
              compact
              score={view.scores[seat.seat] ?? 0}
              badge={
                <span className="wbRivalBadge">
                  <span className={rival.place > 0 ? 'wbMeter done' : 'wbMeter'} aria-hidden>
                    <span style={{ width: `${progressWidth(rival.progress, rival.place > 0)}%` }} />
                  </span>
                  <small>{rivalSummary(rival)}</small>
                </span>
              }
            />
          )
        })}
      </div>

      {!building && <Reveal view={game} name={name} />}

      <BridgeGraph board={mine} />

      {building && !mine.connected && (
        <>
          <BridgeForm
            board={mine}
            maxWords={game.maxWords}
            enabled={canAdd}
            busy={busy}
            onAdd={(word) => send({ kind: 'add', text: word })}
          />
          <p className="wbHint muted">
            {used === 0
              ? `Each word links to every word on your board that's close in meaning. Join ${game.start} to ${game.target}.`
              : `${words(used)} used · ${game.maxWords - used} left · closest to ${game.target}: ${mine.progress.toFixed(1)} (links at 55)`}
          </p>
        </>
      )}
      {building && mine.connected && (
        <div className="wbDone">
          <PartyPopper size={18} aria-hidden /> Connected with {words(used)}:
          <Chain words={pathWords(mine)} label="Your bridge" />
        </div>
      )}
    </section>
  )
}
