import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Eraser, Pencil, RefreshCw, Undo2 } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { playSound } from '../../../services/sound'
import { ModePicker, SoloResult, SoloShell, StatRow } from '../components'
import { useGameKeys, useStopwatch } from '../hooks'
import { formatScore } from '../meta'
import { dailyRandom, seededRandom, todayKey } from '../random'
import { dailyStreak, saveDaily, submitScore, useDaily } from '../records'
import {
  SIZE,
  boxOf,
  cellLabel,
  colOf,
  eraseCell,
  findConflicts,
  generatePuzzle,
  isSolved,
  moveSelection,
  noteDigits,
  placeDigit,
  rowOf,
  startPlay,
  toggleNote,
  undo,
  type Difficulty,
  type Grid,
} from './logic'
import './grid-logic.css'

const GAME = 'grid-logic'

type Mode = 'daily' | Difficulty

const MODES: { value: Mode; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
]

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
const INDEXES = Array.from({ length: SIZE }, (_, i) => i)

const newSeed = () => Math.floor(Math.random() * 2 ** 32)
const time = (seconds: number) => formatScore('time', seconds)
const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`

interface Result {
  seconds: number
  newBest: boolean
  /** 'daily' saved today's result, 'replay' replayed a finished daily, 'practice' is any other mode. */
  kind: 'daily' | 'replay' | 'practice'
}

/** False while the tab is hidden, so the clock doesn't run in the background. */
function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden)
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return visible
}

export default function GridLogicPage() {
  const [mode, setMode] = useState<Mode>('daily')
  const [seed, setSeed] = useState(newSeed)
  const [date] = useState(() => todayKey())
  const [replay, setReplay] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const saved = useDaily(GAME, date)

  const puzzleSeed = mode === 'daily' ? date : seed
  const puzzle = useMemo(
    () =>
      typeof puzzleSeed === 'string'
        ? generatePuzzle('medium', dailyRandom(GAME, puzzleSeed))
        : generatePuzzle(mode as Difficulty, seededRandom(puzzleSeed)),
    [mode, puzzleSeed],
  )

  const restart = (next: Mode) => {
    setMode(next)
    setSeed(newSeed())
    setReplay(false)
    setResult(null)
  }

  const onSolved = useCallback(
    (seconds: number) => {
      let kind: Result['kind'] = 'practice'
      let newBest = false
      if (mode === 'daily' && replay) kind = 'replay'
      else if (mode === 'daily') {
        kind = 'daily'
        saveDaily(GAME, date, { won: true, score: seconds })
        newBest = submitScore(GAME, 'daily', seconds)
      } else newBest = submitScore(GAME, mode, seconds)
      setResult({ seconds, newBest, kind })
      playSound('win')
    },
    [mode, replay, date],
  )

  const showSaved = mode === 'daily' && saved !== undefined && !replay && !result

  let resultPanel: ReactNode = null
  if (result?.kind === 'practice')
    resultPanel = (
      <SoloResult
        title="Grid solved"
        newBest={result.newBest}
        onAgain={() => restart(mode)}
        againLabel="New puzzle"
      >
        <p>Finished in {time(result.seconds)}.</p>
      </SoloResult>
    )
  else if (result?.kind === 'daily')
    resultPanel = (
      <SoloResult title="Daily grid solved" newBest={result.newBest}>
        <p>
          Finished in {time(result.seconds)}. Daily streak: {days(dailyStreak(GAME, date))}. A new grid
          arrives at midnight UTC.
        </p>
      </SoloResult>
    )
  else if (result?.kind === 'replay')
    resultPanel = (
      <SoloResult title="Replay solved">
        <p>
          Finished in {time(result.seconds)}. Your saved daily time stays{' '}
          {saved ? time(saved.score) : 'unchanged'}.
        </p>
      </SoloResult>
    )

  return (
    <SoloShell
      game={GAME}
      title="Grid Logic"
      sub="Fill every row, column and three-by-three box with the digits 1 to 9."
      actions={<ModePicker label="Puzzle" options={MODES} value={mode} onChange={restart} />}
    >
      {showSaved ? (
        <SoloResult title="Today's grid is solved" onAgain={() => setReplay(true)} againLabel="Replay puzzle">
          <p>
            Your time: <b>{time(saved.score)}</b>. Daily streak: {days(dailyStreak(GAME, date))}. Replays
            don't change your saved result. A new grid arrives at midnight UTC.
          </p>
        </SoloResult>
      ) : (
        <Board
          key={`${mode}:${puzzleSeed}:${replay}`}
          puzzle={puzzle.puzzle}
          onSolved={onSolved}
          onNew={mode === 'daily' ? undefined : () => restart(mode)}
          label={replay ? 'Daily replay' : MODES.find((m) => m.value === mode)?.label}
          result={resultPanel}
        />
      )}
    </SoloShell>
  )
}

/** Pencil notes in a small three-by-three layout, each digit in its own spot. */
function Notes({ mask }: Readonly<{ mask: number }>) {
  if (!mask) return null
  const notes = noteDigits(mask)
  return (
    <span className="glNotes" aria-hidden>
      {DIGITS.map((n) => (
        <span key={n}>{notes.includes(n) ? n : ''}</span>
      ))}
    </span>
  )
}

interface BoardProps {
  puzzle: Grid
  onSolved: (seconds: number) => void
  onNew?: () => void
  label?: string
  /** Shown above the board once it is solved. */
  result: ReactNode
}

function Board({ puzzle, onSolved, onNew, label, result }: Readonly<BoardProps>) {
  const [state, setState] = useState(() => startPlay(puzzle))
  const [selected, setSelected] = useState(() => Math.max(0, puzzle.indexOf(0)))
  const [pencil, setPencil] = useState(false)
  const visible = useDocumentVisible()
  const reduced = useReducedMotion()
  const cells = useRef<(HTMLButtonElement | null)[]>([])
  const board = useRef<HTMLDivElement>(null)

  const conflicts = useMemo(() => findConflicts(state.values), [state.values])
  const solved = useMemo(() => isSolved(state.values), [state.values])
  const seconds = useStopwatch(!solved && visible)
  const empty = state.values.filter((digit) => digit === 0).length
  const counts = useMemo(() => {
    const tally = new Array<number>(SIZE + 1).fill(0)
    for (const digit of state.values) tally[digit]++
    return tally
  }, [state.values])

  const reported = useRef(false)
  useEffect(() => {
    if (!solved || reported.current) return
    reported.current = true
    onSolved(seconds)
  }, [solved, seconds, onSolved])

  const enter = (digit: number) => {
    if (solved) return
    setState((s) => (pencil ? toggleNote(s, selected, digit) : placeDigit(s, selected, digit)))
  }
  const erase = () => {
    if (!solved) setState((s) => eraseCell(s, selected))
  }
  const select = (index: number) => {
    setSelected(index)
    if (board.current?.contains(document.activeElement)) cells.current[index]?.focus()
  }

  useGameKeys((event) => {
    if (event.key.startsWith('Arrow')) {
      event.preventDefault()
      select(moveSelection(selected, event.key))
    } else if (/^[1-9]$/.test(event.key)) {
      event.preventDefault()
      enter(Number(event.key))
    } else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
      event.preventDefault()
      erase()
    } else if (event.key === 'n' || event.key === 'N') {
      setPencil((p) => !p)
    }
  }, !solved)

  const focusDigit = state.values[selected]
  const stats = [
    { label: 'Time', value: time(seconds) },
    { label: 'Empty', value: empty },
    ...(label ? [{ label: 'Puzzle', value: label }] : []),
  ]

  return (
    <div className="glGame">
      <StatRow stats={stats} />
      {solved && result}
      <div className="glLayout">
        <div
          ref={board}
          className={`glBoard${solved ? ' solved' : ''}${reduced ? ' still' : ''}`}
          role="grid"
          aria-label="Puzzle grid"
          aria-readonly={solved || undefined}
        >
          {INDEXES.map((r) => (
            <div role="row" className="glRow" key={r}>
              {INDEXES.map((c) => {
                const index = r * SIZE + c
                const digit = state.values[index]
                const isSelected = index === selected
                const classes = ['glCell']
                if (state.given[index]) classes.push('given')
                else if (digit) classes.push('entered')
                if (isSelected) classes.push('selected')
                else if (
                  rowOf(index) === rowOf(selected) ||
                  colOf(index) === colOf(selected) ||
                  boxOf(index) === boxOf(selected)
                )
                  classes.push('peer')
                if (!isSelected && digit && digit === focusDigit) classes.push('same')
                if (conflicts[index]) classes.push('conflict')
                return (
                  <div role="gridcell" className="glSlot" key={c} aria-selected={isSelected}>
                    <button
                      type="button"
                      ref={(element) => {
                        cells.current[index] = element
                      }}
                      className={classes.join(' ')}
                      tabIndex={isSelected ? 0 : -1}
                      aria-label={cellLabel(state, index, conflicts[index])}
                      onClick={() => setSelected(index)}
                      onFocus={() => setSelected(index)}
                    >
                      {digit || <Notes mask={state.notes[index]} />}
                    </button>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <div className="glControls">
          <div className={`glPad${pencil ? ' pencil' : ''}`} role="group" aria-label="Digits">
            {DIGITS.map((digit) => (
              <button
                type="button"
                key={digit}
                className={counts[digit] >= SIZE ? 'done' : ''}
                onClick={() => enter(digit)}
                disabled={solved}
              >
                {digit}
              </button>
            ))}
          </div>
          <div className="glTools">
            <button
              type="button"
              className={`small${pencil ? ' active' : ''}`}
              aria-pressed={pencil}
              onClick={() => setPencil((p) => !p)}
              disabled={solved}
              title="Pencil notes (N)"
            >
              <Pencil aria-hidden /> Pencil
            </button>
            <button type="button" className="small" onClick={erase} disabled={solved} title="Erase (Delete)">
              <Eraser aria-hidden /> Erase
            </button>
            <button
              type="button"
              className="small"
              onClick={() => setState(undo)}
              disabled={solved || state.history.length === 0}
            >
              <Undo2 aria-hidden /> Undo
            </button>
            {onNew && !solved && (
              <button type="button" className="small ghost" onClick={onNew}>
                <RefreshCw aria-hidden /> New puzzle
              </button>
            )}
          </div>
          <p className="muted small glHint">
            {pencil ? 'Pencil is on: digits add small notes.' : 'Select a cell, then type or tap a digit.'}{' '}
            Arrows move, N toggles pencil.
          </p>
        </div>
      </div>
    </div>
  )
}
