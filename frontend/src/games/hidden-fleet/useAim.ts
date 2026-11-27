import { useEffect, useRef } from 'react'
import type { GameScreenProps } from '../types'

/** Coalesce pointer and keyboard aim events, including the final cell of a fast sweep. */
export function useAim(preview: GameScreenProps['preview']) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const sent = useRef<number | null>(null)
  const lastTime = useRef(0)
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      if (sent.current !== null) preview(null)
    },
    [preview],
  )
  return (cell: number | null) => {
    clearTimeout(timer.current)
    if (sent.current === cell) return
    if (cell === null) {
      sent.current = null
      preview(null)
      return
    }
    const emit = () => {
      lastTime.current = Date.now()
      sent.current = cell
      preview({ kind: 'fire', value: cell })
    }
    const wait = 100 - (Date.now() - lastTime.current)
    if (wait > 0) timer.current = setTimeout(emit, wait)
    else emit()
  }
}
