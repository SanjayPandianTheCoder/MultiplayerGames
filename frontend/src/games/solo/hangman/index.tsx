import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Check, PartyPopper, Send } from 'lucide-react'
import { playSound } from '../../../services/sound'
import { Balloons } from '../../hangman/Balloons'
import {
  KEY_ROWS,
  describePattern,
  letterState,
  wordTiles,
  type LetterState,
  type Tile,
} from '../../hangman/types'
import { SoloResult, SoloShell, StatRow } from '../components'
import { useGameKeys } from '../hooks'
import type { Random } from '../random'
import { submitScore } from '../records'
import { MAX_LIVES, guessLetter, nextWord, pattern, solveAttempt, startRun, type HangmanRun } from './logic'
import '../../hangman/hangman.css'
import './hangman-solo.css'

const GAME = 'hangman'

function WordDisplay({ run }: Readonly<{ run: HangmanRun }>) {
  const shown = pattern(run.word, run.guessed)
  const board = { pattern: shown, word: run.phase === 'guess' ? null : run.word }
  // Group tiles by word so a phrase only ever wraps between words.
  const words: Tile[][] = [[]]
  for (const tile of wordTiles(board)) {
    if (tile.space) words.push([])
    else words[words.length - 1].push(tile)
  }
  const label = run.phase === 'guess' ? describePattern(shown) : [...run.word].join(', ')
  return (
    <p className="hangWord" aria-label={`Word: ${label}`}>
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

const LETTER_STATUS: Record<LetterState, string> = {
  open: '',
  correct: ', in the word',
  wrong: ', not in the word',
}

function LetterPad({ run, onGuess }: Readonly<{ run: HangmanRun; onGuess: (letter: string) => void }>) {
  return (
    <fieldset className="hangKeys" aria-label="Letters">
      {KEY_ROWS.map((row) => (
        <div key={row} className="hangKeyRow">
          {[...row].map((letter) => {
            const state = letterState(run, letter)
            const status = LETTER_STATUS[state]
            return (
              <button
                key={letter}
                type="button"
                className={`hangKey ${state}`}
                aria-label={`Letter ${letter}${status}`}
                disabled={run.phase !== 'guess' || state !== 'open'}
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

interface HangmanSoloGameProps {
  random?: Random
  words?: readonly string[]
}

export function HangmanSoloGame({ random = Math.random, words }: Readonly<HangmanSoloGameProps>) {
  const [run, setRun] = useState(() => startRun(random, words))
  const [solving, setSolving] = useState(false)
  const [attempt, setAttempt] = useState('')
  const [feedback, setFeedback] = useState('')
  const [newBest, setNewBest] = useState(false)
  const nextButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (run.phase === 'solved') nextButton.current?.focus()
  }, [run.phase])

  function update(next: HangmanRun, hit: boolean) {
    setRun(next)
    if (next.phase === 'lost') {
      setNewBest(next.streak > 0 && submitScore(GAME, 'streak', next.streak))
      setSolving(false)
      setFeedback('')
      playSound('lose')
    } else if (next.phase === 'solved') {
      setSolving(false)
      setFeedback('')
      playSound('win')
    } else {
      playSound(hit ? 'move' : 'save')
    }
  }

  function guess(letter: string) {
    if (run.phase !== 'guess' || letterState(run, letter) !== 'open') return
    const next = guessLetter(run, letter)
    setFeedback(
      next.wrong.length > run.wrong.length ? `No ${letter}. Pop!` : `Yes, ${letter} is in the word.`,
    )
    update(next, next.wrong.length === run.wrong.length)
  }

  function solve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!attempt.trim()) return
    const result = solveAttempt(run, attempt)
    setAttempt('')
    if (!result.correct) setFeedback(`“${attempt.trim().toUpperCase()}” isn’t it. Pop!`)
    update(result.run, result.correct)
  }

  function advance() {
    setRun(nextWord(run, random))
    setFeedback('')
  }

  function restart() {
    setRun(startRun(random, words))
    setNewBest(false)
    setFeedback('')
    setAttempt('')
    setSolving(false)
  }

  useGameKeys((event) => {
    if (run.phase === 'guess' && /^[a-z]$/i.test(event.key)) {
      event.preventDefault()
      guess(event.key.toUpperCase())
    }
  }, run.phase === 'guess')

  return (
    <section className="hangGame hsGame" aria-label="Hangman solo">
      <StatRow
        stats={[
          { label: 'Streak', value: run.streak },
          { label: 'Balloons', value: `${run.lives}/${MAX_LIVES}` },
        ]}
      />

      <div className="hangStage">
        <Balloons lives={run.lives} max={MAX_LIVES} />
        <div className="hangBoard">
          <WordDisplay run={run} />
          <p className="hangLives">
            {run.lives} of {MAX_LIVES} balloons left
            {run.wrong.length > 0 && (
              <>
                {' · Misses: '}
                <span className="hangMisses">{[...run.wrong].join(' ')}</span>
              </>
            )}
          </p>
        </div>
      </div>

      <p className="hsFeedback" aria-live="polite">
        {feedback}
      </p>

      {run.phase === 'guess' && (
        <>
          <LetterPad run={run} onGuess={guess} />
          {solving ? (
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
              <button type="submit" className="primary" disabled={!attempt.trim()}>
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
          )}
          <p className="muted small hsHint">A wrong solve pops a balloon.</p>
        </>
      )}

      {run.phase === 'solved' && (
        <div className="hsSolved" role="status">
          <h2>
            <PartyPopper size={22} aria-hidden /> Solved!
          </h2>
          <p>
            Streak: <b>{run.streak}</b>. Your balloons are refilled for the next word.
          </p>
          <button type="button" className="primary" ref={nextButton} onClick={advance}>
            Next word <ArrowRight aria-hidden />
          </button>
        </div>
      )}

      {run.phase === 'lost' && (
        <SoloResult title="Out of balloons" newBest={newBest} onAgain={restart} againLabel="New run">
          <p>
            The word was <b>{run.word}</b>. You solved {run.streak} {run.streak === 1 ? 'word' : 'words'} in a
            row.
          </p>
        </SoloResult>
      )}
    </section>
  )
}

export default function HangmanSoloPage() {
  return (
    <SoloShell game={GAME} title="Hangman" sub="Guess word after word before your balloons run out.">
      <HangmanSoloGame />
    </SoloShell>
  )
}
