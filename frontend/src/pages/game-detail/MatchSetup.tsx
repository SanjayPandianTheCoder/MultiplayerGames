import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Bot, Gamepad2, KeyRound } from 'lucide-react'
import { showError } from '../../api/client'
import { createRoom, startPractice } from '../../api/rooms'
import { SettingsForm, settingsForPlayerCount } from '../../components/common/SettingsForm'
import { MODE_ACTIONS, type ModeAction } from '../../config/constants'
import { ROUTES, paths } from '../../config/routes'
import { BOT_LEVELS } from '../../features/rooms/components/SeatList'
import { ModePicker } from '../../games/solo/components'
import { hasSoloMode } from '../../games/solo/registry'
import { useAuth } from '../../stores/auth'
import type { BotLevel, Game, RoomMode, Settings } from '../../types'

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
  const [settings, setSettings] = useState<Settings>(() =>
    settingsForPlayerCount(game.options ?? [], game.defaults, capacity),
  )
  const [busy, setBusy] = useState(false)
  const [level, setLevel] = useState<BotLevel>('Medium')
  const user = useAuth((s) => s.user)
  const navigate = useNavigate()
  const location = useLocation()
  const reason = unavailableReason(game)
  // Practice rooms are private, so the game must allow private rooms as well as bots.
  const canPractice = game.bots && (!game.modes?.length || game.modes.includes('Private'))

  /** Runs a room-creating request for a signed-in player and opens the room it returns. */
  const open = async (request: () => Promise<{ id: string }>) => {
    if (!user) {
      navigate(paths.login(location.pathname))
      return
    }
    setBusy(true)
    try {
      const room = await request()
      navigate(paths.room(room.id))
    } catch (error) {
      showError(error)
    } finally {
      setBusy(false)
    }
  }
  const create = (mode: RoomMode) => open(() => createRoom({ game: game.id, capacity, settings, mode }))
  const practice = () => open(() => startPractice({ game: game.id, capacity, settings, level }))

  return (
    <section className="panel" aria-label="Match setup">
      <h2>
        <Gamepad2 aria-hidden /> Match setup
      </h2>
      <SettingsForm
        options={game.options ?? []}
        settings={settings}
        onChange={setSettings}
        capacity={{
          counts,
          value: capacity,
          onChange: (next) => {
            setCapacity(next)
            setSettings((current) => settingsForPlayerCount(game.options ?? [], current, next))
          },
        }}
      />
      {reason && <p className="warn">{reason}</p>}
      <div className="actions">
        {!reason && hasSoloMode(game.id) && (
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
      {canPractice && !reason && (
        <div className="practice">
          <h3>
            <Bot size={16} aria-hidden /> Play vs computer
          </h3>
          <p className="muted small">
            Bots fill the other {capacity > 2 ? `${capacity - 1} seats` : 'seat'}. Practice matches earn no
            XP.
          </p>
          <div className="practiceActions">
            <ModePicker
              label="Computer difficulty"
              options={BOT_LEVELS.map((value) => ({ value, label: value }))}
              value={level}
              onChange={setLevel}
              disabled={busy}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                practice().catch(showError)
              }}
            >
              <Bot aria-hidden />
              Play vs computer
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
