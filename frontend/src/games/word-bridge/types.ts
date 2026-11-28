/** A word on a board. `position` runs 0 (start) → 1 (target); `toTarget` is its 0–100 similarity to the target. */
export interface BridgeNode {
  word: string
  position: number
  toTarget: number
}

/**
 * An evaluated board (ARCHITECTURE.md). Node 0 is the start, node 1 the target, then added words in order.
 * `reached` lists nodes linked to the start; `path` is a shortest start→target chain once connected.
 */
export interface BridgeBoard {
  nodes: BridgeNode[]
  edges: [number, number][]
  reached: number[]
  path: number[]
  connected: boolean
  progress: number
}

export interface BridgeRival {
  wordCount: number
  progress: number
  /** Finishing place this round; 0 = not connected yet. */
  place: number
}

/** Projection from the word-bridge engine. `boards`, `bridge` and `roundPoints` fill in at the reveal. */
export interface WordBridgeView {
  phase: 'build' | 'reveal'
  totalRounds: number
  start: string
  target: string
  maxWords: number
  board: BridgeBoard
  rivals: BridgeRival[]
  boards: BridgeBoard[]
  bridge: string[]
  roundPoints: number[]
}

export const START = 0
export const TARGET = 1
/** Similarity two words need to link; mirrors BridgeRules.LinkThreshold on the server. */
export const LINK_THRESHOLD = 55
const WORD = /^[a-z]{1,15}$/

/** Trimmed lowercase word, or null when it isn't a single word of plain letters. */
export function normalizeWord(text: string): string | null {
  const word = text.trim().toLowerCase()
  return WORD.test(word) ? word : null
}

/** A client-side reason the word can't be added, or null. The server also rejects words that are too general. */
export function wordProblem(word: string | null, board: BridgeBoard, maxWords: number): string | null {
  if (!word) return 'Enter a single word of up to 15 letters.'
  if (board.nodes.length - 2 >= maxWords) return `Your bridge already has ${maxWords} words.`
  const index = board.nodes.findIndex((node) => node.word === word)
  if (index === START || index === TARGET) return `“${word}” is already on the board.`
  if (index > TARGET) return `You already added “${word}”.`
  return null
}

export function wordCount(board: BridgeBoard): number {
  return board.nodes.length - 2
}

/** Words of the connecting chain, start and target included. */
export function pathWords(board: BridgeBoard): string[] {
  return board.path.map((index) => board.nodes[index].word)
}

export function neighbours(board: BridgeBoard, node: number): number[] {
  return board.edges.filter((edge) => edge.includes(node)).map(([a, b]) => (a === node ? b : a))
}

/** How warm a word is, by where it sits between the two ends. */
export function band(node: number, position: number): 'start' | 'target' | 'cool' | 'mild' | 'warm' | 'hot' {
  if (node === START) return 'start'
  if (node === TARGET) return 'target'
  if (position < 0.42) return 'cool'
  if (position < 0.5) return 'mild'
  if (position < 0.58) return 'warm'
  return 'hot'
}

/** Meter fill for a rival: share of the way to linking with the target, full once connected. */
export function progressWidth(progress: number, connected: boolean): number {
  if (connected) return 100
  return Math.max(0, Math.min(95, (progress / LINK_THRESHOLD) * 100))
}

export interface Placed {
  x: number
  y: number
  width: number
}

export const VIEW_WIDTH = 1000
export const VIEW_HEIGHT = 360
const MARGIN = 80
const ROW_GAP = 48
const SLOTS = [0, -1, 1, -2, 2, -3, 3, -0.5, 0.5, -1.5, 1.5, -2.5, 2.5]

export function labelWidth(word: string): number {
  return Math.max(56, word.length * 10 + 28)
}

/**
 * Deterministic layout: x follows the word's position between start and target; y takes the first row slot
 * where the label doesn't overlap a word already placed (or the least crowded one).
 */
export function layout(board: BridgeBoard): Placed[] {
  const mid = VIEW_HEIGHT / 2
  const placed: Placed[] = []
  board.nodes.forEach((node, index) => {
    const width = labelWidth(node.word)
    const ideal = MARGIN + node.position * (VIEW_WIDTH - MARGIN * 2)
    const x = Math.min(VIEW_WIDTH - width / 2 - 4, Math.max(width / 2 + 4, ideal))
    if (index <= TARGET) {
      placed.push({ x, y: mid, width })
      return
    }
    const clearance = (y: number) =>
      Math.min(
        Infinity,
        ...placed.map((other) => {
          const dx = Math.abs(other.x - x) - (other.width + width) / 2
          const dy = Math.abs(other.y - y) - 36
          return Math.max(dx, dy)
        }),
      )
    const rows = SLOTS.map((slot) => mid + slot * ROW_GAP)
    const free = rows.find((y) => clearance(y) >= 6)
    const y = free ?? rows.reduce((best, y) => (clearance(y) > clearance(best) ? y : best), rows[0])
    placed.push({ x, y, width })
  })
  return placed
}
