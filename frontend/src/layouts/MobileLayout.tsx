import type { ReactNode } from 'react'
import { CurrentRoomBanner } from '../components/common/CurrentRoomBanner'
import { NetworkBanner } from '../components/common/NetworkBanner'
import { BottomNav } from '../components/mobile/BottomNav'
import { MobileHeader } from '../components/mobile/MobileHeader'

interface MobileLayoutProps {
  children: ReactNode
  /** Active gameplay is full-screen: header and bottom navigation are hidden. */
  inGame?: boolean
}

export function MobileLayout({ children, inGame = false }: Readonly<MobileLayoutProps>) {
  return (
    <div className={inGame ? 'shell mobile inGame' : 'shell mobile'}>
      {!inGame && <MobileHeader />}
      <NetworkBanner />
      {!inGame && <CurrentRoomBanner />}
      <main id="main">{children}</main>
      {!inGame && <BottomNav />}
    </div>
  )
}
