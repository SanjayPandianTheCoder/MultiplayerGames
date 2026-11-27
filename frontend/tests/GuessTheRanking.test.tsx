import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import GuessTheRanking from '../src/games/GuessTheRanking'
import type { GameScreenProps } from '../src/games/types'
import { settings } from './fixtures'

test('a predictor can reorder items, lock, and see the resolved round', () => {
  const prompt = { topic: 'Dinner picks', items: ['Pizza', 'Biryani', 'Dosa', 'Noodles'] }
  const board = {
    ranker: 0,
    prompt,
    revealing: false,
    own: null,
    locked: [true, false, true, false],
    history: [],
  }
  const seats = ['Asha', 'Bea', 'Cai', 'Dev'].map((name, seat) => ({
    id: name,
    name,
    seat,
    online: true,
    ready: true,
    avatar: '',
    eliminated: false,
  }))
  const props: GameScreenProps = {
    view: {
      board,
      seat: 1,
      players: seats.map((s) => s.id),
      eliminated: [],
      turn: -1,
      round: 1,
      scores: [0, 0, 0, 0],
      result: null,
      deadline: '',
      settings,
      status: 'InProgress',
    },
    seats,
    me: 'Bea',
    room: 'ABCDEF',
    secondsLeft: 40,
    busy: false,
    readOnly: false,
    send: vi.fn(),
    preview: vi.fn(),
  }
  const ui = render(<GuessTheRanking {...props} />)
  expect(screen.getByText('Predict how Asha will rank these, favorite first.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Move Biryani up' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lock order' }))
  const order = [1, 0, 2, 3]
  expect(props.send).toHaveBeenCalledWith({ kind: 'order', board: order })
  ui.rerender(<GuessTheRanking {...props} view={{ ...props.view, board: { ...board, own: order } }} />)
  expect(screen.queryByRole('button', { name: 'Lock order' })).toBeNull()
  expect(screen.getByText('Order locked')).toBeTruthy()
  ui.rerender(
    <GuessTheRanking
      {...props}
      view={{
        ...props.view,
        board: {
          ...board,
          revealing: true,
          history: [{ ranker: 0, prompt, orders: [order, order, null, null], points: [0, 4, 0, 0] }],
        },
      }}
    />,
  )
  expect(screen.getByText('Bea · +4')).toBeTruthy()
})
