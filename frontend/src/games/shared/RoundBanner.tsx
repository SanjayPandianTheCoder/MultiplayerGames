import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { TIMING } from '../../config/timing'

/** Briefly announces a new round (or any keyed message) over the board. */
export function RoundBanner({ text, trigger }: Readonly<{ text: string; trigger: number }>) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (trigger <= 1) return undefined
    setVisible(true)
    const timer = window.setTimeout(() => setVisible(false), TIMING.roundBannerMs)
    return () => window.clearTimeout(timer)
  }, [trigger])
  return (
    <AnimatePresence>
      {visible && (
        <motion.output
          key={trigger}
          className="roundBanner"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.1 }}
        >
          {text}
        </motion.output>
      )}
    </AnimatePresence>
  )
}
