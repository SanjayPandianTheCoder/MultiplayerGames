import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { MemoryMatch } from '../../src/games/solo/memory-match'
import { FACES } from '../../src/games/solo/memory-match/faces'
import {
  canFlip,
  createDeck,
  flip,
  flipOutcome,
  hasStarted,
  hideMismatch,
  isBlocked,
  isComplete,
  isFaceUp,
  MISMATCH_DELAY_MS,
  moveFocus,
  newGame,
  pairsFound,
  SIZES,
  type MemoryState,
} from '../../src/games/solo/memory-match/logic'
import { SOLO_BESTS } from '../../src/games/solo/meta'
import { seededRandom } from '../../src/games/solo/random'
import { useSoloRecords } from '../../src/games/solo/records'
import { usePreferences } from '../../src/stores/preferences'

/** Playing a whole board through the DOM is slow when the full suite runs in parallel. */
const WHOLE_BOARD_TIMEOUT = 20_000

/** A fixed four-card board: faces 0 and 1, laid out A B A B. */
function board(cards = [0, 1, 0, 1]): MemoryState {
  return { cards, matched: cards.map(() => false), open: [], moves: 0 }
}

/** Positions of each face's two cards. */
function pairsOf(cards: readonly number[]): [number, number][] {
  const seen = new Map<number, number>()
  const pairs: [number, number][] = []
  cards.forEach((face, index) => {
    const first = seen.get(face)
    if (first === undefined) seen.set(face, index)
    else pairs.push([first, index])
  })
  return pairs
}

