import { useEffect, useState, type FormEvent } from 'react'
import { Check, Clock3, Pencil, Send } from 'lucide-react'
import { useMovePreviews } from '../shared/useMovePreviews'
import type { GameScreenProps } from '../types'
import { DrawingCanvas } from './DrawingCanvas'
import { MAX_DRAWING_QUEUE, type CanvasSnapshot, type Stroke } from './drawingStream'
import { useDrawingStream } from './useDrawingStream'
import './scribble.css'

interface Guess {
  seat: number
  text: string | null
  points: number
}

interface DrawingBoard extends CanvasSnapshot {
  phase: 'choose' | 'draw' | 'reveal'
  drawer: number
  totalTurns: number
  choices: string[]
  word: string | null
  hint: string
  guesses: Guess[]
  guessed: number[]
  guessesLeft: number
}

const canPlay = (props: GameScreenProps) =>
  !props.readOnly && props.secondsLeft > 0 && !props.view.eliminated.includes(props.view.seat)

interface LiveStroke {
  stroke: Stroke
  id?: string | null
  revision: number
}

function DrawingTurn(props: Readonly<GameScreenProps>) {
  const { view, seats, secondsLeft, readOnly, busy, send, room, session } = props
  const board = view.board as DrawingBoard
  const [guess, setGuess] = useState('')
  const [live, setLive] = useState<LiveStroke[]>([])
  const artist = view.seat === board.drawer
  const choosing = board.phase === 'choose'
  const drawing = board.phase === 'draw'
  const editing = drawing && artist && canPlay(props)
  const canvas = useDrawingStream(room, session, view.round, board, editing)

  useMovePreviews(
    room,
    (event) => {
      const { round, seat, move, id } = event
      if (event.session !== session || round !== view.round || seat !== board.drawer) return
      const points = move?.kind === 'stroke' ? move.board : undefined
      setLive((current) => {
        if (!points?.length) return current.filter((entry) => (id ? entry.id !== id : !!entry.id))
        const incoming = { stroke: { style: move?.value ?? 0, points }, id, revision: canvas.revision }
        const existing = current.findIndex((entry) => (entry.id ?? null) === (id ?? null))
        if (existing >= 0) return current.map((entry, i) => (i === existing ? incoming : entry))
        return [...current.slice(-(MAX_DRAWING_QUEUE - 1)), incoming]
      })
    },
    drawing && !artist,
  )
  const isUnconfirmed = (entry: LiveStroke) =>
    drawing &&
    (entry.id
      ? canvas.revision - entry.revision < MAX_DRAWING_QUEUE && !canvas.accepted.includes(entry.id)
      : entry.revision === canvas.revision)
  const remote = live.filter(isUnconfirmed).map((entry) => entry.stroke)
  useEffect(() => {
    setLive((current) => {
      const next = canvas.connected ? current.filter(isUnconfirmed) : []
      return next.length === current.length ? current : next
    })
  }, [drawing, canvas.connected, canvas.revision, canvas.accepted])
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
            strokes={canvas.strokes}
            editable={editing}
            queueFull={canvas.full}
            send={canvas.enqueue}
            preview={canvas.preview}
            remote={remote}
          />
          {editing && canvas.syncing && (
            <p role="status" className="scribbleTurn">
              {canvas.full ? 'Waiting to sync drawing…' : 'Syncing drawing…'}
            </p>
          )}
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
  return <DrawingTurn key={`${props.session}/${props.view.round}`} {...props} />
}
