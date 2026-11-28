import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import CloseCallScreen from '../src/games/close-call/CloseCallScreen'
import {
  heat,
  meterWidth,
  normalizeWord,
  sortGuesses,
  type CloseCallBoard,
} from '../src/games/close-call/types'
import type { GameScreenProps } from '../src/games/types'
import { settings } from './fixtures'

const seats = ['Asha', 'Bea'].map((name, seat) => ({
  id: name,
  name,
  seat,
  online: true,
  ready: true,
  avatar: '',
  eliminated: false,
}))

function board(overrides: Partial<CloseCallBoard> = {}): CloseCallBoard {
  return {
    phase: 'guess',
    totalRounds: 3,
    guesses: [
      { word: 'table', score: 12.3, rank: null, order: 1 },
      { word: 'sea', score: 84, rank: 1, order: 2 },
      { word: 'river', score: 61.5, rank: 25, order: 3 },
    ],
    found: false,
    maxGuesses: 200,
    scale: { top: 84, tenth: 69.6, thousandth: 38.2 },
    rivals: [
      { guessCount: 3, bestScore: 84, bestRank: 1, place: 0 },
      { guessCount: 7, bestScore: 40.1, bestRank: 900, place: 0 },
    ],
    secret: null,
    nearest: [],
    best: [],
    roundPoints: [],
    ...overrides,
  }
}

function renderScreen(b: CloseCallBoard, send = vi.fn()) {
  const props: GameScreenProps = {
    view: {
      board: b,
      seat: 0,
      players: seats.map((s) => s.id),
      eliminated: [],
      turn: b.phase === 'guess' ? -1 : -2,
      round: 1,
      scores: [0, 100],
      result: null,
      deadline: '',
      settings,
      status: 'InProgress',
    },
    seats,
    me: 'Asha',
    secondsLeft: 90,
    busy: false,
    readOnly: false,
    send,
    room: 'ROOM',
    preview: vi.fn(),
  }
  render(<CloseCallScreen {...props} />)
  return send
}

test('guesses are listed closest first and a new guess is sent', () => {
  const send = renderScreen(board())
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
  expect(rows.map((row) => within(row).getAllByRole('cell')[1].textContent)).toEqual([
    'sea',
    'river',
    'table',
  ])
  expect(screen.getByText(/scored 61.5/)).toBeTruthy()

  const input = screen.getByLabelText('Guess a word')
  fireEvent.change(input, { target: { value: '  Harbor ' } })
  fireEvent.submit(input.closest('form')!)
  expect(send).toHaveBeenCalledWith({ kind: 'guess', text: 'harbor' })
  expect((input as HTMLInputElement).value).toBe('')
})

test('repeat and malformed guesses are caught before sending', () => {
  const send = renderScreen(board())
  const input = screen.getByLabelText('Guess a word')
  fireEvent.change(input, { target: { value: 'SEA' } })
  fireEvent.submit(input.closest('form')!)
  expect(screen.getByRole('alert').textContent).toContain('already tried')
  fireEvent.change(input, { target: { value: 'two words' } })
  fireEvent.submit(input.closest('form')!)
  expect(screen.getByRole('alert').textContent).toContain('single word')
  expect(send).not.toHaveBeenCalled()
})

test('rivals show progress but never their words', () => {
  renderScreen(board())
  const bea = screen.getByRole('region', { name: 'Bea' })
  expect(bea.textContent).toContain('best #900 · 7 guesses')
})

test('once found, the form is replaced by the result', () => {
  renderScreen(board({ found: true, guesses: [{ word: 'ocean', score: 100, rank: 0, order: 4 }] }))
  expect(screen.queryByLabelText('Guess a word')).toBeNull()
  expect(screen.getByText(/You found it in 4 guesses/)).toBeTruthy()
})

test('the reveal shows the secret, its nearest words and the round points', () => {
  renderScreen(
    board({
      phase: 'reveal',
      secret: 'ocean',
      nearest: [
        { word: 'sea', score: 84 },
        { word: 'waters', score: 80.6 },
      ],
      best: ['sea', 'ocean'],
      roundPoints: [30, 100],
      rivals: [
        { guessCount: 3, bestScore: 84, bestRank: 1, place: 0 },
        { guessCount: 8, bestScore: 100, bestRank: 0, place: 1 },
      ],
    }),
  )
  expect(screen.getByText('ocean', { selector: '.ccSecret' })).toBeTruthy()
  expect(screen.getByText('waters')).toBeTruthy()
  const results = screen.getByRole('table', { name: 'Points this round' })
  expect(results.textContent).toContain('+30')
  expect(results.textContent).toContain('+100')
  expect(screen.queryByLabelText('Guess a word')).toBeNull()
})

test('heat bands, meter widths and word checks', () => {
  expect([0, 1, 10, 11, 100, 101, 1000, null].map(heat)).toEqual([
    'found',
    'scorching',
    'scorching',
    'hot',
    'hot',
    'warm',
    'warm',
    'cold',
  ])
  expect(meterWidth(0, 100, 30)).toBe(100)
  expect(meterWidth(1, 80, 30)).toBe(100)
  expect(meterWidth(1000, 30, 30)).toBe(10)
  expect(meterWidth(null, 15, 30)).toBe(5)
  expect(meterWidth(null, -4, 30)).toBe(0)
  expect(normalizeWord(' Ocean ')).toBe('ocean')
  expect(normalizeWord('sea-side')).toBeNull()
  expect(
    sortGuesses([
      { word: 'b', score: 10, rank: null, order: 1 },
      { word: 'a', score: 10, rank: null, order: 2 },
      { word: 'c', score: 50, rank: 3, order: 3 },
    ]).map((g) => g.word),
  ).toEqual(['c', 'b', 'a'])
})
