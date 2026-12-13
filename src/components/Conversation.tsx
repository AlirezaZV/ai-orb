import { Fragment, useEffect, useRef, type RefObject } from 'react'
import type { OrbHandle, OrbPhase, OrbState } from '../orb'

const LABELS: Record<OrbState, string> = {
  sleeping: 'Asleep',
  idle: 'Ready',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Answering',
}

interface Props {
  orbRef: RefObject<OrbHandle | null>
  state: OrbState
  phase: OrbPhase
  you: string
  answer: string[]
  hearing: boolean
}

/** Status pill and captions under the orb. */
export function Conversation({ orbRef, state, phase, you, answer, hearing }: Props) {
  const statusRef = useRef<HTMLDivElement>(null)

  // the status bars follow the orb's (simulated) voice level
  useEffect(() => {
    let raf = 0
    let last = -1
    const tick = () => {
      const v = Math.round((orbRef.current?.level ?? 0) * 100) / 100
      if (v !== last) {
        statusRef.current?.style.setProperty('--lvl', String(v))
        last = v
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [orbRef])

  const label = phase === 'waking' ? 'Waking up' : phase === 'falling-asleep' ? 'Going to sleep' : LABELS[state]

  return (
    <section className="talk">
      <div ref={statusRef} className="status glass" aria-live="polite">
        <span className="ico" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>{label}</span>
      </div>
      <p className={hearing ? 'you hearing' : 'you'}>{you}</p>
      <p className="answer" aria-live="polite">
        {answer.map((word, i) => (
          <Fragment key={i}>
            <span className="w">{word}</span>{' '}
          </Fragment>
        ))}
      </p>
    </section>
  )
}
