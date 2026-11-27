import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Circle, Diamond, Play, Square, Triangle, type LucideIcon } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { SoloResult, SoloShell, StatRow } from '../components'
import { useGameKeys } from '../hooks'
import type { Random } from '../random'
import { submitScore, useBest } from '../records'
import {
  beginInput,
  initialState,
  nextRound,
  padForKey,
  phaseMessage,
  playbackSchedule,
  playbackTiming,
  press,
  PRESS_FLASH_MS,
  ROUND_PAUSE_MS,
  startRun,
  type RecallState,
} from './logic'
import { playErrorTone, playPadTone } from './tones'
import './sequence-recall.css'

interface Pad {
  name: string
  color: string
  Icon: LucideIcon
}

/** Each pad has a colour, a shape and a number, so none of them relies on colour alone. */
export const PADS: readonly Pad[] = [
  { name: 'teal circle', color: '#3ad6b5', Icon: Circle },
  { name: 'coral triangle', color: '#ff8a6b', Icon: Triangle },
  { name: 'violet square', color: '#b48cff', Icon: Square },
  { name: 'gold diamond', color: '#f5c451', Icon: Diamond },
]

interface SequenceRecallProps {
  /** Source of randomness for new steps. */
  random?: Random
  /** Multiplies every delay; tests can shrink it. */
  timeScale?: number
}

export function SequenceRecall({ random = Math.random, timeScale = 1 }: Readonly<SequenceRecallProps>) {
  const [state, setState] = useState<RecallState>(initialState)
  const [lit, setLit] = useState<number | null>(null)
  const [newBest, setNewBest] = useState(false)
  const flashTimer = useRef<number | undefined>(undefined)
  const best = useBest('sequence-recall', 'run')
  const reduced = useReducedMotion()
  const { phase, sequence } = state

  // Playback: light each pad in turn, then hand over to the player. Restarting or leaving clears the timers.
  useEffect(() => {
    if (phase !== 'watching') return
    const timing = playbackTiming(sequence.length, timeScale)
    const { events, done } = playbackSchedule(sequence, timing)
    const timers = events.map((event) =>
      window.setTimeout(() => {
        setLit(event.pad)
        if (event.pad !== null) playPadTone(event.pad, timing.on)
      }, event.at),
    )
    timers.push(
      window.setTimeout(() => {
        setLit(null)
        setState((current) => beginInput(current))
      }, done),
    )
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [phase, sequence, timeScale])

  // A short pause after a completed round, then the sequence grows by one step.
  useEffect(() => {
    if (phase !== 'correct') return
    const timer = window.setTimeout(
      () => setState((current) => nextRound(current, random)),
      ROUND_PAUSE_MS * timeScale,
    )
    return () => window.clearTimeout(timer)
  }, [phase, random, timeScale])

  useEffect(() => () => window.clearTimeout(flashTimer.current), [])

  function flash(pad: number) {
    window.clearTimeout(flashTimer.current)
    setLit(pad)
    flashTimer.current = window.setTimeout(() => setLit(null), PRESS_FLASH_MS * timeScale)
  }

  function start() {
    window.clearTimeout(flashTimer.current)
    setLit(null)
    setNewBest(false)
    setState(startRun(random))
  }

  function handlePress(pad: number) {
    if (state.phase !== 'input') return
    const next = press(state, pad)
    flash(pad)
    if (next.phase === 'over') {
      playErrorTone()
      // A run that never completed a round has no score worth keeping.
      setNewBest(next.score > 0 && submitScore('sequence-recall', 'run', next.score))
    } else {
      playPadTone(pad, PRESS_FLASH_MS)
    }
    setState(next)
  }

  useGameKeys((event) => {
    const pad = padForKey(event.key)
    if (pad === null) return
    event.preventDefault()
    handlePress(pad)
  }, phase === 'input')

  const inputOn = phase === 'input'
  const boardClasses = [
    'srBoard',
    inputOn && 'srActive',
    reduced && 'srReduced',
    phase === 'over' && 'srOver',
  ]

  return (
    <SoloShell
      game="sequence-recall"
      title="Sequence Recall"
      sub="Watch the pads light up, then repeat the sequence. Each round adds one step."
    >
      <section className="panel srPanel" aria-label="Sequence Recall board">
        <StatRow
          stats={[
            { label: 'Length', value: sequence.length || '—' },
            { label: 'Score', value: state.score },
            { label: 'Best', value: best ?? '—' },
          ]}
        />
        <p className={`srPhase srPhase-${phase}`} aria-live="polite">
          {phase === 'over' ? '' : phaseMessage(state)}
        </p>
        <div className={boardClasses.filter(Boolean).join(' ')} role="group" aria-label="Pads">
          {PADS.map((pad, index) => (
            <button
              key={pad.name}
              type="button"
              className={lit === index ? 'srPad srLit' : 'srPad'}
              style={{ '--sr-pad': pad.color } as CSSProperties}
              aria-label={`Pad ${index + 1}, ${pad.name}`}
              aria-keyshortcuts={String(index + 1)}
              aria-disabled={!inputOn}
              onClick={() => handlePress(index)}
            >
              <pad.Icon className="srShape" aria-hidden />
              <span className="srNumber" aria-hidden>
                {index + 1}
              </span>
            </button>
          ))}
        </div>
        {phase === 'idle' && (
          <button type="button" className="primary srStart" onClick={start}>
            <Play aria-hidden /> Start
          </button>
        )}
        {phase === 'over' && (
          <SoloResult title="Sequence broken" newBest={newBest} onAgain={start}>
            <p>
              {state.score === 0
                ? 'No full sequence this time.'
                : `Longest sequence: ${state.score} ${state.score === 1 ? 'step' : 'steps'}.`}
            </p>
            {state.expected !== null && (
              <p className="muted small">
                The next pad was {state.expected + 1}, the {PADS[state.expected].name}.
              </p>
            )}
          </SoloResult>
        )}
        <p className="muted small srHelp">Click or tap the pads, or press 1–4 on your turn.</p>
      </section>
    </SoloShell>
  )
}

export default function SequenceRecallPage() {
  return <SequenceRecall />
}
