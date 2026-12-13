import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { useAssistant } from './assistant/useAssistant'
import { Composer } from './components/Composer'
import { Conversation } from './components/Conversation'
import { PlayIcon, PowerIcon, StopIcon } from './components/Icons'
import { TopBar } from './components/TopBar'
import { Orb, type OrbAwakeState, type OrbHandle, type OrbTheme } from './orb'
import './app.css'

const THEME_KEY = 'ai-orb:theme'
const THEME_ORDER: OrbTheme[] = ['light', 'dark', 'auto']
const PREVIEW_KEYS: OrbAwakeState[] = ['idle', 'listening', 'thinking', 'speaking']

function useThemePreference(): [OrbTheme, (theme: OrbTheme) => void] {
  const [theme, setTheme] = useState<OrbTheme>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY)
      if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved
    } catch {
      // storage unavailable: fall back to auto
    }
    return 'auto'
  })
  const update = useCallback((next: OrbTheme) => {
    setTheme(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      // ignore
    }
  }, [])
  return [theme, update]
}

export default function App() {
  const orbRef = useRef<OrbHandle>(null)
  const [theme, setTheme] = useThemePreference()
  const assistant = useAssistant(orbRef)
  const { state, phase } = assistant
  const asleep = state === 'sleeping'

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  // keyboard shortcuts (handlers read the latest values through a ref)
  const latest = useRef({ assistant, theme, setTheme })
  useLayoutEffect(() => {
    latest.current = { assistant, theme, setTheme }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const { assistant: a, theme: t, setTheme: setT } = latest.current
      const target = e.target instanceof HTMLElement ? e.target : null
      if (target?.closest('input, textarea, [contenteditable]')) {
        if (e.key === 'Escape') target.blur()
        return
      }
      const key = e.key.toLowerCase()
      if (key === ' ') {
        if (target?.closest('button')) return
        e.preventDefault()
        a.toggleMic()
      } else if (key === 'escape') a.sleep()
      else if (/^[1-4]$/.test(key)) a.preview(PREVIEW_KEYS[Number(key) - 1])
      else if (key === 'd') a.toggleDemo()
      else if (key === 't') setT(THEME_ORDER[(THEME_ORDER.indexOf(t) + 1) % THEME_ORDER.length])
      else if (key === '/') {
        e.preventDefault()
        document.querySelector<HTMLInputElement>('.composer input')?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // dev only: window.__orb is the engine, e.g. `__orb.timeScale = 0.2` for slow motion
  useEffect(() => {
    if (!import.meta.env.DEV) return
    Object.defineProperty(window, '__orb', { configurable: true, get: () => orbRef.current?.engine })
  }, [])

  const overOrb = (e: MouseEvent<HTMLDivElement>) => {
    const b = orbRef.current?.bounds
    if (!b) return false
    const rect = e.currentTarget.getBoundingClientRect()
    return Math.hypot(e.clientX - rect.left - b.x, e.clientY - rect.top - b.y) <= b.r * 1.1
  }

  return (
    <Orb
      ref={orbRef}
      className="stage"
      theme={theme}
      orbY={0.4}
      onStateChange={assistant.onOrbChange}
      data-state={state}
      data-phase={phase}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return
        if (asleep) assistant.togglePower()
        else if (overOrb(e)) assistant.toggleMic()
      }}
      onPointerMove={(e) => {
        e.currentTarget.style.cursor = e.target === e.currentTarget && (asleep || overOrb(e)) ? 'pointer' : ''
      }}
    >
      <TopBar state={state} onPreview={assistant.preview} theme={theme} onTheme={setTheme} />

      <div className="hint" aria-hidden={!asleep}>
        <span className="seed" />
        <p className="k-only">
          Press <kbd>Space</kbd> or click to wake
        </p>
        <p className="t-only">Tap to wake</p>
      </div>

      <Conversation
        orbRef={orbRef}
        state={state}
        phase={phase}
        you={assistant.you}
        answer={assistant.answer}
        hearing={assistant.hearing}
      />

      <footer className="bottom">
        <button
          type="button"
          className="round power"
          title={asleep ? 'Wake (Space)' : 'Sleep (Esc)'}
          aria-label={asleep ? 'Wake the assistant' : 'Put the assistant to sleep'}
          onClick={assistant.togglePower}
        >
          <PowerIcon />
          <span className="lbl">{asleep ? 'Wake' : 'Sleep'}</span>
        </button>
        <Composer
          listening={state === 'listening' && phase === 'awake'}
          onSend={assistant.ask}
          onMic={assistant.toggleMic}
        />
        <button
          type="button"
          className="round demo"
          aria-pressed={assistant.demo}
          title="Play a scripted conversation (D)"
          onClick={assistant.toggleDemo}
        >
          {assistant.demo ? <StopIcon /> : <PlayIcon />}
          <span className="lbl">{assistant.demo ? 'Stop' : 'Demo'}</span>
        </button>
      </footer>

      <dl className="keys" aria-hidden="true">
        <dt>Space</dt>
        <dd>talk</dd>
        <dt>/</dt>
        <dd>type</dd>
        <dt>1–4</dt>
        <dd>states</dd>
        <dt>D</dt>
        <dd>demo</dd>
        <dt>T</dt>
        <dd>theme</dd>
        <dt>Esc</dt>
        <dd>sleep</dd>
      </dl>
    </Orb>
  )
}
