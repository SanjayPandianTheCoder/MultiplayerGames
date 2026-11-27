import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Delete, Heart, Play, Shuffle, SkipForward } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { playSound } from '../../../services/sound'
import { SoloResult, SoloShell, StatRow } from '../components'
import { useStopwatch } from '../hooks'
import { formatScore } from '../meta'
import type { Random } from '../random'
import { submitScore } from '../records'
import {
  BONUS_WINDOW,
  RUN_SECONDS,
  START_LIVES,
  answer,
  cleanAnswer,
  reshuffle,
  skip,
  startRun,
  tick,
  usedTiles,
  type Run,
} from './logic'
import './word-scramble.css'

const GAME = 'word-scramble'

function Lives({ lives }: Readonly<{ lives: number }>) {
  return (
    <span className="wsLives" aria-label={`${lives} of ${START_LIVES} lives`}>
      {Array.from({ length: START_LIVES }, (_, i) => (
        <Heart key={i} size={16} aria-hidden className={i < lives ? 'wsFull' : 'wsLost'} />
      ))}
    </span>
  )
}

interface WordScrambleGameProps {
  random?: Random
  words?: readonly string[]
}

export function WordScrambleGame({ random = Math.random, words }: Readonly<WordScrambleGameProps>) {
  const still = useReducedMotion()
  const [run, setRun] = useState<Run | null>(null)
  const [runId, setRunId] = useState(0)
  const [typed, setTyped] = useState('')
  const [feedback, setFeedback] = useState('')
  const [newBest, setNewBest] = useState(false)
  const finishedRun = useRef(-1)
  const input = useRef<HTMLInputElement>(null)
  const running = !!run && !run.ended
  const elapsed = useStopwatch(running, runId)
  const timeLeft = Math.max(0, RUN_SECONDS - elapsed)

  function end(next: Run) {
    setRun(next)
    if (finishedRun.current === runId) return
    finishedRun.current = runId
    setNewBest(next.score > 0 && submitScore(GAME, 'run', next.score))
    setFeedback(next.ended === 'time' ? 'Time’s up!' : 'Out of lives!')
    playSound('lose')
  }

  useEffect(() => {
    // Only the clock drives the time-out, so the run itself isn't a dependency.
    if (run && !run.ended && elapsed >= RUN_SECONDS) end(tick(run, elapsed))
  }, [elapsed])

  function start() {
    setRun(startRun(random, words))
    setRunId((id) => id + 1)
    setTyped('')
    setFeedback('')
    setNewBest(false)
    window.setTimeout(() => input.current?.focus(), 0)
  }

  function check(text: string, explicit: boolean) {
    if (!run || run.ended) return
    const result = answer(run, text, elapsed, random)
    if (result.correct) {
      setRun(result.run)
      setTyped('')
      setFeedback(`Correct! ${run.round.word} +${result.run.lastPoints ?? 0}`)
      playSound('goal')
    } else if (explicit) {
      setFeedback(
        cleanAnswer(text).length < run.round.word.length ? 'Use all the letters.' : 'Not quite, try again.',
      )
    }
  }

  function type(text: string) {
    if (!run) return
    const clean = cleanAnswer(text).slice(0, run.round.word.length)
    setTyped(clean)
    if (clean.length === run.round.word.length) check(clean, false)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    check(typed, true)
  }

  function giveUp() {
    if (!run || run.ended) return
    const word = run.round.word
    const next = skip(run, elapsed, random)
    setTyped('')
    if (next.ended) {
      end(next)
      return
    }
    setRun(next)
    setFeedback(`Skipped. The word was ${word}.`)
    playSound('save')
  }

  if (!run) {
    return (
      <section className="panel wsGame" aria-label="Word Scramble">
        <div className="wsIntro">
          <p>
            Unscramble as many words as you can in {RUN_SECONDS} seconds. Longer words score more, and answers
            inside {BONUS_WINDOW} seconds earn a bonus. You have {START_LIVES} lives for skips.
          </p>
          <button type="button" className="primary" onClick={start}>
            <Play aria-hidden /> Start run
          </button>
        </div>
      </section>
    )
  }

  const used = usedTiles(run.round.letters, typed)
  return (
    <section className="panel wsGame" aria-label="Word Scramble">
      <StatRow
        stats={[
          {
            label: 'Time',
            value: (
              <span className={timeLeft <= 10 && running ? 'wsLow' : undefined}>
                {formatScore('time', timeLeft)}
              </span>
            ),
          },
          { label: 'Score', value: run.score },
          { label: 'Streak', value: run.streak },
          { label: 'Lives', value: <Lives lives={run.lives} /> },
        ]}
      />

      {run.ended ? (
        <SoloResult
          title={run.ended === 'time' ? 'Time’s up!' : 'Out of lives'}
          newBest={newBest}
          onAgain={start}
        >
          <p>
            You scored <b>{run.score.toLocaleString()}</b> with {run.solved}{' '}
            {run.solved === 1 ? 'word' : 'words'} solved and a best streak of {run.bestStreak}.
          </p>
          {run.ended === 'lives' && <p className="muted small">The last word was {run.round.word}.</p>}
        </SoloResult>
      ) : (
        <>
          <div
            key={`${run.solved}-${run.lives}`}
            className={still ? 'wsTiles' : 'wsTiles wsDeal'}
            role="group"
            aria-label={`Scrambled letters: ${[...run.round.letters].join(' ')}`}
          >
            {[...run.round.letters].map((letter, i) => (
              <button
                type="button"
                key={i}
                className={used[i] ? 'wsTile wsUsed' : 'wsTile'}
                disabled={used[i]}
                aria-label={used[i] ? `${letter}, used` : letter}
                onClick={() => type(typed + letter)}
              >
                {letter}
              </button>
            ))}
          </div>

          <form className="wsAnswer" onSubmit={submit}>
            <input
              ref={input}
              type="text"
              aria-label="Your answer"
              placeholder="Type the word"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={run.round.word.length}
              value={typed}
              onChange={(event) => type(event.target.value)}
            />
            <button type="submit" className="primary" disabled={!typed}>
              Enter
            </button>
          </form>

          <div className="wsActions">
            <button type="button" className="ghost" onClick={() => setRun(reshuffle(run, random))}>
              <Shuffle aria-hidden /> Shuffle
            </button>
            <button type="button" className="ghost" disabled={!typed} onClick={() => setTyped('')}>
              <Delete aria-hidden /> Clear
            </button>
            <button type="button" className="ghost" onClick={giveUp}>
              <SkipForward aria-hidden /> Skip (−1 life)
            </button>
          </div>
        </>
      )}

      <p className="wsFeedback" aria-live="polite">
        {feedback}
      </p>
    </section>
  )
}

export default function WordScramblePage() {
  return (
    <SoloShell game={GAME} title="Word Scramble" sub="Unscramble words against the clock.">
      <WordScrambleGame />
    </SoloShell>
  )
}
