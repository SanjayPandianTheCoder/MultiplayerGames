import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Flag } from 'lucide-react'
import { showError } from '../../../api/client'
import { createRoom } from '../../../api/rooms'
import { ConfirmDialog } from '../../../components/common/Dialogs'
import { paths } from '../../../config/routes'
import { useCountdown } from '../../../hooks/useCountdown'
import { GameLayout } from '../../../layouts/GameLayout'
import type { Game, TimedSnapshot } from '../../../types'
import { useGameActions } from '../hooks/useGameActions'
import type { RoomCommands } from '../hooks/useRoomCommands'
import { buildSeats } from '../seats'
import { ChatPanel } from './ChatPanel'
import { GameStage } from './GameStage'
import { PlayersPanel } from './PlayersPanel'
import { ReactionLayer } from './ReactionLayer'
import { ResultScreen } from './ResultScreen'

interface MatchViewProps {
  snapshot: TimedSnapshot
  game: Game | undefined
  me: string
  commands: RoomCommands
  apply: (snapshot: TimedSnapshot) => void
}

function SurrenderButton({
  onSurrender,
  cooperative,
}: Readonly<{ onSurrender: () => unknown; cooperative: boolean }>) {
  const [confirming, setConfirming] = useState(false)
  return (
    <>
      <button type="button" className="ghost" onClick={() => setConfirming(true)}>
        <Flag aria-hidden />
        {cooperative ? 'End puzzle' : 'Surrender'}
      </button>
      <ConfirmDialog
        open={confirming}
        title={cooperative ? 'End this puzzle?' : 'Surrender match'}
        description={
          cooperative
            ? 'Both players will see an unfinished ladder.'
            : 'You’ll give up your place in the match.'
        }
        confirmLabel={cooperative ? 'End puzzle' : 'Surrender'}
        danger
        onConfirm={onSurrender}
        onClose={() => setConfirming(false)}
      />
    </>
  )
}

/** Active or completed match: game board, players, chat, reactions and the result screen. */
export function MatchView({ snapshot, game, me, commands, apply }: Readonly<MatchViewProps>) {
  const navigate = useNavigate()
  const { room, result } = snapshot
  const view = snapshot.game
  const seconds = useCountdown(view?.deadline, snapshot.clockOffset)
  const { send, preview, busy } = useGameActions(room.id, snapshot, apply)
  const seats = buildSeats(snapshot)
  const finished = result !== null

  const playAgain = async () => {
    try {
      const next = await createRoom({
        game: room.game,
        capacity: room.capacity,
        mode: 'Quick',
        settings: room.settings,
      })
      navigate(paths.room(next.id))
    } catch (error) {
      showError(error)
    }
  }

  const stage = (
    <>
      {result && (
        <ResultScreen
          result={result}
          room={room}
          me={me}
          onRequestRematch={commands.requestRematch}
          onAcceptRematch={commands.acceptRematch}
          onPlayAgain={playAgain}
        />
      )}
      {view && (
        <GameStage
          gameKey={room.game}
          view={view}
          seats={seats}
          me={me}
          secondsLeft={seconds}
          busy={busy}
          readOnly={finished}
          send={send}
          room={room.id}
          session={room.session}
          preview={preview}
        />
      )}
    </>
  )

  return (
    <GameLayout
      wideBoard={room.game === 'nightline' || room.game === 'harbor-highlands'}
      title={game?.name ?? room.game}
      subtitle={`Room ${room.id}`}
      actions={
        !finished && (
          <SurrenderButton cooperative={room.game === 'word-ladder'} onSurrender={commands.surrender} />
        )
      }
      stage={stage}
      overlay={<ReactionLayer code={room.id} />}
      players={<PlayersPanel seats={seats} me={me} scores={view?.scores ?? result?.scores ?? []} />}
      chat={<ChatPanel code={room.id} me={me} onSend={commands.chat} onReact={commands.react} />}
    />
  )
}
