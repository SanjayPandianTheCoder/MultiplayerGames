import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import * as rooms from '../src/api/rooms'
import { ModePicker, SoloBestsPanel } from '../src/games/solo/components'
import { formatScore } from '../src/games/solo/meta'
import { dailyRandom, hashSeed, seededRandom, shuffle, todayKey } from '../src/games/solo/random'
import { dailyStreak, saveDaily, submitScore, useSoloRecords } from '../src/games/solo/records'
import { hasSoloMode } from '../src/games/solo/registry'
import { MatchSetup } from '../src/pages/game-detail/MatchSetup'
import { useAuth } from '../src/stores/auth'
import { playerRange } from '../src/utils/format'
import { makeGame, makeRoom } from './fixtures'

beforeEach(() => {
  useSoloRecords.setState({ bests: {}, daily: {} })
})

describe('seeded randomness', () => {
  test('the same seed gives the same sequence and different seeds differ', () => {
    const a = seededRandom(42)
    const b = seededRandom(42)
    const first = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(first)
    expect(seededRandom(43)()).not.toBe(first[0])
    for (const value of first) expect(value >= 0 && value < 1).toBe(true)
  })

  test('daily puzzles depend only on the game and the UTC date', () => {
    expect(todayKey(new Date('2026-11-27T23:59:00Z'))).toBe('2026-11-27')
    expect(dailyRandom('toggle-grid', '2026-11-27')()).toBe(dailyRandom('toggle-grid', '2026-11-27')())
    expect(dailyRandom('toggle-grid', '2026-11-27')()).not.toBe(dailyRandom('grid-logic', '2026-11-27')())
    expect(hashSeed('a')).not.toBe(hashSeed('b'))
  })

  test('shuffle keeps every item and does not mutate its input', () => {
    const items = [1, 2, 3, 4, 5, 6]
    const shuffled = shuffle(items, seededRandom(7))
    expect([...shuffled].sort((x, y) => x - y)).toEqual(items)
    expect(items).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('personal bests', () => {
  test('higher-is-better modes keep the biggest score', () => {
    expect(submitScore('number-merge', 'score', 500)).toBe(true)
    expect(submitScore('number-merge', 'score', 300)).toBe(false)
    expect(submitScore('number-merge', 'score', 900)).toBe(true)
    expect(useSoloRecords.getState().bests['number-merge/score']).toBe(900)
  })

  test('lower-is-better modes keep the smallest score', () => {
    expect(submitScore('mine-field', 'easy', 90)).toBe(true)
    expect(submitScore('mine-field', 'easy', 120)).toBe(false)
    expect(submitScore('mine-field', 'easy', 45)).toBe(true)
    expect(useSoloRecords.getState().bests['mine-field/easy']).toBe(45)
  })

  test('the game page lists every best, set or not', () => {
    submitScore('grid-logic', 'hard', 754)
    render(<SoloBestsPanel game="grid-logic" />)
    expect(screen.getByText('Fastest hard').nextSibling?.textContent).toBe('12:34')
    expect(screen.getByText('Fastest easy').nextSibling?.textContent).toBe('—')
  })

  test('scores format as numbers or minutes and seconds', () => {
    expect(formatScore('number', 2048)).toBe((2048).toLocaleString())
    expect(formatScore('time', 65)).toBe('1:05')
  })
})

describe('daily results', () => {
  test('a streak counts consecutive won days, today optional', () => {
    saveDaily('daily-five', '2026-11-24', { won: true, score: 4 })
    saveDaily('daily-five', '2026-11-25', { won: true, score: 3 })
    saveDaily('daily-five', '2026-11-26', { won: true, score: 5 })
    expect(dailyStreak('daily-five', '2026-11-27')).toBe(3)
    saveDaily('daily-five', '2026-11-27', { won: false, score: 6 })
    expect(dailyStreak('daily-five', '2026-11-27')).toBe(0)
  })

  test('old daily results are pruned', () => {
    saveDaily('toggle-grid', '2025-01-01', { won: true, score: 7 })
    saveDaily('toggle-grid', '2026-11-27', { won: true, score: 5 })
    expect(Object.keys(useSoloRecords.getState().daily)).toEqual(['toggle-grid/2026-11-27'])
  })
})

describe('solo catalog', () => {
  test('solo modes are registered for multiplayer and solo-only games', () => {
    for (const slug of ['hangman', 'word-ladder', 'daily-five', 'mine-field'])
      expect(hasSoloMode(slug)).toBe(true)
    expect(hasSoloMode('tic-tac-toe')).toBe(false)
    expect(hasSoloMode('toString')).toBe(false)
  })

  test('single-player games say so instead of a player count', () => {
    expect(playerRange(1, 1)).toBe('Single player')
  })
})

describe('play vs computer', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    useAuth.setState({ user: null })
  })

  test('starts a practice match with the chosen difficulty and capacity', async () => {
    useAuth.setState({ user: { id: 'me' } as never })
    const practice = vi.spyOn(rooms, 'startPractice').mockResolvedValue(makeRoom({ id: 'PRAC01' }))
    const game = makeGame({ id: 'bingo', playerCounts: [2, 3, 4] })
    render(
      <MemoryRouter>
        <MatchSetup game={game} />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('radio', { name: 'Hard' }))
    await userEvent.click(screen.getByRole('button', { name: 'Play vs computer' }))
    expect(practice).toHaveBeenCalledWith({
      game: 'bingo',
      capacity: 2,
      settings: game.defaults,
      level: 'Hard',
    })
  })

  test('is hidden for games without bots', () => {
    render(
      <MemoryRouter>
        <MatchSetup game={makeGame({ id: 'scribble-io', bots: false })} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('button', { name: 'Play vs computer' })).toBeNull()
  })
})

describe('mode picker', () => {
  function Picker({ onChange }: Readonly<{ onChange: (value: string) => void }>) {
    const [value, setValue] = useState('easy')
    const options = [
      { value: 'easy', label: 'Easy' },
      { value: 'medium', label: 'Medium' },
      { value: 'hard', label: 'Hard' },
    ]
    return (
      <ModePicker
        label="Difficulty"
        options={options}
        value={value}
        onChange={(next) => {
          setValue(next)
          onChange(next)
        }}
      />
    )
  }

  test('arrow keys move the selection like a radio group, wrapping at the ends', async () => {
    const onChange = vi.fn()
    render(<Picker onChange={onChange} />)
    const easy = screen.getByRole('radio', { name: 'Easy' })
    expect(easy.tabIndex).toBe(0)
    expect(screen.getByRole('radio', { name: 'Hard' }).tabIndex).toBe(-1)
    easy.focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(onChange).toHaveBeenLastCalledWith('hard')
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Hard' }))
    expect(screen.getByRole('radio', { name: 'Hard' }).tabIndex).toBe(0)
    await userEvent.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenLastCalledWith('easy')
    await userEvent.keyboard('{ArrowDown}')
    expect(onChange).toHaveBeenLastCalledWith('medium')
  })
})
