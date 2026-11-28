import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import RareOrbitScreen from '../src/games/rare-orbit/RareOrbitScreen'
import { RoundBoard } from '../src/games/rare-orbit/SoloRareOrbit'
import {
  altitudeKm,
  climb,
  formatKm,
  milestoneFraction,
  passed,
  percent,
  shareLine,
  tierKey,
  type OrbitResult,
  type OrbitRound,
  type RareOrbitView,
} from '../src/games/rare-orbit/types'
import type { GameScreenProps } from '../src/games/types'
import { settings } from './fixtures'

const post = vi.fn()
vi.mock('../src/api/client', () => ({
  api: { post: (...args: unknown[]) => post(...args) },
  errorMessage: (reason: unknown) => String((reason as Error).message),
  showError: vi.fn(),
}))

beforeEach(() => {
  post.mockReset()
  localStorage.clear()
})

const tiers = [
  { name: 'Cloud Layer', points: 10, minShare: 0.25 },
  { name: 'Lone Star', points: 100, minShare: 0 },
]
const prompt = { id: 'moons-jupiter', text: 'Name a moon of Jupiter', category: 'Space', answerCount: 57 }

test('altitude runs on a log scale with real milestones', () => {
  expect(climb(350, 700)).toBe(0.5)
  expect(climb(900, 700)).toBe(1)
  expect(altitudeKm(0)).toBe(0)
  expect(altitudeKm(1)).toBe(1_000_000_000)
  expect(milestoneFraction(100)).toBeCloseTo(2 / 9)
  expect(passed(0.3)?.name).toBe('Space station')
  expect(passed(0.05)).toBeUndefined()
  expect(formatKm(384_400)).toBe('384,400 km')
  expect(formatKm(78_000_000)).toBe('78.0 million km')
  expect(percent(0.04)).toBe('4%')
  expect(percent(0.006)).toBe('0.6%')
  expect(tierKey('Ring World')).toBe('ring')
  expect(tierKey(null)).toBe('miss')
})

test('the share line lists each prompt as a tier symbol', () => {
  const hit = { valid: true, tier: 'Lone Star', points: 100 } as OrbitResult
  const miss = { valid: false, tier: null, points: 0 } as OrbitResult
  const line = shareLine('2026-11-28', [hit, miss], 100)
  expect(line).toContain('Rare Orbit 2026-11-28 · 100 pts')
  expect(line.split('\n')[1]).toBe('⭐✖️')
})

const seats = ['Asha', 'Bea'].map((name, seat) => ({
  id: name,
  name,
  seat,
  online: true,
  ready: true,
  avatar: '',
  eliminated: false,
}))

function view(overrides: Partial<RareOrbitView> = {}): RareOrbitView {
  return {
    phase: 'answer',
    totalRounds: 7,
    prompt,
    mine: null,
    answered: [false, true],
    picks: [],
    top: [],
    tiers,
    ...overrides,
  }
}

function renderMatch(board: RareOrbitView, send = vi.fn()) {
  const props: GameScreenProps = {
    view: {
      board,
      seat: 0,
      players: seats.map((s) => s.id),
      eliminated: [],
      turn: board.phase === 'answer' ? -1 : -2,
      round: 2,
      scores: [120, 60],
      result: null,
      deadline: '',
      settings,
      status: 'InProgress',
    },
    seats,
    me: 'Asha',
    secondsLeft: 18,
    busy: false,
    readOnly: false,
    send,
    room: 'ROOM',
    preview: vi.fn(),
  }
  render(<RareOrbitScreen {...props} />)
  return send
}

test('a match player answers once and sees who is still thinking', () => {
  const send = renderMatch(view())
  expect(screen.getByRole('heading', { name: 'Name a moon of Jupiter' })).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Bea' }).textContent).toContain('Answered')
  expect(screen.getByRole('region', { name: 'Asha (you)' }).textContent).toContain('Thinking')
  expect(screen.getByLabelText(/Altitude/).textContent).toContain('120')

  const input = screen.getByLabelText('Your answer')
  fireEvent.change(input, { target: { value: '  Io  ' } })
  fireEvent.submit(input.closest('form')!)
  expect(send).toHaveBeenCalledWith({ kind: 'answer', text: 'Io' })
})

