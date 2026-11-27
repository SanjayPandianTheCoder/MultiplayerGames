import { Activity, Server } from 'lucide-react'
import { PageHeading } from '../components/common/PageHeading'
import { QueryState } from '../components/common/States'
import { useGames } from '../hooks/useCatalog'
import { humanize, type DashboardData } from './types'
import { useAdminQuery } from './useAdmin'

function metricsOf(data: DashboardData): [string, number][] {
  return Object.entries(data).filter((entry): entry is [string, number] => typeof entry[1] === 'number')
}

export default function DashboardPage() {
  const dashboard = useAdminQuery<DashboardData>('dashboard')
  const { data: games } = useGames()
  const data = dashboard.data
  const nameOf = (id: string) => games?.find((game) => game.id === id)?.name ?? id
  return (
    <>
      <PageHeading label="ADMINISTRATION" title="Dashboard" />
      <QueryState
        isLoading={dashboard.isLoading}
        isError={dashboard.isError}
        errorMessage="Dashboard data could not be loaded."
        onRetry={() => dashboard.refetch()}
        variant="cards"
      />
      {data && (
        <>
          <dl className="statTiles large">
            {metricsOf(data).map(([key, value]) => (
              <div key={key} className="panel">
                <dt>{humanize(key)}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="twoColumn">
            <section className="panel" aria-label="Popular games">
              <h2>
                <Activity aria-hidden /> Popular games
              </h2>
              {(data.popular ?? []).length === 0 && <p className="muted">No completed matches yet.</p>}
              <ol className="popularList">
                {(data.popular ?? []).map((entry) => (
                  <li key={entry.game}>
                    <b>{nameOf(entry.game)}</b>
                    <small className="muted">{entry.played} matches</small>
                  </li>
                ))}
              </ol>
            </section>
            <section className="panel" aria-label="Server health">
              <h2>
                <Server aria-hidden /> Server health
              </h2>
              <dl className="keyValues">
                {Object.entries(data.health ?? {}).map(([key, value]) => (
                  <div key={key}>
                    <dt>{humanize(key)}</dt>
                    <dd>{String(value)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </>
      )}
    </>
  )
}
