import { useState } from 'react'
import { Search } from 'lucide-react'
import { updateUser } from '../api/admin'
import { withQuery } from '../api/hooks'
import { PageHeading } from '../components/common/PageHeading'
import { EmptyState, QueryState } from '../components/common/States'
import { ACCOUNT_STATUSES, ASSIGNABLE_ROLES } from '../config/constants'
import { useAuth } from '../stores/auth'
import { winRate } from '../utils/format'
import { itemsOf, normalizeUser, type AdminUserRow, type RawUsers } from './types'
import { adminMutation, useAdminQuery } from './useAdmin'

function UserRow({
  row,
  canAssignRoles,
  me,
}: Readonly<{ row: AdminUserRow; canAssignRoles: boolean; me: string }>) {
  const protectedAccount = row.role === 'SuperAdmin' || row.id === me
  const change = (field: 'status' | 'role', value: string) =>
    adminMutation(() => updateUser(row.id, field, value), `${row.name} updated`)
  const stats = row.stats
  return (
    <tr>
      <td>
        <b>{row.name}</b>
        <small className="muted block">
          @{row.username} · {row.email}
        </small>
      </td>
      <td>
        {stats ? `${stats.played} played · ${winRate(stats.wins, stats.played)} · L${stats.level}` : '—'}
      </td>
      <td>
        <select
          aria-label={`Status for ${row.name}`}
          value={row.status}
          disabled={protectedAccount}
          onChange={(e) => change('status', e.target.value)}
        >
          {ACCOUNT_STATUSES.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </td>
      <td>
        {canAssignRoles && !protectedAccount ? (
          <select
            aria-label={`Role for ${row.name}`}
            value={row.role}
            onChange={(e) => change('role', e.target.value)}
          >
            {ASSIGNABLE_ROLES.map((role) => (
              <option key={role}>{role}</option>
            ))}
          </select>
        ) : (
          row.role
        )}
      </td>
    </tr>
  )
}

export default function UsersAdminPage() {
  const me = useAuth((s) => s.user)
  const [term, setTerm] = useState('')
  const users = useAdminQuery<RawUsers>(withQuery('users', { q: term.trim() || undefined }))
  const rows = itemsOf(users.data).map(normalizeUser)
  return (
    <>
      <PageHeading label="ADMINISTRATION" title="Users" />
      <label className="searchField panel">
        <Search size={16} aria-hidden />
        <input
          aria-label="Search users"
          placeholder="Search by username"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </label>
      <QueryState
        isLoading={users.isLoading}
        isError={users.isError}
        errorMessage="Users could not be loaded."
        onRetry={() => users.refetch()}
        variant="rows"
      />
      {users.isSuccess && rows.length === 0 && <EmptyState>No users match this search.</EmptyState>}
      {rows.length > 0 && (
        <div className="panel scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col">Statistics</th>
                <th scope="col">Status</th>
                <th scope="col">Role</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <UserRow
                  key={row.id}
                  row={row}
                  me={me?.id ?? ''}
                  canAssignRoles={me?.role === 'SuperAdmin'}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
