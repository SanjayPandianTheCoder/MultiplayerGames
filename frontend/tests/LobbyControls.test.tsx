import { describe, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LobbyControls, startBlocker } from '../src/features/rooms/components/LobbyControls'
import { makeGame, makeRoom } from './fixtures'

const game = makeGame({ min: 2, max: 2 })

function renderControls(room = makeRoom(), me = 'me') {
  const handlers = { onReady: vi.fn(), onStart: vi.fn(), onLeave: vi.fn() }
  render(<LobbyControls room={room} game={game} me={me} {...handlers} />)
  return handlers
}

describe('lobby readiness', () => {
  test('Ready up toggles the caller to ready', async () => {
    const { onReady } = renderControls()
    await userEvent.click(screen.getByRole('button', { name: 'Ready up' }))
    expect(onReady).toHaveBeenCalledWith(true)
  })

  test('a ready player can switch back to not ready', async () => {
    const room = makeRoom({ players: [{ id: 'me', name: 'Me', avatar: '', ready: true }] })
    const { onReady } = renderControls(room)
    await userEvent.click(screen.getByRole('button', { name: 'Not ready' }))
    expect(onReady).toHaveBeenCalledWith(false)
  })

  test('the host cannot start until every player is ready', () => {
    renderControls()
    expect(screen.getByRole('button', { name: 'Start game' })).toHaveProperty('disabled', true)
    expect(screen.getByText('Every player must be ready.')).toBeTruthy()
  })

  test('the host can start once all players are ready', async () => {
    const room = makeRoom({
      players: [
        { id: 'me', name: 'Me', avatar: '', ready: true },
        { id: 'them', name: 'Them', avatar: '', ready: true },
      ],
    })
    const { onStart } = renderControls(room)
    await userEvent.click(screen.getByRole('button', { name: 'Start game' }))
    expect(onStart).toHaveBeenCalled()
  })

  test('only the host sees Start game', () => {
    renderControls(makeRoom(), 'them')
    expect(screen.queryByRole('button', { name: 'Start game' })).toBeNull()
  })

  test('leaving asks for confirmation first', async () => {
    const { onLeave } = renderControls()
    await userEvent.click(screen.getByRole('button', { name: 'Leave room' }))
    expect(onLeave).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog', { name: 'Leave room' })
    await userEvent.click(dialog.querySelector('button.danger') as HTMLButtonElement)
    expect(onLeave).toHaveBeenCalled()
  })

  test('startBlocker mirrors the server rules', () => {
    const solo = makeRoom({ players: [{ id: 'me', name: 'Me', avatar: '', ready: true }] })
    expect(startBlocker(solo, game)).toMatch(/at least 2/)
    const closed = makeRoom({ players: solo.players.concat({ id: 'x', name: 'X', avatar: '', ready: true }) })
    expect(startBlocker(closed, makeGame({ available: false }))).toMatch(/not accepting/)
    expect(startBlocker(closed, game)).toBeNull()
  })
})
