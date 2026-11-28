import { useState } from 'react'
import { Save } from 'lucide-react'
import { SettingsForm } from '../../../components/common/SettingsForm'
import type { Game, Settings } from '../../../types'

interface RoomSettingsPanelProps {
  game: Game | undefined
  settings: Settings
  editable: boolean
  capacity?: number
  onSave: (settings: Settings) => unknown
}

/** Host-editable match settings; read-only for other players. Fields come from the engine's options. */
export function RoomSettingsPanel({
  game,
  settings,
  editable,
  capacity,
  onSave,
}: Readonly<RoomSettingsPanelProps>) {
  const [draft, setDraft] = useState<Settings>(settings)
  const [source, setSource] = useState(settings)
  if (source !== settings) {
    setSource(settings)
    setDraft(settings)
  }
  const options = game?.options ?? []
  if (options.length === 0) return null
  const changed = JSON.stringify(draft) !== JSON.stringify(settings)
  return (
    <section className="panel" aria-label="Room settings">
      <h2>Match settings</h2>
      <SettingsForm
        options={options}
        settings={draft}
        onChange={setDraft}
        disabled={!editable}
        playerCount={capacity}
      />
      {editable && (
        <div className="actions">
          <button type="button" disabled={!changed} onClick={() => onSave(draft)}>
            <Save aria-hidden />
            Save settings
          </button>
        </div>
      )}
      {!editable && <p className="muted small">Only the host can change settings.</p>}
    </section>
  )
}
