import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type HTMLAttributes,
  type ReactNode,
} from 'react'
import {
  OrbEngine,
  type OrbAwakeState,
  type OrbBounds,
  type OrbChange,
  type OrbPhase,
  type OrbQuality,
  type OrbState,
} from './engine'
import './orb.css'

export type OrbTheme = 'light' | 'dark' | 'auto'

export interface OrbProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Controlled state. Leave undefined to drive the orb through the ref instead. */
  state?: OrbState
  theme?: OrbTheme
  /**
   * Two hex colours give a two-tone brand orb (first on top, second below); 1, 3 or 4 give a gradient.
   * Default: the --orb-main / --orb-second CSS variables (see orb.css).
   */
  colors?: string | readonly string[]
  /** Dark theme base colour, used between the two brand colours. Default: --orb-dark. */
  darkColor?: string
  /** Orb radius in CSS px (default: responsive). */
  orbSize?: number
  /** Vertical position of the orb's centre, 0–1 of the element's height (default 0.42). */
  orbY?: number
  quality?: OrbQuality
  /** Mirror image on the "floor" (default true). */
  reflection?: boolean
  /** Paint the built-in light/dark gradient behind the orb (default true). */
  background?: boolean
  onStateChange?: (change: OrbChange) => void
  /** Overlay content. Use --orb-cx / --orb-cy / --orb-r to line it up with the orb. */
  children?: ReactNode
}

export interface OrbHandle {
  readonly state: OrbState
  readonly phase: OrbPhase
  /** Current audio level 0–1 (real or simulated). */
  readonly level: number
  readonly bounds: OrbBounds
  readonly engine: OrbEngine | null
  setState(state: OrbState): Promise<void>
  /** Play the wake animation (if asleep) and settle into `next`. */
  wake(next?: OrbAwakeState): Promise<void>
  sleep(): Promise<void>
  /** Feed a real audio level 0–1 every frame, or null for the simulated voice. */
  setLevel(level: number | null): void
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

function subscribeScheme(onChange: () => void) {
  const mq = window.matchMedia(DARK_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

function useSystemDark(): boolean {
  return useSyncExternalStore(
    subscribeScheme,
    () => window.matchMedia(DARK_QUERY).matches,
    () => false,
  )
}

export const Orb = forwardRef<OrbHandle, OrbProps>(function Orb(
  {
    state,
    theme = 'auto',
    colors,
    darkColor,
    orbSize,
    orbY,
    quality = 'auto',
    reflection = true,
    background = true,
    onStateChange,
    className,
    children,
    ...rest
  },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<OrbEngine | null>(null)
  const onChangeRef = useRef(onStateChange)
  const systemDark = useSystemDark()
  const dark = theme === 'dark' || (theme === 'auto' && systemDark)
  const colorKey = typeof colors === 'string' ? colors : (colors ?? []).join(' ')

  // values the engine starts with (later changes go through the effects below)
  const initial = useRef({ state, dark, colors: colorKey, darkColor, orbSize, orbY, quality, reflection })

  useLayoutEffect(() => {
    onChangeRef.current = onStateChange
  })

  useEffect(() => {
    const engine = new OrbEngine(canvasRef.current!, rootRef.current!, {
      ...initial.current,
      onChange: (change) => onChangeRef.current?.(change),
    })
    engineRef.current = engine
    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    if (state) void engineRef.current?.setState(state)
  }, [state])
  useEffect(() => engineRef.current?.setDark(dark), [dark])
  useEffect(() => engineRef.current?.setColors(colorKey, darkColor), [colorKey, darkColor])
  useEffect(() => engineRef.current?.setLayout(orbSize, orbY), [orbSize, orbY])
  useEffect(() => engineRef.current?.setQuality(quality), [quality])
  useEffect(() => engineRef.current?.setReflection(reflection), [reflection])

  useImperativeHandle(
    ref,
    () => ({
      get state() {
        return engineRef.current?.state ?? 'sleeping'
      },
      get phase() {
        return engineRef.current?.phase ?? 'sleeping'
      },
      get level() {
        return engineRef.current?.level ?? 0
      },
      get bounds() {
        return engineRef.current?.bounds ?? { x: 0, y: 0, r: 0 }
      },
      get engine() {
        return engineRef.current
      },
      setState: (s) => engineRef.current?.setState(s) ?? Promise.resolve(),
      wake: (next) => engineRef.current?.wake(next) ?? Promise.resolve(),
      sleep: () => engineRef.current?.sleep() ?? Promise.resolve(),
      setLevel: (level) => engineRef.current?.setLevel(level),
    }),
    [],
  )

  return (
    <div
      ref={rootRef}
      className={className ? `orb ${className}` : 'orb'}
      data-theme={dark ? 'dark' : 'light'}
      data-background={background ? undefined : 'none'}
      {...rest}
    >
      <div className="orb__bg orb__bg--light" aria-hidden="true" />
      <div className="orb__bg orb__bg--dark" aria-hidden="true" />
      <canvas ref={canvasRef} className="orb__canvas" aria-hidden="true" />
      <div className="orb__fallback" aria-hidden="true" />
      <div className="orb__layer">{children}</div>
    </div>
  )
})
