import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Eraser, Trash2, Undo2 } from 'lucide-react'
import type { Move } from '../../types'

export interface Stroke {
  style: number
  points: number[]
}

const COLORS = [
  { name: 'Ink', value: '#202238' },
  { name: 'Berry', value: '#d73b70' },
  { name: 'Red', value: '#e45441' },
  { name: 'Orange', value: '#e98b37' },
  { name: 'Yellow', value: '#edbb35' },
  { name: 'Green', value: '#3b9b69' },
  { name: 'Blue', value: '#3976e1' },
  { name: 'Violet', value: '#7948c9' },
  { name: 'Eraser', value: '#fffdf7' },
]
const SIZES = [
  { name: 'Fine', width: 4 },
  { name: 'Medium', width: 9 },
  { name: 'Bold', width: 19 },
]
const WIDTH = 1000
const HEIGHT = 625
const MAX_POINTS = 192
const MAX_STROKES = 160
/** How often the artist's stroke in progress is streamed to the other players (~16 updates a second). */
const PREVIEW_INTERVAL_MS = 60

const strokeMove = (stroke: Stroke): Move => ({ kind: 'stroke', value: stroke.style, board: stroke.points })

function DrawingStroke({ stroke }: Readonly<{ stroke: Stroke }>) {
  const color = COLORS[Math.floor(stroke.style / SIZES.length)].value
  const size = SIZES[stroke.style % SIZES.length].width
  const points: string[] = []
  for (let i = 0; i < stroke.points.length; i += 2) {
    points.push(stroke.points[i] + ',' + (stroke.points[i + 1] * HEIGHT) / WIDTH)
  }
  return points.length === 1 ? (
    <circle cx={stroke.points[0]} cy={(stroke.points[1] * HEIGHT) / WIDTH} r={size / 2} fill={color} />
  ) : (
    <polyline points={points.join(' ')} fill="none" stroke={color} strokeWidth={size} />
  )
}

function position(event: PointerEvent<SVGSVGElement>) {
  const bounds = event.currentTarget.getBoundingClientRect()
  const scale = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * WIDTH)
  return [
    scale((event.clientX - bounds.left) / bounds.width),
    scale((event.clientY - bounds.top) / bounds.height),
  ]
}

interface DrawingCanvasProps {
  strokes: Stroke[]
  editable: boolean
  busy: boolean
  send: (move: Move) => void
  /** Streams the stroke being drawn to the other players; `null` withdraws it. */
  preview: (move: Move | null) => void
  /** The artist's stroke in progress, as streamed to this (watching) player. */
  remote?: Stroke | null
}

