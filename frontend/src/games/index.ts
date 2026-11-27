import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { GameScreenProps } from './types'

type GameScreen = LazyExoticComponent<ComponentType<GameScreenProps>>

export interface GameClient {
  Desktop: GameScreen
  Mobile: GameScreen
}

export const GAME_KEYS = {
  ticTacToe: 'tic-tac-toe',
  bingo: 'bingo',
  penaltyShootout: 'penalty-shootout',
  numberGuessing: 'number-guessing',
  wordLadder: 'word-ladder',
  ranking: 'guess-the-ranking',
  scribble: 'scribble-io',
  dropFour: 'drop-four',
  hangman: 'hangman',
} as const

const FleetScreen = lazy(() => import('./hidden-fleet/FleetScreen'))
const RankingScreen = lazy(() => import('./GuessTheRanking'))
const ScribbleScreen = lazy(() => import('./scribble-io/ScribbleScreen'))
const HangmanScreen = lazy(() => import('./hangman/HangmanScreen'))

/**
 * Game key → lazily loaded presentation modules. Adding a game means adding an engine on the server,
 * a folder under src/games and one entry here; the platform screens never branch on game keys.
 */
const registry: Record<string, GameClient> = {
  'hidden-fleet': { Desktop: FleetScreen, Mobile: FleetScreen },
  [GAME_KEYS.ranking]: { Desktop: RankingScreen, Mobile: RankingScreen },
  [GAME_KEYS.scribble]: { Desktop: ScribbleScreen, Mobile: ScribbleScreen },
  [GAME_KEYS.hangman]: { Desktop: HangmanScreen, Mobile: HangmanScreen },
  [GAME_KEYS.dropFour]: {
    Desktop: lazy(() => import('./drop-four/desktop/DropFourDesktop')),
    Mobile: lazy(() => import('./drop-four/mobile/DropFourMobile')),
  },
  [GAME_KEYS.ticTacToe]: {
    Desktop: lazy(() => import('./tic-tac-toe/desktop/TicTacToeDesktop')),
    Mobile: lazy(() => import('./tic-tac-toe/mobile/TicTacToeMobile')),
  },
  [GAME_KEYS.wordLadder]: {
    Desktop: lazy(() => import('./word-ladder/desktop/WordLadderDesktop')),
    Mobile: lazy(() => import('./word-ladder/mobile/WordLadderMobile')),
  },
  [GAME_KEYS.numberGuessing]: {
    Desktop: lazy(() => import('./number-guessing/desktop/NumberGuessingDesktop')),
    Mobile: lazy(() => import('./number-guessing/mobile/NumberGuessingMobile')),
  },
  [GAME_KEYS.bingo]: {
    Desktop: lazy(() => import('./bingo/desktop/BingoDesktop')),
    Mobile: lazy(() => import('./bingo/mobile/BingoMobile')),
  },
  [GAME_KEYS.penaltyShootout]: {
    Desktop: lazy(() => import('./penalty-shootout/desktop/PenaltyDesktop')),
    Mobile: lazy(() => import('./penalty-shootout/mobile/PenaltyMobile')),
  },
}

export function gameClient(key: string): GameClient | undefined {
  return registry[key]
}
