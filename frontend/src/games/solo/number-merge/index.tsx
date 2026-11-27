import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Plus, Sparkles, Undo2 } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { playSound } from '../../../services/sound'
import { SoloResult, SoloShell, StatRow } from '../components'
import { useGameKeys } from '../hooks'
import type { Random } from '../random'
import { submitScore, useBest } from '../records'
import {
  biggestTile,
  GOAL,
  move,
  SIZE,
  startGame,
  swipeDirection,
  undo,
  type Board,
  type Direction,
  type MergeGame,
} from './logic'
import './number-merge.css'

const GAME = 'number-merge'

const KEYS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
}

const PAD: { direction: Direction; label: string; icon: typeof ArrowUp }[] = [
  { direction: 'up', label: 'Slide up', icon: ArrowUp },
  { direction: 'left', label: 'Slide left', icon: ArrowLeft },
  { direction: 'down', label: 'Slide down', icon: ArrowDown },
  { direction: 'right', label: 'Slide right', icon: ArrowRight },
]

/** Colour band for a tile; everything past the goal shares the top band. */
function tileClass(value: number): string {
  if (value === 0) return ''
  return value > GOAL ? 'nmTile nmVMax' : `nmTile nmV${value}`
}

function cellLabel(index: number, value: number): string {
  const where = `Row ${Math.floor(index / SIZE) + 1}, column ${(index % SIZE) + 1}`
  return `${where}, ${value === 0 ? 'empty' : value}`
}

interface Outcome {
  score: number
  tile: number
  newScore: boolean
  newTile: boolean
}

/** Saves a finished run's score and biggest tile as personal bests. */
function record(game: MergeGame): Outcome {
  const tile = biggestTile(game.board)
  return {
    score: game.score,
    tile,
    newScore: submitScore(GAME, 'score', game.score),
    newTile: submitScore(GAME, 'tile', tile),
  }
}

interface NumberMergeGameProps {
  /** Source for new tiles; tests pass a seeded one. */
  random?: Random
  /** Starting board instead of two random tiles. */
  initial?: Board
}

export function NumberMergeGame({ random = Math.random, initial }: Readonly<NumberMergeGameProps>) {
  const [game, setGame] = useState(() => startGame(random, initial))
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [celebration, setCelebration] = useState<'none' | 'shown' | 'dismissed'>(() =>
    biggestTile(game.board) >= GOAL ? 'dismissed' : 'none',
  )
  const [announcement, setAnnouncement] = useState('')
  const best = useBest(GAME, 'score')
  const reducedMotion = useReducedMotion()
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null)

  function play(direction: Direction) {
    const next = move(game, direction, random)
    if (next === game) return
    setGame(next)
    if (celebration === 'none' && biggestTile(next.board) >= GOAL) {
      setCelebration('shown')
      setAnnouncement(`You made a ${GOAL} tile! Keep going for a bigger one.`)
      playSound('win')
    } else if (!next.over) {
      playSound(next.gained > 0 ? 'turn' : 'move')
    }
    if (next.over) {
      setOutcome(record(next))
      setAnnouncement('')
      playSound('lose')
    }
  }

  function restart() {
    if (!game.over && game.moves > 0) record(game)
    const fresh = startGame(random)
    setGame(fresh)
    setOutcome(null)
    setCelebration('none')
    setAnnouncement('')
  }

  useGameKeys((event) => {
    const direction = KEYS[event.key] ?? KEYS[event.key.toLowerCase()]
    if (!direction) return
    event.preventDefault()
    play(direction)
  }, !game.over)

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (game.over || (event.pointerType === 'mouse' && event.button !== 0)) return
    swipe.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const start = swipe.current
    swipe.current = null
    if (!start || start.id !== event.pointerId) return
    const direction = swipeDirection(event.clientX - start.x, event.clientY - start.y)
    if (direction) play(direction)
  }

  const biggest = biggestTile(game.board)

  return (
    <SoloShell
      game={GAME}
      title="Number Merge"
      sub="Slide the tiles. Equal tiles that meet merge into their sum."
    >
      <section className="panel nmPanel" aria-label="Number Merge game">
        <div className="nmTop">
          <StatRow
            stats={[
              {
                label: 'Score',
                value: (
                  <span className="nmScore">
                    {game.score.toLocaleString()}
                    {game.gained > 0 && !reducedMotion && (
                      <span key={game.moves} className="nmGain" aria-hidden>
                        +{game.gained}
                      </span>
                    )}
                  </span>
                ),
              },
              { label: 'Best', value: Math.max(best ?? 0, game.score).toLocaleString() },
              { label: 'Biggest', value: biggest.toLocaleString() },
              { label: 'Moves', value: game.moves },
            ]}
          />
          <div className="nmActions">
            <button
              type="button"
              className="ghost"
              onClick={() => setGame(undo(game))}
              disabled={!game.previous || game.over}
              title="Takes back your last slide once"
            >
              <Undo2 aria-hidden /> Undo
            </button>
            <button type="button" className="ghost" onClick={restart}>
              <Plus aria-hidden /> New game
            </button>
          </div>
        </div>

        {celebration === 'shown' && (
          <div className="nmCelebrate">
            <Sparkles aria-hidden className={reducedMotion ? '' : 'nmSparkle'} />
            <p>
              <b>{GOAL} reached!</b> The board is still yours. See how far it goes.
            </p>
            <button type="button" className="small" onClick={() => setCelebration('dismissed')}>
              Keep going
            </button>
          </div>
        )}

        {outcome && (
          <SoloResult title="No more slides" newBest={outcome.newScore || outcome.newTile} onAgain={restart}>
            <p>
              Final score <b>{outcome.score.toLocaleString()}</b> with a biggest tile of{' '}
              <b>{outcome.tile.toLocaleString()}</b> in {game.moves} {game.moves === 1 ? 'move' : 'moves'}.
            </p>
          </SoloResult>
        )}

        <div
          className={`nmBoard${reducedMotion ? ' nmStill' : ''}${game.over ? ' nmOver' : ''}`}
          role="group"
          aria-label={`Board, ${SIZE} by ${SIZE}`}
          aria-describedby="nmHelp"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (swipe.current = null)}
        >
          {game.board.map((value, index) => {
            const fresh = index === game.spawned
            const merged = game.merged.includes(index)
            const animate = fresh ? ' nmNew' : merged ? ' nmMerged' : ''
            return (
              <div key={index} className="nmCell" role="img" aria-label={cellLabel(index, value)}>
                {value > 0 && (
                  <span
                    key={animate ? `${game.moves}` : 'tile'}
                    className={`${tileClass(value)}${animate}`}
                    data-digits={String(value).length}
                  >
                    {value}
                  </span>
                )}
              </div>
            )
          })}
        </div>

        <div className="nmPad" role="group" aria-label="Slide controls">
          {PAD.map(({ direction, label, icon: Icon }) => (
            <button
              type="button"
              key={direction}
              className={`nmPad-${direction}`}
              aria-label={label}
              disabled={game.over}
              onClick={() => play(direction)}
            >
              <Icon aria-hidden />
            </button>
          ))}
        </div>

        <p id="nmHelp" className="muted small nmHelp">
          Arrow keys or WASD slide every tile. On a touch screen, swipe on the board.
        </p>
        <p className="srOnly" aria-live="polite">
          {announcement}
        </p>
      </section>
    </SoloShell>
  )
}

export default function NumberMerge() {
  return <NumberMergeGame />
}
