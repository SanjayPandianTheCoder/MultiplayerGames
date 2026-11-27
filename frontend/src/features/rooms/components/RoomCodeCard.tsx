import { Copy, Share2, UserPlus } from 'lucide-react'
import { paths } from '../../../config/routes'
import { copyText } from '../../../services/clipboard'

interface RoomCodeCardProps {
  code: string
  onInvite: () => void
}

export function RoomCodeCard({ code, onInvite }: Readonly<RoomCodeCardProps>) {
  const link = `${window.location.origin}${paths.lobbyWithCode(code)}`
  return (
    <section className="panel roomCode" aria-label="Room code">
      <small className="eyebrow">ROOM CODE</small>
      <strong className="code">{code}</strong>
      <div className="actions">
        <button type="button" onClick={() => copyText(code, 'Room code copied')}>
          <Copy aria-hidden />
          Copy code
        </button>
        <button type="button" onClick={() => copyText(link, 'Invitation link copied')}>
          <Share2 aria-hidden />
          Copy invite link
        </button>
        <button type="button" onClick={onInvite}>
          <UserPlus aria-hidden />
          Invite friends
        </button>
      </div>
    </section>
  )
}
