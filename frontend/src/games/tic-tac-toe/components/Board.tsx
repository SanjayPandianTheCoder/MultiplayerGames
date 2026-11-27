import { motion } from 'framer-motion'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { markForCell, type TicTacToeModel } from '../hooks/useTicTacToe'

const GRID_SIZE = 3
const CELL_UNITS = 100
const HALF_CELL = CELL_UNITS / 2
const VIEWBOX = GRID_SIZE * CELL_UNITS

function cellCenter(index: number) {
  return {
    x: (index % GRID_SIZE) * CELL_UNITS + HALF_CELL,
    y: Math.floor(index / GRID_SIZE) * CELL_UNITS + HALF_CELL,
  }
}

function WinningLine({ line, still }: Readonly<{ line: number[]; still: boolean }>) {
  if (line.length < GRID_SIZE) return null
  const start = cellCenter(line[0])
  const end = cellCenter(line.at(-1) ?? line[0])
  return (
    <svg className="winLine" viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`} aria-hidden>
      <motion.line
        x1={start.x}
        y1={start.y}
        x2={end.x}
        y2={end.y}
        initial={{ pathLength: still ? 1 : 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: still ? 0 : 0.45, ease: 'easeOut' }}
      />
    </svg>
  )
}

export function Board({ model }: Readonly<{ model: TicTacToeModel }>) {
  const still = useReducedMotion()
  const { board } = model
  return (
    <div className="tttBoard">
      <fieldset className="ttt" aria-label="Tic Tac Toe board">
        {board.cells.map((value, index) => {
          const mark = markForCell(board, value)
          const winning = board.line.includes(index)
          return (
            <button
              type="button"
              key={`${model.round}-${index}`}
              aria-label={`Cell ${index + 1}`}
              aria-pressed={value !== 0}
              className={['cell', winning ? 'winning' : '', mark ? `mark${mark}` : ''].join(' ').trim()}
              disabled={!model.canPlay(index)}
              onClick={() => model.play(index)}
            >
              {mark && (
                <motion.span
                  initial={still ? false : { scale: 0.2, opacity: 0, rotate: -25 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                >
                  {mark}
                </motion.span>
              )}
            </button>
          )
        })}
      </fieldset>
      <WinningLine line={board.line} still={still} />
    </div>
  )
}
