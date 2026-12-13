import type { OrbAwakeState, OrbState, OrbTheme } from '../orb'
import { AutoIcon, IdleIcon, MicIcon, MoonIcon, SpeakIcon, SunIcon, ThinkIcon } from './Icons'
import { LogoSymbol } from './LogoSymbol'

const STATES = [
  { id: 'idle', label: 'Idle', key: '1', Icon: IdleIcon },
  { id: 'listening', label: 'Listen', key: '2', Icon: MicIcon },
  { id: 'thinking', label: 'Think', key: '3', Icon: ThinkIcon },
  { id: 'speaking', label: 'Answer', key: '4', Icon: SpeakIcon },
] as const satisfies readonly { id: OrbAwakeState; label: string; key: string; Icon: unknown }[]

const THEMES = [
  { id: 'light', label: 'Light', Icon: SunIcon },
  { id: 'dark', label: 'Dark', Icon: MoonIcon },
  { id: 'auto', label: 'Auto', Icon: AutoIcon },
] as const satisfies readonly { id: OrbTheme; label: string; Icon: unknown }[]

interface Props {
  state: OrbState
  onPreview: (state: OrbAwakeState) => void
  theme: OrbTheme
  onTheme: (theme: OrbTheme) => void
}

export function TopBar({ state, onPreview, theme, onTheme }: Props) {
  return (
    <header className="top">
      <div className="brand">
        <LogoSymbol className="mark" />
        <span className="brand-name">Smart Meeting</span>
        <span className="tag">UI preview</span>
      </div>

      <div className="seg glass states" role="group" aria-label="Preview a state">
        {STATES.map(({ id, label, key, Icon }) => (
          <button
            key={id}
            type="button"
            data-state={id}
            aria-pressed={state === id}
            title={`${label} (${key})`}
            onClick={() => onPreview(id)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="seg glass" role="radiogroup" aria-label="Theme">
        {THEMES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={theme === id}
            title={`${label} theme (T)`}
            onClick={() => onTheme(id)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </header>
  )
}
