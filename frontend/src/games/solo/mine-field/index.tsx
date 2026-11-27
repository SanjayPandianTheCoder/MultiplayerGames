import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { Flag, FlagOff, RefreshCw } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { playSound } from '../../../services/sound'
import { ModePicker, SoloResult, SoloShell, StatRow } from '../components'
import { useStopwatch } from '../hooks'
import { formatScore } from '../meta'
import { submitScore } from '../records'
import {
  MODES,
  cellLabel,
  cellView,
  createGame,
  minesLeft,
  moveFocus,
  reveal,
  toggleFlag,
  type Difficulty,
  type MineGame,
} from './logic'
import './mine-field.css'

const GAME = 'mine-field'

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: 'easy', label: 'Easy 9×9' },
  { value: 'medium', label: 'Medium 12×12' },
  { value: 'hard', label: 'Hard 16×16' },
]

type Tool = 'reveal' | 'flag'

const TOOLS: { value: Tool; label: string }[] = [
  { value: 'reveal', label: 'Reveal' },
  { value: 'flag', label: 'Flag' },
]

const LONG_PRESS_MS = 450
const MOVE_TOLERANCE = 10
/** A click this soon after Enter/Space on the same cell is the browser's synthetic click for that key. */
const KEY_CLICK_MS = 600

const newSeed = () => Math.floor(Math.random() * 2 ** 32)

export default function MineFieldPage() {
  const [mode, setMode] = useState<Difficulty>('easy')
  const [round, setRound] = useState(0)
  const restart = (next: Difficulty) => {
    setMode(next)
    setRound((r) => r + 1)
  }
  return (
    <SoloShell
      game={GAME}
      title="Mine Field"
      sub="Numbers count the mines touching a cell. Reveal every safe cell; your first reveal is always safe."
      actions={<ModePicker label="Difficulty" options={DIFFICULTIES} value={mode} onChange={restart} />}
    >
      <Field key={`${mode}:${round}`} mode={mode} onRestart={() => restart(mode)} />
    </SoloShell>
  )
}

/** A small original mine glyph: a round core with short spikes. */
function MineGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="mfGlyph">
      <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8" />
      </g>
      <circle cx="12" cy="12" r="6" fill="currentColor" />
      <circle cx="10" cy="10" r="1.7" fill="#fff" opacity=".7" />
    </svg>
  )
}

interface Press {
  timer: number | null
  x: number
  y: number
  /** A long press or touch context menu already flagged, so the click that follows is ignored. */
  fired: boolean
  pointer: string
  keyAt: number
}

