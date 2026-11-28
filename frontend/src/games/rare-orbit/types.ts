export interface OrbitTier {
  name: string
  points: number
  minShare: number
}

/** One player's scored answer (ARCHITECTURE.md). `bonus` is only filled in at the reveal. */
export interface OrbitPick {
  text: string
  valid: boolean
  answer: string | null
  tier: string | null
  share: number | null
  points: number
  bonus: number
}

export interface OrbitPromptInfo {
  id: string
  text: string
  category: string
  answerCount: number
}

export interface OrbitShare {
  answer: string
  share: number
  tier: string
}

/** Projection from the rare-orbit engine. `picks` and `top` fill in at the reveal. */
export interface RareOrbitView {
  phase: 'answer' | 'reveal'
  totalRounds: number
  prompt: OrbitPromptInfo
  mine: OrbitPick | null
  answered: boolean[]
  picks: (OrbitPick | null)[]
  top: OrbitShare[]
  tiers: OrbitTier[]
}

/** Solo round as served by GET daily / POST practice. */
export interface OrbitRound {
  date: string | null
  seconds: number
  tiers: OrbitTier[]
  prompts: OrbitPromptInfo[]
}

/** Solo answer result from POST answer. */
export interface OrbitResult {
  valid: boolean
  answer: string | null
  tier: string | null
  points: number
  share: number | null
  top: OrbitShare[]
  counted: boolean
}

export const MAX_ANSWER_LENGTH = 60

/** Tier names → CSS modifier and share-line symbol. */
export const TIER_STYLE: Record<string, { key: string; symbol: string }> = {
  'Cloud Layer': { key: 'cloud', symbol: '☁️' },
  'Low Orbit': { key: 'orbit', symbol: '🛰️' },
  Moonshot: { key: 'moon', symbol: '🌙' },
  'Red Planet': { key: 'mars', symbol: '🔴' },
  'Ring World': { key: 'ring', symbol: '🪐' },
  'Lone Star': { key: 'star', symbol: '⭐' },
}
export const MISS_SYMBOL = '✖️'

export function tierKey(tier: string | null | undefined): string {
  return (tier && TIER_STYLE[tier]?.key) || 'miss'
}

/** "4%" or "0.6%". */
export function percent(share: number | null | undefined): string {
  if (share == null) return ''
  const value = share * 100
  return `${value < 1 ? value.toFixed(1) : Math.round(value)}%`
}

/** Altitude runs on a log scale from 1 km to a billion km, reached by a perfect round. */
const MAX_EXPONENT = 9

export interface Milestone {
  name: string
  km: number
}

export const MILESTONES: Milestone[] = [
  { name: 'Clouds', km: 12 },
  { name: 'Kármán line', km: 100 },
  { name: 'Space station', km: 400 },
  { name: 'GPS satellites', km: 20_200 },
  { name: 'The Moon', km: 384_400 },
  { name: 'Mars', km: 78_000_000 },
  { name: 'Jupiter', km: 630_000_000 },
]

/** 0–1 share of the climb for a score out of a maximum. */
export function climb(points: number, maxPoints: number): number {
  if (maxPoints <= 0) return 0
  return Math.max(0, Math.min(1, points / maxPoints))
}

export function altitudeKm(fraction: number): number {
  return fraction <= 0 ? 0 : Math.round(10 ** (fraction * MAX_EXPONENT))
}

export function milestoneFraction(km: number): number {
  return Math.log10(km) / MAX_EXPONENT
}

/** The highest milestone at or below this climb, if any. */
export function passed(fraction: number): Milestone | undefined {
  return [...MILESTONES].reverse().find((m) => milestoneFraction(m.km) <= fraction)
}

export function formatKm(km: number): string {
  if (km >= 1_000_000_000) return `${(km / 1_000_000_000).toFixed(1)} billion km`
  if (km >= 1_000_000) return `${(km / 1_000_000).toFixed(1)} million km`
  return `${km.toLocaleString('en-US')} km`
}

/** The copyable summary line for a finished solo round. */
export function shareLine(date: string | null, results: (OrbitResult | null)[], total: number): string {
  const symbols = results
    .map((r) => (r?.valid && r.tier ? (TIER_STYLE[r.tier]?.symbol ?? '⭐') : MISS_SYMBOL))
    .join('')
  const label = date ? `Rare Orbit ${date}` : 'Rare Orbit practice'
  return `${label} · ${total} pts · ${formatKm(altitudeKm(climb(total, results.length * 100)))}\n${symbols}`
}
