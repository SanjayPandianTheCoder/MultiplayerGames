import { Clock3 } from 'lucide-react'

const URGENT_SECONDS = 5

export function TimerPill({ seconds, label = 'Time left' }: Readonly<{ seconds: number; label?: string }>) {
  const urgent = seconds <= URGENT_SECONDS
  return (
    <span
      className={urgent ? 'timer urgent' : 'timer'}
      aria-label={`${label}: ${seconds} seconds`}
      role="timer"
    >
      <Clock3 size={16} aria-hidden />
      {seconds}s
    </span>
  )
}
