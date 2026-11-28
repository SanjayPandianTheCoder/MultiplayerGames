import { useState } from 'react'
import { PageHeading } from '../../../components/common/PageHeading'
import type { Game, TimedSnapshot } from '../../../types'
import { InviteFriendsDialog } from '../../friends/InviteFriendsDialog'
import type { RoomCommands } from '../hooks/useRoomCommands'
import { LobbyControls } from './LobbyControls'
import { RoomCodeCard } from './RoomCodeCard'
import { RoomSettingsPanel } from './RoomSettingsPanel'
import { SeatList } from './SeatList'

interface WaitingLobbyProps {
  snapshot: TimedSnapshot
  game: Game | undefined
  me: string
  commands: RoomCommands
  onLeft: () => void
}

/** Real-time waiting lobby for private and public rooms. */
export function WaitingLobby({ snapshot, game, me, commands, onLeft }: Readonly<WaitingLobbyProps>) {
  const { room } = snapshot
  const [inviting, setInviting] = useState(false)
  // Mirrors the server: only hosts of private and public rooms, and only for games that have a bot.
  const canAddBots = room.host === me && room.mode !== 'Quick' && (game?.bots ?? false)
  const leave = async () => {
    if (await commands.leave()) onLeft()
  }
  return (
    <>
      <PageHeading
        label={`${room.mode.toUpperCase()} ROOM`}
        title={game?.name ?? room.game}
        sub={game?.shortDescription}
      />
      <div className="lobbyGrid">
        <div className="lobbyMain">
          <RoomCodeCard code={room.id} onInvite={() => setInviting(true)} />
          <SeatList
            snapshot={snapshot}
            me={me}
            onTransfer={commands.transferHost}
            onKick={commands.kick}
            onAddBot={canAddBots ? commands.addBot : undefined}
          />
        </div>
        <div className="lobbySide">
          <LobbyControls
            room={room}
            game={game}
            me={me}
            onReady={commands.setReady}
            onStart={commands.start}
            onLeave={leave}
          />
          <RoomSettingsPanel
            game={game}
            settings={room.settings}
            capacity={room.capacity}
            editable={room.host === me}
            onSave={commands.updateSettings}
          />
        </div>
      </div>
      <InviteFriendsDialog
        open={inviting}
        excluded={room.players.map((player) => player.id)}
        onInvite={commands.invite}
        onClose={() => setInviting(false)}
      />
    </>
  )
}
