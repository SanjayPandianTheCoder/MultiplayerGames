import { NO_CHOICE } from '../types'

/** SVG coordinate system of the stadium (portrait-friendly aspect ratio). */
export const VIEW = { width: 360, height: 320 }
export const GOAL = { left: 40, right: 320, top: 50, bottom: 190 }
export const SPOT = { x: 180, y: 285 }
export const KEEPER_HOME = { x: 180, y: 120 }
/** Where a missed (or unattempted) shot ends up: over the bar. */
export const MISS_TARGET = { x: 236, y: 14 }

const COLUMNS = 3
const ROWS = 2
const PERCENT = 100
const DIVE_ANGLE = 62
const HALF = 0.5

const columnWidth = (GOAL.right - GOAL.left) / COLUMNS
const rowHeight = (GOAL.bottom - GOAL.top) / ROWS

export interface Point {
  x: number
  y: number
}

export function zoneCenter(zone: number): Point {
  return {
    x: GOAL.left + ((zone % COLUMNS) + HALF) * columnWidth,
    y: GOAL.top + (Math.floor(zone / COLUMNS) + HALF) * rowHeight,
  }
}

export function shotTarget(shot: number): Point {
  if (shot === NO_CHOICE) return MISS_TARGET
  return zoneCenter(shot)
}

export interface KeeperPose {
  x: number
  y: number
  rotate: number
}

export function keeperPose(save: number): KeeperPose {
  if (save === NO_CHOICE) return { x: 0, y: 0, rotate: 0 }
  const target = zoneCenter(save)
  const dx = target.x - KEEPER_HOME.x
  const dy = target.y - KEEPER_HOME.y
  return { x: dx, y: dy, rotate: Math.sign(dx) * DIVE_ANGLE }
}

/** CSS percentages for overlaying HTML zone buttons exactly on the SVG goal mouth. */
export const GOAL_OVERLAY = {
  left: `${(GOAL.left / VIEW.width) * PERCENT}%`,
  top: `${(GOAL.top / VIEW.height) * PERCENT}%`,
  width: `${((GOAL.right - GOAL.left) / VIEW.width) * PERCENT}%`,
  height: `${((GOAL.bottom - GOAL.top) / VIEW.height) * PERCENT}%`,
}
