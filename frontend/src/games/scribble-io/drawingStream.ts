import type { Move } from '../../types'

export interface Stroke {
  style: number
  points: number[]
}

export interface CanvasSnapshot {
  strokes: Stroke[]
  drawingRevision?: number
  drawingEdits?: string[]
}

export interface CanvasFrame {
  revision: number
  strokes: Stroke[]
  edits: string[]
}

export const MAX_DRAWING_QUEUE = 64

export function canvasFrame(snapshot: CanvasSnapshot): CanvasFrame {
  return {
    revision: snapshot.drawingRevision ?? 0,
    strokes: snapshot.strokes,
    edits: snapshot.drawingEdits ?? [],
  }
}

export function applyCanvasEdit(strokes: Stroke[], move: Move): Stroke[] {
  switch (move.kind) {
    case 'stroke':
      return move.board?.length ? [...strokes, { style: move.value ?? 0, points: move.board }] : strokes
    case 'undo':
      return strokes.slice(0, -1)
    case 'clear':
      return []
    default:
      return strokes
  }
}
