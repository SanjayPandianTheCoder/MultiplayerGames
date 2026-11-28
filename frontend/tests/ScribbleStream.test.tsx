import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { HUB_EVENTS, HUB_METHODS } from '../src/config/hub'
import { useDrawingStream } from '../src/games/scribble-io/useDrawingStream'
import { useNetwork } from '../src/stores/network'
import type { Move, TimedSnapshot } from '../src/types'

const mock = vi.hoisted(() => ({
  invoke: vi.fn(),
  send: vi.fn(),
  snapshot: vi.fn(),
  connected: true,
  events: new Map<string, (event: unknown) => void>(),
}))
vi.mock('../src/signalr/connection', () => ({
  invokeHub: mock.invoke,
  sendHub: mock.send,
  isHubConnected: () => mock.connected,
}))
vi.mock('../src/features/rooms/api', () => ({ requestSnapshot: mock.snapshot }))
vi.mock('../src/signalr/events', () => ({
  useHubEvent: (name: string, handler: (event: unknown) => void, enabled: boolean) => {
    if (enabled) mock.events.set(name, handler)
  },
}))

const empty = { strokes: [], drawingRevision: 0, drawingEdits: [] }
const first: Move = { kind: 'stroke', value: 1, board: [10, 20, 30, 40] }
const second: Move = { kind: 'stroke', value: 2, board: [50, 60, 70, 80] }
const edit = (id: string, revision: number, move: Move) => ({
  room: 'ROOM',
  session: 'session',
  round: 1,
  id,
  revision,
  move,
})
const publish = (event: ReturnType<typeof edit>) => mock.events.get(HUB_EVENTS.drawingEdited)?.(event)

function deferred() {
  let resolve!: (receipt: unknown) => void
  let reject!: (reason: Error) => void
  const promise = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

function snapshot(revision: number, ids: string[]) {
  return {
    room: { session: 'session' },
    game: {
      round: 1,
      board: {
        drawingRevision: revision,
        drawingEdits: ids,
        strokes: [{ style: first.value, points: first.board }],
      },
    },
  } as TimedSnapshot
}

beforeEach(() => {
  vi.clearAllMocks()
  mock.connected = true
  useNetwork.setState({ status: 'Connected' })
})
afterEach(() => mock.events.clear())

test('renders additional strokes and ordered undo while the first acknowledgment is pending', async () => {
  const slow = deferred()
  mock.invoke
    .mockReturnValueOnce(slow.promise)
    .mockResolvedValueOnce({ edit: edit('second', 2, second) })
    .mockResolvedValueOnce({ edit: edit('undo', 3, { kind: 'undo' }) })
  const { result } = renderHook(() => useDrawingStream('ROOM', 'session', 1, empty, true))

  act(() => result.current.enqueue(first, 'first'))
  act(() => result.current.enqueue(second, 'second'))
  expect(result.current.strokes.map((stroke) => stroke.style)).toEqual([1, 2])
  expect(mock.invoke).toHaveBeenCalledTimes(1)
  act(() => result.current.enqueue({ kind: 'undo' }, 'undo'))
  expect(result.current.strokes.map((stroke) => stroke.style)).toEqual([1])

  act(() => publish(edit('first', 1, first)))
  expect(result.current.strokes).toHaveLength(1)
  await act(async () => slow.resolve({ edit: edit('first', 1, first) }))
  await waitFor(() => expect(result.current.revision).toBe(3))
  expect(mock.invoke.mock.calls.map(([method, command]) => [method, command.actionId])).toEqual([
    [HUB_METHODS.submitDrawingEdit, 'first'],
    [HUB_METHODS.submitDrawingEdit, 'second'],
    [HUB_METHODS.submitDrawingEdit, 'undo'],
  ])
  expect(result.current.strokes).toHaveLength(1)
  expect(mock.snapshot).not.toHaveBeenCalled()
})

test('retries the same ID after reconnect and reconciles a lost acknowledgment without drawing twice', async () => {
  const disconnected = deferred()
  mock.invoke.mockReturnValueOnce(disconnected.promise).mockResolvedValueOnce({ edit: null })
  mock.snapshot.mockResolvedValueOnce(snapshot(1, ['keep-id']))
  const { result } = renderHook(() => useDrawingStream('ROOM', 'session', 1, empty, true))

  act(() => result.current.enqueue(first, 'keep-id'))
  await act(async () => {
    mock.connected = false
    useNetwork.setState({ status: 'Reconnecting' })
    disconnected.reject(new Error('Socket closed'))
  })
  expect(result.current.strokes).toHaveLength(1)
  expect(mock.invoke).toHaveBeenCalledTimes(1)
  act(() => {
    mock.connected = true
    useNetwork.setState({ status: 'Connected' })
  })
  await waitFor(() => expect(result.current.revision).toBe(1), { timeout: 3000 })
  expect(mock.invoke.mock.calls.map(([, command]) => command.actionId)).toEqual(['keep-id', 'keep-id'])
  expect(result.current.strokes).toHaveLength(1)
})

test('applies spectator deltas directly and reloads the canvas only after a gap', async () => {
  mock.snapshot
    .mockResolvedValueOnce({
      room: { session: 'session' },
      game: { round: 1, board: empty },
    })
    .mockResolvedValueOnce(snapshot(3, ['first', 'second', 'third']))
  const { result } = renderHook(() => useDrawingStream('ROOM', 'session', 1, empty, false))
  await act(async () => {})
  expect(mock.snapshot).toHaveBeenCalledTimes(1)
  mock.snapshot.mockClear()

  act(() => publish(edit('first', 1, first)))
  act(() => publish(edit('first', 1, first)))
  expect(result.current.strokes).toHaveLength(1)
  expect(mock.snapshot).not.toHaveBeenCalled()
  act(() => publish(edit('third', 3, second)))
  await waitFor(() => expect(result.current.revision).toBe(3), { timeout: 3000 })
  expect(mock.snapshot).toHaveBeenCalledTimes(1)
})
