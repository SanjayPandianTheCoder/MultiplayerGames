import { useState, type ReactNode } from 'react'
import { MessageSquare, Users } from 'lucide-react'
import { Modal } from '../components/common/Modal'
import { useViewport } from '../hooks/useViewport'

interface GameLayoutProps {
  title: string
  subtitle?: string
  actions?: ReactNode
  stage: ReactNode
  players: ReactNode
  chat: ReactNode
  overlay?: ReactNode
}

function DesktopGameLayout({
  title,
  subtitle,
  actions,
  stage,
  players,
  chat,
  overlay,
}: Readonly<GameLayoutProps>) {
  return (
    <div className="gameLayout desktop">
      <header className="gameHeader">
        <div>
          <h1>{title}</h1>
          {subtitle && <small className="muted">{subtitle}</small>}
        </div>
        <div className="actions">{actions}</div>
      </header>
      <div className="gameBody">
        <section className="stage" aria-label="Game board">
          {stage}
          {overlay}
        </section>
        <aside className="gameAside">
          <div className="panel">
            <h2>
              <Users aria-hidden /> Players
            </h2>
            {players}
          </div>
          <div className="panel">
            <h2>
              <MessageSquare aria-hidden /> Chat
            </h2>
            {chat}
          </div>
        </aside>
      </div>
    </div>
  )
}

type MobileSheet = 'players' | 'chat' | null

function MobileGameLayout({
  title,
  subtitle,
  actions,
  stage,
  players,
  chat,
  overlay,
}: Readonly<GameLayoutProps>) {
  const [sheet, setSheet] = useState<MobileSheet>(null)
  return (
    <div className="gameLayout mobile">
      <header className="gameHeader compact">
        <div>
          <b>{title}</b>
          {subtitle && <small className="muted">{subtitle}</small>}
        </div>
        <div className="actions">{actions}</div>
      </header>
      <section className="stage" aria-label="Game board">
        {stage}
        {overlay}
      </section>
      <nav className="gameDock" aria-label="Match panels">
        <button type="button" onClick={() => setSheet('players')}>
          <Users aria-hidden /> Players
        </button>
        <button type="button" onClick={() => setSheet('chat')}>
          <MessageSquare aria-hidden /> Chat
        </button>
      </nav>
      <Modal open={sheet === 'players'} title="Players" onClose={() => setSheet(null)} variant="sheet">
        {players}
      </Modal>
      <Modal open={sheet === 'chat'} title="Chat" onClose={() => setSheet(null)} variant="sheet">
        {chat}
      </Modal>
    </div>
  )
}

/** Match screen frame: board-first on desktop with side panels; full-screen on mobile with bottom sheets. */
export function GameLayout(props: Readonly<GameLayoutProps>) {
  const { isMobile } = useViewport()
  if (isMobile) return <MobileGameLayout {...props} />
  return <DesktopGameLayout {...props} />
}
