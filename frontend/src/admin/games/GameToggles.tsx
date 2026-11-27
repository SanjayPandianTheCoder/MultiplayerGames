import { updateAvailability, updateVisibility } from '../../api/admin'
import { Toggle } from '../../components/common/Toggle'
import type { Game } from '../../types'
import { adminMutation } from '../useAdmin'

/** Visibility and availability switches apply immediately through their dedicated endpoints. */
export function GameToggles({ game }: Readonly<{ game: Game }>) {
  const visibility = (patch: Partial<Pick<Game, 'visible' | 'featured'>>) =>
    adminMutation(() =>
      updateVisibility(game.id, {
        visible: game.visible,
        featured: game.featured,
        order: game.order,
        ...patch,
      }),
    )
  const availability = (patch: Partial<Pick<Game, 'enabled' | 'comingSoon' | 'maintenance'>>) =>
    adminMutation(() =>
      updateAvailability(game.id, {
        enabled: game.enabled,
        comingSoon: game.comingSoon,
        maintenance: game.maintenance,
        ...patch,
      }),
    )
  return (
    <div className="toggleGrid">
      <Toggle
        label="Visible"
        description="Listed in discovery pages"
        checked={game.visible}
        onChange={(visible) => visibility({ visible })}
      />
      <Toggle
        label="Featured"
        description="Shown in featured sections"
        checked={game.featured}
        onChange={(featured) => visibility({ featured })}
      />
      <Toggle
        label="Enabled"
        description="New rooms and matches allowed"
        checked={game.enabled}
        onChange={(enabled) => availability({ enabled })}
      />
      <Toggle
        label="Coming soon"
        description="Displayed without gameplay"
        checked={game.comingSoon}
        onChange={(comingSoon) => availability({ comingSoon })}
      />
      <Toggle
        label="Maintenance"
        description="Temporarily blocks new matches"
        checked={game.maintenance}
        onChange={(maintenance) => availability({ maintenance })}
      />
    </div>
  )
}
