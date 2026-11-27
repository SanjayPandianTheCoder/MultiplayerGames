import { useEffect, useState } from 'react'
import { TIMING } from '../config/timing'

const MS_PER_SECOND = 1000

/** Seconds remaining until an authoritative UTC deadline, corrected by the server clock offset. */
export function secondsUntil(deadline: string | undefined, clockOffset: number, now: number): number {
  if (!deadline) return 0
  const serverNow = now + clockOffset
  return Math.max(0, Math.ceil((Date.parse(deadline) - serverNow) / MS_PER_SECOND))
}

export function useCountdown(deadline: string | undefined, clockOffset: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!deadline) return undefined
    const timer = window.setInterval(() => setNow(Date.now()), TIMING.countdownTickMs)
    return () => window.clearInterval(timer)
  }, [deadline])
  return secondsUntil(deadline, clockOffset, now)
}
