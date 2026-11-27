// The only module that reads import.meta.env. Every VITE_* value ships to the browser:
// never place secrets in frontend env files.

const DEFAULT_RECONNECT_DELAYS = [0, 1000, 3000, 5000, 10000, 20000]

function parseDelays(raw: string | undefined): number[] {
  if (!raw) return DEFAULT_RECONNECT_DELAYS
  const delays = raw
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((value) => Number.isFinite(value) && value >= 0)
  return delays.length > 0 ? delays : DEFAULT_RECONNECT_DELAYS
}

function text(raw: string | undefined, fallback: string): string {
  const value = raw?.trim()
  return value ? value : fallback
}

export interface AppEnv {
  brand: string
  apiBaseUrl: string
  hubUrl: string
  reconnectDelays: number[]
}

// export const env: AppEnv = {
//   brand: text(import.meta.env.VITE_BRAND, 'GameArena'),
//   apiBaseUrl: text(import.meta.env.VITE_API_BASE_URL, '/api'),
//   hubUrl: text(import.meta.env.VITE_HUB_URL, '/hub'),
//   reconnectDelays: parseDelays(import.meta.env.VITE_DEFAULT_RECONNECT_DELAYS),
// }

export const env: AppEnv = {
  brand: text(import.meta.env.VITE_BRAND, 'GameArena'),
  apiBaseUrl: 'https://arenasite.runasp.net/api',
  hubUrl: 'https://arenasite.runasp.net/hub',
  reconnectDelays: parseDelays(import.meta.env.VITE_DEFAULT_RECONNECT_DELAYS),
}