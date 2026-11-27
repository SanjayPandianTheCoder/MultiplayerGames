import type { GameSeat } from '../../games/types'
import type { Seat, Snapshot } from '../../types'

const UNKNOWN_PLAYER = 'Player'

function findSeat(snapshot: Snapshot, id: string): Seat | undefined {
  return snapshot.room.players.find((p) => p.id === id) ?? snapshot.result?.players.find((p) => p.id === id)
}

export function isOnline(snapshot: Snapshot, id: string): boolean {
  return snapshot.presence?.[id] !== 'Offline'
}

/** Participants in engine seat order, enriched with names, avatars and connection state. */
export function buildSeats(snapshot: Snapshot): GameSeat[] {
  const game = snapshot.game
  if (!game) return []
  return game.players.map((id, seat) => {
    const known = findSeat(snapshot, id)
    return {
      id,
      name: known?.name ?? UNKNOWN_PLAYER,
      avatar: known?.avatar ?? '',
      ready: known?.ready ?? false,
      bot: known?.bot ?? null,
      seat,
      online: isOnline(snapshot, id),
      eliminated: game.eliminated.includes(seat),
    }
  })
}
