import { describe, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ResultScreen } from '../src/features/rooms/components/ResultScreen'
import { SeatList } from '../src/features/rooms/components/SeatList'
import { buildSeats } from '../src/features/rooms/seats'
import type { Room, Seat, Snapshot } from '../src/types'
import { makeResult, makeRoom } from './fixtures'

const me: Seat = { id: 'me', name: 'Me', avatar: '', ready: false }
const pixel: Seat = { id: 'bot-1a2b3c', name: 'Pixel', avatar: '🤖', ready: true, bot: 'Hard' }

function snapshotOf(room: Room): Snapshot {
  return {
    room,
    version: null,
    game: null,
    result: null,
    presence: Object.fromEntries(room.players.map((p) => [p.id, 'Online' as const])),
    graceSeconds: 60,
    serverTime: '2026-01-01T00:00:00Z',
  }
}

function renderSeats(room: Room, withBots = true) {
  const handlers = { onTransfer: vi.fn(), onKick: vi.fn(), onAddBot: vi.fn() }
  render(
    <SeatList
      snapshot={snapshotOf(room)}
      me="me"
      onTransfer={handlers.onTransfer}
      onKick={handlers.onKick}
      onAddBot={withBots ? handlers.onAddBot : undefined}
    />,
  )
  return handlers
}

describe('bots in the waiting lobby', () => {
  test('the host fills an open seat with a bot of the chosen difficulty', async () => {
    const { onAddBot } = renderSeats(makeRoom({ players: [me], capacity: 3 }))
    expect(screen.getAllByRole('button', { name: 'Add medium bot' })).toHaveLength(2)
    await userEvent.click(screen.getByRole('radio', { name: 'Hard' }))
    expect(screen.getByRole('radio', { name: 'Hard' }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(screen.getAllByRole('button', { name: 'Add hard bot' })[0])
    expect(onAddBot).toHaveBeenCalledWith('Hard')
  })

  test('bot controls are hidden when the room is full or bots are not allowed', () => {
    renderSeats(makeRoom({ players: [me, pixel], capacity: 2 }))
    expect(screen.queryByRole('radiogroup', { name: 'Bot difficulty' })).toBeNull()
    expect(screen.queryByRole('button', { name: /bot$/ })).toBeNull()
  })

  test('without permission to add bots there is no picker on open seats', () => {
    renderSeats(makeRoom({ players: [me], capacity: 3 }), false)
    expect(screen.queryByRole('radiogroup', { name: 'Bot difficulty' })).toBeNull()
    expect(screen.getAllByText('Open seat')).toHaveLength(2)
  })

  test('a bot seat is labelled, can be removed at once and never made host', async () => {
    const { onKick } = renderSeats(makeRoom({ players: [me, pixel], capacity: 2 }))
    expect(screen.getByText(/Bot · Hard/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Make Pixel host' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Pixel' }))
    expect(onKick).toHaveBeenCalledWith('bot-1a2b3c')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('removing a person still asks for confirmation', async () => {
    const them: Seat = { id: 'them', name: 'Them', avatar: '', ready: false }
    const { onKick } = renderSeats(makeRoom({ players: [me, them], capacity: 2 }))
    await userEvent.click(screen.getByRole('button', { name: 'Remove Them' }))
    expect(onKick).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

describe('bots in a match', () => {
  test('game seats carry the bot difficulty', () => {
    const room = makeRoom({ players: [me, pixel], status: 'Playing' })
    const snapshot = snapshotOf(room)
    snapshot.game = {
      players: ['me', 'bot-1a2b3c'],
      eliminated: [],
      turn: 0,
      round: 1,
      scores: [0, 0],
      result: null,
      deadline: '2026-01-01T00:00:20Z',
      settings: room.settings,
      seat: 0,
      status: 'InProgress',
      board: null,
    }
    expect(buildSeats(snapshot).map((seat) => seat.bot)).toEqual([null, 'Hard'])
  })

  test('the result screen explains that practice against bots earns no XP', () => {
    const result = makeResult({ players: [me, pixel], winners: ['me'], xp: {} })
    render(
      <MemoryRouter>
        <ResultScreen
          result={result}
          room={makeRoom({ status: 'Completed', players: [me, pixel] })}
          me="me"
          onRequestRematch={vi.fn()}
          onAcceptRematch={vi.fn()}
          onPlayAgain={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText(/Practice vs bots · no XP/)).toBeTruthy()
    expect(screen.queryByText(/\+\d+ XP/)).toBeNull()
  })
})
