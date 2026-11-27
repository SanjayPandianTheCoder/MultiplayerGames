import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { motion } from 'framer-motion'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import type { DropFourModel } from '../hooks/useDropFour'
import { columnCount, landingRow } from '../types'
import '../drop-four.css'

interface GridProps {
  model: DropFourModel
  /** Touch layouts: the first tap aims, a second tap on the same column drops. */
  confirmTap?: boolean
}

function Disc({
  seat,
  falling,
  rows,
  still,
}: Readonly<{ seat: number; falling: number; rows: number; still: boolean }>) {
  return (
    <motion.span
      className={`dropDisc seat${seat}`}
      initial={still || falling < 0 ? false : { y: `${-(falling + 1) * 112}%` }}
      animate={{ y: 0 }}
      transition={{ type: 'spring', stiffness: 520, damping: 30, mass: 0.6 + falling / rows }}
    />
  )
}

export function Grid({ model, confirmTap = false }: Readonly<GridProps>) {
  const still = useReducedMotion()
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const { board } = model
  const columns = Array.from({ length: board.columns }, (_, column) => column)
  const rows = Array.from({ length: board.rows }, (_, row) => row)

  function choose(column: number) {
    if (confirmTap && model.aim !== column) model.aimAt(column)
    else model.drop(column)
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, column: number) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = (column + step + board.columns) % board.columns
    buttons.current[next]?.focus()
  }

  function hover(event: PointerEvent<HTMLButtonElement>, column: number) {
    // Touch pointers "enter" on tap; aiming there is handled by the tap itself.
    if (event.pointerType === 'mouse') model.aimAt(column)
  }

  return (
    <fieldset
      className="dropGrid"
      aria-label="Drop Four grid"
      style={{ gridTemplateColumns: `repeat(${board.columns}, 1fr)` }}
      onPointerLeave={(event) => {
        // Touch pointers also "leave" after every tap, which would undo a tap-to-aim.
        if (event.pointerType === 'mouse') model.aimAt(null)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) model.aimAt(null)
      }}
    >
      {columns.map((column) => {
        const full = board.columnsFull[column]
        const landing = landingRow(board, column)
        const mine = model.aim === column
        const rivals = model.rivalAim === column
        return (
          <button
            key={column}
            ref={(element) => {
              buttons.current[column] = element
            }}
            type="button"
            className={['dropColumn', mine ? 'aimed' : '', rivals ? 'rivalAimed' : ''].join(' ').trim()}
            aria-label={`Column ${column + 1}, ${full ? 'full' : `${columnCount(board, column)} of ${board.rows} filled`}`}
            disabled={!model.canDrop(column)}
            onPointerEnter={(event) => hover(event, column)}
            onFocus={(event) => {
              // A tap also focuses the button; in tap-to-confirm mode only keyboard focus may aim, or the
              // first tap would aim and drop at once.
              if (!confirmTap || event.currentTarget.matches(':focus-visible')) model.aimAt(column)
            }}
            onKeyDown={(event) => moveFocus(event, column)}
            onClick={() => choose(column)}
          >
            {rows.map((row) => {
              const cell = row * board.columns + column
              const value = board.cells[cell]
              const classes = [
                'dropSlot',
                board.line.includes(cell) ? 'winning' : '',
                cell === board.lastCell ? 'latest' : '',
              ]
              let ghost: string | null = null
              if (value === 0 && row === landing) {
                if (mine) ghost = `dropGhost seat${model.mySeat}`
                else if (rivals) ghost = `dropGhost rival seat${model.rivalSeat}`
              }
              return (
                <span key={`${model.round}-${cell}`} className={classes.join(' ').trim()} aria-hidden>
                  {value !== 0 && (
                    <Disc
                      seat={value - 1}
                      falling={cell === board.lastCell ? row : -1}
                      rows={board.rows}
                      still={still}
                    />
                  )}
                  {ghost && <span className={ghost} />}
                </span>
              )
            })}
          </button>
        )
      })}
    </fieldset>
  )
}
