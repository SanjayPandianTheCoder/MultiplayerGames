import { useState } from 'react'
import { toast } from 'sonner'
import { Flag, Volume2, VolumeX } from 'lucide-react'
import { showError } from '../../../api/client'
import { reportPlayer } from '../../../api/social'
import { Avatar } from '../../../components/common/Avatar'
import { PromptDialog } from '../../../components/common/Dialogs'
import { LIMITS } from '../../../config/timing'
import type { GameSeat } from '../../../games/types'
import { usePreferences } from '../../../stores/preferences'

function connectionText(seat: GameSeat): string {
  if (seat.eliminated) return 'Left the match'
  if (seat.bot) return `Bot · ${seat.bot}`
  return seat.online ? 'Connected' : 'Reconnecting…'
}

interface PlayersPanelProps {
  seats: GameSeat[]
  me: string
  scores: number[]
}

/** In-match participant list with connection state, scores, and mute/report moderation actions. */
export function PlayersPanel({ seats, me, scores }: Readonly<PlayersPanelProps>) {
  const muted = usePreferences((s) => s.muted)
  const toggleMute = usePreferences((s) => s.toggleMute)
  const [reporting, setReporting] = useState<GameSeat | null>(null)

  const submitReport = async (reason: string) => {
    if (!reporting) return
    try {
      await reportPlayer(reporting.id, reason)
      toast.success('Report sent to moderators')
    } catch (error) {
      showError(error)
    }
  }

  return (
    <section className="playersPanel" aria-label="Players">
      {seats.map((seat) => (
        <div key={seat.id} className="playerRow">
          <Avatar name={seat.name} avatar={seat.avatar} size="sm" online={seat.online} />
          <div>
            <b>{seat.name}</b>
            <small className={seat.online ? 'muted' : 'warn'}>{connectionText(seat)}</small>
          </div>
          <strong>{scores[seat.seat] ?? 0}</strong>
          {seat.id !== me && !seat.bot && (
            <div className="rowActions">
              <button
                type="button"
                className="ghost iconButton"
                aria-label={muted.includes(seat.id) ? `Unmute ${seat.name}` : `Mute ${seat.name}`}
                onClick={() => toggleMute(seat.id)}
              >
                {muted.includes(seat.id) ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
              </button>
              <button
                type="button"
                className="ghost iconButton"
                aria-label={`Report ${seat.name}`}
                onClick={() => setReporting(seat)}
              >
                <Flag aria-hidden />
              </button>
            </div>
          )}
        </div>
      ))}
      <PromptDialog
        open={reporting !== null}
        title={`Report ${reporting?.name ?? 'player'}`}
        label="What happened?"
        submitLabel="Send report"
        maxLength={LIMITS.reportLength}
        onSubmit={(reason) => {
          submitReport(reason).catch(showError)
        }}
        onClose={() => setReporting(null)}
      />
    </section>
  )
}
