import { useState } from 'react'
import { MicIcon, SendIcon } from './Icons'

interface Props {
  listening: boolean
  onSend: (text: string) => void
  onMic: () => void
}

/** Message box with a mic button: type a question or "talk" to the orb. */
export function Composer({ listening, onSend, onMic }: Props) {
  const [text, setText] = useState('')

  return (
    <form
      className="composer glass"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return
        onSend(text)
        setText('')
      }}
    >
      <button
        type="button"
        className={listening ? 'icon-btn mic is-on' : 'icon-btn mic'}
        aria-pressed={listening}
        aria-label={listening ? 'Stop listening' : 'Talk'}
        title="Talk (Space)"
        onClick={onMic}
      >
        <MicIcon />
      </button>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Ask anything…"
        aria-label="Message"
        enterKeyHint="send"
        autoComplete="off"
      />
      <button type="submit" className="icon-btn send" aria-label="Send" disabled={!text.trim()}>
        <SendIcon />
      </button>
    </form>
  )
}
