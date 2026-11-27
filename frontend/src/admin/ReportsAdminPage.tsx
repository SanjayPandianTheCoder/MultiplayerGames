import { CheckCircle2 } from 'lucide-react'
import { resolveReport } from '../api/admin'
import { PageHeading } from '../components/common/PageHeading'
import { EmptyState, QueryState } from '../components/common/States'
import { formatDateTime } from '../utils/format'
import type { Report } from './types'
import { adminMutation, useAdminQuery } from './useAdmin'

function isResolved(report: Report): boolean {
  return report.resolved === true || report.status === 'Resolved'
}

export default function ReportsAdminPage() {
  const reports = useAdminQuery<Report[]>('reports')
  const list = reports.data ?? []
  return (
    <>
      <PageHeading label="MODERATION" title="Player reports" />
      <QueryState
        isLoading={reports.isLoading}
        isError={reports.isError}
        errorMessage="Reports could not be loaded."
        variant="rows"
      />
      {reports.isSuccess && list.length === 0 && <EmptyState>No reports. The arena is behaving.</EmptyState>}
      <ul className="plainList">
        {list.map((report) => (
          <li key={report.id} className={isResolved(report) ? 'panel row resolved' : 'panel row'}>
            <div>
              <b>{report.text}</b>
              <small className="muted block">
                Subject <code>{report.user}</code> · reported by <code>{report.from}</code> ·{' '}
                {formatDateTime(report.time)}
              </small>
            </div>
            {isResolved(report) ? (
              <span className="pill">Resolved</span>
            ) : (
              <button
                type="button"
                aria-label={`Resolve report ${report.id}`}
                onClick={() => {
                  adminMutation(() => resolveReport(report.id), 'Report resolved').catch(() => undefined)
                }}
              >
                <CheckCircle2 aria-hidden /> Resolve
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
