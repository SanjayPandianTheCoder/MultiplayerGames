import { useState, type FormEvent } from 'react'
import { Flame, PartyPopper, Search, Send, Snowflake, Thermometer } from 'lucide-react'
import { TimerPill } from '../../components/common/TimerPill'
import { PlayerCard } from '../shared/PlayerCard'
import { RoundBanner } from '../shared/RoundBanner'
import type { GameScreenProps } from '../types'
import {
  HEAT_LABEL,
  MAX_WORD_LENGTH,
  heat,
  meterWidth,
  normalizeWord,
  placeText,
  rankText,
  sortGuesses,
  type CloseCallBoard,
  type CloseGuess,
  type CloseRival,
} from './types'
import './close-call.css'

function Meter({
  rank,
  score,
  thousandth,
}: Readonly<{ rank: number | null; score: number; thousandth: number }>) {
  return (
    <span className={`ccMeter ${heat(rank)}`} aria-hidden>
      <span style={{ width: `${meterWidth(rank, score, thousandth)}%` }} />
    </span>
  )
}

function rivalSummary(rival: CloseRival): string {
  if (rival.place > 0) return `Found it · ${placeText(rival.place)}`
  if (rival.guessCount === 0) return 'No guesses yet'
  const closest = rival.bestRank === null ? `best ${rival.bestScore?.toFixed(1)}` : `best #${rival.bestRank}`
  return `${closest} · ${rival.guessCount} ${rival.guessCount === 1 ? 'guess' : 'guesses'}`
}

function GuessRow({
  guess,
  thousandth,
  latest,
}: Readonly<{ guess: CloseGuess; thousandth: number; latest: boolean }>) {
  const level = heat(guess.rank)
  return (
    <tr className={latest ? 'latest' : undefined}>
      <td className="ccOrder">{guess.order}</td>
      <td className="ccWordCell">{guess.word}</td>
      <td className="ccScore">{guess.score.toFixed(1)}</td>
      <td>
        <span className={`ccHeat ${level}`}>
          {guess.rank !== null && guess.rank > 0 ? `#${guess.rank}` : HEAT_LABEL[level]}
        </span>
        <Meter rank={guess.rank} score={guess.score} thousandth={thousandth} />
        <span className="srOnly">{rankText(guess.rank)}</span>
      </td>
    </tr>
  )
}

function GuessTable({ board, latestOrder }: Readonly<{ board: CloseCallBoard; latestOrder: number }>) {
  if (board.guesses.length === 0) return null
  return (
    <table className="ccGuesses">
      <caption className="srOnly">Your guesses, closest first</caption>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Word</th>
          <th scope="col">Score</th>
          <th scope="col">Closeness</th>
        </tr>
      </thead>
      <tbody>
        {sortGuesses(board.guesses).map((guess) => (
          <GuessRow
            key={guess.word}
            guess={guess}
            thousandth={board.scale.thousandth}
            latest={guess.order === latestOrder}
          />
        ))}
      </tbody>
    </table>
  )
}

function GuessForm({
  board,
  enabled,
  busy,
  onGuess,
}: Readonly<{ board: CloseCallBoard; enabled: boolean; busy: boolean; onGuess: (word: string) => void }>) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!enabled || busy) return
    const word = normalizeWord(text)
    if (!word) {
      setProblem(`Enter a single word of up to ${MAX_WORD_LENGTH} letters.`)
      return
    }
    if (board.guesses.some((guess) => guess.word === word)) {
      setProblem(`You already tried “${word}”.`)
      return
    }
    setProblem('')
    setText('')
    onGuess(word)
  }

  return (
    <form className="ccForm" onSubmit={submit}>
      <label className="srOnly" htmlFor="close-call-guess">
        Guess a word
      </label>
      <input
        id="close-call-guess"
        type="text"
        placeholder="Type a word and press Enter"
        maxLength={MAX_WORD_LENGTH + 10}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        value={text}
        disabled={!enabled}
        aria-describedby={problem ? 'close-call-problem' : undefined}
        onChange={(event) => {
          setText(event.target.value)
          setProblem('')
        }}
      />
      <button type="submit" className="primary" disabled={!enabled || busy || !text.trim()}>
        <Send size={16} aria-hidden /> Guess
      </button>
      {problem && (
        <p id="close-call-problem" className="ccProblem" role="alert">
          {problem}
        </p>
      )}
    </form>
  )
}

