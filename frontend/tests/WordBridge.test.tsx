import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import WordBridgeScreen from '../src/games/word-bridge/WordBridgeScreen'
import { PuzzleBoard, type BridgePuzzle } from '../src/games/word-bridge/SoloWordBridge'
import {
  VIEW_HEIGHT,
  VIEW_WIDTH,
  labelWidth,
  layout,
  normalizeWord,
  pathWords,
  wordProblem,
  type BridgeBoard,
  type WordBridgeView,
} from '../src/games/word-bridge/types'
import type { GameScreenProps } from '../src/games/types'
import { settings } from './fixtures'

const post = vi.fn()
vi.mock('../src/api/client', () => ({
  api: { post: (...args: unknown[]) => post(...args) },
  errorMessage: (reason: unknown) => String((reason as Error).message),
}))

beforeEach(() => {
  post.mockReset()
  localStorage.clear()
})

const node = (word: string, position: number, toTarget = 20) => ({ word, position, toTarget })

/** soup → food → fuel → engine, plus a floating "violin". */
const connected: BridgeBoard = {
  nodes: [
    node('soup', 0),
    node('engine', 1, 100),
    node('food', 0.4),
    node('violin', 0.45),
    node('fuel', 0.62, 58),
  ],
  edges: [
    [0, 2],
    [2, 4],
    [1, 4],
  ],
  reached: [0, 1, 2, 4],
  path: [0, 2, 4, 1],
  connected: true,
  progress: 100,
}

const partial: BridgeBoard = {
  nodes: [node('soup', 0), node('engine', 1, 100), node('food', 0.4, 31.2)],
  edges: [[0, 2]],
  reached: [0, 2],
  path: [],
  connected: false,
  progress: 31.2,
}

const seats = ['Asha', 'Bea'].map((name, seat) => ({
  id: name,
  name,
  seat,
  online: true,
  ready: true,
  avatar: '',
  eliminated: false,
}))

function game(overrides: Partial<WordBridgeView> = {}): WordBridgeView {
  return {
    phase: 'build',
    totalRounds: 3,
    start: 'soup',
    target: 'engine',
    maxWords: 25,
    board: partial,
    rivals: [
      { wordCount: 1, progress: 31.2, place: 0 },
      { wordCount: 4, progress: 100, place: 1 },
    ],
    boards: [],
    bridge: [],
    roundPoints: [],
    ...overrides,
  }
}

function renderMatch(board: WordBridgeView, send = vi.fn()) {
  const props: GameScreenProps = {
    view: {
      board,
      seat: 0,
      players: seats.map((s) => s.id),
      eliminated: [],
      turn: board.phase === 'build' ? -1 : -2,
      round: 1,
      scores: [0, 130],
      result: null,
      deadline: '',
      settings,
      status: 'InProgress',
    },
    seats,
    me: 'Asha',
    secondsLeft: 100,
    busy: false,
    readOnly: false,
    send,
    room: 'ROOM',
    preview: vi.fn(),
  }
  render(<WordBridgeScreen {...props} />)
  return send
}

test('layout keeps start left, target right and labels inside the canvas without overlaps', () => {
  const places = layout(connected)
  expect(places[0].x).toBeLessThan(places[2].x)
  expect(places[4].x).toBeLessThan(places[1].x)
  for (const [i, p] of places.entries()) {
    expect(p.x - p.width / 2).toBeGreaterThanOrEqual(0)
    expect(p.x + p.width / 2).toBeLessThanOrEqual(VIEW_WIDTH)
    expect(p.y).toBeGreaterThan(0)
    expect(p.y).toBeLessThan(VIEW_HEIGHT)
    for (const q of places.slice(i + 1)) {
      const apart = Math.abs(p.x - q.x) >= (p.width + q.width) / 2 || Math.abs(p.y - q.y) >= 32
      expect(apart).toBe(true)
    }
  }
  expect(labelWidth('a')).toBe(56)
  expect(pathWords(connected)).toEqual(['soup', 'food', 'fuel', 'engine'])
})

