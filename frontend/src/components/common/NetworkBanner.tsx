import { WifiOff } from 'lucide-react'
import { useAuth } from '../../stores/auth'
import { useNetwork } from '../../stores/network'

/** Shown while a signed-in player's realtime connection is not established. */
export function NetworkBanner() {
  const user = useAuth((s) => s.user)
  const status = useNetwork((s) => s.status)
  if (!user || status === 'Connected' || status === 'Idle') return null
  return (
    <output className="network">
      <WifiOff size={15} aria-hidden />
      {status} to multiplayer…
    </output>
  )
}
