import { motion } from 'framer-motion'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import type { BingoModel } from '../hooks/useBingo'

function cellClass(model: BingoModel, index: number, value: number): string {
  const classes = ['bingoCell']
  if (model.setup && model.selected === index) classes.push('selected')
  if (!model.setup && model.called.has(value)) classes.push('marked')
  if (model.lineCells.has(index)) classes.push('inLine')
  if (value === model.lastCalled) classes.push('last')
  return classes.join(' ')
}

function cellLabel(model: BingoModel, value: number): string {
  if (model.setup) return `Number ${value}`
  if (model.called.has(value)) return `${value}, called`
  return `Call ${value}`
}

export function BingoGrid({ model }: Readonly<{ model: BingoModel }>) {
  const still = useReducedMotion()
  return (
    <fieldset className="bingoGrid" aria-label="Your Bingo board">
      {model.cells.map((value, index) => (
        <button
          type="button"
          key={value}
          aria-label={cellLabel(model, value)}
          className={cellClass(model, index, value)}
          disabled={model.cellDisabled(index)}
          onClick={() => model.pressCell(index)}
        >
          <motion.span
            layout={!still}
            animate={model.called.has(value) && !model.setup ? { scale: [1, 1.18, 1] } : { scale: 1 }}
            transition={{ duration: still ? 0 : 0.35 }}
          >
            {value}
          </motion.span>
        </button>
      ))}
    </fieldset>
  )
}
