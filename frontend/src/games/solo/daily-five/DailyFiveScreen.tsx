import { useId, useState, type FormEvent } from 'react'
import { TimerPill } from '../../../components/common/TimerPill'
import type { GameScreenProps } from '../../types'
import { useGameKeys } from '../hooks'
import { GuessGrid, Keyboard } from './board'
import {
  describeScoredGuess,
  guessProblem,
  marksForRows,
  MAX_GUESSES,
  WORD_LENGTH,
  type ScoredGuess,
} from './logic'
import './daily-five-match.css'

interface PlayerBoard {
  count: number
  solved: boolean
  locked: boolean
  guesses: ScoredGuess[] | null
  answer: string | null
}
interface MatchBoard {
  duel: boolean
  choosing: boolean
  locked: boolean
  guesses: ScoredGuess[]
  done: boolean
  answer: string | null
  players: PlayerBoard[]
}

function SecretWord({
  onSubmit,
  disabled,
}: Readonly<{ onSubmit: (word: string) => void; disabled: boolean }>) {
  const id = useId()
  const [word, setWord] = useState('')
  const [error, setError] = useState('')
  function lock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    const message = guessProblem(word)
    setError(message ?? '')
    if (!message) onSubmit(word)
  }
  return (
    <form className="d5Secret" onSubmit={lock}>
      <label htmlFor={id}>Secret word for your opponent</label>
      <input
        id={id}
        name="secret-word"
        type="password"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={word}
        maxLength={WORD_LENGTH}
        disabled={disabled}
        onChange={(event) => {
          setWord(event.target.value.toUpperCase().replace(/[^A-Z]/g, ''))
          setError('')
        }}
      />
      <button className="primary" type="submit" disabled={disabled || word.length !== WORD_LENGTH}>
        Lock word
      </button>
      {error && (
        <p className="d5Message" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

export default function DailyFiveScreen({
  view,
  seats,
  secondsLeft,
  busy,
  readOnly,
  send,
}: Readonly<GameScreenProps>) {
  const board = view.board as MatchBoard
  const finished = readOnly || view.status === 'Completed'
  const active = !finished && !view.eliminated.includes(view.seat)
  const canPlay = active && !board.choosing && !board.done && secondsLeft > 0
  const count = board.guesses.length
  const [draft, setDraft] = useState({ at: count, word: '' })
  const [problem, setProblem] = useState<{ at: number; text: string }>()
  const word = draft.at === count ? draft.word : ''

  function press(key: string) {
    if (!canPlay || busy) return
    if (key === 'Enter') {
      const error = guessProblem(word)
      if (error) setProblem({ at: count, text: error })
      else send({ kind: 'guess', text: word })
      return
    }
    setProblem(undefined)
    if (key === 'Backspace') setDraft({ at: count, word: word.slice(0, -1) })
    else if (/^[A-Z]$/.test(key) && word.length < WORD_LENGTH) setDraft({ at: count, word: word + key })
  }

  useGameKeys((event) => {
    const target = event.target instanceof Element ? event.target : null
    if (event.key === 'Enter' && target?.closest('button, a') && !target.closest('.d5Keys')) return
    const key = /^[a-z]$/i.test(event.key) ? event.key.toUpperCase() : event.key
    if (key === 'Enter' || key === 'Backspace' || /^[A-Z]$/.test(key)) {
      event.preventDefault()
      press(key)
    }
  }, canPlay)

  const latest = board.guesses.at(-1)
  const opponentStatus = (player: PlayerBoard, index: number) => {
    if (view.eliminated.includes(index)) return 'Left the match'
    if (board.choosing && !finished) return player.locked ? 'Word locked' : 'Choosing a word'
    if (player.solved) return `Solved in ${player.count} ${player.count === 1 ? 'guess' : 'guesses'}`
    return player.count === MAX_GUESSES ? 'Out of guesses' : `${player.count} / ${MAX_GUESSES} guesses`
  }

  return (
    <div className="d5Match">
      <section className="panel d5Game" aria-label="Your word board">
        <header className="d5MatchHeading">
          <h2>{board.duel ? 'Secret-word duel' : 'Shared-word race'}</h2>
          {!finished && (
            <TimerPill
              seconds={secondsLeft}
              label={board.choosing ? 'Time to lock a word' : 'Guessing time left'}
            />
          )}
        </header>
        {board.choosing && !finished ? (
          board.locked ? (
            <p role="status">Word locked. Waiting for your opponent.</p>
          ) : (
            active && (
              <SecretWord
                disabled={busy || secondsLeft <= 0}
                onSubmit={(text) => send({ kind: 'set-word', text })}
              />
            )
          )
        ) : (
          <>
            <GuessGrid guesses={board.guesses} current={word} playing={canPlay} />
            {latest && (
              <p className="srOnly" aria-live="polite">
                {describeScoredGuess(latest)}
              </p>
            )}
            {board.answer && (
              <p>
                The word was <strong className="d5Answer">{board.answer}</strong>.
              </p>
            )}
            {canPlay && (
              <>
                <p className="d5Message" aria-live="polite">
                  {problem?.at === count ? problem.text : ''}
                </p>
                <Keyboard marks={marksForRows(board.guesses)} disabled={busy} onKey={press} />
              </>
            )}
            {!finished && board.done && (
              <p role="status">
                {board.players[view.seat].solved ? 'Solved!' : 'Out of guesses.'} Waiting for the round to
                finish.
              </p>
            )}
          </>
        )}
      </section>
      <section className="panel d5Rivals" aria-label="Player progress">
        <h2>Player progress</h2>
        <ul>
          {board.players.map((player, index) => {
            const name = seats.find((seat) => seat.seat === index)?.name ?? `Player ${index + 1}`
            return (
              <li key={view.players[index]}>
                <strong>
                  {name}
                  {index === view.seat ? ' (you)' : ''}
                </strong>
                <span>{opponentStatus(player, index)}</span>
                {player.answer && board.duel && (
                  <span>
                    Answer <strong>{player.answer}</strong>
                  </span>
                )}
                {player.guesses && index !== view.seat && player.guesses.length > 0 && (
                  <details>
                    <summary>Show guesses</summary>
                    <ol>
                      {player.guesses.map((guess, i) => (
                        <li key={i}>{describeScoredGuess(guess)}</li>
                      ))}
                    </ol>
                  </details>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