describe('memory match logic', () => {
  test('sizes match the personal-best modes and fit their grids', () => {
    expect(Object.keys(SIZES).sort()).toEqual(SOLO_BESTS['memory-match'].map((spec) => spec.mode).sort())
    expect(SIZES.small.pairs).toBe(6)
    expect(SIZES.medium.pairs).toBe(8)
    expect(SIZES.large.pairs).toBe(12)
    for (const spec of Object.values(SIZES)) expect((spec.pairs * 2) % spec.columns).toBe(0)
    expect(FACES.length).toBeGreaterThanOrEqual(SIZES.large.pairs)
    expect(new Set(FACES.map((face) => face.name)).size).toBe(FACES.length)
  })

  test('createDeck holds each chosen face exactly twice', () => {
    for (const pairs of [6, 8, 12]) {
      const deck = createDeck(pairs, FACES.length, seededRandom(pairs))
      expect(deck).toHaveLength(pairs * 2)
      const counts = new Map<number, number>()
      for (const face of deck) counts.set(face, (counts.get(face) ?? 0) + 1)
      expect(counts.size).toBe(pairs)
      for (const [face, count] of counts) {
        expect(count).toBe(2)
        expect(face).toBeGreaterThanOrEqual(0)
        expect(face).toBeLessThan(FACES.length)
      }
    }
  })

  test('createDeck is deterministic for a seed and varies between seeds', () => {
    expect(createDeck(8, 20, seededRandom(7))).toEqual(createDeck(8, 20, seededRandom(7)))
    expect(createDeck(8, 20, seededRandom(7))).not.toEqual(createDeck(8, 20, seededRandom(8)))
  })

  test('createDeck refuses more pairs than faces', () => {
    expect(() => createDeck(5, 4, Math.random)).toThrow(RangeError)
  })

  test('newGame deals a face-down board for the size', () => {
    const game = newGame('large', FACES.length, seededRandom(3))
    expect(game.cards).toHaveLength(24)
    expect(game.matched.every((m) => !m)).toBe(true)
    expect(game.open).toEqual([])
    expect(game.moves).toBe(0)
    expect(hasStarted(game)).toBe(false)
    expect(isComplete(game)).toBe(false)
  })

  test('the first flip opens a card without counting a move', () => {
    const before = board()
    const after = flip(before, 0)
    expect(after.open).toEqual([0])
    expect(after.moves).toBe(0)
    expect(flipOutcome(before, after)).toBe('first')
    expect(isFaceUp(after, 0)).toBe(true)
    expect(hasStarted(after)).toBe(true)
  })

  test('a matching pair stays up and counts one move', () => {
    const one = flip(board(), 0)
    const two = flip(one, 2)
    expect(flipOutcome(one, two)).toBe('match')
    expect(two.matched).toEqual([true, false, true, false])
    expect(two.open).toEqual([])
    expect(two.moves).toBe(1)
    expect(pairsFound(two)).toBe(1)
    expect(isFaceUp(two, 0) && isFaceUp(two, 2)).toBe(true)
  })

  test('a mismatch blocks further flips until hidden', () => {
    const one = flip(board(), 0)
    const two = flip(one, 1)
    expect(flipOutcome(one, two)).toBe('mismatch')
    expect(two.open).toEqual([0, 1])
    expect(two.moves).toBe(1)
    expect(isBlocked(two)).toBe(true)
    expect(canFlip(two, 2)).toBe(false)
    expect(flip(two, 2)).toBe(two)
    const hidden = hideMismatch(two)
    expect(hidden.open).toEqual([])
    expect(isFaceUp(hidden, 0)).toBe(false)
    expect(hidden.moves).toBe(1)
    expect(hideMismatch(hidden)).toBe(hidden)
  })

  test('ignores flips of open, matched or out-of-range cards', () => {
    const one = flip(board(), 0)
    expect(flip(one, 0)).toBe(one)
    expect(flipOutcome(one, flip(one, 0))).toBe('ignored')
    const matched = flip(one, 2)
    expect(flip(matched, 0)).toBe(matched)
    expect(flip(matched, -1)).toBe(matched)
    expect(flip(matched, 4)).toBe(matched)
  })

  test('clearing every pair completes the game and stops further flips', () => {
    let game = board([0, 1, 1, 0])
    for (const index of [0, 3, 1, 2]) game = flip(game, index)
    expect(isComplete(game)).toBe(true)
    expect(game.moves).toBe(2)
    expect(pairsFound(game)).toBe(2)
    expect(canFlip(game, 0)).toBe(false)
  })

  test('an empty board is not complete', () => {
    expect(isComplete(board([]))).toBe(false)
  })

  test('moveFocus walks the grid and stops at the edges', () => {
    // 4 columns, 12 cards: rows 0–3, 4–7, 8–11.
    expect(moveFocus(5, 'ArrowLeft', 4, 12)).toBe(4)
    expect(moveFocus(4, 'ArrowLeft', 4, 12)).toBe(4)
    expect(moveFocus(5, 'ArrowRight', 4, 12)).toBe(6)
    expect(moveFocus(7, 'ArrowRight', 4, 12)).toBe(7)
    expect(moveFocus(5, 'ArrowUp', 4, 12)).toBe(1)
    expect(moveFocus(1, 'ArrowUp', 4, 12)).toBe(1)
    expect(moveFocus(5, 'ArrowDown', 4, 12)).toBe(9)
    expect(moveFocus(9, 'ArrowDown', 4, 12)).toBe(9)
    expect(moveFocus(6, 'Home', 4, 12)).toBe(4)
    expect(moveFocus(5, 'End', 4, 12)).toBe(7)
    expect(moveFocus(5, 'Enter', 4, 12)).toBeNull()
    expect(moveFocus(5, 'a', 4, 12)).toBeNull()
  })

  test('moveFocus handles a partly filled last row', () => {
    // 4 columns, 6 cards: rows 0–3, 4–5.
    expect(moveFocus(2, 'ArrowDown', 4, 6)).toBe(2)
    expect(moveFocus(1, 'ArrowDown', 4, 6)).toBe(5)
    expect(moveFocus(5, 'ArrowRight', 4, 6)).toBe(5)
    expect(moveFocus(4, 'End', 4, 6)).toBe(5)
  })
})