function Field({ mode, onRestart }: Readonly<{ mode: Difficulty; onRestart: () => void }>) {
  const [game, setGame] = useState(() => createGame(MODES[mode], newSeed()))
  const [tool, setTool] = useState<Tool>('reveal')
  const [focus, setFocus] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const reduced = useReducedMotion()
  const seconds = useStopwatch(game.status === 'playing')
  const cells = useRef<(HTMLButtonElement | null)[]>([])
  const current = useRef(game)
  current.current = game
  const press = useRef<Press>({ timer: null, x: 0, y: 0, fired: false, pointer: '', keyAt: -Infinity })

  const apply = (change: (game: MineGame) => MineGame) => {
    const before = current.current
    const next = change(before)
    if (next === before) return
    current.current = next
    setGame(next)
    if (next.status === 'won' && before.status !== 'won') {
      setNewBest(submitScore(GAME, mode, seconds))
      playSound('win')
    } else if (next.status === 'lost' && before.status !== 'lost') {
      playSound('lose')
    }
  }
  const open = (index: number) => apply((g) => reveal(g, index))
  const flag = (index: number) => apply((g) => toggleFlag(g, index))
  const primary = (index: number) => {
    if (tool === 'flag' && current.current.cells[index] !== 'revealed') flag(index)
    else open(index)
  }

  const cancelPress = () => {
    if (press.current.timer !== null) window.clearTimeout(press.current.timer)
    press.current.timer = null
  }
  const onPointerDown = (event: PointerEvent, index: number) => {
    cancelPress()
    press.current.fired = false
    press.current.pointer = event.pointerType
    if (event.pointerType === 'mouse') return
    press.current.x = event.clientX
    press.current.y = event.clientY
    press.current.timer = window.setTimeout(() => {
      press.current.timer = null
      press.current.fired = true
      flag(index)
      navigator.vibrate?.(15)
    }, LONG_PRESS_MS)
  }
  const onPointerMove = (event: PointerEvent) => {
    if (press.current.timer === null) return
    const moved = Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y)
    if (moved > MOVE_TOLERANCE) cancelPress()
  }
  const onContextMenu = (event: MouseEvent, index: number) => {
    event.preventDefault()
    if (press.current.fired) return
    cancelPress()
    // Touch browsers fire contextmenu for a long press; treat it as that press and swallow its click.
    press.current.fired = press.current.pointer !== 'mouse' && press.current.pointer !== ''
    flag(index)
  }
  const onClick = (event: MouseEvent, index: number) => {
    if (press.current.fired) {
      press.current.fired = false
      return
    }
    if (event.detail === 0 && performance.now() - press.current.keyAt < KEY_CLICK_MS) return
    primary(index)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    const key = event.key
    if (key.startsWith('Arrow') || key === 'Home' || key === 'End') {
      event.preventDefault()
      const next = moveFocus(focus, key, game.rows, game.cols)
      setFocus(next)
      cells.current[next]?.focus()
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault()
      press.current.keyAt = performance.now()
      open(focus)
    } else if (key === 'f' || key === 'F') {
      event.preventDefault()
      flag(focus)
    }
  }

  const over = game.status === 'won' || game.status === 'lost'
  const safeTotal = game.rows * game.cols - game.mines
  const safeOpen = game.cells.filter((state, index) => state === 'revealed' && !game.mineAt[index]).length
  const rows = Array.from({ length: game.rows }, (_, r) => r)
  const cols = Array.from({ length: game.cols }, (_, c) => c)

  return (
    <div className="mfGame">
      <div className="mfTop">
        <StatRow
          stats={[
            { label: 'Mines left', value: minesLeft(game) },
            { label: 'Time', value: formatScore('time', seconds) },
          ]}
        />
        <div className="mfTools">
          <ModePicker label="Tap action" options={TOOLS} value={tool} onChange={setTool} disabled={over} />
          <button type="button" className="small ghost" onClick={onRestart}>
            <RefreshCw aria-hidden /> New field
          </button>
        </div>
      </div>
      {game.status === 'won' && (
        <SoloResult title="Field cleared" newBest={newBest} onAgain={onRestart} againLabel="New field">
          <p>Cleared in {formatScore('time', seconds)}.</p>
        </SoloResult>
      )}
      {game.status === 'lost' && (
        <SoloResult title="You hit a mine" onAgain={onRestart} againLabel="Try again">
          <p>
            You opened {safeOpen} of {safeTotal} safe cells.
          </p>
        </SoloResult>
      )}
      <div className="mfScroll">
        <div
          className={`mfBoard ${game.status}${reduced ? ' still' : ''}`}
          role="grid"
          aria-label={`Mine field, ${game.rows} by ${game.cols}, ${game.mines} mines`}
          style={{ '--cols': game.cols } as CSSProperties}
          onKeyDown={onKeyDown}
        >
          {rows.map((r) => (
            <div role="row" className="mfRow" key={r}>
              {cols.map((c) => {
                const index = r * game.cols + c
                const view = cellView(game, index)
                const count = game.counts[index] ?? 0
                return (
                  <div role="gridcell" className="mfSlot" key={c}>
                    <button
                      type="button"
                      ref={(element) => {
                        cells.current[index] = element
                      }}
                      className={`mfCell ${view}${view === 'number' ? ` n${count}` : ''}`}
                      tabIndex={index === focus ? 0 : -1}
                      aria-label={cellLabel(game, index)}
                      aria-disabled={over || undefined}
                      onFocus={() => setFocus(index)}
                      onClick={(event) => !over && onClick(event, index)}
                      onContextMenu={(event) => onContextMenu(event, index)}
                      onPointerDown={(event) => onPointerDown(event, index)}
                      onPointerMove={onPointerMove}
                      onPointerUp={cancelPress}
                      onPointerCancel={cancelPress}
                      onPointerLeave={cancelPress}
                    >
                      {view === 'number' && count > 0 && count}
                      {view === 'flag' && <Flag aria-hidden fill="currentColor" strokeWidth={2.5} />}
                      {view === 'wrongFlag' && <FlagOff aria-hidden strokeWidth={2.5} />}
                      {(view === 'mine' || view === 'exploded') && <MineGlyph />}
                    </button>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="muted small mfHint">
        {tool === 'flag' ? 'Flag mode: taps place flags.' : 'Tap to reveal.'} Right-click or long-press to
        flag. Keyboard: arrows move, Enter reveals, F flags.
      </p>
    </div>
  )
}
