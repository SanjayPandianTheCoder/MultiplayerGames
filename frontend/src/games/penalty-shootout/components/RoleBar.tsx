import { AnimatePresence, motion } from 'framer-motion'
import { Hand, Lock, Target } from 'lucide-react'
import { TimerPill } from '../../../components/common/TimerPill'
import type { PenaltyModel } from '../hooks/usePenalty'

function RoleIcon({ role }: Readonly<{ role: PenaltyModel['role'] }>) {
  if (role === 'Shooter') return <Target size={18} aria-hidden />
  return <Hand size={18} aria-hidden />
}

interface RoleBarProps {
  model: PenaltyModel
  seconds: number
  readOnly: boolean
}

/** Role indicator, prompt, opponent lock state and the decision countdown. */
export function RoleBar({ model, seconds, readOnly }: Readonly<RoleBarProps>) {
  return (
    <div className="roleBar">
      <span className={`roleTag ${model.role.toLowerCase()}`}>
        <RoleIcon role={model.role} />
        {model.role}
      </span>
      <div className="rolePrompt">
        <b>{readOnly ? 'Match finished' : model.prompt}</b>
        <small className="muted">
          Penalty {model.round}
          {model.opponentLocked && (
            <>
              {' · '}
              <Lock size={12} aria-hidden /> Opponent has chosen
            </>
          )}
        </small>
      </div>
      {!readOnly && <TimerPill seconds={seconds} label="Decision time left" />}
    </div>
  )
}

export function SuddenDeathBanner({ active }: Readonly<{ active: boolean }>) {
  return (
    <AnimatePresence>
      {active && (
        <motion.output
          className="suddenDeath"
          initial={{ opacity: 0, scaleX: 0.6 }}
          animate={{ opacity: 1, scaleX: 1 }}
          exit={{ opacity: 0 }}
        >
          Sudden death
        </motion.output>
      )}
    </AnimatePresence>
  )
}
