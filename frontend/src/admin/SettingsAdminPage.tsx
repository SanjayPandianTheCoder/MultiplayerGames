import { useState, type FormEvent } from 'react'
import { Save } from 'lucide-react'
import { updateSettings } from '../api/admin'
import { PageHeading } from '../components/common/PageHeading'
import { QueryState } from '../components/common/States'
import { Toggle } from '../components/common/Toggle'
import { humanize, type PlatformSettings, type Primitive } from './types'
import { adminMutation, useAdminQuery } from './useAdmin'

const LABELS: Record<string, string> = {
  maintenance: 'Platform maintenance mode',
  registration: 'Registration open',
  grace: 'Reconnection grace period (seconds)',
  queueSeconds: 'Matchmaking timeout (seconds)',
  maxRooms: 'Maximum active rooms',
  chat: 'Chat enabled',
  winXp: 'XP for a win',
  playXp: 'XP for finishing a match',
  announcement: 'Announcement banner',
}

const HIDDEN_KEYS = new Set(['id'])

function SettingField({
  name,
  value,
  onChange,
}: Readonly<{ name: string; value: Primitive; onChange: (v: Primitive) => void }>) {
  const label = LABELS[name] ?? humanize(name)
  if (typeof value === 'boolean') return <Toggle label={label} checked={value} onChange={onChange} />
  if (typeof value === 'number') {
    return (
      <label className="field">
        {label}
        <input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} />
      </label>
    )
  }
  return (
    <label className="field">
      {label}
      <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

function SettingsForm({ initial }: Readonly<{ initial: PlatformSettings }>) {
  const [draft, setDraft] = useState(initial)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    adminMutation(() => updateSettings(draft), 'Platform settings saved').catch(() => undefined)
  }
  return (
    <form className="panel form stacked" onSubmit={submit} aria-label="Platform settings">
      {Object.entries(draft)
        .filter(([key]) => !HIDDEN_KEYS.has(key))
        .map(([key, value]) => (
          <SettingField
            key={key}
            name={key}
            value={value}
            onChange={(next) => setDraft({ ...draft, [key]: next })}
          />
        ))}
      <button className="primary">
        <Save aria-hidden />
        Save settings
      </button>
    </form>
  )
}

export default function SettingsAdminPage() {
  const settings = useAdminQuery<PlatformSettings>('settings')
  return (
    <>
      <PageHeading
        label="ADMINISTRATION"
        title="Platform settings"
        sub="Changes are recorded in the audit log."
      />
      <QueryState
        isLoading={settings.isLoading}
        isError={settings.isError}
        errorMessage="Settings could not be loaded."
      />
      {settings.data && <SettingsForm key={JSON.stringify(settings.data)} initial={settings.data} />}
    </>
  )
}
