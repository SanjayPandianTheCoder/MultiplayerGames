import { useEffect, useRef, useState } from 'react'

const TICK_MS = 250

/** Whole seconds elapsed while `running` is true. Changing `resetKey` starts again from zero. */
export function useStopwatch(running: boolean, resetKey: unknown = 0): number {
  const [seconds, setSeconds] = useState(0)
  const elapsed = useRef(0)
  const startedAt = useRef<number | null>(null)

  useEffect(() => {
    elapsed.current = 0
    startedAt.current = null
    setSeconds(0)
  }, [resetKey])

  useEffect(() => {
    if (!running) {
      if (startedAt.current !== null) elapsed.current += Date.now() - startedAt.current
      startedAt.current = null
      return
    }
    startedAt.current = Date.now()
    const timer = window.setInterval(() => {
      const total = elapsed.current + Date.now() - (startedAt.current ?? Date.now())
      setSeconds(Math.floor(total / 1000))
    }, TICK_MS)
    return () => {
      window.clearInterval(timer)
      if (startedAt.current !== null) elapsed.current += Date.now() - startedAt.current
      startedAt.current = null
    }
  }, [running, resetKey])

  return seconds
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * Window-level key handler for game controls. Keys typed into inputs and keys with Ctrl, Alt or Meta held are
 * ignored, so browser shortcuts and form fields keep working.
 */
export function useGameKeys(handler: (event: KeyboardEvent) => void, enabled = true): void {
  const latest = useRef(handler)
  latest.current = handler
  useEffect(() => {
    if (!enabled) return
    const listener = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || isEditable(event.target)) return
      latest.current(event)
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [enabled])
}
