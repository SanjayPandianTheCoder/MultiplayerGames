import { Check, Shuffle } from 'lucide-react'
import { TimerPill } from '../../../components/common/TimerPill'
import type { BingoModel } from '../hooks/useBingo'

interface SetupControlsProps {
  model: BingoModel
  seconds: number
  players: number
  busy: boolean
}

export function SetupControls({ model, seconds, players, busy }: Readonly<SetupControlsProps>) {
  return (
    <div className="setupControls">
      <div className="row">
        <span className="muted">
          {model.confirmedCount}/{players} boards confirmed
        </span>
        <TimerPill seconds={seconds} label="Setup time left" />
      </div>
      {!model.locked && (
        <div className="actions center">
          <button type="button" disabled={busy} onClick={model.shuffle}>
            <Shuffle aria-hidden />
            Shuffle
          </button>
          <button type="button" className="primary" disabled={busy} onClick={model.confirm}>
            <Check aria-hidden />
            Confirm board
          </button>
        </div>
      )}
    </div>
  )
}
