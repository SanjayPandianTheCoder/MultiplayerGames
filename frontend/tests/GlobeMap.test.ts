import { expect, test } from 'vitest'
import { globePoint, mapPosition, RADIANS, routePath } from '../src/games/border-hunt/mapGeometry'

test('globe picking inverts the map rotation and clips the sky', () => {
  const [x, y] = globePoint(0, 0, 10 * RADIANS, 51 * RADIANS)!
  const [expectedX, expectedY] = mapPosition(10, 51)
  expect(x).toBeCloseTo(expectedX)
  expect(y).toBeCloseTo(expectedY)
  expect(globePoint(1, 1, 0, 0)).toBeNull()
})

test('transport modes have distinct paths and flights split at the date line', () => {
  const ship = routePath({ from: 'FRA', to: 'GBR', mode: 'ship' })
  const plane = routePath({ from: 'FRA', to: 'GBR', mode: 'plane' })
  expect(ship).not.toBe(plane)
  const pacific = routePath({ from: 'JPN', to: 'USA', mode: 'plane' })
  expect(pacific.match(/M/g)).toHaveLength(2)
  expect(pacific).not.toContain('NaN')
})
