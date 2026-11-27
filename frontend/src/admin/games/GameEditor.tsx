import { useState, type FormEvent } from 'react'
import { Save } from 'lucide-react'
import { updateGame } from '../../api/admin'
import { SettingsForm } from '../../components/common/SettingsForm'
import { MODE_ACTIONS } from '../../config/constants'
import type { Game } from '../../types'
import { adminMutation } from '../useAdmin'

type TextKey =
  'name' | 'shortDescription' | 'description' | 'rules' | 'howToPlay' | 'category' | 'art' | 'banner'

const TEXT_FIELDS: { key: TextKey; label: string; multiline?: boolean }[] = [
  { key: 'name', label: 'Name' },
  { key: 'category', label: 'Category' },
  { key: 'shortDescription', label: 'Short description' },
  { key: 'description', label: 'Description', multiline: true },
  { key: 'rules', label: 'Rules', multiline: true },
  { key: 'howToPlay', label: 'How to play', multiline: true },
  { key: 'art', label: 'Thumbnail URL' },
  { key: 'banner', label: 'Banner URL' },
]

function TextField({
  label,
  value,
  multiline,
  onChange,
}: Readonly<{ label: string; value: string; multiline?: boolean; onChange: (v: string) => void }>) {
  return (
    <label className="field">
      {label}
      {multiline ? (
        <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  )
}

function ModesField({ modes, onChange }: Readonly<{ modes: string[]; onChange: (modes: string[]) => void }>) {
  const toggle = (mode: string, on: boolean) =>
    onChange(on ? [...modes, mode] : modes.filter((m) => m !== mode))
  return (
    <fieldset className="checkRow">
      <legend>Supported modes</legend>
      {MODE_ACTIONS.map((action) => (
        <label key={action.catalog}>
          <input
            type="checkbox"
            checked={modes.includes(action.catalog)}
            onChange={(e) => toggle(action.catalog, e.target.checked)}
          />
          {action.label}
        </label>
      ))}
    </fieldset>
  )
}

/** Edits catalog content for an implemented game. Capacity is fixed by the engine and shown read-only. */
export function GameEditor({ game }: Readonly<{ game: Game }>) {
  const [draft, setDraft] = useState<Game>(game)
  const set = (patch: Partial<Game>) => setDraft((current) => ({ ...current, ...patch }))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    adminMutation(() => updateGame(draft), `${draft.name} saved`).catch(() => undefined)
  }
  return (
    <form className="form stacked" onSubmit={submit} aria-label={`Edit ${game.name}`}>
      <div className="formGrid">
        {TEXT_FIELDS.map((field) => (
          <TextField
            key={field.key}
            label={field.label}
            multiline={field.multiline}
            value={draft[field.key] ?? ''}
            onChange={(value) => set({ [field.key]: value })}
          />
        ))}
        <label className="field">
          Estimated minutes
          <input
            type="number"
            min={1}
            value={draft.minutes}
            onChange={(e) => set({ minutes: Number(e.target.value) })}
          />
        </label>
        <p className="muted small">
          Key <code>{game.id}</code> · players {game.min}–{game.max} · version {game.version}
        </p>
      </div>
      <ModesField modes={draft.modes ?? []} onChange={(modes) => set({ modes })} />
      <fieldset>
        <legend>Default match settings</legend>
        <SettingsForm
          options={draft.options ?? []}
          settings={draft.defaults}
          onChange={(defaults) => set({ defaults })}
        />
      </fieldset>
      <button className="primary">
        <Save aria-hidden />
        Save {game.name}
      </button>
    </form>
  )
}
