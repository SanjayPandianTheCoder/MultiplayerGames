import type { ReactNode } from 'react'
import { CurrentRoomBanner } from '../components/common/CurrentRoomBanner'
import { NetworkBanner } from '../components/common/NetworkBanner'
import { Sidebar } from '../components/desktop/Sidebar'
import { SocialRail } from '../components/desktop/SocialRail'
import { TopBar } from '../components/desktop/TopBar'
import { usePreferences } from '../stores/preferences'

interface DesktopLayoutProps {
  children: ReactNode
  /** During active gameplay the social rail is hidden to give the board more room. */
  inGame?: boolean
}

export function DesktopLayout({ children, inGame = false }: Readonly<DesktopLayoutProps>) {
  const collapsed = usePreferences((s) => s.sidebarCollapsed)
  const setPreferences = usePreferences((s) => s.set)
  const classes = ['shell', 'desktop', collapsed ? 'narrow' : '', inGame ? 'inGame' : ''].join(' ').trim()
  return (
    <div className={classes}>
      <Sidebar collapsed={collapsed} onToggle={() => setPreferences({ sidebarCollapsed: !collapsed })} />
      <div className="workspace">
        <TopBar />
        <NetworkBanner />
        {!inGame && <CurrentRoomBanner />}
        <div className="workspaceBody">
          <main id="main">{children}</main>
          {!inGame && <SocialRail />}
        </div>
      </div>
    </div>
  )
}
