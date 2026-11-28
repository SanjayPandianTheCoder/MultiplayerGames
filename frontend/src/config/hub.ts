/** SignalR client → server method names (ARCHITECTURE.md). */
export const HUB_METHODS = {
  joinRoom: 'JoinRoom',
  rejoinGame: 'RejoinGame',
  requestGameState: 'RequestGameState',
  leaveRoom: 'LeaveRoom',
  setReady: 'SetReady',
  updateRoomSettings: 'UpdateRoomSettings',
  startGame: 'StartGame',
  submitGameAction: 'SubmitGameAction',
  submitDrawingEdit: 'SubmitDrawingEdit',
  streamMove: 'StreamMove',
  sendChatMessage: 'SendChatMessage',
  sendReaction: 'SendReaction',
  invitePlayer: 'InvitePlayer',
  requestRematch: 'RequestRematch',
  acceptRematch: 'AcceptRematch',
  surrender: 'Surrender',
  kickPlayer: 'KickPlayer',
  addBot: 'AddBot',
  transferHost: 'TransferHost',
  setAway: 'SetAway',
} as const

/** SignalR server → client event names (ARCHITECTURE.md). */
export const HUB_EVENTS = {
  roomUpdated: 'RoomUpdated',
  playerJoined: 'PlayerJoined',
  playerLeft: 'PlayerLeft',
  playerReadyChanged: 'PlayerReadyChanged',
  hostChanged: 'HostChanged',
  gameStarted: 'GameStarted',
  gameStateUpdated: 'GameStateUpdated',
  turnChanged: 'TurnChanged',
  timerUpdated: 'TimerUpdated',
  gameActionRejected: 'GameActionRejected',
  movePreviewed: 'MovePreviewed',
  drawingEdited: 'DrawingEdited',
  playerDisconnected: 'PlayerDisconnected',
  playerReconnected: 'PlayerReconnected',
  gameEnded: 'GameEnded',
  matchFound: 'MatchFound',
  invitationReceived: 'InvitationReceived',
  rematchRequested: 'RematchRequested',
  rematchStarted: 'RematchStarted',
  chatMessageReceived: 'ChatMessageReceived',
  reactionReceived: 'ReactionReceived',
  notificationReceived: 'NotificationReceived',
  presenceChanged: 'PresenceChanged',
  catalogUpdated: 'CatalogUpdated',
} as const

export type HubMethod = (typeof HUB_METHODS)[keyof typeof HUB_METHODS]
export type HubEventName = (typeof HUB_EVENTS)[keyof typeof HUB_EVENTS]

/** Room-scoped events after which the client pulls its personalised snapshot. */
export const ROOM_REFRESH_EVENTS: HubEventName[] = [
  HUB_EVENTS.roomUpdated,
  HUB_EVENTS.playerJoined,
  HUB_EVENTS.playerLeft,
  HUB_EVENTS.playerReadyChanged,
  HUB_EVENTS.hostChanged,
  HUB_EVENTS.gameStarted,
  HUB_EVENTS.gameStateUpdated,
  HUB_EVENTS.turnChanged,
  HUB_EVENTS.timerUpdated,
  HUB_EVENTS.gameEnded,
  HUB_EVENTS.rematchStarted,
  HUB_EVENTS.playerDisconnected,
  HUB_EVENTS.playerReconnected,
]
