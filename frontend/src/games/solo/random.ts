/** A source of floats in [0, 1), like Math.random. Seeded sources make daily puzzles identical for everyone. */
export type Random = () => number

/** 32-bit FNV-1a hash, used to turn a text seed into a number. */
export function hashSeed(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Mulberry32: small, fast and good enough for shuffling puzzles. */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Today's date in UTC as YYYY-MM-DD, so every player shares the same daily puzzle. */
export function todayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10)
}

/** The seeded source for a game's daily puzzle. */
export function dailyRandom(game: string, date: string = todayKey()): Random {
  return seededRandom(hashSeed(`${game}:${date}`))
}

/** Whole number in [0, max). */
export function randomInt(max: number, random: Random = Math.random): number {
  return Math.floor(random() * max)
}

export function pick<T>(items: readonly T[], random: Random = Math.random): T {
  return items[randomInt(items.length, random)]
}

/** Fisher–Yates shuffle into a new array. */
export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, random)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
