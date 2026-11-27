import { motion } from 'framer-motion'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { BINGO_LETTERS } from '../types'

interface LetterBarProps {
  lines: number
  size?: 'sm' | 'lg'
  label?: string
}

/** One BINGO letter lights up for every completed line. */
export function LetterBar({ lines, size = 'lg', label = 'Your progress' }: Readonly<LetterBarProps>) {
  const still = useReducedMotion()
  const earned = Math.min(lines, BINGO_LETTERS.length)
  return (
    <div
      className={`letterbar ${size}`}
      role="img"
      aria-label={`${label}: ${earned} of ${BINGO_LETTERS.length} lines`}
    >
      {BINGO_LETTERS.map((letter, index) => (
        <motion.b
          key={letter}
          className={index < earned ? 'on' : ''}
          initial={false}
          animate={index < earned && !still ? { scale: [1, 1.3, 1] } : { scale: 1 }}
          transition={{ duration: 0.4 }}
        >
          {letter}
        </motion.b>
      ))}
    </div>
  )
}
