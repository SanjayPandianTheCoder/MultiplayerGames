import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { SettingsForm, settingsForPlayerCount } from '../src/components/common/SettingsForm'
import GlobeChaseScreen from '../src/games/globe-chase/GlobeChaseScreen'
import type { GameScreenProps } from '../src/games/types'
import type { SettingOption } from '../src/types'
import { settings } from './fixtures'

const options: SettingOption[] = [
  { key: 'thiefCount', label: 'Thieves', values: [1, 2], minPlayersForChoices: [2, 4] },
  {
    key: 'visitContinents',
    label: 'Thief goal',
    values: [false, true],
    labels: ['Unique countries', 'Unique continents'],
  },
  {
    key: 'continentGoal',
    label: 'Continents to visit',
    values: [],
    min: 1,
    max: 6,
    when: { key: 'visitContinents', value: true },
  },
  {
    key: 'countryGoal',
    label: 'Countries to visit',
    values: [],
    min: 1,
    max: 197,
    when: { key: 'visitContinents', value: false },
  },
]

test('only four or more seats offer two thieves and the host can type the travel target', () => {
  const gameSettings = { ...settings, thiefCount: 2, visitContinents: true, continentGoal: 3 }
  const lowCapacity = settingsForPlayerCount(options, gameSettings, 3)
  expect(lowCapacity.thiefCount).toBe(1)
  const change = vi.fn()
  const page = render(
    <SettingsForm options={options} settings={lowCapacity} playerCount={3} onChange={change} />,
  )
  expect(within(screen.getByLabelText('Thieves')).queryByRole('option', { name: '2' })).toBeNull()
  expect(screen.queryByLabelText('Countries to visit')).toBeNull()
  page.rerender(<SettingsForm options={options} settings={gameSettings} playerCount={4} onChange={change} />)
  expect(within(screen.getByLabelText('Thieves')).getByRole('option', { name: '2' })).toBeTruthy()
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Continents to visit' }), {
    target: { value: '5' },
  })
  expect(change).toHaveBeenLastCalledWith({ ...gameSettings, continentGoal: 5 })
})

test('police can submit a two-stop route and see a last-seen country from the reveal', () => {
  const send = vi.fn()
  const props: GameScreenProps = {
    view: {
      board: {
        placing: false,
        lastRevealRound: 3,
        transitRound: null,
        transitSeat: null,
        goal: 20,
        goalUnit: 'countries',
        revealInterval: 3,
        players: [
          { role: 'police', chosen: true, position: 'CHE', lastSeen: null, caught: false, progress: null },
          { role: 'thief', chosen: true, position: null, lastSeen: 'BEL', caught: false, progress: 3 },
        ],
        routes: [
          {
            country: 'FRA',
            mode: 'road',
            next: [
              { country: 'GBR', mode: 'ship' },
              { country: 'GBR', mode: 'plane' },
            ],
          },
        ],
      },
      players: ['a', 'b'],
      eliminated: [],
      turn: 0,
      seat: 0,
      round: 4,
      scores: [0, 0],
      status: 'InProgress',
      result: null,
      deadline: '',
      settings,
    },
    seats: [],
    me: 'a',
    secondsLeft: 30,
    busy: false,
    readOnly: false,
    send,
    preview: vi.fn(),
    room: 'ROOM',
  }
  render(<GlobeChaseScreen {...props} />)
  expect(screen.getByText('Last seen in Belgium · round 3')).toBeTruthy()
  expect(screen.getByText(/Next reveal after round 6/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('First stop'), { target: { value: 'FRA:road' } })
  expect(screen.getByRole('option', { name: 'United Kingdom · Ship' })).toBeTruthy()
  expect(screen.getByRole('option', { name: 'United Kingdom · Plane' })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Second stop (optional)'), { target: { value: 'GBR:ship' } })
  const map = screen.getByRole('img', { name: 'Flat map showing Globe Chase positions' })
  expect(map.querySelectorAll('.bhTransitPath[opacity="1"]')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'Move', exact: true }))
  expect(send).toHaveBeenCalledWith({ kind: 'move', text: 'FRA:road>GBR:ship' })
})