function Reveal({ board, name }: Readonly<{ board: CloseCallBoard; name: (seat: number) => string }>) {
  return (
    <section className="ccReveal" aria-label="Round results">
      <p className="muted">The secret word was</p>
      <p className="ccSecret">{board.secret}</p>
      {board.nearest.length > 0 && (
        <>
          <p className="muted">Its closest words</p>
          <ol className="ccNearest">
            {board.nearest.map((item) => (
              <li key={item.word}>
                {item.word} <small>{item.score.toFixed(1)}</small>
              </li>
            ))}
          </ol>
        </>
      )}
      <table className="ccResults">
        <caption className="srOnly">Points this round</caption>
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Closest guess</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {board.rivals.map((rival, seat) => (
            <tr key={seat}>
              <td>
                {name(seat)}
                {rival.place > 0 && <small> · {placeText(rival.place)}</small>}
              </td>
              <td>{board.best[seat] ?? '—'}</td>
              <td className="ccScore">+{board.roundPoints[seat] ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export default function CloseCallScreen(props: Readonly<GameScreenProps>) {
  const { view, seats, secondsLeft, readOnly, busy, send } = props
  const board = view.board as CloseCallBoard
  const name = (seat: number) => seats[seat]?.name ?? 'Player'
  const out = view.eliminated.includes(view.seat)
  const guessing = board.phase === 'guess'
  const canGuess = guessing && !board.found && !readOnly && !out && secondsLeft > 0
  const latest = board.guesses.at(-1)
  const finder = board.guesses.find((guess) => guess.rank === 0)
  const left = board.maxGuesses - board.guesses.length

  let title = 'Find the secret word'
  if (!guessing) title = board.found ? 'You found it!' : 'Time’s up'
  else if (board.found) title = 'You found it! Waiting for the others'

  return (
    <section className="ccGame" aria-label="Close Call match">
      <RoundBanner text={`Word ${view.round}`} trigger={view.round} />
      <header className="ccHeader">
        <div>
          <p className="ccRound">
            <Search size={15} aria-hidden /> Word {view.round} of {board.totalRounds}
          </p>
          <h2>
            {board.found && <PartyPopper size={22} aria-hidden />} {title}
          </h2>
        </div>
        {!readOnly && <TimerPill seconds={secondsLeft} />}
      </header>

      <div className="ccRivals" aria-label="Players">
        {seats.map((seat) => {
          const rival = board.rivals[seat.seat]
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
                <span className="ccRivalBadge">
                  <Meter
                    rank={rival.place > 0 ? 0 : rival.bestRank}
                    score={rival.bestScore ?? 0}
                    thousandth={board.scale.thousandth}
                  />
                  <small>{rivalSummary(rival)}</small>
                </span>
              }
            />
          )
        })}
      </div>

      {!guessing && <Reveal board={board} name={name} />}

      {guessing && !board.found && (
        <GuessForm
          board={board}
          enabled={canGuess}
          busy={busy}
          onGuess={(word) => send({ kind: 'guess', text: word })}
        />
      )}
      {guessing && board.found && finder && (
        <p className="ccFound">
          <PartyPopper size={18} aria-hidden /> It was <b>{finder.word}</b>. You found it in {finder.order}{' '}
          {finder.order === 1 ? 'guess' : 'guesses'}.
        </p>
      )}

      <p className="ccScale">
        <Thermometer size={15} aria-hidden /> Closest word scores {board.scale.top.toFixed(1)} · 10th{' '}
        {board.scale.tenth.toFixed(1)} · 1000th {board.scale.thousandth.toFixed(1)}
        {guessing && !board.found && left <= 20 && <span> · {left} guesses left</span>}
      </p>

      {latest && guessing && !board.found && (
        <p className={`ccLatest ${heat(latest.rank)}`} aria-live="polite">
          {latest.rank === null ? <Snowflake size={16} aria-hidden /> : <Flame size={16} aria-hidden />}
          <b>{latest.word}</b> scored {latest.score.toFixed(1)}: {rankText(latest.rank)}
        </p>
      )}

      <GuessTable board={board} latestOrder={latest?.order ?? 0} />
      {guessing && board.guesses.length === 0 && !board.found && (
        <p className="ccEmpty muted">
          Any English word works. Scores measure closeness in meaning, not spelling: 100 is the secret itself.
        </p>
      )}
    </section>
  )
}
