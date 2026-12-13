import { FRAG, VERT } from './shader'

export type OrbState = 'sleeping' | 'idle' | 'listening' | 'thinking' | 'speaking'
export type OrbAwakeState = Exclude<OrbState, 'sleeping'>
/** Where the orb is in its wake / sleep animation. */
export type OrbPhase = 'sleeping' | 'waking' | 'awake' | 'falling-asleep'
export type OrbQuality = 'auto' | 'high' | 'medium' | 'low'

export interface OrbChange {
  state: OrbState
  phase: OrbPhase
}

/** Orb centre and radius in CSS px, relative to the host element. */
export interface OrbBounds {
  x: number
  y: number
  r: number
}

export interface OrbEngineOptions {
  /** Initial state. An awake state appears without the wake animation. */
  state?: OrbState
  dark?: boolean
  /**
   * Hex colours. Two colours give a two-tone brand orb (first on top, second below,
   * kept apart by white in light mode and by `darkColor` in dark mode); 1, 3 or 4 give a gradient.
   * Default: the --orb-main / --orb-second CSS variables on the host.
   */
  colors?: string | readonly string[]
  /** Dark theme base colour, used between the two brand colours. Default: --orb-dark. */
  darkColor?: string
  /** Orb radius in CSS px (default: responsive). */
  orbSize?: number
  /** Vertical centre as a fraction of the host's height (default 0.42). */
  orbY?: number
  quality?: OrbQuality
  reflection?: boolean
  onChange?: (change: OrbChange) => void
}

const STATES: readonly OrbState[] = ['sleeping', 'idle', 'listening', 'thinking', 'speaking']
export const isAwakeState = (s: OrbState): s is OrbAwakeState => s !== 'sleeping'

interface Look {
  scale: number
  warp: number
  spin: number
  twist: number
  glow: number
  hue: number
  bright: number
  think: number
  listen: number
  speak: number
  bob: number
}

// Per-state look. Values ease towards the active state's targets every frame.
const LOOKS: Record<OrbAwakeState, Look> = {
  idle:      { scale: 1.00, warp: 0.30, spin: 0.22, twist: 0.00, glow: 0.55, hue:  0.00, bright: 1.00, think: 0, listen: 0, speak: 0, bob: 1.00 },
  listening: { scale: 1.05, warp: 0.34, spin: 0.34, twist: 0.00, glow: 0.85, hue: -0.07, bright: 1.05, think: 0, listen: 1, speak: 0, bob: 0.60 },
  thinking:  { scale: 0.94, warp: 0.46, spin: 1.35, twist: 1.00, glow: 0.62, hue:  0.06, bright: 0.98, think: 1, listen: 0, speak: 0, bob: 0.35 },
  speaking:  { scale: 1.00, warp: 0.32, spin: 0.55, twist: 0.15, glow: 0.78, hue: -0.02, bright: 1.06, think: 0, listen: 0, speak: 1, bob: 0.50 },
}
const LOOK_KEYS = Object.keys(LOOKS.idle) as (keyof Look)[]

const QUALITY: Record<OrbQuality, { maxPr: number; steps: number }> = {
  auto: { maxPr: 2, steps: 20 },
  high: { maxPr: 2, steps: 22 },
  medium: { maxPr: 1.5, steps: 16 },
  low: { maxPr: 1, steps: 11 },
}

// thinking: three tilted orbits that slowly precess around the view axis
const ORBITS = [
  { tilt: 1.05, az: 0.4, precess: 0.32, speed: 3.0, dir: 1 },
  { tilt: 1.22, az: 2.5, precess: -0.24, speed: 2.4, dir: -1 },
  { tilt: 0.9, az: 4.4, precess: 0.18, speed: 2.0, dir: 1 },
]

// brand fallbacks when neither `colors` nor the CSS variables are set
const FALLBACK = { main: '#1DA9C9', second: '#F35B14', dark: '#151522' }
const TAU = Math.PI * 2

type Ease = (t: number) => number
const ease = {
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inQuad: (t: number) => t * t,
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
} satisfies Record<string, Ease>

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const rand = (a: number, b: number) => a + Math.random() * (b - a)

type Rgb = [number, number, number]

function hexToRgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const s = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1]
  const n = parseInt(s, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

const WHITE: Rgb = [1, 1, 1]
const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

function parseList(value?: string | readonly string[]): Rgb[] {
  const raw = Array.isArray(value) ? value.join(' ') : ((value as string | undefined) ?? '')
  return raw.split(/[\s,]+/).filter(Boolean).map(hexToRgb).filter((c): c is Rgb => c !== null)
}

/** Two colours make a two-tone palette; 1, 3 or 4+ are resampled into a 4-stop gradient. */
type Palette = { kind: 'pair'; a: Rgb; b: Rgb } | { kind: 'stops'; stops: Rgb[] }

function toPalette(list: Rgb[]): Palette {
  if (list.length === 2) return { kind: 'pair', a: list[0], b: list[1] }
  if (list.length === 1) return { kind: 'stops', stops: [list[0], list[0], list[0], list[0]] }
  const out: Rgb[] = []
  for (let i = 0; i < 4; i++) {
    const f = (i / 3) * (list.length - 1)
    const a = list[Math.floor(f)]
    const b = list[Math.min(Math.ceil(f), list.length - 1)]
    const k = f - Math.floor(f)
    out.push(mixRgb(a, b, k))
  }
  return { kind: 'stops', stops: out }
}

function mul3(a: number[], b: number[]): number[] {
  const r = new Array<number>(9)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]
  }
  return r
}

/** Ry · Rx · Rz, written column-major into `out`. */
function rotation(out: Float32Array, ay: number, ax: number, az: number): Float32Array {
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax), cz = Math.cos(az), sz = Math.sin(az)
  const m = mul3(mul3([cy, 0, sy, 0, 1, 0, -sy, 0, cy], [1, 0, 0, 0, cx, -sx, 0, sx, cx]), [cz, -sz, 0, sz, cz, 0, 0, 0, 1])
  out.set([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]])
  return out
}

/** Orthonormal basis (U, V) of an orbit plane; its normal keeps a fixed tilt from the view axis. */
function orbitBasis(o: (typeof ORBITS)[number], t: number): [Rgb, Rgb] {
  const az = o.az + o.precess * t
  const st = Math.sin(o.tilt)
  const n: Rgb = [st * Math.cos(az), st * Math.sin(az), Math.cos(o.tilt)]
  const l = Math.hypot(n[0], n[1])
  const U: Rgb = [n[1] / l, -n[0] / l, 0]
  const V: Rgb = [-n[2] * U[1] * o.dir, n[2] * U[0] * o.dir, (n[0] * U[1] - n[1] * U[0]) * o.dir]
  return [U, V]
}

/** Speech-like loudness envelope: syllables, short gaps, pauses. */
class FakeVoice {
  private v = 0
  private goal = 0
  private timer = 0
  private talking = true
  private burst = 0
  private readonly o: { pause: number; min: number; max: number; bursty: boolean }

  constructor(o: { pause: number; min: number; max: number; bursty: boolean }) {
    this.o = o
    this.reset()
  }

  reset() {
    this.v = 0
    this.goal = 0
    this.timer = 0
    this.talking = true
    this.burst = rand(1.2, 2.6)
  }

  next(dt: number): number {
    const o = this.o
    if (o.bursty) {
      this.burst -= dt
      if (this.burst <= 0) {
        this.talking = !this.talking
        this.burst = this.talking ? rand(1.2, 3.0) : rand(0.7, 1.8)
        this.timer = 0
      }
    }
    this.timer -= dt
    if (this.timer <= 0) {
      if (!this.talking || Math.random() < o.pause) {
        this.goal = rand(0, 0.05)
        this.timer = rand(0.09, 0.32)
      } else {
        this.goal = rand(o.min, o.max)
        this.timer = rand(0.06, 0.17)
      }
    }
    this.v += (this.goal - this.v) * (1 - Math.exp(-dt * (this.goal > this.v ? 32 : 10)))
    return this.v
  }
}

/** Damped spring used for the orb's scale (the pop on wake, the bump when an answer starts). */
class Spring {
  x: number
  v = 0
  target: number

  constructor(x: number) {
    this.x = x
    this.target = x
  }

  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.004))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      this.v += (170 * (this.target - this.x) - 17 * this.v) * h
      this.x += this.v * h
    }
  }
}

type Animated = 'edge' | 'morph' | 'reveal' | 'orb' | 'flash' | 'fill' | 'sheen'

interface Tween {
  from: number
  to: number
  t0: number
  dur: number
  fn: Ease
  done: () => void
}

