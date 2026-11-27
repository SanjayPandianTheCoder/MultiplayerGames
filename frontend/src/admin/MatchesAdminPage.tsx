import { useState } from 'react'
import { Eye, XCircle } from 'lucide-react'
import { cancelMatch } from '../api/admin'
import { withQuery } from '../api/hooks'
import { PromptDialog } from '../components/common/Dialogs'
import { Modal } from '../components/common/Modal'
import { PageHeading } from '../components/common/PageHeading'
import { EmptyState, QueryState } from '../components/common/States'
import { LIMITS } from '../config/timing'
import { useGames } from '../hooks/useCatalog'
import { formatDateTime } from '../utils/format'
import { humanize, isActiveMatch, type AdminMatch, type AdminMatchDetail } from './types'
import { adminMutation, useAdminQuery } from './useAdmin'

type Tab = 'active' | 'completed'

function primitiveEntries(record: Record<string, unknown> | undefined): [string, string][] {
  return Object.entries(record ?? {})
    .filter(([, value]) => value === null || typeof value !== 'object')
    .map(([key, value]) => [key, String(value)])
}

function MatchDetailView({ id }: Readonly<{ id: string }>) {
  const detail = useAdminQuery<AdminMatchDetail>(`matches/${id}`)
  const data = detail.data
  if (!data)
    return (
      <QueryState isLoading={detail.isLoading} isError={detail.isError} errorMessage="Match not found." />
    )
  const session = (data.session as Record<string, unknown> | undefined) ?? data
  return (
    <div className="form stacked">
      <dl className="keyValues">
        {primitiveEntries(session).map(([key, value]) => (
          <div key={key}>
            <dt>{humanize(key)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {data.presence && (
        <>
          <h3>Connections</h3>
          <ul className="plainList">
            {Object.entries(data.presence).map(([user, status]) => (
              <li key={user}>
                <code>{user}</code> · <span className={status === 'Offline' ? 'warn' : ''}>{status}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>Game events</h3>
      {(data.actions ?? []).length === 0 && <p className="muted">No accepted actions.</p>}
      <ol className="plainList">
        {(data.actions ?? []).map((action) => (
          <li key={`${action.version}-${action.time}`}>
            v{action.version} · <code>{action.actor}</code> · {action.action?.kind}{' '}
            {action.action?.value ?? ''} · {new Date(action.time).toLocaleTimeString()}
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function MatchesAdminPage() {
  const [tab, setTab] = useState<Tab>('active')
  const [inspecting, setInspecting] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const matches = useAdminQuery<AdminMatch[]>(withQuery('matches', { status: tab }))
  const { data: games } = useGames()
  const list = (matches.data ?? []).filter((match) => (tab === 'active') === isActiveMatch(match))
  const nameOf = (id: string) => games?.find((game) => game.id === id)?.name ?? id
  const cancel = (reason: string) => {
    if (cancelling)
      adminMutation(() => cancelMatch(cancelling, reason), 'Match cancelled').catch(() => undefined)
  }
  return (
    <>
      <PageHeading label="ADMINISTRATION" title="Matches" />
      <div className="segmented" role="tablist" aria-label="Match status">
        {(['active', 'completed'] as Tab[]).map((item) => (
          <button
            type="button"
            role="tab"
            key={item}
            aria-selected={tab === item}
            className={tab === item ? 'active' : ''}
            onClick={() => setTab(item)}
          >
            {humanize(item)}
          </button>
        ))}
      </div>
      <QueryState
        isLoading={matches.isLoading}
        isError={matches.isError}
        errorMessage="Matches could not be loaded."
        variant="rows"
      />
      {matches.isSuccess && list.length === 0 && <EmptyState>No {tab} matches.</EmptyState>}
      <ul className="plainList">
        {list.map((match) => (
          <li key={match.id} className="panel row">
            <div>
              <b>{nameOf(match.game)}</b>
              <small className="muted block">
                Room {match.room} · started {formatDateTime(match.started)}
                {match.players ? ` · ${match.players.map((p) => p.name).join(', ')}` : ''}
              </small>
            </div>
            <div className="actions">
              <button
                type="button"
                onClick={() => setInspecting(match.id)}
                aria-label={`Inspect match ${match.id}`}
              >
                <Eye aria-hidden /> Inspect
              </button>
              {tab === 'active' && (
                <button
                  type="button"
                  className="danger"
                  onClick={() => setCancelling(match.id)}
                  aria-label={`Cancel match ${match.id}`}
                >
                  <XCircle aria-hidden /> Cancel
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Modal open={inspecting !== null} title="Match details" onClose={() => setInspecting(null)}>
        {inspecting && <MatchDetailView id={inspecting} />}
      </Modal>
      <PromptDialog
        open={cancelling !== null}
        title="Cancel match"
        label="Reason (recorded in the audit log)"
        submitLabel="Cancel match"
        maxLength={LIMITS.cancelReasonLength}
        onSubmit={cancel}
        onClose={() => setCancelling(null)}
      />
    </>
  )
}
