import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Gamepad2, KeyRound } from 'lucide-react'
import { showError } from '../../api/client'
import { createRoom } from '../../api/rooms'
import { SettingsForm } from '../../components/common/SettingsForm'
import { MODE_ACTIONS, type ModeAction } from '../../config/constants'
import { ROUTES, paths } from '../../config/routes'
import { useAuth } from '../../stores/auth'
import type { Game, RoomMode, Settings } from '../../types'

function playerCounts(game: Game): number[] {
  if (game.playerCounts?.length) return game.playerCounts
  return Array.from({ length: game.max - game.min + 1 }, (_, index) => game.min + index)
}

function modesFor(game: Game): ModeAction[] {
  if (!game.modes?.length) return MODE_ACTIONS
  return MODE_ACTIONS.filter((action) => game.modes.includes(action.catalog))
}

function unavailableReason(game: Game): string | null {
  if (game.comingSoon) return 'This game is coming soon.'
  if (game.maintenance) return 'This game is under maintenance. Existing matches continue normally.'
  if (!game.available) return 'This game is not accepting new matches right now.'
  return null
}

/** Player count, engine-defined settings and the Quick play / Private / Public actions. */
export function MatchSetup({ game }: Readonly<{ game: Game }>) {
  const counts = playerCounts(game)
  const [capacity, setCapacity] = useState(counts[0] ?? game.min)
  const [settings, setSettings] = useState<Settings>(game.defaults)
  const [busy, setBusy] = useState(false)
  const user = useAuth((s) => s.user)
  const navigate = useNavigate()
  const location = useLocation()
  const reason = unavailableReason(game)

  const create = async (mode: RoomMode) => {
    if (!user) {
      navigate(paths.login(location.pathname))
      return
    }
    setBusy(true)
    try {
      const room = await createRoom({ game: game.id, capacity, settings, mode })
      navigate(paths.room(room.id))
    } catch (error) {
      showError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel" aria-label="Match setup">
      <h2>
        <Gamepad2 aria-hidden /> Match setup
      </h2>
      <SettingsForm
        options={game.options ?? []}
        settings={settings}
        onChange={setSettings}
        capacity={{ counts, value: capacity, onChange: setCapacity }}
      />
      {reason && <p className="warn">{reason}</p>}
      <div className="actions">
        {!reason && (game.id === 'word-ladder' || game.id === 'number-guessing') && (
          <Link className="button" to={paths.solo(game.id)}>
            Play solo
          </Link>
        )}
        {modesFor(game).map((action) => (
          <button
            type="button"
            key={action.mode}
            className={action.mode === 'Quick' ? 'primary' : ''}
            disabled={busy || reason !== null}
            onClick={() => {
              create(action.mode).catch(showError)
            }}
          >
            {action.label}
          </button>
        ))}
        <Link className="button ghost" to={ROUTES.lobby}>
          <KeyRound size={16} aria-hidden />
          Join room
        </Link>
      </div>
    </section>
  )
}