interface Geometry {
  W: number
  H: number
  pr: number
  cx: number
  cy: number
  R0: number
  dpr: number
  bounds: OrbBounds
}

/**
 * Framework-free renderer and state machine for the orb.
 * Draws into `canvas` and sizes itself to `host` (which should contain the canvas).
 */
export class OrbEngine {
  /** Slow-motion factor for every animation (1 = normal, 0 = frozen). */
  timeScale = 1

  private readonly canvas: HTMLCanvasElement
  private readonly host: HTMLElement
  private readonly onChange?: (change: OrbChange) => void
  private gl: WebGLRenderingContext | null = null
  private program: WebGLProgram | null = null
  private buffer: WebGLBuffer | null = null
  private u: Record<string, WebGLUniformLocation | null> = {}
  private failed = false
  private destroyed = false

  private current: OrbState = 'sleeping'
  private stage: OrbPhase = 'sleeping'
  private mode: OrbAwakeState = 'idle'
  private next: OrbAwakeState = 'listening'
  private seq = 0
  private pending: Promise<void> = Promise.resolve()
  private lastEmit = ''

  private t = 0
  private raf = 0
  private running = false
  private last = 0
  private visible = true
  private p: Record<Animated, number> = { edge: 0, morph: 0, reveal: 0, orb: 0, flash: 0, fill: 1, sheen: 0 }
  private tweens = new Map<Animated, Tween>()
  private timers: { at: number; done: () => void }[] = []
  private spring = new Spring(1)
  private S: Look & { dark: number } = { ...LOOKS.idle, dark: 0 }
  private darkTarget = 0
  private lvl = 0
  private prevRaw = 0
  private manual: number | null = null
  private spin = 0
  private ripple = 0
  private eq: Rgb = [0, 0, 0]
  private eqGoal: Rgb = [0, 0, 0]
  private eqPh: Rgb = [0, 0, 0]
  private eqTimer = 0
  private ripAge: Rgb = [9, 9, 9]
  private ripAmp: Rgb = [0, 0, 0]
  private lastRip = -9
  private heads: Rgb = [0, 2.1, 4.2]
  private rot = new Float32Array(9)
  private voices: Partial<Record<OrbAwakeState, FakeVoice>> = {
    speaking: new FakeVoice({ pause: 0.16, min: 0.35, max: 1.0, bursty: false }),
    listening: new FakeVoice({ pause: 0.2, min: 0.2, max: 0.75, bursty: true }),
  }
  private palette: Palette = { kind: 'pair', a: hexToRgb(FALLBACK.main)!, b: hexToRgb(FALLBACK.second)! }
  private darkBase: Rgb = hexToRgb(FALLBACK.dark)!
  private darkColor?: string
  private quality: OrbQuality = 'auto'
  private reflection = true
  private orbSize?: number
  private orbY?: number
  private renderScale = 1
  private perf = { warm: 0, n: 0, sum: 0 }
  private geom: Geometry | null = null
  private readonly ro: ResizeObserver
  private readonly io: IntersectionObserver
  private readonly motion = window.matchMedia('(prefers-reduced-motion: reduce)')

