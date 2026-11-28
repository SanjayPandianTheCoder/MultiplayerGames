import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import { api } from '../src/api/client'
import SoloBorderHunt from '../src/games/border-hunt/SoloBorderHunt'

test('plays and restores the daily with a shared-border clue before the solve', async () => {
  const round = '2026-11-28'
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { round } })
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValueOnce({ data: { code: 'DEU', distanceKm: 0, solved: false, sharesBorder: true } })
    .mockResolvedValueOnce({ data: { code: 'FRA', distanceKm: 0, solved: true, sharesBorder: false } })
  const client = new QueryClient()
  const play = () =>
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SoloBorderHunt />
        </MemoryRouter>
      </QueryClientProvider>,
    )
  const submit = async (country: string) => {
    fireEvent.change(await screen.findByRole('combobox', { name: 'Country' }), { target: { value: country } })
    fireEvent.click(screen.getByRole('button', { name: 'Guess', exact: true }))
  }

  try {
    const page = play()
    await submit('Germany')
    expect(await screen.findByText('Shared border · 0 km')).toBeTruthy()
    expect(post).toHaveBeenCalledWith('/games/border-hunt/daily/guess', { code: 'DEU', round })
    await submit('France')
    expect(await screen.findByText('Found in 2 guesses.')).toBeTruthy()
    page.unmount()
    play()
    expect(await screen.findByText('Found in 2 guesses.')).toBeTruthy()
  } finally {
    client.clear()
    localStorage.clear()
    get.mockRestore()
    post.mockRestore()
  }
})
