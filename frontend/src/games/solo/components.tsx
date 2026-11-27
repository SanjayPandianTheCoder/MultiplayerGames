import type { KeyboardEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Trophy } from 'lucide-react'
import { PageHeading } from '../../components/common/PageHeading'
import { paths } from '../../config/routes'
import { SOLO_BESTS, formatScore } from './meta'
import { useSoloRecords } from './records'
import './solo.css'

/** Personal bests for a solo game, as compact chips. Modes without a score yet are left out. */
export function BestStrip({ game }: Readonly<{ game: string }>) {
  const bests = useSoloRecords((s) => s.bests)
  const shown = (SOLO_BESTS[game] ?? []).filter((spec) => bests[`${game}/${spec.mode}`] !== undefined)
  if (shown.length === 0) return null
  return (
    <ul className="soloBests" aria-label="Personal bests">
      {shown.map((spec) => (
        <li key={spec.mode}>
          <Trophy size={13} aria-hidden /> {spec.label}{' '}
          <b>{formatScore(spec.format, bests[`${game}/${spec.mode}`])}</b>
        </li>
      ))}
    </ul>
  )
}

/** Every personal best for a game, including the ones not set yet. Shown on the game page. */
export function SoloBestsPanel({ game }: Readonly<{ game: string }>) {
  const bests = useSoloRecords((s) => s.bests)
  const specs = SOLO_BESTS[game] ?? []
  if (specs.length === 0) return null
  return (
    <section className="panel" aria-label="Personal bests">
      <h2>
        <Trophy aria-hidden /> Personal bests
      </h2>
      <dl className="soloBestList">
        {specs.map((spec) => {
          const value = bests[`${game}/${spec.mode}`]
          return (
            <div key={spec.mode}>
              <dt>{spec.label}</dt>
              <dd>{value === undefined ? '—' : formatScore(spec.format, value)}</dd>
            </div>
          )
        })}
      </dl>
      <p className="muted small">Saved on this device.</p>
    </section>
  )
}

interface SoloShellProps {
  /** Catalog slug, used for the back link and personal bests. */
  game: string
  title: string
  sub?: string
  /** Controls shown beside the heading, e.g. a mode picker. */
  actions?: ReactNode
  children: ReactNode
}

/** Common frame for every solo game: heading, personal bests, the board and a link back to the game page. */
export function SoloShell({ game, title, sub, actions, children }: Readonly<SoloShellProps>) {
  return (
    <div className="soloPage">
      <PageHeading label="SOLO" title={title} sub={sub} actions={actions} />
      <BestStrip game={game} />
      {children}
      <Link className="backLink" to={paths.game(game)}>
        <ArrowLeft size={15} aria-hidden /> Back to game page
      </Link>
    </div>
  )
}

interface ModePickerProps<T extends string> {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
  /** Extra class for placement, e.g. inside a heading row. */
  className?: string
}

const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown'])
const PREVIOUS_KEYS = new Set(['ArrowLeft', 'ArrowUp'])

/**
 * Segmented radio group for difficulty, size or daily/practice. Behaves like a native radio group: only the
 * selected option is in the tab order, and the arrow keys move the selection (wrapping at the ends).
 */
export function ModePicker<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  className,
}: Readonly<ModePickerProps<T>>) {
  const selected = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    let step = 0
    if (NEXT_KEYS.has(event.key)) step = 1
    else if (PREVIOUS_KEYS.has(event.key)) step = -1
    if (step === 0 || disabled || options.length === 0) return
    event.preventDefault()
    const next = (selected + step + options.length) % options.length
    onChange(options[next].value)
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')
    buttons[next]?.focus()
  }
  return (
    <div
      className={['segmented soloModes', className].filter(Boolean).join(' ')}
      role="radiogroup"
      aria-label={label}
      onKeyDown={move}
    >
      {options.map((option, index) => (
        <button
          type="button"
          key={option.value}
          role="radio"
          aria-checked={value === option.value}
          tabIndex={index === selected ? 0 : -1}
          className={value === option.value ? 'active' : ''}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** Live numbers above a board, e.g. score, moves and time. */
export function StatRow({ stats }: Readonly<{ stats: { label: string; value: ReactNode }[] }>) {
  return (
    <dl className="soloStats">
      {stats.map((stat) => (
        <div key={stat.label}>
          <dt>{stat.label}</dt>
          <dd>{stat.value}</dd>
        </div>
      ))}
    </dl>
  )
}

interface SoloResultProps {
  title: string
  children?: ReactNode
  /** True when this result set a new personal best. */
  newBest?: boolean
  onAgain?: () => void
  againLabel?: string
}

/** End-of-game summary with an optional play-again button. Announced to screen readers. */
export function SoloResult({
  title,
  children,
  newBest,
  onAgain,
  againLabel = 'Play again',
}: Readonly<SoloResultProps>) {
  return (
    <div className="soloResult" role="status">
      <h2>{title}</h2>
      {newBest && (
        <p className="soloNewBest">
          <Trophy size={15} aria-hidden /> New personal best!
        </p>
      )}
      {children}
      {onAgain && (
        <button type="button" className="primary" onClick={onAgain}>
          <RotateCcw aria-hidden />
          {againLabel}
        </button>
      )}
    </div>
  )
}
