import { describe, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ResultScreen, rematchState } from '../src/features/rooms/components/ResultScreen'
import type { Result, Room } from '../src/types'
import { makeResult, makeRoom } from './fixtures'

const completedRoom = makeRoom({ status: 'Completed' })

function renderResult(result: Result, room: Room = completedRoom, me = 'me') {
  const handlers = { onRequestRematch: vi.fn(), onAcceptRematch: vi.fn(), onPlayAgain: vi.fn() }
  render(
    <MemoryRouter>
      <ResultScreen result={result} room={room} me={me} {...handlers} />
    </MemoryRouter>,
  )
  return handlers
}

describe('ResultScreen', () => {
  test('shows victory, final score, duration and XP earned', () => {
    renderResult(makeResult())
    expect(screen.getByRole('heading', { name: 'Victory!' })).toBeTruthy()
    expect(screen.getByText('Winner: Me')).toBeTruthy()
    expect(screen.getByText('2m 05s')).toBeTruthy()
    expect(screen.getByText(/\+40 XP/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /View match details/ }).getAttribute('href')).toBe(
      '/history/session-1',
    )
  })

  test('shows defeat for the losing player', () => {
    renderResult(makeResult(), completedRoom, 'them')
    expect(screen.getByRole('heading', { name: 'Defeat' })).toBeTruthy()
  })

  test('shows draw and cancelled outcomes', () => {
    renderResult(makeResult({ winners: [] }))
    expect(screen.getByRole('heading', { name: 'Draw' })).toBeTruthy()
  })

  test('shows a cancelled match', () => {
    renderResult(makeResult({ reason: 'Cancelled', winners: [] }))
    expect(screen.getByRole('heading', { name: 'Match cancelled' })).toBeTruthy()
  })

  test('requests a rematch and offers navigation actions', async () => {
    const { onRequestRematch, onPlayAgain } = renderResult(makeResult())
    await userEvent.click(screen.getByRole('button', { name: 'Request rematch' }))
    expect(onRequestRematch).toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(onPlayAgain).toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Return to lobby' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Return home/ })).toBeTruthy()
  })

  test('offers Accept when the opponent asked first', async () => {
    const room = makeRoom({
      status: 'Completed',
      players: [
        { id: 'me', name: 'Me', avatar: '', ready: false },
        { id: 'them', name: 'Them', avatar: '', ready: true },
      ],
    })
    const { onAcceptRematch } = renderResult(makeResult(), room)
    await userEvent.click(screen.getByRole('button', { name: 'Accept rematch' }))
    expect(onAcceptRematch).toHaveBeenCalled()
  })

  test('rematchState covers every state', () => {
    expect(rematchState(makeRoom(), 'me')).toBe('unavailable')
    expect(rematchState(completedRoom, 'me')).toBe('request')
    const waiting = makeRoom({
      status: 'Completed',
      players: [{ id: 'me', name: 'Me', avatar: '', ready: true }],
    })
    expect(rematchState(waiting, 'me')).toBe('waiting')
    expect(rematchState(completedRoom, 'stranger')).toBe('unavailable')
  })
})
