import { useCallback, useMemo, useRef, useState, type RefObject } from 'react'
import type { OrbAwakeState, OrbChange, OrbHandle, OrbPhase, OrbState } from '../orb'
import { DEMO_SCRIPT, SAMPLE_LINES, SPOKEN_QUESTIONS, replyTo } from './replies'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const rand = (a: number, b: number) => a + Math.random() * (b - a)

type Alive = () => boolean

export interface Assistant {
  state: OrbState
  phase: OrbPhase
  /** What the user said (typed, or "heard" through the mic). */
  you: string
  /** The answer so far, word by word. */
  answer: string[]
  /** The user's line is still coming in through the mic. */
  hearing: boolean
  demo: boolean
  onOrbChange: (change: OrbChange) => void
  /** Ask a typed question: thinking → answering. Wakes the orb if needed. */
  ask: (text: string) => void
  /** Listen to a (simulated) spoken question, then answer it. Stops listening if already listening. */
  toggleMic: () => void
  togglePower: () => void
  /** Show one state by hand. */
  preview: (state: OrbAwakeState) => void
  toggleDemo: () => void
  sleep: () => void
}

/** A fake assistant: drives the orb through listening → thinking → answering with canned replies. */
export function useAssistant(orbRef: RefObject<OrbHandle | null>): Assistant {
  const [state, setState] = useState<OrbState>('sleeping')
  const [phase, setPhase] = useState<OrbPhase>('sleeping')
  const [you, setYou] = useState('')
  const [answer, setAnswer] = useState<string[]>([])
  const [hearing, setHearing] = useState(false)
  const [demo, setDemo] = useState(false)
  const run = useRef(0)
  const demoOn = useRef(false)

  const onOrbChange = useCallback((change: OrbChange) => {
    setState(change.state)
    setPhase(change.phase)
  }, [])

  const actions = useMemo(() => {
    const orb = () => orbRef.current
    const go = (s: OrbState) => void orb()?.setState(s)
    const showDemo = (on: boolean) => {
      demoOn.current = on
      setDemo(on)
    }
    // every action starts a new run; older runs notice and stop
    const begin = (withDemo = false): Alive => {
      const id = ++run.current
      setHearing(false)
      showDemo(withDemo)
      return () => id === run.current
    }
    const clear = () => {
      setYou('')
      setAnswer([])
    }
    const bringUp = async (s: OrbAwakeState) => {
      const o = orb()
      if (!o) return
      if (o.state === 'sleeping') await o.wake(s)
      else await o.setState(s)
    }
    const hear = async (text: string, alive: Alive) => {
      setHearing(true)
      for (let i = 1; i <= text.length; i++) {
        if (!alive()) return false
        setYou(text.slice(0, i))
        await wait(rand(30, 75))
      }
      setHearing(false)
      return alive()
    }
    const say = async (text: string, alive: Alive) => {
      setAnswer([])
      for (const word of text.split(' ')) {
        if (!alive()) return false
        setAnswer((words) => [...words, word])
        await wait(170 + word.length * 22 + (/[.,?!]$/.test(word) ? 280 : 0))
      }
      return alive()
    }
    // thinking → answering → listening for a follow-up
    const respond = async (text: string, alive: Alive) => {
      go('thinking')
      await wait(rand(1500, 2300))
      if (!alive()) return false
      go('speaking')
      if (!(await say(text, alive))) return false
      await wait(600)
      if (!alive()) return false
      go('listening')
      return true
    }
    // stop listening when nobody follows up
    const settle = async (alive: Alive) => {
      await wait(6000)
      if (alive() && orb()?.state === 'listening') go('idle')
    }

    return {
      ask(text: string) {
        const q = text.trim()
        if (!q) return
        const alive = begin()
        void (async () => {
          setYou(q)
          setAnswer([])
          await bringUp('listening')
          if (!alive()) return
          await wait(300)
          if (alive() && (await respond(replyTo(q), alive))) await settle(alive)
        })()
      },

      toggleMic() {
        const o = orb()
        if (!o) return
        if (o.state === 'listening' && o.phase === 'awake') {
          begin()
          go('idle')
          return
        }
        const alive = begin()
        void (async () => {
          clear()
          await bringUp('listening')
          if (!alive()) return
          await wait(700)
          const q = SPOKEN_QUESTIONS[Math.floor(Math.random() * SPOKEN_QUESTIONS.length)]
          if (!(await hear(q, alive))) return
          await wait(450)
          if (alive() && (await respond(replyTo(q), alive))) await settle(alive)
        })()
      },

      togglePower() {
        begin()
        clear()
        const o = orb()
        if (!o) return
        if (o.state === 'sleeping') void o.wake('listening')
        else void o.sleep()
      },

      preview(s: OrbAwakeState) {
        const alive = begin()
        clear()
        void (async () => {
          await bringUp(s)
          let i = Math.floor(Math.random() * SAMPLE_LINES.length)
          while (s === 'speaking' && alive() && orb()?.state === 'speaking') {
            if (!(await say(SAMPLE_LINES[i++ % SAMPLE_LINES.length], alive))) return
            await wait(1100)
          }
        })()
      },

      toggleDemo() {
        if (demoOn.current) {
          begin()
          clear()
          return
        }
        const alive = begin(true)
        clear()
        void (async () => {
          await bringUp('listening')
          for (const turn of DEMO_SCRIPT) {
            if (!alive()) return
            go('listening')
            clear()
            await wait(800)
            if (!(await hear(turn.you, alive))) return
            await wait(450)
            if (!alive() || !(await respond(turn.bot, alive))) return
            await wait(500)
          }
          await wait(2000)
          if (!alive()) return
          go('idle')
          showDemo(false)
        })()
      },

      sleep() {
        begin()
        clear()
        void orb()?.sleep()
      },
    }
  }, [orbRef])

  return { state, phase, you, answer, hearing, demo, onOrbChange, ...actions }
}
