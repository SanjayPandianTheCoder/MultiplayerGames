import { AnimatePresence, motion } from 'framer-motion'
import { useReducedMotion } from '../../hooks/useReducedMotion'

const COLORS = ['#ff8a6b', '#f5c451', '#c0f658', '#7cc4ff', '#c79bff', '#ff7aa8', '#5fe0c3', '#ffb86b']
const CENTER_X = 120
const ANCHOR_Y = 150
const SPREAD = 1.15
const ARC_X = 88
const ARC_Y = 62
const ARC_TOP = 112

function position(index: number, count: number) {
  const theta = count === 1 ? 0 : -SPREAD + (2 * SPREAD * index) / (count - 1)
  return { x: CENTER_X + ARC_X * Math.sin(theta), y: ARC_TOP - ARC_Y * Math.cos(theta) }
}

/**
 * A hot-air basket lifted by one balloon per life. Each wrong guess pops a balloon, from the outside in, so
 * the picture shows the shared lives left.
 */
export function Balloons({ lives, max }: Readonly<{ lives: number; max: number }>) {
  const still = useReducedMotion()
  const order = Array.from({ length: max }, (_, i) => i)
  // Pop from alternating ends towards the middle so the cluster stays balanced.
  const popOrder = order.map((_, i) => (i % 2 === 0 ? i / 2 : max - 1 - (i - 1) / 2))
  const popped = new Set(popOrder.slice(0, max - lives))
  return (
    <figure className="hangBalloons">
      <svg viewBox="0 0 240 200" role="img" aria-label={`${lives} of ${max} balloons left`}>
        <AnimatePresence>
          {order
            .filter((index) => !popped.has(index))
            .map((index) => {
              const { x, y } = position(index, max)
              return (
                <motion.g
                  key={index}
                  initial={false}
                  exit={still ? { opacity: 0 } : { scale: 1.6, opacity: 0 }}
                  transition={{ duration: still ? 0 : 0.35 }}
                  style={{ originX: `${x}px`, originY: `${y}px` }}
                >
                  <path
                    d={`M${x} ${y + 22} Q${(x + CENTER_X) / 2} ${y + 60} ${CENTER_X} ${ANCHOR_Y}`}
                    className="hangString"
                  />
                  <ellipse cx={x} cy={y} rx="17" ry="21" fill={COLORS[index % COLORS.length]} />
                  <ellipse cx={x - 6} cy={y - 8} rx="4" ry="6" fill="#ffffff" opacity="0.45" />
                  <path d={`M${x - 3} ${y + 21} h6 l-3 4z`} fill={COLORS[index % COLORS.length]} />
                </motion.g>
              )
            })}
        </AnimatePresence>
        <path d="M104 150 h32 l-4 28 h-24z" className="hangBasket" />
        <path d="M106 158 h28 M107 166 h26" className="hangWeave" />
      </svg>
    </figure>
  )
}
