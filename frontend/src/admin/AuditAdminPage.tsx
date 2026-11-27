import { PageHeading } from '../components/common/PageHeading'
import { EmptyState, QueryState } from '../components/common/States'
import { formatDateTime } from '../utils/format'
import type { AuditEntry } from './types'
import { useAdminQuery } from './useAdmin'

export default function AuditAdminPage() {
  const audit = useAdminQuery<AuditEntry[]>('audit')
  const list = audit.data ?? []
  return (
    <>
      <PageHeading
        label="ADMINISTRATION"
        title="Audit log"
        sub="Sensitive administrative actions, newest first."
      />
      <QueryState
        isLoading={audit.isLoading}
        isError={audit.isError}
        errorMessage="The audit log could not be loaded."
        variant="rows"
      />
      {audit.isSuccess && list.length === 0 && <EmptyState>No audited actions yet.</EmptyState>}
      {list.length > 0 && (
        <div className="panel scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Actor</th>
                <th scope="col">Action</th>
                <th scope="col">Subject</th>
              </tr>
            </thead>
            <tbody>
              {list.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDateTime(entry.time)}</td>
                  <td>
                    <code>{entry.actor}</code>
                  </td>
                  <td>{entry.action}</td>
                  <td>{entry.subject}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
