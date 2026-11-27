import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { Flag } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import { changedLetters } from '../types'
import type { WordLadderModel } from '../hooks/useWordLadder'
import { WordTiles } from './WordTiles'

function rungLabel(index: number, last: number, reached: boolean): string {
  if (index === 0) return 'Start'
  if (index === last) return reached ? 'Goal' : 'Now'
  return String(index)
}

/**
 * The shared ladder from the start word down to the target. Each rung highlights the letter that changed;
 * a dashed preview rung shows what the player is typing, and the target waits at the bottom.
 */
export function LadderTrack({ model }: Readonly<{ model: WordLadderModel }>) {
  const still = useReducedMotion()
  const list = useRef<HTMLOListElement>(null)
  const last = model.chain.length - 1
  const reached = model.current === model.target

  useEffect(() => {
    const element = list.current
    if (element) element.scrollTop = element.scrollHeight
  }, [model.chain.length, model.word])

  return (
    <ol ref={list} className="ladderTrack" aria-label="Word ladder" aria-live="polite">
      {model.chain.map((word, index) => (
        <motion.li
          key={`${index}-${word}`}
          className={index === last ? 'rung current' : 'rung'}
          initial={still || index === 0 ? false : { opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <span className="rungIndex">{rungLabel(index, last, reached)}</span>
          <WordTiles
            word={word}
            target={model.target}
            changed={index === 0 ? [] : changedLetters(model.chain[index - 1], word)}
          />
          <span className="srOnly">{word}</span>
        </motion.li>
      ))}
      {model.word && !reached && (
        <li className={model.check.ok ? 'rung preview valid' : 'rung preview'}>
          <span className="rungIndex">Next</span>
          <WordTiles
            word={model.word}
            target={model.target}
            changed={changedLetters(model.current, model.word)}
          />
          <span className="srOnly">Preview {model.word}</span>
        </li>
      )}
      {!reached && (
        <li className="rung goalRung">
          <span className="rungIndex">
            <Flag size={14} aria-hidden />
          </span>
          <WordTiles word={model.target} />
          <span className="srOnly">Target {model.target}</span>
        </li>
      )}
    </ol>
  )
}
