import { Medal } from 'lucide-react'
import { Avatar } from '../../components/common/Avatar'
import { useViewport } from '../../hooks/useViewport'
import type { LeaderRow } from '../../types'
import { winRate } from '../../utils/format'

const COLUMNS = ['Rank', 'Player', 'Played', 'Wins', 'Losses', 'Draws', 'Win %', 'XP']
const PODIUM = 3

function Rank({ index }: Readonly<{ index: number }>) {
  if (index < PODIUM) {
    return (
      <span className={`rank podium${index + 1}`}>
        <Medal size={15} aria-hidden />
        {index + 1}
      </span>
    )
  }
  return <span className="rank">{index + 1}</span>
}

function DesktopTable({ rows, highlight }: Readonly<{ rows: LeaderRow[]; highlight?: string }>) {
  return (
    <div className="panel scroll">
      <table>
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id} className={row.id === highlight ? 'me' : ''}>
              <td>
                <Rank index={index} />
              </td>
              <td>
                <span className="playerCell">
                  <Avatar name={row.name} avatar={row.avatar} size="sm" />
                  {row.name}
                </span>
              </td>
              <td>{row.played}</td>
              <td>{row.wins}</td>
              <td>{row.losses}</td>
              <td>{row.draws}</td>
              <td>{winRate(row.wins, row.played)}</td>
              <td>{row.xp}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MobileList({ rows, highlight }: Readonly<{ rows: LeaderRow[]; highlight?: string }>) {
  return (
    <ol className="rankCards">
      {rows.map((row, index) => (
        <li key={row.id} className={row.id === highlight ? 'panel me' : 'panel'}>
          <Rank index={index} />
          <Avatar name={row.name} avatar={row.avatar} size="sm" />
          <div>
            <b>{row.name}</b>
            <small className="muted">
              {row.wins}W · {row.losses}L · {row.draws}D · {winRate(row.wins, row.played)}
            </small>
          </div>
          <strong>{row.xp} XP</strong>
        </li>
      ))}
    </ol>
  )
}

interface LeaderboardTableProps {
  rows: LeaderRow[]
  highlight?: string
  compact?: boolean
}

/** Full table on desktop, ranked cards on mobile (or wherever `compact` is requested). */
export function LeaderboardTable({ rows, highlight, compact = false }: Readonly<LeaderboardTableProps>) {
  const { isMobile } = useViewport()
  if (isMobile || compact) return <MobileList rows={rows} highlight={highlight} />
  return <DesktopTable rows={rows} highlight={highlight} />
}
