import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import NightlineScreen from '../src/games/nightline/NightlineScreen'
import type { GameScreenProps } from '../src/games/types'
import { settings } from './fixtures'

function game(seat: number): GameScreenProps {
  return {
    me: seat === 0 ? 'runner' : 'detective',
    seats: [],
    readOnly: false,
    busy: false,
    secondsLeft: 40,
    send: vi.fn(),
    preview: vi.fn(),
    room: 'ROOM',
    view: {
      seat,
      turn: 0,
      players: ['runner', 'detective'],
      round: 1,
      eliminated: [],
      scores: [0, 0],
      deadline: '',
      settings,
      status: 'InProgress',
      result: null,
      board: {
        fugitive: 0,
        fugitiveStation: seat === 0 ? 1 : null,
        activePatrol: -1,
        veils: 3,
        bursts: 2,
        targetRound: 12,
        lastSeen: null,
        log: [],
        patrols: [{ index: 0, seat: 1, station: 4, tickets: [10, 5, 3], active: true }],
        stations: [
          { id: 1, name: 'Glass Pier', x: 60, y: 60 },
          { id: 2, name: 'Beacon', x: 130, y: 60 },
          { id: 3, name: 'Northgate', x: 220, y: 60 },
          { id: 4, name: 'Juniper', x: 310, y: 60 },
        ],
        links: [
          { a: 1, b: 2, mode: 2 },
          { a: 2, b: 3, mode: 1 },
        ],
        routes:
          seat === 0 ? [{ to: 2, mode: 2, hidden: true, next: [{ to: 3, mode: 1, hidden: false }] }] : [],
      },
    },
  }
}

test('the fugitive can choose a station on the map and submit a veiled burst', () => {
  const props = game(0)
  render(<NightlineScreen {...props} />)
  fireEvent.keyDown(screen.getByRole('button', { name: 'Station 2, Beacon' }), { key: 'Enter' })
  const second = screen.getByLabelText('Burst leg (optional)')
  expect(within(second).getByRole('option', { name: '3 · Northgate · Street' })).toBeTruthy()
  fireEvent.change(second, { target: { value: '3:1:false' } })
  expect(screen.getByText('1 veil + 1 burst')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Use burst' }))
  expect(props.send).toHaveBeenCalledWith({ kind: 'travel', value: -1, board: [2, -2, 3, 1] })
})

test('map zoom, keyboard pan and fit keep the same station options', () => {
  render(<NightlineScreen {...game(0)} />)
  const map = screen.getByLabelText('Nightline transit map')
  const initial = map.getAttribute('viewBox')
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  const zoomed = map.getAttribute('viewBox')
  expect(zoomed).not.toBe(initial)
  fireEvent.keyDown(map, { key: 'ArrowRight' })
  expect(map.getAttribute('viewBox')).not.toBe(zoomed)
  expect(screen.getByRole('button', { name: 'Station 2, Beacon' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Fit map' }))
  expect(map.getAttribute('viewBox')).toBe(initial)
})

test('a patrol cannot see the fugitive or their available routes during a hidden turn', () => {
  render(<NightlineScreen {...game(1)} />)
  expect(screen.getByRole('img', { name: 'Station 1, Glass Pier' })).toBeTruthy()
  expect(screen.queryByLabelText(/Glass Pier, fugitive/)).toBeNull()
  expect(screen.queryByLabelText('Travel route')).toBeNull()
  expect(screen.getByText('Next reveal on leg 2')).toBeTruthy()
})