test('after answering, the player sees their tier but not the others', () => {
  renderMatch(
    view({
      mine: {
        text: 'Callisto',
        valid: true,
        answer: 'Callisto',
        tier: 'Lone Star',
        share: 0.004,
        points: 100,
        bonus: 0,
      },
      answered: [true, false],
    }),
  )
  expect(screen.queryByLabelText('Your answer')).toBeNull()
  const status = screen.getByText(/Waiting for the others/).closest('[role="status"]')!
  expect(status.textContent).toContain('Callisto')
  expect(status.textContent).toContain('Lone Star')
  expect(status.textContent).toContain('Waiting for the others')
})

test('the reveal shows every answer, the solo bonus and the common answers', () => {
  renderMatch(
    view({
      phase: 'reveal',
      mine: { text: 'Io', valid: true, answer: 'Io', tier: 'Cloud Layer', share: 0.3, points: 10, bonus: 0 },
      answered: [true, true],
      picks: [
        { text: 'Io', valid: true, answer: 'Io', tier: 'Cloud Layer', share: 0.3, points: 10, bonus: 20 },
        { text: 'Ganymeed', valid: false, answer: null, tier: null, share: null, points: 0, bonus: 0 },
      ],
      top: [{ answer: 'Io', share: 0.3, tier: 'Cloud Layer' }],
    }),
  )
  const table = screen.getByRole('table', { name: "Everyone's answers" })
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows[0].textContent).toContain('solo orbit +20')
  expect(rows[1].textContent).toContain('didn’t count')
  expect(screen.getByText('Most common answers')).toBeTruthy()
})

test('a solo round starts each prompt, scores answers and ends with a share line', async () => {
  const round: OrbitRound = {
    date: null,
    seconds: 25,
    tiers,
    prompts: [
      prompt,
      { id: 'planets', text: 'Name a planet in our Solar System', category: 'Space', answerCount: 8 },
    ],
  }
  const result = (answer: string | null, tier: string | null, points: number): OrbitResult => ({
    valid: answer !== null,
    answer,
    tier,
    points,
    share: answer ? 0.01 : null,
    top: [{ answer: 'Io', share: 0.3, tier: 'Cloud Layer' }],
    counted: false,
  })
  post
    .mockResolvedValueOnce({ data: { token: 't1', seconds: 25 } })
    .mockResolvedValueOnce({ data: result('Callisto', 'Lone Star', 100) })
    .mockResolvedValueOnce({ data: { token: 't2', seconds: 25 } })
    .mockResolvedValueOnce({ data: result(null, null, 0) })
  render(<RoundBoard mode="practice" round={round} refresh={vi.fn()} />)

  fireEvent.click(screen.getByRole('button', { name: /Start the first prompt/ }))
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Name a moon of Jupiter' })).toBeTruthy())
  expect(post).toHaveBeenCalledWith('/games/rare-orbit/start', { prompt: 'moons-jupiter', daily: false })

  let input = screen.getByLabelText('Your answer')
  fireEvent.change(input, { target: { value: 'callisto' } })
  fireEvent.submit(input.closest('form')!)
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Lone Star'))
  expect(post).toHaveBeenCalledWith('/games/rare-orbit/answer', { token: 't1', text: 'callisto' })

  fireEvent.click(screen.getByRole('button', { name: /Next prompt/ }))
  await waitFor(() => expect(screen.getByRole('heading', { name: /planet/ })).toBeTruthy())
  input = screen.getByLabelText('Your answer')
  fireEvent.change(input, { target: { value: 'Pluto' } })
  fireEvent.submit(input.closest('form')!)

  await waitFor(() => expect(screen.getByText('Round complete')).toBeTruthy())
  expect(screen.getByText(/Rare Orbit practice · 100 pts/)).toBeTruthy()
  expect(screen.getByText('“Pluto”')).toBeTruthy()
  expect(screen.getByRole('button', { name: /New prompts/ })).toBeTruthy()
})
