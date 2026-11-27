import type { GameScreenProps } from '../../types'
import { RoleBar, SuddenDeathBanner } from '../components/RoleBar'
import { Scoreboard } from '../components/Scoreboard'
import { Stadium } from '../components/Stadium'
import { usePenalty } from '../hooks/usePenalty'

/** Mobile (portrait-first): compact scoreboard, full-width goal with large touch targets, role bar below. */
export default function PenaltyMobile(props: Readonly<GameScreenProps>) {
  const model = usePenalty(props)
  return (
    <div className="penaltyMobile">
      <Scoreboard model={model} seats={props.seats} me={props.me} compact />
      <SuddenDeathBanner active={model.suddenDeath} />
      <Stadium model={model} />
      <RoleBar model={model} seconds={props.secondsLeft} readOnly={props.readOnly} />
    </div>
  )
}