export function DrawingCanvas({
  strokes,
  editable,
  busy,
  send,
  preview: streamPreview,
  remote = null,
}: Readonly<DrawingCanvasProps>) {
  const [color, setColor] = useState(0)
  const [size, setSize] = useState(1)
  const [preview, setPreview] = useState<Stroke | null>(null)
  const [pending, setPending] = useState<{ stroke: Stroke; count: number } | null>(null)
  const active = useRef<{ pointer: number; stroke: Stroke } | null>(null)
  const stream = useRef<{ timer: number | null; last: number }>({ timer: null, last: 0 })
  const settled = useRef<Stroke | null>(null)
  const canDraw = editable && !busy && strokes.length < MAX_STROKES
  const canEdit = editable && !busy && !preview

  function cancelStream() {
    if (stream.current.timer !== null) window.clearTimeout(stream.current.timer)
    stream.current.timer = null
  }

  function flushStream() {
    cancelStream()
    if (!active.current) return
    stream.current.last = performance.now()
    streamPreview(strokeMove(active.current.stroke))
  }

  /** Throttles the live stroke: sends at most one update per interval, always including the latest points. */
  function scheduleStream() {
    if (stream.current.timer !== null) return
    const wait = Math.max(0, PREVIEW_INTERVAL_MS - (performance.now() - stream.current.last))
    stream.current.timer = window.setTimeout(flushStream, wait)
  }

  useEffect(() => cancelStream, [])

  // Once a submitted stroke settles, check it landed. If the server rejected it, withdraw its live copy so
  // the other players don't keep seeing a stroke that was never drawn.
  useEffect(() => {
    if (busy || !pending || settled.current === pending.stroke) return
    settled.current = pending.stroke
    if (strokes.length === pending.count) streamPreview(null)
  }, [busy, pending, strokes.length, streamPreview])

  function start(event: PointerEvent<SVGSVGElement>) {
    if (!canDraw || active.current || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const stroke = { style: color * SIZES.length + size, points: position(event) }
    active.current = { pointer: event.pointerId, stroke }
    setPreview(stroke)
    setPending(null)
    scheduleStream()
  }

  function update(event: PointerEvent<SVGSVGElement>) {
    const gesture = active.current
    if (gesture?.pointer !== event.pointerId) return
    const [x, y] = position(event)
    const previous = gesture.stroke.points
    if (x === previous.at(-2) && y === previous.at(-1)) return
    // Make room for new points on long gestures while retaining their full outline.
    const points = previous.length < MAX_POINTS * 2 ? previous : previous.filter((_, i) => i % 4 < 2)
    gesture.stroke = { ...gesture.stroke, points: [...points, x, y] }
    setPreview(gesture.stroke)
    scheduleStream()
  }

  function finish(event: PointerEvent<SVGSVGElement>, commit: boolean) {
    if (active.current?.pointer !== event.pointerId) return
    if (commit) update(event)
    const { stroke } = active.current
    cancelStream()
    active.current = null
    setPreview(null)
    if (!commit || !canDraw) {
      streamPreview(null)
      return
    }
    // Stream the final points too, so watchers see the whole stroke until the committed one arrives.
    streamPreview(strokeMove(stroke))
    setPending({ stroke, count: strokes.length })
    send(strokeMove(stroke))
  }

  const submitting = busy && pending?.count === strokes.length ? pending.stroke : null
  const localStroke = editable ? (preview ?? submitting) : remote

  return (
    <>
      <div className="scribblePaper">
        <svg
          className={canDraw ? 'scribbleCanvas editable' : 'scribbleCanvas'}
          viewBox="0 0 1000 625"
          role="img"
          aria-label={editable ? 'Drawing canvas. Use a pointer to sketch.' : 'Drawing canvas'}
          strokeLinecap="round"
          strokeLinejoin="round"
          onPointerDown={start}
          onPointerMove={update}
          onPointerUp={(event) => finish(event, true)}
          onPointerCancel={(event) => finish(event, false)}
          onLostPointerCapture={(event) => finish(event, false)}
        >
          {strokes.map((stroke, index) => (
            <DrawingStroke key={index} stroke={stroke} />
          ))}
          {localStroke && <DrawingStroke stroke={localStroke} />}
        </svg>
      </div>
      {editable && (
        <div className="scribbleTools">
          <div className="scribbleToolGroup" role="group" aria-label="Brush colors">
            {COLORS.map((option, index) => (
              <button
                key={option.name}
                type="button"
                aria-label={option.name}
                aria-pressed={index === color}
                title={option.name}
                className="scribbleSwatch"
                onClick={() => setColor(index)}
              >
                <span style={{ backgroundColor: option.value }}>
                  {option.name === 'Eraser' && <Eraser size={15} />}
                </span>
              </button>
            ))}
          </div>
          <div className="scribbleToolGroup" role="group" aria-label="Brush sizes">
            {SIZES.map((option, index) => (
              <button
                key={option.name}
                type="button"
                aria-label={option.name + ' brush'}
                aria-pressed={index === size}
                title={option.name + ' brush'}
                className="scribbleSize"
                onClick={() => setSize(index)}
              >
                <span style={{ width: option.width, height: option.width }} />
              </button>
            ))}
          </div>
          <div className="scribbleToolGroup" role="group" aria-label="Canvas actions">
            <button
              type="button"
              className="ghost"
              disabled={!canEdit || !strokes.length}
              onClick={() => send({ kind: 'undo' })}
            >
              <Undo2 size={16} aria-hidden /> Undo
            </button>
            <button
              type="button"
              className="ghost"
              disabled={!canEdit || !strokes.length}
              onClick={() => send({ kind: 'clear' })}
            >
              <Trash2 size={16} aria-hidden /> Clear
            </button>
          </div>
        </div>
      )}
    </>
  )
}
