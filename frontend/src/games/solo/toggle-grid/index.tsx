import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Lightbulb, RotateCcw } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { playSound } from '../../../services/sound'
import { ModePicker, SoloResult, SoloShell, StatRow } from '../components'
import { todayKey, type Random } from '../random'
import { dailyStreak, saveDaily, submitScore, useDaily } from '../records'
import {
  dailyPuzzle,
  generatePuzzle,
  litCount,
  isSolved,
  solve,
  stepFocus,
  toggle,
  type Puzzle,
} from './logic'
import './toggle-grid.css'

const GAME = 'toggle-grid'

export type Mode = 'daily' | 'size-3' | 'size-4' | 'size-5'

const MODES: readonly { value: Mode; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'size-3', label: '3×3' },
  { value: 'size-4', label: '4×4' },
  { value: 'size-5', label: '5×5' },
]

const WITH_HINTS = 'with hints'

const NAV_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'])

const sizeOf = (mode: Mode) => (mode === 'daily' ? 5 : Number(mode.slice(5)))
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function cellLabel(size: number, index: number, lit: boolean, hinted: boolean): string {
  const where = `Row ${Math.floor(index / size) + 1}, column ${(index % size) + 1}`
  return `${where}, ${lit ? 'lit' : 'off'}${hinted ? ', hint' : ''}`
}

interface PuzzleBoardProps {
  puzzle: Puzzle
  mode: Mode
  date: string
  /** A replay of a finished daily: nothing is recorded. */
  replay: boolean
  onAgain: () => void
  againLabel: string
}

