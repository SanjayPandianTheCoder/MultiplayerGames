import type { Game, Result, Room, Settings } from '../src/types'

export const settings: Settings = { seconds: 20, bestOf: 1, attempts: 5, setupSeconds: 45, suddenDeath: true }

export function makeGame(overrides: Partial<Game> = {}): Game {
  return {
    id: 'example',
    slug: 'example',
    name: 'Example game',
    shortDescription: 'Short pitch',
    description: 'Sample rules',
    category: 'Strategy',
    rules: 'Play nicely.',
    howToPlay: '',
    art: '/test.svg',
    banner: '',
    min: 2,
    max: 4,
    playerCounts: [2, 3, 4],
    minutes: 5,
    order: 1,
    modes: ['Quick', 'Private', 'Public'],
    defaults: settings,
    options: [],
    visible: true,
    enabled: true,
    featured: false,
    comingSoon: false,
    maintenance: false,
    available: true,
    bots: true,
    solo: false,
    version: 1,
    created: '2026-01-01T00:00:00Z',
    updated: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

export function makeRoom(overrides: Partial<Room> = {}): Room {
  return {
    id: 'ABC123',
    game: 'example',
    host: 'me',
    players: [
      { id: 'me', name: 'Me', avatar: '', ready: false },
      { id: 'them', name: 'Them', avatar: '', ready: false },
    ],
    capacity: 2,
    mode: 'Private',
    status: 'Waiting',
    settings,
    session: null,
    version: 1,
    created: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

export function makeResult(overrides: Partial<Result> = {}): Result {
  return {
    id: 'session-1',
    game: 'example',
    mode: 'Private',
    players: [
      { id: 'me', name: 'Me', avatar: '', ready: false },
      { id: 'them', name: 'Them', avatar: '', ready: false },
    ],
    winners: ['me'],
    scores: [3, 1],
    started: '2026-01-01T00:00:00Z',
    completed: '2026-01-01T00:02:05Z',
    reason: 'Completed',
    xp: { me: 40, them: 10 },
    ...overrides,
  }
}
