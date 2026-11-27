import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import Codebreaker from '../src/games/number-guessing/Codebreaker'
import { DailyBoard } from '../src/games/word-ladder/SoloWordLadder'
import { MatchSetup } from '../src/pages/game-detail/MatchSetup'
import { makeGame } from './fixtures'

test.each(['word-ladder', 'number-guessing'])('offers guest solo play alongside multiplayer for %s', (id) => {
  render(
    <MemoryRouter>
      <MatchSetup game={makeGame({ id })} />
    </MemoryRouter>,
  )
  expect(screen.getByRole('link', { name: 'Play solo' }).getAttribute('href')).toBe('/games/' + id + '/solo')
  expect(screen.getByRole('button', { name: 'Private room' })).toBeTruthy()
})

test('daily ladder validates steps, supports undo and compares the solution length', () => {
  const words = ['cold', 'cord', 'card', 'ward', 'warm']
  render(
    <MemoryRouter>
      <DailyBoard puzzle={{ date: '2026-11-27', start: 'cold', target: 'warm', minimum: 4, words }} />
    </MemoryRouter>,
  )
  const enter = (word: string) =>
    fireEvent.change(screen.getByLabelText('Next word'), { target: { value: word } })
  enter('warm')
  expect((screen.getByRole('button', { name: 'Play word' }) as HTMLButtonElement).disabled).toBe(true)
  enter('cord')
  fireEvent.click(screen.getByRole('button', { name: 'Play word' }))
  fireEvent.click(screen.getByRole('button', { name: 'Undo last step' }))
  for (const word of words.slice(1)) {
    enter(word)
    fireEvent.click(screen.getByRole('button', { name: 'Play word' }))
  }
  expect(screen.getByText('You used 4 moves. The shortest route takes 4.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Replay puzzle' }))
  expect(screen.getByLabelText('Next word')).toBeTruthy()
})

test('Codebreaker scores exact positions and resets the round', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
  try {
    render(
      <MemoryRouter>
        <Codebreaker />
      </MemoryRouter>,
    )
    const guess = (value: string) => {
      fireEvent.change(screen.getByLabelText('Your guess'), { target: { value } })
      fireEvent.click(screen.getByRole('button', { name: 'Guess', exact: true }))
    }
    guess('1010')
    expect(screen.getByLabelText('You guessed 1010 · 3 places correct')).toBeTruthy()
    guess('1000')
    expect(screen.getByText('Solved in 2 guesses.')).toBeTruthy()
    random.mockReturnValue(0.5)
    fireEvent.click(screen.getByRole('button', { name: 'New number' }))
    guess('5500')
    expect(screen.getByText('Solved in 1 guess.')).toBeTruthy()
  } finally {
    random.mockRestore()
  }
})
