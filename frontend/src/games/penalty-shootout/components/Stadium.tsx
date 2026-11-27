import { AnimatePresence, motion } from 'framer-motion'
import { useReducedMotion } from '../../../hooks/useReducedMotion'
import type { PenaltyModel } from '../hooks/usePenalty'
import { ZONES, kickOutcome, type Kick } from '../types'
import { GOAL, GOAL_OVERLAY, KEEPER_HOME, SPOT, VIEW, keeperPose, shotTarget } from './geometry'

const BALL_RADIUS = 9
const BALL_FAR_RADIUS = 6
const POST_WIDTH = 6
const NET_SHAKE = [0, 5, -5, 3, 0]
const HOME_POSE = { x: 0, y: 0, rotate: 0 }

/** Keeper artwork, drawn relative to the keeper's standing position. */
const KEEPER_ARMS = [
  `M${KEEPER_HOME.x - 13} ${KEEPER_HOME.y + 18} l-20 -16`,
  `M${KEEPER_HOME.x + 13} ${KEEPER_HOME.y + 18} l20 -16`,
].join(' ')
const KEEPER_LEGS = [
  `M${KEEPER_HOME.x - 7} ${KEEPER_HOME.y + 44} v22`,
  `M${KEEPER_HOME.x + 7} ${KEEPER_HOME.y + 44} v22`,
].join(' ')

function Pitch() {
  return (
    <>
      <defs>
        <pattern id="net" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 0 L12 12 M12 0 L0 12" stroke="#ffffff38" strokeWidth="1" />
        </pattern>
        <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f5a3d" />
          <stop offset="1" stopColor="#174a31" />
        </linearGradient>
      </defs>
      <rect width={VIEW.width} height={VIEW.height} fill="#132a36" />
      <rect
        y={GOAL.bottom - 6}
        width={VIEW.width}
        height={VIEW.height - GOAL.bottom + 6}
        fill="url(#grass)"
      />
      <path d={`M10 ${GOAL.bottom + 50} H${VIEW.width - 10}`} stroke="#ffffff40" strokeWidth="2" />
      <circle cx={SPOT.x} cy={SPOT.y + 4} r="3" fill="#ffffffaa" />
    </>
  )
}

function Goal({ shake }: Readonly<{ shake: boolean }>) {
  return (
    <g>
      <motion.rect
        x={GOAL.left}
        y={GOAL.top}
        width={GOAL.right - GOAL.left}
        height={GOAL.bottom - GOAL.top}
        fill="url(#net)"
        animate={shake ? { x: NET_SHAKE.map((offset) => GOAL.left + offset) } : { x: GOAL.left }}
        transition={{ duration: 0.5 }}
      />
      <path
        d={`M${GOAL.left} ${GOAL.bottom} V${GOAL.top} H${GOAL.right} V${GOAL.bottom}`}
        fill="none"
        stroke="#f4f4f6"
        strokeWidth={POST_WIDTH}
        strokeLinejoin="round"
      />
    </g>
  )
}

function Keeper({ kick, revealing, still }: Readonly<{ kick?: Kick; revealing: boolean; still: boolean }>) {
  const pose = revealing && kick ? keeperPose(kick.save) : HOME_POSE
  return (
    <motion.g
      animate={{ x: pose.x, y: pose.y, rotate: pose.rotate }}
      transition={{ duration: still ? 0 : 0.45, ease: 'easeOut' }}
      style={{ transformOrigin: `${KEEPER_HOME.x}px ${KEEPER_HOME.y + 30}px` }}
    >
      <circle cx={KEEPER_HOME.x} cy={KEEPER_HOME.y} r="11" fill="#f2c9a0" />
      <rect x={KEEPER_HOME.x - 13} y={KEEPER_HOME.y + 11} width="26" height="34" rx="7" fill="#f5a524" />
      <path d={KEEPER_ARMS} stroke="#f5a524" strokeWidth="7" strokeLinecap="round" />
      <path d={KEEPER_LEGS} stroke="#20232b" strokeWidth="7" strokeLinecap="round" />
    </motion.g>
  )
}

function Shooter() {
  const x = SPOT.x - 42
  const y = SPOT.y - 40
  return (
    <g aria-hidden>
      <circle cx={x} cy={y} r="8" fill="#f2c9a0" />
      <rect x={x - 9} y={y + 8} width="18" height="24" rx="5" fill="#c0f658" />
      <path
        d={`M${x - 4} ${y + 32} v14 M${x + 4} ${y + 32} l10 12`}
        stroke="#eee"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </g>
  )
}

function Ball({ kick, revealing, still }: Readonly<{ kick?: Kick; revealing: boolean; still: boolean }>) {
  const target = revealing && kick ? shotTarget(kick.shot) : SPOT
  const far = revealing && !!kick
  return (
    <motion.circle
      initial={false}
      animate={{ cx: target.x, cy: target.y, r: far ? BALL_FAR_RADIUS : BALL_RADIUS }}
      transition={{ duration: still ? 0 : 0.55, ease: 'easeOut' }}
      fill="#fff"
      stroke="#111"
      strokeWidth="2"
    />
  )
}

interface ZoneButtonsProps {
  model: PenaltyModel
}

function ZoneButtons({ model }: Readonly<ZoneButtonsProps>) {
  return (
    <fieldset className="zones" style={GOAL_OVERLAY} aria-label={`${model.role}: choose a target zone`}>
      {ZONES.map((zone) => (
        <button
          type="button"
          key={zone.id}
          aria-label={zone.label}
          aria-pressed={model.myPick === zone.id}
          className={model.myPick === zone.id ? 'zone picked' : 'zone'}
          disabled={!model.canChoose}
          onClick={() => model.choose(zone.id)}
        >
          <span>{zone.label}</span>
        </button>
      ))}
    </fieldset>
  )
}

export function Stadium({ model }: Readonly<{ model: PenaltyModel }>) {
  const still = useReducedMotion()
  const { lastKick, revealing } = model
  const showResult = revealing && !!lastKick
  return (
    <div className="stadium">
      <svg viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} role="img" aria-label="Penalty area">
        <Pitch />
        <Goal shake={showResult && !!lastKick?.goal} />
        <Keeper kick={lastKick} revealing={revealing} still={still} />
        <Shooter />
        <Ball kick={lastKick} revealing={revealing} still={still} />
      </svg>
      <ZoneButtons model={model} />
      <AnimatePresence>
        {showResult && lastKick && (
          <motion.output
            key={model.kickCount}
            className={lastKick.goal ? 'kickResult goal' : 'kickResult'}
            initial={{ opacity: 0, y: 20, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
          >
            {kickOutcome(lastKick)}
          </motion.output>
        )}
      </AnimatePresence>
    </div>
  )
}