test('word checks catch duplicates, the two end words and malformed input', () => {
  expect(normalizeWord(' Fuel ')).toBe('fuel')
  expect(wordProblem(normalizeWord('two words'), partial, 25)).toMatch(/single word/)
  expect(wordProblem('soup', partial, 25)).toMatch(/already on the board/)
  expect(wordProblem('food', partial, 25)).toMatch(/already added/)
  expect(wordProblem('fuel', partial, 1)).toMatch(/already has 1 words/)
  expect(wordProblem('fuel', partial, 25)).toBeNull()
})

test('a match player adds words and sees rivals without their words', () => {
  const send = renderMatch(game())
  expect(screen.getByText(/food: links to soup/)).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Bea' }).textContent).toContain('Connected · 1st · 4 words')

  const input = screen.getByLabelText('Add a word')
  fireEvent.change(input, { target: { value: 'Fuel' } })
  fireEvent.submit(input.closest('form')!)
  expect(send).toHaveBeenCalledWith({ kind: 'add', text: 'fuel' })

  fireEvent.change(input, { target: { value: 'food' } })
  fireEvent.submit(input.closest('form')!)
  expect(screen.getByRole('alert').textContent).toContain('already added')
  expect(send).toHaveBeenCalledTimes(1)
})

test('a connected player sees their chain and the form goes away', () => {
  renderMatch(game({ board: connected }))
  expect(screen.queryByLabelText('Add a word')).toBeNull()
  const chain = screen.getByRole('list', { name: 'Your bridge' })
  expect(
    within(chain)
      .getAllByRole('listitem')
      .map((li) => li.textContent),
  ).toEqual(['soup', 'food', 'fuel', 'engine'])
  expect(screen.getByText(/violin \(not joined to the start yet\)/)).toBeTruthy()
})

test('the reveal shows the shortest bridge and every bridge with its points', () => {
  renderMatch(
    game({
      phase: 'reveal',
      board: partial,
      boards: [partial, connected],
      bridge: ['food', 'fuel'],
      roundPoints: [0, 115],
    }),
  )
  const shortest = screen.getByRole('list', { name: 'Shortest bridge' })
  expect(shortest.textContent).toBe('soupfoodfuelengine')
  const results = screen.getByRole('table', { name: 'Bridges this round' })
  expect(results.textContent).toContain('Didn’t connect')
  expect(results.textContent).toContain('+115')
  expect(screen.queryByLabelText('Add a word')).toBeNull()
})

test('solo practice evaluates the board on the server and shows the result', async () => {
  const puzzle: BridgePuzzle = {
    puzzle: 12,
    date: null,
    start: 'soup',
    target: 'engine',
    par: 2,
    maxWords: 25,
    board: { ...partial, nodes: partial.nodes.slice(0, 2), edges: [], reached: [0], progress: 18 },
  }
  post.mockResolvedValueOnce({ data: { board: partial, bridge: null } })
  render(<PuzzleBoard mode="practice" puzzle={puzzle} refresh={vi.fn()} />)

  const input = screen.getByLabelText('Add a word')
  fireEvent.change(input, { target: { value: 'food' } })
  fireEvent.submit(input.closest('form')!)
  await waitFor(() => expect(screen.getByText(/1 of 25 words/)).toBeTruthy())
  expect(post).toHaveBeenCalledWith('/games/word-bridge/board', { puzzle: 12, words: ['food'] })

  post.mockRejectedValueOnce(new Error('“because” is too general to count.'))
  fireEvent.change(input, { target: { value: 'because' } })
  fireEvent.submit(input.closest('form')!)
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('too general'))

  post.mockResolvedValueOnce({ data: { board: connected, bridge: ['food', 'fuel'] } })
  fireEvent.change(input, { target: { value: 'fuel' } })
  fireEvent.submit(input.closest('form')!)
  await waitFor(() => expect(screen.getByText('Bridge complete')).toBeTruthy())
  expect(post).toHaveBeenLastCalledWith('/games/word-bridge/board', { puzzle: 12, words: ['food', 'fuel'] })
  expect(screen.getByRole('list', { name: 'Shortest bridge' })).toBeTruthy()
  expect(screen.getByRole('button', { name: /New puzzle/ })).toBeTruthy()
})
