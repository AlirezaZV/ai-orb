import React from 'react'
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { AnimatedSymbol } from './logo/AnimatedSymbol'
import { backgroundColor, inkColor, mutedColor, type Background } from './logo/background'
import { BRAND } from './logo/geometry'
import wordmark from './logo/wordmark.json'

export const LOGO_DURATION = 255

const W = 1920
const H = 1080
/** Final lockup: 1160 px wide, centred. */
const K = 1160 / wordmark.width
const END = { x: (W - wordmark.width * K) / 2, y: (H - 100 * K) / 2, k: K }
/** Intro: the symbol builds large in the centre first. */
const INTRO = 4.6
const START = { x: W / 2 - 50 * INTRO, y: H / 2 - 50 * INTRO, k: INTRO }

const MOVE_AT = 118 // the symbol glides into the lockup
const NAME_AT = 128 // "S", the orange dot, then "Meet"
const SLOGAN_AT = 160 // "a Smart meeting" closes in letter by letter
const SPEAK_AT = 192 // the speaker switches on, and the dot in S.Meet pulses with it

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** Full logo: the symbol builds in the centre, glides into place, then "S.Meet" and the slogan arrive. */
export const LogoMotion: React.FC<{ background: Background }> = ({ background }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const ink = inkColor(background)
  const muted = mutedColor(background)
  const fill = (role: string) => (role === 'main' ? BRAND.main : role === 'muted' ? muted : ink)

  const move = spring({ frame: frame - MOVE_AT, fps, config: { damping: 16, stiffness: 90 } })
  const x = START.x + (END.x - START.x) * move
  const y = START.y + (END.y - START.y) * move
  const k = START.k + (END.k - START.k) * move

  // name: S at NAME_AT, the dot bounces in, then M e e t
  const nameStart = (i: number) => NAME_AT + (i === 0 ? 0 : 10 + i * 3)
  const dot = wordmark.name.dot
  const drop = spring({ frame: frame - (NAME_AT + 6), fps, config: { damping: 7, stiffness: 140, mass: 0.6 } })
  const dotVisible = frame >= NAME_AT + 6
  const dotPulse = 1 + 0.25 * Math.max(...[SPEAK_AT, SPEAK_AT + 16].map((at) => interpolate(frame, [at, at + 5, at + 14], [0, 1, 0], clamp)))

  // slogan letters start spread out and close in to their spacing
  const slogan = wordmark.slogan.glyphs
  const mid = (slogan[0].x + slogan[slogan.length - 1].x + slogan[slogan.length - 1].w) / 2

  return (
    <AbsoluteFill style={{ backgroundColor: backgroundColor(background) }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
        <g transform={`translate(${x} ${y}) scale(${k})`}>
          <AnimatedSymbol frame={frame} fps={fps} ink={ink} dark={background === 'dark'} id="logo" ringFrom={118} speakAt={SPEAK_AT} />
        </g>
        <g transform={`translate(${END.x} ${END.y}) scale(${END.k})`}>
          {wordmark.name.glyphs.map((g, i) => {
            const start = nameStart(i)
            const rise = spring({ frame: frame - start, fps, config: { damping: 14, stiffness: 150 } })
            const opacity = interpolate(frame, [start, start + 7], [0, 1], clamp)
            return opacity > 0 ? (
              <path key={i} d={g.d} fill={fill(g.role)} opacity={opacity} transform={`translate(0 ${(1 - rise) * 22})`} />
            ) : null
          })}
          {dotVisible && (
            <circle
              cx={dot.cx}
              cy={dot.cy - (1 - drop) * 46}
              r={dot.r * dotPulse}
              fill={BRAND.second}
            />
          )}
          {slogan.map((g, i) => {
            const start = SLOGAN_AT + i * 1.4
            const p = interpolate(frame, [start, start + 22], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) })
            if (p <= 0) return null
            const spread = (g.x + g.w / 2 - mid) * 0.35 * (1 - p)
            return <path key={i} d={g.d} fill={fill(g.role)} opacity={p} transform={`translate(${spread} 0)`} />
          })}
        </g>
      </svg>
    </AbsoluteFill>
  )
}
