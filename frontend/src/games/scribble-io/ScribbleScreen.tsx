import { useState, type FormEvent } from 'react'
import { Check, Clock3, Pencil, Send } from 'lucide-react'
import { useMovePreviews } from '../shared/useMovePreviews'
import type { GameScreenProps } from '../types'
import { DrawingCanvas, type Stroke } from './DrawingCanvas'
import './scribble.css'

interface Guess {
  seat: number
  text: string | null
  points: number
}

interface DrawingBoard {
  phase: 'choose' | 'draw' | 'reveal'
  drawer: number
  totalTurns: number
  choices: string[]
  word: string | null
  hint: string
  strokes: Stroke[]
  guesses: Guess[]
  guessed: number[]
  guessesLeft: number
}

const canPlay = (props: GameScreenProps) =>
  !props.readOnly && props.secondsLeft > 0 && !props.view.eliminated.includes(props.view.seat)

/** The artist's stroke in progress, tagged with the committed stroke count it was drawn on top of. */
interface LiveStroke {
  stroke: Stroke
  count: number
}

function DrawingTurn(props: Readonly<GameScreenProps>) {
  const { view, seats, secondsLeft, readOnly, busy, send, room, preview } = props
  const board = view.board as DrawingBoard
  const [guess, setGuess] = useState('')
  const [live, setLive] = useState<LiveStroke | null>(null)
  const artist = view.seat === board.drawer
  const choosing = board.phase === 'choose'
  const drawing = board.phase === 'draw'

  useMovePreviews(
    room,
    ({ round, seat, move }) => {
      if (round !== view.round || seat !== board.drawer) return
      const points = move?.kind === 'stroke' ? move.board : undefined
      setLive(
        points?.length
          ? { stroke: { style: move?.value ?? 0, points }, count: board.strokes.length }
          : null,
      )
    },
    drawing && !artist,
  )
  // Once a snapshot commits (or undoes/clears) strokes, the live copy is stale: drop it so it can't reappear.
  if (live && (live.count !== board.strokes.length || !drawing)) setLive(null)
  const solved = board.guessed.includes(view.seat)
  const guessing = drawing && !artist && !solved && board.guessesLeft > 0 && canPlay(props)
  const drawer = seats[board.drawer]?.name ?? 'The artist'

  function submitGuess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!guessing || busy || !guess.trim()) return
    send({ kind: 'guess', text: guess.trim() })
    setGuess('')
  }

  return (
    <section className="scribbleGame" aria-label="Scribble.IO match">
      <header className="scribbleHeader">
        <div>
          <p className="scribbleTurn">
            <Pencil size={15} aria-hidden /> Turn {view.round} of {board.totalTurns}
          </p>
          <h2>
            {choosing
              ? artist
                ? 'Pick a word'
                : `${drawer} is picking a word`
              : drawing
                ? artist
                  ? 'You’re drawing'
                  : `${drawer} is drawing`
                : 'The word was'}
          </h2>
        </div>
        {!readOnly && (
          <span className="scribbleTimer" role="timer" aria-label={secondsLeft + ' seconds left'}>
            <Clock3 size={17} aria-hidden /> {secondsLeft}s
          </span>
        )}
      </header>
      {choosing ? (
        <div className="scribbleChoices" role="group" aria-label="Word choices">
          {artist && !readOnly ? (
            board.choices.map((word, index) => (
              <button
                key={word}
                type="button"
                onClick={() => send({ kind: 'choose', value: index })}
                disabled={!canPlay(props) || busy}
              >
                {word}
              </button>
            ))
          ) : (
            <p>The drawing will appear when the turn starts.</p>
          )}
        </div>
      ) : (
        <>
          <p className="scribbleWord">
            <span className="sr-only">{board.word ? 'Prompt: ' : 'Word hint: '}</span>
            {board.word ?? (board.hint ? board.hint : 'No word selected')}
          </p>
          <DrawingCanvas
            strokes={board.strokes}
            editable={drawing && artist && canPlay(props)}
            busy={busy}
            send={send}
            preview={preview}
            remote={live?.stroke}
          />
          {guessing && (
            <form className="scribbleGuess" onSubmit={submitGuess}>
              <input
                type="text"
                aria-label="Your guess"
                placeholder="Type your guess"
                maxLength={48}
                autoComplete="off"
                value={guess}
                onChange={(event) => setGuess(event.target.value)}
              />
              <button type="submit" className="primary" disabled={busy || !guess.trim()}>
                <Send size={16} aria-hidden /> Guess
              </button>
            </form>
          )}
          {drawing && !artist && solved && (
            <p className="scribbleSolved">
              <Check size={17} aria-hidden /> You guessed it!
            </p>
          )}
          {drawing && !artist && !solved && board.guessesLeft === 0 && (
            <p>You've used all your guesses for this turn.</p>
          )}
          {board.guesses.length > 0 && (
            <ul className="scribbleFeed" aria-label="Guesses" aria-live="polite">
              {board.guesses.map((entry, index) => (
                <li key={index} className={entry.points > 0 ? 'scribbleCorrect' : undefined}>
                  <strong>{seats[entry.seat]?.name ?? 'Player'}</strong>{' '}
                  {entry.points > 0 ? `guessed correctly (+${entry.points})` : entry.text}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

export default function ScribbleScreen(props: Readonly<GameScreenProps>) {
  return <DrawingTurn key={props.view.round} {...props} />
}
