import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import LastWordScreen from '../src/games/last-word/LastWordScreen'
import { covered, normalizeWord, tiles, wordProblem, type LastWordView } from '../src/games/last-word/types'
import type { GameScreenProps } from '../src/games/types'
import { settings } from './fixtures'

const seats = ['Asha', 'Bea', 'Cai', 'Dev'].map((name, seat) => ({
  id: name,
  name,
  seat,
  online: true,
  ready: true,
  avatar: '',
  eliminated: false,
}))

function view(overrides: Partial<LastWordView> = {}): LastWordView {
  return {
    phase: 'pick',
    lives: [3, 2, 3, 1],
    maxLives: 3,
    alive: [true, true, true, true],
    picked: [false, true, false, false],
    myLetter: null,
    letters: [],
    swaps: [],
    answered: [false, false, false, false],
    myWord: null,
    words: [],
    lostLife: [],
    examples: [],
    ...overrides,
  }
}

function renderMatch(board: LastWordView, send = vi.fn()) {
  const props: GameScreenProps = {
    view: {
      board,
      seat: 0,
      players: seats.map((s) => s.id),
      eliminated: [],
      turn: -1,
      round: 3,
      scores: board.lives,
      result: null,
      deadline: '',
      settings,
      status: 'InProgress',
    },
    seats,
    me: 'Asha',
    secondsLeft: 9,
    busy: false,
    readOnly: false,
    send,
    room: 'ROOM',
    preview: vi.fn(),
  }
  render(<LastWordScreen {...props} />)
  return send
}

test('tiles light up for letters the word covers, repeats included', () => {
  expect(tiles(['r', '', 'a', 't'])).toEqual([
    { seat: 0, letter: 'r' },
    { seat: 2, letter: 'a' },
    { seat: 3, letter: 't' },
  ])
  expect(covered('star', ['r', 'a', 't'])).toEqual([true, true, true])
  expect(covered('tea', ['t', 't', 'e'])).toEqual([true, false, true])
  expect(covered('letter', ['t', 't', 'e'])).toEqual([true, true, true])
  expect(normalizeWord(' Star ')).toBe('star')
  expect(normalizeWord('ab')).toBeNull()
  expect(wordProblem('rat', ['r', 'a', 't', 's'])).toBe('Still missing S.')
  expect(wordProblem('rats', ['r', 'a', 't', 's'])).toBeNull()
  expect(wordProblem('two words', ['r'])).toMatch(/one word/)
})

test('picking: a letter button or the keyboard sends the pick, and lives show for everyone', () => {
  const send = renderMatch(view())
  expect(screen.getByRole('heading', { name: 'Pick a letter' })).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Bea' }).textContent).toContain('Picked')
  expect(
    screen.getByRole('region', { name: 'Dev' }).querySelector('[aria-label="1 of 3 lives"]'),
  ).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'R' }))
  expect(send).toHaveBeenCalledWith({ kind: 'letter', text: 'r' })
  fireEvent.keyDown(window, { key: 'q' })
  expect(send).toHaveBeenLastCalledWith({ kind: 'letter', text: 'q' })
})

test('after picking, the player waits and sees their own letter only', () => {
  renderMatch(view({ myLetter: 'r', picked: [true, true, false, false] }))
  expect(screen.queryByRole('group', { name: 'Pick a letter' })).toBeNull()
  expect(screen.getByText(/You picked/).textContent).toContain('R')
})

test('finding: the form checks letters before sending and swaps are announced', () => {
  const send = renderMatch(
    view({
      phase: 'find',
      letters: ['r', 'a', 't', 's'],
      swaps: [{ seat: 2, from: 'q', to: 't' }],
      picked: [true, true, true, true],
      answered: [false, true, false, false],
    }),
  )
  expect(screen.getByText(/Cai's Q became T/)).toBeTruthy()
  const input = screen.getByLabelText('Your word')
  fireEvent.change(input, { target: { value: 'rat' } })
  const lit = within(screen.getByRole('list', { name: 'Letters this round' }))
    .getAllByRole('listitem')
    .map((li) => li.className)
  expect(lit).toEqual(['lit', 'lit', 'lit', ''])

  fireEvent.submit(input.closest('form')!)
  expect(screen.getByRole('alert').textContent).toBe('Still missing S.')
  expect(send).not.toHaveBeenCalled()

  fireEvent.change(input, { target: { value: 'STARS' } })
  fireEvent.submit(input.closest('form')!)
  expect(send).toHaveBeenCalledWith({ kind: 'word', text: 'stars' })
})

test('the reveal shows every word and who lost a life', () => {
  renderMatch(
    view({
      phase: 'reveal',
      letters: ['r', 'a', 't', 's'],
      words: ['star', 'arts', 'rats', null],
      lostLife: [false, false, false, true],
      examples: ['stare', 'trash'],
    }),
  )
  const rows = within(screen.getByRole('table', { name: 'Words this round' }))
    .getAllByRole('row')
    .slice(1)
  expect(rows[0].textContent).toContain('STAR')
  expect(rows[3].textContent).toContain('No word')
  expect(rows[3].textContent).toContain('−1 life')
  expect(screen.getByText(/Other words that worked: STARE, TRASH/)).toBeTruthy()
})

test('a player out of lives just watches', () => {
  renderMatch(
    view({
      phase: 'find',
      letters: ['r', 'a', 't', 's'],
      alive: [false, true, true, true],
      lives: [0, 2, 3, 1],
    }),
  )
  expect(screen.getByRole('heading', { name: /You’re out/ })).toBeTruthy()
  expect(screen.queryByLabelText('Your word')).toBeNull()
})
