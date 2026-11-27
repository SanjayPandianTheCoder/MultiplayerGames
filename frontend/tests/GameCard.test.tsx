import { describe, expect, test } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { GamesGrid } from '../src/components/common/GameCard'
import { makeGame } from './fixtures'

describe('GamesGrid', () => {
  test('renders server-provided names, player range, duration and online count', () => {
    const game = makeGame({ min: 3, max: 6 })
    render(
      <MemoryRouter>
        <GamesGrid games={[game]} activity={{ example: { online: 7, played: 12 } }} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Example game' })).toBeTruthy()
    expect(screen.getByText('3–6 players')).toBeTruthy()
    expect(screen.getByText('5 min')).toBeTruthy()
    expect(screen.getByText('7 online')).toBeTruthy()
    expect(screen.getByRole('link').getAttribute('href')).toBe('/games/example')
  })

  test('labels coming-soon and maintenance games instead of hiding them', () => {
    const games = [
      makeGame({ id: 'soon', name: 'Soon', comingSoon: true, available: false }),
      makeGame({ id: 'fix', name: 'Fix', maintenance: true, available: false }),
    ]
    render(
      <MemoryRouter>
        <GamesGrid games={games} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Coming soon')).toBeTruthy()
    expect(screen.getByText('Maintenance')).toBeTruthy()
  })

  test('shows a fixed player count without a range', () => {
    render(
      <MemoryRouter>
        <GamesGrid games={[makeGame({ min: 2, max: 2 })]} />
      </MemoryRouter>,
    )
    expect(screen.getByText('2 players')).toBeTruthy()
  })
})
