import React from 'react'
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { AnimatedSymbol } from './logo/AnimatedSymbol'
import { BRAND, LOCKUP_GAP } from './logo/geometry'
import wordmark from './logo/wordmark.json'
import { backgroundColor, inkColor, type Background } from './logo/background'

export const LOGO_DURATION = 225

const W = 1920
const H = 1080
/** Final lockup: 1300 px wide, centred. */
const LOCKUP_W = 100 + LOCKUP_GAP + wordmark.width
const K = 1300 / LOCKUP_W
const END = { x: (W - LOCKUP_W * K) / 2, y: (H - 100 * K) / 2, k: K }
/** Intro: the symbol builds big in the centre first. */
const START = { x: W / 2 - 50 * 3.6, y: H / 2 - 50 * 3.6, k: 3.6 }

const MOVE_AT = 98
const LETTERS_AT = 110
const LETTER_STAGGER = 2.2

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** Full logo: the symbol builds in the centre, slides into the lockup, and the name rises in letter by letter. */
export const LogoMotion: React.FC<{ background: Background }> = ({ background }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const ink = inkColor(background)

  const move = spring({ frame: frame - MOVE_AT, fps, config: { damping: 16, stiffness: 90 } })
  const x = START.x + (END.x - START.x) * move
  const y = START.y + (END.y - START.y) * move
  const k = START.k + (END.k - START.k) * move

  return (
    <AbsoluteFill style={{ backgroundColor: backgroundColor(background) }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
        <g transform={`translate(${x} ${y}) scale(${k})`}>
          <AnimatedSymbol frame={frame} fps={fps} ink={ink} id="logo" ringFrom={140} speakAt={168} />
        </g>
        <g transform={`translate(${END.x} ${END.y}) scale(${END.k}) translate(${100 + LOCKUP_GAP} 0)`}>
          {wordmark.glyphs.map((g, i) => {
            const start = LETTERS_AT + i * LETTER_STAGGER
            const rise = spring({ frame: frame - start, fps, config: { damping: 14, stiffness: 150 } })
            const opacity = interpolate(frame, [start, start + 8], [0, 1], clamp)
            if (opacity <= 0) return null
            return (
              <path
                key={i}
                d={g.d}
                fill={g.word === 0 ? BRAND.main : ink}
                opacity={opacity}
                transform={`translate(0 ${(1 - rise) * 24})`}
              />
            )
          })}
        </g>
      </svg>
    </AbsoluteFill>
  )
}