/** One puzzle being played. Remounted (by key) for every new puzzle or replay. */
function PuzzleBoard({
  puzzle,
  mode,
  date,
  replay: replayProp,
  onAgain,
  againLabel,
}: Readonly<PuzzleBoardProps>) {
  const { size } = puzzle
  // Fixed at mount: solving today's daily saves it, which must not turn this run into a replay.
  const [replay] = useState(replayProp)
  const [lights, setLights] = useState(puzzle.lights)
  const [taps, setTaps] = useState(0)
  const [hint, setHint] = useState<number | null>(null)
  const [hintsUsed, setHintsUsed] = useState(0)
  const [focus, setFocus] = useState(0)
  const [result, setResult] = useState<{ newBest: boolean } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const reducedMotion = useReducedMotion()
  const cells = useRef<(HTMLButtonElement | null)[]>([])
  const solved = result !== null

  function tap(index: number) {
    if (solved) return
    const next = toggle(lights, size, index)
    const count = taps + 1
    setLights(next)
    setTaps(count)
    setHint(null)
    setFocus(index)
    if (!isSolved(next)) {
      playSound('move')
      return
    }
    const withHints = hintsUsed > 0
    let newBest = false
    if (!replay) {
      if (!withHints) newBest = submitScore(GAME, mode, count)
      if (mode === 'daily') {
        saveDaily(GAME, date, { won: true, score: count, ...(withHints ? { detail: WITH_HINTS } : {}) })
      }
    }
    setResult({ newBest })
    setAnnouncement('')
    playSound('win')
  }

  function showHint() {
    const solution = solve(lights, size)
    if (!solution || solution.length === 0) return
    const cell = solution.includes(focus) ? focus : solution[0]
    setHint(cell)
    setHintsUsed((used) => used + 1)
    setAnnouncement(`Hint: tap row ${Math.floor(cell / size) + 1}, column ${(cell % size) + 1}.`)
  }

  function restart() {
    setLights(puzzle.lights)
    setTaps(0)
    setHint(null)
    setAnnouncement('Puzzle restarted.')
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!NAV_KEYS.has(event.key)) return
    event.preventDefault()
    const next = stepFocus(size, index, event.key)
    setFocus(next)
    cells.current[next]?.focus()
  }

  const withHints = hintsUsed > 0
  return (
    <>
      <div className="tgTop">
        <StatRow
          stats={[
            { label: 'Taps', value: taps },
            { label: 'Lit', value: `${litCount(lights)} / ${size * size}` },
            ...(withHints ? [{ label: 'Hints', value: hintsUsed }] : []),
          ]}
        />
        <div className="tgActions">
          <button type="button" className="ghost" onClick={showHint} disabled={solved}>
            <Lightbulb aria-hidden /> Hint
          </button>
          <button type="button" className="ghost" onClick={restart} disabled={solved || taps === 0}>
            <RotateCcw aria-hidden /> Restart
          </button>
        </div>
      </div>

      {result && (
        <SoloResult
          title={withHints ? 'Solved with hints' : replay ? 'Replay solved' : 'All lights off!'}
          newBest={result.newBest}
          onAgain={onAgain}
          againLabel={againLabel}
        >
          <p>
            You used {plural(taps, 'tap')}. The fewest possible is {puzzle.minimum}.
          </p>
          {withHints && <p className="small">Games solved with hints don't count toward personal bests.</p>}
          {replay && <p className="small">Replays don't change your saved daily result.</p>}
        </SoloResult>
      )}

      <div
        className={`tgGrid${reducedMotion ? ' tgStill' : ''}`}
        style={{ gridTemplateColumns: `repeat(${size}, 1fr)`, maxWidth: size * 76 }}
        role="group"
        aria-label={`Puzzle, ${size} by ${size}`}
        aria-describedby="tgHelp"
      >
        {lights.map((lit, index) => (
          <button
            type="button"
            key={index}
            ref={(element) => {
              cells.current[index] = element
            }}
            className={`tgCell${lit ? ' tgLit' : ''}${hint === index ? ' tgHint' : ''}`}
            aria-pressed={lit}
            aria-label={cellLabel(size, index, lit, hint === index)}
            tabIndex={index === focus ? 0 : -1}
            disabled={solved}
            onClick={() => tap(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
            onFocus={() => setFocus(index)}
          />
        ))}
      </div>
      <p id="tgHelp" className="muted small tgHelp">
        Arrow keys move between cells; Enter or Space taps.
      </p>
      <p className="srOnly" aria-live="polite">
        {announcement}
      </p>
    </>
  )
}

function DailyDone({
  date,
  minimum,
  onReplay,
}: Readonly<{ date: string; minimum: number; onReplay: () => void }>) {
  const entry = useDaily(GAME, date)
  if (!entry) return null
  const streak = dailyStreak(GAME, date)
  return (
    <SoloResult title="Today's puzzle is solved" onAgain={onReplay} againLabel="Replay for fun">
      <p>
        You turned every light off in <b>{plural(entry.score, 'tap')}</b>
        {entry.detail === WITH_HINTS ? ' (with hints)' : ''}. The fewest possible is {minimum}.
      </p>
      <p className="small">
        {streak > 1 ? `${streak}-day streak. ` : ''}A new puzzle arrives tomorrow (UTC).
      </p>
    </SoloResult>
  )
}

interface ToggleGridGameProps {
  /** Daily puzzle date; defaults to today (UTC). */
  date?: string
  /** Source for practice puzzles. */
  random?: Random
}

export function ToggleGridGame({ date: givenDate, random = Math.random }: Readonly<ToggleGridGameProps>) {
  const [date] = useState(() => givenDate ?? todayKey())
  const [mode, setMode] = useState<Mode>('daily')
  const daily = useMemo(() => dailyPuzzle(date), [date])
  const [practice, setPractice] = useState<Puzzle | null>(null)
  /** Bumped for every new board so the board's state starts fresh. */
  const [round, setRound] = useState(0)
  const saved = useDaily(GAME, date)
  const [dailyView, setDailyView] = useState<'board' | 'saved'>(() => (saved ? 'saved' : 'board'))

  function choose(next: Mode) {
    setMode(next)
    setRound((r) => r + 1)
    if (next === 'daily') setDailyView(saved ? 'saved' : 'board')
    else setPractice(generatePuzzle(sizeOf(next), random))
  }

  function replayDaily() {
    setDailyView('board')
    setRound((r) => r + 1)
  }

  function newPractice() {
    setPractice(generatePuzzle(sizeOf(mode), random))
    setRound((r) => r + 1)
  }

  const puzzle = mode === 'daily' ? daily : practice
  return (
    <SoloShell
      game={GAME}
      title="Toggle Grid"
      sub="Each tap flips a cell and its neighbours. Turn every light off in as few taps as you can."
      actions={<ModePicker label="Puzzle" options={MODES} value={mode} onChange={choose} />}
    >
      <section className="panel tgPanel" aria-label="Toggle Grid puzzle">
        {mode === 'daily' && <p className="muted small tgDate">Daily puzzle · {date}</p>}
        {mode === 'daily' && dailyView === 'saved' && saved ? (
          <DailyDone date={date} minimum={daily.minimum} onReplay={replayDaily} />
        ) : (
          puzzle && (
            <PuzzleBoard
              key={round}
              puzzle={puzzle}
              mode={mode}
              date={date}
              replay={mode === 'daily' && saved !== undefined}
              onAgain={mode === 'daily' ? replayDaily : newPractice}
              againLabel={mode === 'daily' ? 'Replay for fun' : 'New puzzle'}
            />
          )
        )}
      </section>
    </SoloShell>
  )
}

export default function ToggleGrid() {
  return <ToggleGridGame />
}
