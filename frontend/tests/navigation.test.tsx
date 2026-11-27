import { describe, expect, test, vi } from 'vitest'
import { act, render, renderHook, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DesktopLayout } from '../src/layouts/DesktopLayout'
import { MobileLayout } from '../src/layouts/MobileLayout'
import { useViewport } from '../src/hooks/useViewport'

vi.mock('../src/api/hooks', () => ({
  useApiQuery: () => ({ data: undefined, isLoading: false, isError: false, isSuccess: true }),
  withQuery: (path: string) => path,
}))

function renderAt(ui: React.ReactElement) {
  return render(<MemoryRouter initialEntries={['/']}>{ui}</MemoryRouter>)
}

describe('desktop layout', () => {
  test('has a collapsible sidebar with the full navigation and a top bar', () => {
    renderAt(<DesktopLayout>content</DesktopLayout>)
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    for (const label of [
      'Home',
      'Explore games',
      'Multiplayer lobby',
      'Friends',
      'Leaderboards',
      'Match history',
      'Profile',
      'Settings',
    ]) {
      expect(within(nav).getByRole('link', { name: label })).toBeTruthy()
    }
    expect(screen.getByRole('banner')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeTruthy()
  })
})

describe('mobile layout', () => {
  test('shows the five bottom tabs from the spec', () => {
    renderAt(<MobileLayout>content</MobileLayout>)
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(labels).toEqual(['Home', 'Games', 'Friends', 'Rankings', 'Profile'])
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeTruthy()
  })

  test('hides navigation during active gameplay', () => {
    renderAt(<MobileLayout inGame>board</MobileLayout>)
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).toBeNull()
    expect(screen.getByText('board')).toBeTruthy()
  })
})

describe('useViewport', () => {
  test('follows the mobile media query without remounting', () => {
    let matches = false
    const listeners = new Set<() => void>()
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return matches
      },
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    }))
    const { result } = renderHook(() => useViewport())
    expect(result.current.isMobile).toBe(false)
    act(() => {
      matches = true
      listeners.forEach((fn) => fn())
    })
    expect(result.current.isMobile).toBe(true)
    vi.unstubAllGlobals()
  })
})
