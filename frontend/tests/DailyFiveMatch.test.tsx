import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { SettingsForm, settingsForPlayerCount } from '../src/components/common/SettingsForm'
import DailyFiveScreen from '../src/games/solo/daily-five/DailyFiveScreen'
import type { GameScreenProps } from '../src/games/types'
import type { SettingOption } from '../src/types'
import { settings } from './fixtures'

const mode: SettingOption = {
  key: 'wordDuel',
  label: 'Mode',
  values: [false, true],
  labels: ['Shared-word race', 'Secret-word duel'],
  maxPlayersForChoices: [8, 2],
}

test('offers secret exchange at two players and resets to race for bigger rooms', () => {
  const duel = { ...settings, wordDuel: true }
  render(<SettingsForm options={[mode]} settings={duel} onChange={vi.fn()} playerCount={2} />)
  expect(within(screen.getByLabelText('Mode')).getByRole('option', { name: 'Secret-word duel' })).toBeTruthy()
  expect(settingsForPlayerCount([mode], duel, 4).wordDuel).toBe(false)
})

function props(overrides: Record<string, unknown> = {}): GameScreenProps {
  return {
    seats: [],
    me: 'a',
    secondsLeft: 90,
    busy: false,
    readOnly: false,
    send: vi.fn(),
    preview: vi.fn(),
    room: 'ROOM',
    view: {
      players: ['a', 'b'],
      eliminated: [],
      turn: -2,
      seat: 0,
      round: 1,
      scores: [0, 0],
      status: 'InProgress',
      result: null,
      deadline: '',
      settings,
      board: {
        duel: false,
        choosing: false,
        locked: false,
        guesses: [],
        done: false,
        answer: null,
        players: [0, 0].map(() => ({ count: 0, solved: false, locked: false, guesses: null, answer: null })),
        ...overrides,
      },
    },
  }
}

test('locks a word for the opponent in the duel setup', () => {
  const game = props({ duel: true, choosing: true })
  render(<DailyFiveScreen {...game} />)
  fireEvent.change(screen.getByLabelText('Secret word for your opponent'), { target: { value: 'apple' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lock word' }))
  expect(game.send).toHaveBeenCalledWith({ kind: 'set-word', text: 'APPLE' })
})

test('sends keyboard guesses and renders only the server-scored rows during a race', () => {
  const game = props()
  const page = render(<DailyFiveScreen {...game} />)
  for (const letter of 'crane') fireEvent.keyDown(window, { key: letter })
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(game.send).toHaveBeenCalledWith({ kind: 'guess', text: 'CRANE' })
  page.rerender(
    <DailyFiveScreen
      {...props({
        guesses: [{ word: 'CRANE', marks: ['absent', 'absent', 'present', 'absent', 'correct'] }],
      })}
    />,
  )
  expect(screen.getByLabelText(/Guess 1, CRANE/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'E, correct position' })).toBeTruthy()
  expect(screen.queryByText('Show guesses')).toBeNull()
})
