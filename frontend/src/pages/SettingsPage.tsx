import { Link } from 'react-router-dom'
import { PageHeading } from '../components/common/PageHeading'
import { Toggle } from '../components/common/Toggle'
import { ROUTES } from '../config/routes'
import { playSound } from '../services/sound'
import { usePreferences } from '../stores/preferences'

/** Device preferences. These are stored locally and never affect other players. */
export default function SettingsPage() {
  const prefs = usePreferences()
  return (
    <>
      <PageHeading label="ACCOUNT" title="Settings" sub="Preferences are saved on this device." />
      <section className="panel settingsList" aria-label="Preferences">
        <Toggle
          label="Room chat"
          description="Show lobby and in-game chat."
          checked={prefs.chat}
          onChange={(chat) => prefs.set({ chat })}
        />
        <Toggle
          label="Sound effects"
          description="Short sounds for moves, turns and results."
          checked={prefs.sound}
          onChange={(sound) => {
            prefs.set({ sound })
            if (sound) playSound('notify')
          }}
        />
        <Toggle
          label="Reduce motion"
          description="Turn off animations. Your system setting is always respected."
          checked={prefs.reducedMotion}
          onChange={(reducedMotion) => prefs.set({ reducedMotion })}
        />
        {prefs.muted.length > 0 && (
          <div className="row">
            <span>
              {prefs.muted.length} muted player{prefs.muted.length === 1 ? '' : 's'}
            </span>
            <button type="button" onClick={() => prefs.set({ muted: [] })}>
              Unmute everyone
            </button>
          </div>
        )}
      </section>
      <p className="muted">
        Change your password, avatar and profile on your <Link to={ROUTES.profile}>profile page</Link>.
      </p>
    </>
  )
}