describe('Memory Match page', () => {
  beforeEach(() => {
    useSoloRecords.setState({ bests: {}, daily: {} })
    usePreferences.setState({ reducedMotion: false, sound: false })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function renderGame(seed = 11) {
    render(
      <MemoryRouter>
        <MemoryMatch random={seededRandom(seed)} />
      </MemoryRouter>,
    )
    // The page deals a medium board first, using the same random source.
    return newGame('medium', FACES.length, seededRandom(seed))
  }

  const cards = () => within(screen.getByRole('group', { name: /^Cards/ })).getAllByRole('button')

  test('flips, reveals faces and turns mismatches back after a delay', () => {
    vi.useFakeTimers()
    const deck = renderGame().cards
    expect(cards()).toHaveLength(16)
    expect(cards()[0].getAttribute('aria-label')).toBe('Card 1, face down')
    const other = deck.findIndex((face) => face !== deck[0])
    fireEvent.click(cards()[0])
    expect(cards()[0].getAttribute('aria-label')).toBe(`Card 1, ${FACES[deck[0]].name}`)
    fireEvent.click(cards()[other])
    expect(screen.getByText(`No match: ${FACES[deck[0]].name} and ${FACES[deck[other]].name}.`)).toBeTruthy()
    // Blocked while the mismatch shows.
    const third = deck.findIndex((_, i) => i !== 0 && i !== other)
    fireEvent.click(cards()[third])
    expect(cards()[third].getAttribute('aria-label')).toBe(`Card ${third + 1}, face down`)
    act(() => vi.advanceTimersByTime(MISMATCH_DELAY_MS))
    expect(cards()[0].getAttribute('aria-label')).toBe('Card 1, face down')
    expect(cards()[other].getAttribute('aria-label')).toBe(`Card ${other + 1}, face down`)
    expect(screen.getByText('Moves').nextElementSibling?.textContent).toBe('1')
  })

  test(
    'clearing the board shows the result and saves the move count',
    { timeout: WHOLE_BOARD_TIMEOUT },
    () => {
      const deck = renderGame().cards
      const pairs = pairsOf(deck)
      pairs.forEach(([a, b], i) => {
        fireEvent.click(cards()[a])
        fireEvent.click(cards()[b])
        expect(cards()[a].getAttribute('aria-label')).toBe(`Card ${a + 1}, ${FACES[deck[a]].name}, matched`)
        if (i < pairs.length - 1) expect(screen.getByText(`${i + 1}/8`)).toBeTruthy()
      })
      expect(screen.getByRole('heading', { name: 'Board cleared!' })).toBeTruthy()
      expect(screen.getByText('New personal best!')).toBeTruthy()
      expect(screen.getByText(/^8 pairs in 8 moves and/)).toBeTruthy()
      expect(useSoloRecords.getState().bests['memory-match/medium']).toBe(8)
      fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
      expect(cards().every((card) => card.getAttribute('aria-label')?.endsWith('face down'))).toBe(true)
    },
  )

  test('the size picker deals a new board of that size', () => {
    renderGame()
    fireEvent.click(screen.getByRole('radio', { name: '12 pairs' }))
    expect(cards()).toHaveLength(24)
    expect(screen.getByRole('radio', { name: '12 pairs' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('radio', { name: '6 pairs' }))
    expect(cards()).toHaveLength(12)
  })

  test('arrow keys move a roving focus across the grid', () => {
    renderGame()
    const all = cards()
    expect(all.filter((card) => card.tabIndex === 0)).toHaveLength(1)
    expect(all[0].tabIndex).toBe(0)
    all[0].focus()
    fireEvent.keyDown(all[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cards()[1])
    fireEvent.keyDown(cards()[1], { key: 'ArrowDown' })
    expect(document.activeElement).toBe(cards()[5])
    expect(cards()[5].tabIndex).toBe(0)
    expect(cards()[0].tabIndex).toBe(-1)
    fireEvent.keyDown(cards()[5], { key: 'End' })
    expect(document.activeElement).toBe(cards()[7])
  })

  test('turns off the flip animation under reduced motion', () => {
    usePreferences.setState({ reducedMotion: true })
    renderGame()
    expect(screen.getByRole('group', { name: /^Cards/ }).classList.contains('mmReduced')).toBe(true)
  })
})