  constructor(canvas: HTMLCanvasElement, host: HTMLElement, options: OrbEngineOptions = {}) {
    this.canvas = canvas
    this.host = host
    this.onChange = options.onChange
    this.darkTarget = options.dark ? 1 : 0
    this.S.dark = this.darkTarget
    this.darkColor = options.darkColor
    this.applyColors(options.colors)
    this.quality = options.quality ?? 'auto'
    this.reflection = options.reflection ?? true
    this.orbSize = options.orbSize
    this.orbY = options.orbY

    canvas.addEventListener('webglcontextlost', this.onContextLost)
    canvas.addEventListener('webglcontextrestored', this.onContextRestored)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.ro = new ResizeObserver(() => {
      this.resize()
      this.kick()
    })
    this.ro.observe(host)
    this.io = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1].isIntersecting
      if (this.visible) this.kick()
      else this.stop()
    })
    this.io.observe(host)

    this.initGL()
    this.resize()

    const initial = options.state ?? 'sleeping'
    if (isAwakeState(initial)) {
      this.current = initial
      this.mode = initial
      Object.assign(this.S, LOOKS[initial])
      this.p.orb = 1
      this.setPhase('awake')
    }
    this.kick()
  }

  // ───────────────────────────── public API ─────────────────────────────

  get state(): OrbState {
    return this.current
  }

  get phase(): OrbPhase {
    return this.stage
  }

  /** Current smoothed audio level 0–1 (real via setLevel, otherwise simulated). */
  get level(): number {
    return this.lvl
  }

  get bounds(): OrbBounds {
    return this.geom ? { ...this.geom.bounds } : { x: 0, y: 0, r: 0 }
  }

  /** False when WebGL is unavailable and the CSS fallback is shown. */
  get supported(): boolean {
    return !this.failed
  }

  /** Moving away from 'sleeping' plays the wake animation; moving to it plays the sleep animation. */
  setState(state: OrbState): Promise<void> {
    return this.request(state)
  }

  wake(next: OrbAwakeState = 'listening'): Promise<void> {
    return this.request(isAwakeState(next) ? next : 'listening')
  }

  sleep(): Promise<void> {
    return this.request('sleeping')
  }

  /** Feed a real audio level 0–1 every frame, or null to go back to the simulated voice. */
  setLevel(level: number | null) {
    this.manual = level == null || Number.isNaN(level) ? null : clamp(level)
  }

  setDark(dark: boolean) {
    this.darkTarget = dark ? 1 : 0
    this.kick()
  }

  setColors(colors?: string | readonly string[], darkColor?: string) {
    this.darkColor = darkColor
    this.applyColors(colors)
    this.kick()
  }

  setLayout(orbSize?: number, orbY?: number) {
    this.orbSize = orbSize
    this.orbY = orbY
    this.resize()
    this.kick()
  }

  setQuality(quality: OrbQuality) {
    if (quality === this.quality) return
    this.quality = quality
    this.renderScale = 1
    this.resize()
    this.kick()
  }

  setReflection(on: boolean) {
    this.reflection = on
    this.kick()
  }

  private applyColors(colors?: string | readonly string[]) {
    const css = getComputedStyle(this.host)
    const cssVar = (name: string) => css.getPropertyValue(name).trim()
    let list = parseList(colors)
    if (!list.length) list = parseList([cssVar('--orb-main'), cssVar('--orb-second')].filter(Boolean))
    if (!list.length) list = parseList([FALLBACK.main, FALLBACK.second])
    this.palette = toPalette(list)
    this.darkBase = hexToRgb(this.darkColor || cssVar('--orb-dark') || FALLBACK.dark) ?? (hexToRgb(FALLBACK.dark) as Rgb)
  }

  destroy() {
    if (this.destroyed) return
    this.destroyed = true
    this.seq++
    this.stop()
    this.ro.disconnect()
    this.io.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)
    this.tweens.forEach((tw) => tw.done())
    this.tweens.clear()
    this.timers.forEach((x) => x.done())
    this.timers = []
    const gl = this.gl
    if (gl) {
      gl.deleteProgram(this.program)
      gl.deleteBuffer(this.buffer)
      // free the context only if the canvas is really gone (not a StrictMode remount)
      const canvas = this.canvas
      setTimeout(() => {
        if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext()
      }, 0)
    }
    this.gl = null
  }

  // ───────────────────────────── state machine ─────────────────────────────

  private request(value: OrbState): Promise<void> {
    if (this.destroyed) return Promise.resolve()
    const v: OrbState = STATES.includes(value) ? value : 'sleeping'
    const changed = v !== this.current
    this.current = v
    const asleep = this.stage === 'sleeping' || this.stage === 'falling-asleep'
    if (!isAwakeState(v)) {
      if (!asleep) this.pending = this.sleepSequence()
    } else if (asleep) this.pending = this.wakeSequence(v)
    else if (this.stage === 'waking') this.next = v
    else this.setMode(v)
    if (changed) this.emit()
    this.kick()
    return this.pending
  }

  private setMode(mode: OrbAwakeState) {
    const prev = this.mode
    if (prev === mode) return
    this.mode = mode
    this.voices[mode]?.reset()
    if (this.stage !== 'awake') return
    if (mode === 'thinking') this.spring.v -= 0.6 // a small inhale
    if (prev === 'thinking' && mode === 'speaking') this.answerBurst()
  }

  private setPhase(phase: OrbPhase) {
    if (this.stage === phase) return
    this.stage = phase
    this.host.toggleAttribute('data-awake', phase === 'awake' || phase === 'waking')
    this.emit()
  }

  private emit() {
    const key = `${this.current}/${this.stage}`
    if (key === this.lastEmit) return
    this.lastEmit = key
    this.onChange?.({ state: this.current, phase: this.stage })
  }

  /** The answer is ready: a sheen sweeps over the glass and the sphere gives a little bounce. */
  private answerBurst() {
    const P = this.p
    P.sheen = 0
    void this.tween('sheen', 1, 0.8, ease.inOutCubic).then(() => {
      if (P.sheen >= 1) P.sheen = 0
    })
    this.spring.v += 1.4
    P.flash = Math.max(P.flash, 0.3)
    void this.tween('flash', 0, 0.7, ease.outCubic)
  }

  private async wakeSequence(next: OrbAwakeState): Promise<void> {
    const id = ++this.seq
    const alive = () => id === this.seq
    const P = this.p
    const sp = this.spring
    this.next = next
    this.setPhase('waking')
    this.setMode('idle')

    if (!this.gl) {
      // no WebGL: the CSS fallback shows the orb
    } else if (this.motion.matches) {
      sp.x = 0.9
      sp.v = 0
      sp.target = 1
      P.fill = 1
      void this.tween('edge', 0, 0.2)
      await this.tween('orb', 1, 0.6, ease.outCubic)
    } else if (P.orb > 0.3) {
      // interrupted while falling asleep: just come back
      sp.target = 1
      void this.tween('edge', 0, 0.35)
      void this.tween('morph', 1, 0.3)
      void this.tween('fill', 1, 0.5, ease.outCubic)
      await this.tween('orb', 1, 0.35, ease.outCubic)
    } else {
      sp.x = Math.min(sp.x, 0.5)
      sp.v = 0
      sp.target = 0.5
      P.orb = 0
      P.fill = 0
      P.sheen = 0
      if (P.edge < 0.05) {
        P.morph = 0
        P.reveal = 0
      }
      // 1 · light sweeps in along the edges of the screen
      void this.tween('edge', 1, 0.5, ease.outQuad)
      void this.tween('morph', 0, 0.5, ease.inOutCubic)
      await this.tween('reveal', 1, 0.85, ease.outCubic)
      if (!alive()) return
      await this.wait(0.25)
      if (!alive()) return
      // 2 · the frame of light condenses into a ring
      await this.tween('morph', 1, 0.9, ease.inOutCubic)
      if (!alive()) return
      // 3 · the ring blooms into an empty glass sphere
      P.flash = 1
      void this.tween('flash', 0, 1.0, ease.outCubic)
      void this.tween('orb', 1, 0.2, ease.outQuad)
      void this.tween('edge', 0, 0.5, ease.outQuad)
      sp.target = 1
      await this.wait(0.18)
      if (!alive()) return
      // 4 · liquid light swirls in while a sheen passes over the glass
      this.setMode(this.next)
      void this.tween('sheen', 1, 1.0, ease.inOutCubic)
      await this.tween('fill', 1, 1.1, ease.outCubic)
    }
    if (!alive()) return
    P.sheen = 0
    this.setMode(this.next)
    this.setPhase('awake')
  }

  private async sleepSequence(): Promise<void> {
    const id = ++this.seq
    const alive = () => id === this.seq
    const P = this.p
    const sp = this.spring
    this.setPhase('falling-asleep')
    this.setMode('idle')

    if (!this.gl) {
      // CSS fallback
    } else if (this.motion.matches || P.orb < 0.05) {
      void this.tween('edge', 0, 0.4)
      await this.tween('orb', 0, 0.5, ease.outCubic)
    } else {
      // the liquid drains, the glass folds into a ring, the ring returns to the edges
      await this.tween('fill', 0, 0.55, ease.inQuad)
      if (!alive()) return
      P.morph = 1
      P.reveal = 1
      void this.tween('edge', 0.9, 0.3, ease.outQuad)
      sp.target = 0.5
      P.flash = Math.max(P.flash, 0.35)
      void this.tween('flash', 0, 0.6, ease.outCubic)
      await this.tween('orb', 0, 0.38, ease.inQuad)
      if (!alive()) return
      await this.tween('morph', 0, 0.85, ease.inOutCubic)
      if (!alive()) return
      await this.tween('edge', 0, 0.55, ease.outQuad)
    }
    if (!alive()) return
    this.setPhase('sleeping')
  }

  private tween(key: Animated, to: number, dur: number, fn: Ease = ease.outQuad): Promise<void> {
    return new Promise((done) => {
      this.tweens.get(key)?.done()
      this.tweens.set(key, { from: this.p[key], to, t0: this.t, dur: Math.max(dur, 1e-4), fn, done })
      this.kick()
    })
  }

  private wait(seconds: number): Promise<void> {
    return new Promise((done) => {
      this.timers.push({ at: this.t + seconds, done })
      this.kick()
    })
  }

  // ───────────────────────────── size ─────────────────────────────

  private resize() {
    if (this.destroyed || !this.host.isConnected) return
    const cssW = Math.max(1, this.host.clientWidth)
    const cssH = Math.max(1, this.host.clientHeight)
    const dpr = window.devicePixelRatio || 1
    const pr = Math.min(dpr, QUALITY[this.quality].maxPr) * this.renderScale
    const W = Math.max(1, Math.round(cssW * pr))
    const H = Math.max(1, Math.round(cssH * pr))
    if (this.canvas.width !== W) this.canvas.width = W
    if (this.canvas.height !== H) this.canvas.height = H

    const r = this.orbSize && this.orbSize > 0 ? this.orbSize : clamp(Math.min(cssW * 0.3, cssH * 0.18), 48, 230)
    let y = this.orbY ?? 0.42
    if (y > 1) y /= 100
    const x = cssW / 2
    const yPx = cssH * clamp(y)
    const k = W / cssW
    this.geom = { W, H, pr: k, cx: x * k, cy: H - yPx * k, R0: r * k, dpr, bounds: { x, y: yPx, r } }

    // let overlay content line up with the orb
    this.host.style.setProperty('--orb-cx', `${x}px`)
    this.host.style.setProperty('--orb-cy', `${yPx}px`)
    this.host.style.setProperty('--orb-r', `${r}px`)
  }

  // ───────────────────────────── WebGL ─────────────────────────────

  private initGL() {
    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
    })
    if (!gl) return this.useFallback()
    if (gl.isContextLost()) return

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)
      if (!s) return null
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('[orb] shader compile failed:\n' + gl.getShaderInfoLog(s))
        return null
      }
      return s
    }
    const vs = compile(gl.VERTEX_SHADER, VERT)
    const fs = compile(gl.FRAGMENT_SHADER, FRAG)
    const program = gl.createProgram()
    if (!vs || !fs || !program) return this.useFallback()
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.bindAttribLocation(program, 0, 'aPos')
    gl.linkProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[orb] program link failed:\n' + gl.getProgramInfoLog(program))
      return this.useFallback()
    }
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)

    const u: Record<string, WebGLUniformLocation | null> = {}
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i)
      if (info) u[info.name] = gl.getUniformLocation(program, info.name)
    }
    this.gl = gl
    this.program = program
    this.buffer = buffer
    this.u = u
    this.failed = false
    this.host.removeAttribute('data-fallback')
  }

  private useFallback() {
    this.gl = null
    this.failed = true
    this.host.setAttribute('data-fallback', '')
  }

  private onContextLost = (e: Event) => {
    e.preventDefault()
    this.stop()
    this.gl = null
  }

  private onContextRestored = () => {
    this.initGL()
    this.kick()
  }

  private onVisibility = () => {
    if (document.hidden) this.stop()
    else this.kick()
  }

  // ───────────────────────────── loop ─────────────────────────────

  private kick() {
    if (this.raf || !this.gl || this.destroyed || !this.visible || document.hidden) return
    if (!this.running) {
      this.running = true
      this.last = performance.now()
    }
    this.raf = requestAnimationFrame(this.frame)
  }

  private stop() {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
    this.running = false
  }

  private frame = (now: number) => {
    this.raf = 0
    if (!this.gl) {
      this.running = false
      return
    }
    const real = clamp((now - this.last) / 1000, 0, 0.1)
    this.last = now
    const dt = real * this.timeScale
    this.t += dt
    if (!this.geom || window.devicePixelRatio !== this.geom.dpr) this.resize()
    this.step(dt)
    this.render()
    this.adapt(real)
    if (this.dormant()) {
      this.running = false
      return
    }
    this.kick()
  }

  private dormant(): boolean {
    const P = this.p
    return this.stage === 'sleeping' && !this.tweens.size && !this.timers.length && P.edge < 0.001 && P.orb < 0.001 && P.flash < 0.001
  }

  private step(dt: number) {
    for (const [key, tw] of this.tweens) {
      const k = clamp((this.t - tw.t0) / tw.dur)
      this.p[key] = tw.from + (tw.to - tw.from) * tw.fn(k)
      if (k >= 1) {
        this.tweens.delete(key)
        tw.done()
      }
    }
    if (this.timers.length) {
      const due = this.timers.filter((x) => x.at <= this.t)
      if (due.length) {
        this.timers = this.timers.filter((x) => x.at > this.t)
        due.forEach((x) => x.done())
      }
    }

    const S = this.S
    const L = LOOKS[this.mode]
    const P = this.p
    const k = 1 - Math.exp(-dt * 3.2)
    for (const key of LOOK_KEYS) S[key] += (L[key] - S[key]) * k
    if (P.orb < 0.001 && P.edge < 0.001) S.dark = this.darkTarget
    else S.dark += (this.darkTarget - S.dark) * (1 - Math.exp(-dt * 5))
    this.spring.step(dt)

    let raw = 0
    if (this.manual != null) raw = this.manual
    else if (this.stage === 'awake') raw = this.voices[this.mode]?.next(dt) ?? 0
    this.lvl += (raw - this.lvl) * (1 - Math.exp(-dt * 18))

    const calm = this.motion.matches ? 0.5 : 1
    this.spin += dt * (S.spin + this.lvl * S.speak * 0.9) * calm
    this.ripple += dt * (0.42 + this.lvl * 0.5) * calm
    for (let i = 0; i < 3; i++) {
      this.heads[i] += dt * ORBITS[i].speed * calm
      this.ripAge[i] += dt
    }

    // speaking: three voice bands, and a ring of light on each syllable
    if (S.speak > 0.01) {
      this.eqTimer -= dt
      if (this.eqTimer <= 0) {
        this.eqTimer = rand(0.07, 0.18)
        for (let i = 0; i < 3; i++) this.eqGoal[i] = rand(0.15, 1)
      }
      const ke = 1 - Math.exp(-dt * 14)
      for (let i = 0; i < 3; i++) this.eq[i] += (this.eqGoal[i] * this.lvl - this.eq[i]) * ke
      this.eqPh[0] += dt * 1.3 * calm
      this.eqPh[1] += dt * 1.9 * calm
      this.eqPh[2] += dt * 2.6 * calm
      if (this.mode === 'speaking' && raw > 0.55 && this.prevRaw <= 0.55 && this.t - this.lastRip > 0.22) {
        const i = this.ripAge.indexOf(Math.max(...this.ripAge))
        this.ripAge[i] = 0
        this.ripAmp[i] = clamp(raw)
        this.lastRip = this.t
      }
    }
    this.prevRaw = raw
  }

  private render() {
    const gl = this.gl
    const g = this.geom
    if (!gl || !g) return
    const P = this.p
    const S = this.S
    const u = this.u
    gl.viewport(0, 0, g.W, g.H)
    gl.disable(gl.SCISSOR_TEST)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (P.edge < 0.001 && P.orb < 0.001 && P.flash < 0.001) return

    const t = this.t
    const lv = this.lvl
    const sp = S.speak
    const li = S.listen
    const th = S.think
    const breathe = 1 + 0.012 * Math.sin(t * 1.7) * (1 - th) + 0.022 * Math.sin(t * 4.6) * th
    const scale = this.spring.x * S.scale * (1 + lv * (0.075 * sp + 0.035 * li)) * breathe
    const R = Math.max(1, g.R0 * scale)
    const cy = g.cy + Math.sin(t * 0.95) * 0.035 * S.bob * g.R0
    const floorPx = g.cy - g.R0 * 1.25

    // outside the wake animation only the area around the orb needs shading
    if (P.edge < 0.001) {
      const x0 = Math.max(0, Math.floor(g.cx - 2.5 * R))
      const x1 = Math.min(g.W, Math.ceil(g.cx + 2.5 * R))
      const y0 = Math.max(0, Math.floor(Math.min(cy - 2.5 * R, floorPx - 1.35 * R)))
      const y1 = Math.min(g.H, Math.ceil(cy + 2.5 * R))
      if (x1 <= x0 || y1 <= y0) return
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(x0, y0, x1 - x0, y1 - y0)
    }

    const f1 = (name: string, v: number) => {
      const loc = u[name]
      if (loc) gl.uniform1f(loc, v)
    }
    const f3 = (name: string, v: readonly number[]) => {
      const loc = u[name]
      if (loc) gl.uniform3f(loc, v[0], v[1], v[2])
    }
    const loc2 = (name: string, a: number, b: number) => {
      const loc = u[name]
      if (loc) gl.uniform2f(loc, a, b)
    }

    loc2('uRes', g.W, g.H)
    f1('uDpr', g.pr)
    f1('uTime', t % 3600)
    loc2('uC', g.cx, cy)
    f1('uR', R)
    if (u.uRot) gl.uniformMatrix3fv(u.uRot, false, rotation(this.rot, this.spin, this.spin * 0.41 + 0.5, 0.3 * Math.sin(t * 0.13)))
    f3('uBlob', [0.08 * Math.sin(t * 0.31), 0.06 * Math.cos(t * 0.23) - 0.02, 0.08 * Math.sin(t * 0.19 + 1)])
    // two-tone brand: white keeps the colours apart in light mode, the dark base in dark mode
    const pal = this.palette
    const stops: Rgb[] =
      pal.kind === 'pair'
        ? [
            pal.a,
            mixRgb(mixRgb(WHITE, pal.a, 0.06), mixRgb(this.darkBase, pal.a, 0.12), S.dark),
            pal.b,
            mixRgb(mixRgb(WHITE, pal.b, 0.06), mixRgb(this.darkBase, pal.b, 0.12), S.dark),
          ]
        : pal.stops
    f3('uPal0', stops[0])
    f3('uPal1', stops[1])
    f3('uPal2', stops[2])
    f3('uPal3', stops[3])
    f1('uSpan', 0.76)
    f1('uPair', pal.kind === 'pair' ? 1 : 0)
    f1('uSplit', 0.78)
    f1('uDark', S.dark)
    f1('uWarp', S.warp + lv * (0.28 * sp + 0.12 * li))
    f1('uTwist', S.twist + (1 - P.fill) * 2.6)
    f1('uWob', lv * (0.022 * sp + 0.008 * li) + 0.005 * th)
    f1('uGlow', S.glow * (1 + lv * (1.1 * sp + 0.6 * li)))
    f1('uHue', S.hue + 0.03 * Math.sin(t * 0.21) + 0.05 * th * Math.sin(t * 1.3))
    f1('uBright', S.bright * (1 + lv * 0.18 * sp))
    f1('uFill', P.fill)
    f1('uSheen', P.sheen)
    f1('uListen', li)
    f1('uRipple', this.ripple % 1)
    f1('uLevel', lv)
    f1('uSpeak', sp)
    f3('uRipA', this.ripAge)
    f3('uRipS', this.ripAmp)
    f3('uEq', this.eq)
    f3('uEqPh', this.eqPh.map((v) => v % TAU))
    f1('uThink', th)
    f1('uOrbR', 1.22 + (1 - th) * 0.55)
    if (th > 0.001) {
      for (let i = 0; i < 3; i++) {
        const [U, V] = orbitBasis(ORBITS[i], t)
        f3(`uOrbU${i}`, U)
        f3(`uOrbV${i}`, V)
      }
    }
    f3('uOrbHead', this.heads.map((v) => v % TAU))
    f1('uOrb', P.orb)
    f1('uEdge', P.edge)
    f1('uMorph', P.morph)
    f1('uReveal', P.reveal)
    f1('uFlash', P.flash)
    f1('uRefl', this.reflection ? 0.42 + 0.13 * S.dark : 0)
    f1('uFloor', (floorPx - cy) / R)
    if (u.uSteps) gl.uniform1i(u.uSteps, QUALITY[this.quality].steps)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** quality 'auto': lower the render resolution if the device can't keep up. */
  private adapt(real: number) {
    if (this.quality !== 'auto' || (this.p.orb < 0.5 && this.p.edge < 0.5)) return
    const pf = this.perf
    if (pf.warm < 45) {
      pf.warm++
      return
    }
    pf.n++
    pf.sum += real
    if (pf.n < 50) return
    const avg = pf.sum / pf.n
    pf.n = 0
    pf.sum = 0
    if (avg > 0.04 && this.renderScale > 0.5) {
      this.renderScale = Math.max(0.5, this.renderScale * 0.8)
      pf.warm = 20
      this.resize()
    }
  }
}
