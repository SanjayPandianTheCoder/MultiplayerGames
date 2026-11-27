import { useEffect, useState, type FormEvent } from 'react'
import { Check, PartyPopper, Pencil, Send, Wind } from 'lucide-react'
import { TimerPill } from '../../components/common/TimerPill'
import type { GameScreenProps } from '../types'
import { Balloons } from './Balloons'
import {
  KEY_ROWS,
  describeEvent,
  describePattern,
  letterState,
  wordTiles,
  type HangmanBoard,
  type Tile,
} from './types'
import './hangman.css'

const LETTER = /^[a-z]$/i

function headline(
  board: HangmanBoard,
  mine: { setter: boolean; turn: boolean },
  name: (seat: number) => string,
  turn: number,
) {
  if (board.phase === 'choose')
    return mine.setter ? 'Pick a secret word' : `${name(board.setter)} is picking a word`
  if (board.phase === 'reveal') {
    if (board.ending === 'solved') return 'Solved!'
    if (board.ending === 'failed') return 'Out of balloons'
    return 'Word skipped'
  }
  if (mine.turn) return 'Your turn to guess'
  if (mine.setter) return 'They’re guessing your word'
  return `${name(turn)} is guessing`
}

function WordDisplay({ board }: Readonly<{ board: HangmanBoard }>) {
  // Group tiles by word so a phrase only ever wraps between words.
  const words: Tile[][] = [[]]
  for (const tile of wordTiles(board)) {
    if (tile.space) words.push([])
    else words[words.length - 1].push(tile)
  }
  return (
    <p className="hangWord" aria-label={`Word: ${describePattern(board.pattern)}`}>
      {words.map((word, w) => (
        <span key={w} className="hangWordGroup" aria-hidden>
          {word.map((tile, index) => (
            <span key={index} className={tile.unguessed ? 'hangTile unguessed' : 'hangTile'}>
              {tile.hidden ? '' : tile.char}
            </span>
          ))}
        </span>
      ))}
    </p>
  )
}

function LetterPad({
  board,
  enabled,
  onGuess,
}: Readonly<{ board: HangmanBoard; enabled: boolean; onGuess: (letter: string) => void }>) {
  return (
    <fieldset className="hangKeys" aria-label="Letters">
      {KEY_ROWS.map((row) => (
        <div key={row} className="hangKeyRow">
          {[...row].map((letter) => {
            const state = letterState(board, letter)
            const status = state === 'open' ? '' : state === 'correct' ? ', in the word' : ', not in the word'
            return (
              <button
                key={letter}
                type="button"
                className={`hangKey ${state}`}
                aria-label={`Letter ${letter}${status}`}
                disabled={!enabled || state !== 'open'}
                onClick={() => onGuess(letter)}
              >
                {letter}
              </button>
            )
          })}
        </div>
      ))}
    </fieldset>
  )
}

function HangmanTurn(props: Readonly<GameScreenProps>) {
  const { view, seats, secondsLeft, readOnly, busy, send } = props
  const board = view.board as HangmanBoard
  const [solving, setSolving] = useState(false)
  const [attempt, setAttempt] = useState('')
  const name = (seat: number) => seats[seat]?.name ?? 'Player'
  const isSetter = view.seat === board.setter
  const canPlay = !readOnly && secondsLeft > 0 && !view.eliminated.includes(view.seat)
  const myTurn = board.phase === 'guess' && view.turn === view.seat && canPlay
  const canGuess = myTurn && !busy

  // Physical keyboard: type a letter to guess it, unless typing into a field.
  useEffect(() => {
    if (!canGuess) return undefined
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (!LETTER.test(event.key)) return
      const letter = event.key.toUpperCase()
      if (letterState(board, letter) !== 'open') return
      event.preventDefault()
      send({ kind: 'letter', text: letter })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canGuess, board, send])

  function guess(letter: string) {
    if (canGuess && letterState(board, letter) === 'open') send({ kind: 'letter', text: letter })
  }

  function solve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = attempt.trim()
    if (!canGuess || !board.canSolve || !text) return
    send({ kind: 'solve', text })
    setAttempt('')
    setSolving(false)
  }

  const title = headline(board, { setter: isSetter, turn: myTurn }, name, view.turn)
  const misses = [...board.wrong]

  return (
    <section className="hangGame" aria-label="Hangman match">
      <header className="hangHeader">
        <div>
          <p className="hangTurn">
            <Pencil size={15} aria-hidden /> Turn {view.round} of {board.totalTurns} · {name(board.setter)}{' '}
            sets
          </p>
          <h2>
            {board.ending === 'solved' && <PartyPopper size={22} aria-hidden />}
            {board.ending === 'failed' && <Wind size={22} aria-hidden />} {title}
          </h2>
        </div>
        {!readOnly && <TimerPill seconds={secondsLeft} />}
      </header>

      {board.phase === 'choose' ? (
        <div className="hangChoices" role="group" aria-label="Word choices">
          {isSetter && !readOnly ? (
            board.choices.map((word, index) => (
              <button
                key={word}
                type="button"
                onClick={() => send({ kind: 'choose', value: index })}
                disabled={!canPlay || busy}
              >
                {word}
              </button>
            ))
          ) : (
            <p>The word appears as blanks when the turn starts.</p>
          )}
        </div>
      ) : (
        <>
          <div className="hangStage">
            <Balloons lives={board.livesLeft} max={board.maxLives} />
            <div className="hangBoard">
              <WordDisplay board={board} />
              <p className="hangLives">
                {board.livesLeft} of {board.maxLives} balloons left
                {misses.length > 0 && (
                  <>
                    {' · Misses: '}
                    <span className="hangMisses">{misses.join(' ')}</span>
                  </>
                )}
              </p>
              {isSetter && board.phase === 'guess' && (
                <p className="muted">Faded letters haven’t been guessed yet. Only you can see them.</p>
              )}
            </div>
          </div>

          {board.phase === 'guess' && !isSetter && (
            <>
              <LetterPad board={board} enabled={canGuess} onGuess={guess} />
              {myTurn &&
                board.canSolve &&
                (solving ? (
                  <form className="hangSolve" onSubmit={solve}>
                    <input
                      type="text"
                      aria-label="Solve the word"
                      placeholder="Type the whole word"
                      maxLength={40}
                      autoComplete="off"
                      autoFocus
                      value={attempt}
                      onChange={(event) => setAttempt(event.target.value)}
                    />
                    <button type="submit" className="primary" disabled={busy || !attempt.trim()}>
                      <Send size={16} aria-hidden /> Solve
                    </button>
                    <button type="button" className="ghost" onClick={() => setSolving(false)}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button type="button" className="ghost hangSolveToggle" onClick={() => setSolving(true)}>
                    <Check size={16} aria-hidden /> Solve the word
                  </button>
                ))}
              {myTurn && !board.canSolve && <p className="muted">You’ve used your solve for this word.</p>}
            </>
          )}
        </>
      )}

      {board.log.length > 0 && (
        <ul className="hangFeed" aria-label="Guesses" aria-live="polite">
          {board.log.map((entry, index) => (
            <li key={index} className={entry.correct ? 'hit' : 'miss'}>
              {describeEvent(entry, name(entry.seat))}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function HangmanScreen(props: Readonly<GameScreenProps>) {
  return <HangmanTurn key={props.view.round} {...props} />
}
