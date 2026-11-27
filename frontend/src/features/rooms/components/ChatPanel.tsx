import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Send, Smile } from 'lucide-react'
import { QUICK_MESSAGES, REACTIONS } from '../../../config/constants'
import { LIMITS } from '../../../config/timing'
import { useChat } from '../hooks/useChat'

interface ChatPanelProps {
  code: string
  me: string
  onSend: (message: string) => Promise<boolean>
  onReact: (emoji: string) => unknown
}

function useStickToBottom(count: number) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [count])
  return list
}

/** Lobby and in-game chat with quick messages and emoji reactions. */
export function ChatPanel({ code, me, onSend, onReact }: Readonly<ChatPanelProps>) {
  const { enabled, messages } = useChat(code)
  const [text, setText] = useState('')
  const list = useStickToBottom(messages.length)
  if (!enabled) return <p className="muted small">Chat is turned off in Settings.</p>

  const sendQuick = (message: string) => {
    onSend(message).catch(() => undefined)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const message = text.trim()
    if (message && (await onSend(message))) setText('')
  }

  return (
    <section className="chat" aria-label="Room chat">
      <div ref={list} className="chatLog" aria-live="polite">
        {messages.length === 0 && <p className="muted small">Say hello to the room.</p>}
        {messages.map((message) => (
          <p key={message.id} className={message.user === me ? 'mine' : ''}>
            <b>{message.name}</b> {message.message}
          </p>
        ))}
      </div>
      <div className="quickRow" aria-label="Quick messages">
        {QUICK_MESSAGES.map((message) => (
          <button type="button" className="chip" key={message} onClick={() => sendQuick(message)}>
            {message}
          </button>
        ))}
      </div>
      <div className="quickRow" aria-label="Reactions">
        <Smile size={16} aria-hidden />
        {REACTIONS.map((emoji) => (
          <button
            type="button"
            className="chip emoji"
            key={emoji}
            aria-label={`React ${emoji}`}
            onClick={() => onReact(emoji)}
          >
            {emoji}
          </button>
        ))}
      </div>
      <form className="chatForm" onSubmit={submit}>
        <input
          aria-label="Message"
          placeholder="Message your room"
          maxLength={LIMITS.chatLength}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button className="primary" aria-label="Send message" disabled={!text.trim()}>
          <Send aria-hidden />
        </button>
      </form>
    </section>
  )
}
