import { Award, Lock } from 'lucide-react'
import { useApiQuery } from '../../api/hooks'
import { ENDPOINTS } from '../../config/api'
import { XP_PER_LEVEL } from '../../config/constants'
import type { Achievement, Stats } from '../../types'
import { formatDateTime, winRate } from '../../utils/format'

const PERCENT = 100

export function StatsPanel({ stats }: Readonly<{ stats: Stats | undefined }>) {
  const s = stats ?? { level: 1, xp: 0, played: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0 }
  const progress = ((s.xp % XP_PER_LEVEL) / XP_PER_LEVEL) * PERCENT
  const tiles = [
    { label: 'Matches', value: s.played },
    { label: 'Wins', value: s.wins },
    { label: 'Losses', value: s.losses },
    { label: 'Draws', value: s.draws },
    { label: 'Win rate', value: winRate(s.wins, s.played) },
    { label: 'Streak', value: s.streak },
    { label: 'Best streak', value: s.bestStreak },
  ]
  return (
    <section className="panel" aria-label="Statistics">
      <div className="levelRow">
        <span className="level">Level {s.level}</span>
        <span className="muted">{s.xp} XP</span>
      </div>
      <progress className="xpBar" max={PERCENT} value={progress} aria-label="Progress to next level" />
      <dl className="statTiles">
        {tiles.map((tile) => (
          <div key={tile.label}>
            <dt>{tile.label}</dt>
            <dd>{tile.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function AchievementsPanel() {
  const { data } = useApiQuery<Achievement[]>(ENDPOINTS.myAchievements)
  const items = data ?? []
  return (
    <section className="panel" aria-label="Achievements">
      <h2>
        <Award aria-hidden /> Achievements
      </h2>
      {items.length === 0 && <p className="muted">Play matches to unlock achievements.</p>}
      <ul className="achievements">
        {items.map((achievement) => (
          <li key={achievement.id ?? achievement.name} className={achievement.unlocked ? 'unlocked' : ''}>
            {achievement.unlocked ? <Award aria-hidden /> : <Lock aria-hidden />}
            <div>
              <b>{achievement.name}</b>
              <small className="muted">{achievement.description}</small>
              {achievement.unlockedAt && <small>Unlocked {formatDateTime(achievement.unlockedAt)}</small>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
