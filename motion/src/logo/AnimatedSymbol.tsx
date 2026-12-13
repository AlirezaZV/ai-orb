import React from 'react'
import { Easing, interpolate, spring } from 'remotion'
import { BRAND, DOT_COUNT, DOT_R, HIGHLIGHT, ORB, ORB_GRADIENT, RING, SPEAKER, dotPosition } from './geometry'

/** Frame timeline of the symbol animation (30 fps). */
const TIMING = {
  ring: [0, 26] as [number, number], // a ring of light condenses onto the orb (like the app's wake-up)
  orb: 20, // the orb pops in
  sheen: [30, 60] as [number, number], // light sweeps over the glass
  dots: 40, // first participant arrives
  dotStagger: 6,
  dotDuration: 24,
  speak: 104, // the orange participant speaks
}

/** Participants arrive in this order; the speaker comes last. */
const ORDER = [0, 2, 4, 3, 1]

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

interface Props {
  frame: number
  fps: number
  /** Colour of the participants (dark on light backgrounds, white on dark). */
  ink: string
  /** Prefix for gradient, filter and clip ids (unique per SVG). */
  id: string
  /** Start radius of the wake ring, in symbol units. */
  ringFrom?: number
  /** Frame at which the speaker pulses. */
  speakAt?: number
}

/** The Smart Meeting symbol in its 100 × 100 box, animated by `frame`. Its last frames match the static logo. */
export const AnimatedSymbol: React.FC<Props> = ({ frame, fps, ink, id, ringFrom = 78, speakAt = TIMING.speak }) => {
  // 1 · wake ring
  const ringT = interpolate(frame, TIMING.ring, [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) })
  const ringR = ringFrom + (ORB.r - ringFrom) * ringT
  const ringOpacity = interpolate(frame, [0, 6, 22, 32], [0, 1, 1, 0], clamp)
  const ringWidth = interpolate(ringT, [0, 1], [3.2, 1.2])

  // 2 · the orb pops in with a flash, then a sheen crosses it
  const pop = spring({ frame: frame - TIMING.orb, fps, config: { damping: 11, stiffness: 120, mass: 0.7 } })
  const orbScale = 0.55 + 0.45 * pop
  const orbOpacity = interpolate(frame, [TIMING.orb, TIMING.orb + 5], [0, 1], clamp)
  const flash = interpolate(frame, [TIMING.orb, TIMING.orb + 4, TIMING.orb + 26], [0, 0.9, 0], clamp)
  const sheenX = interpolate(frame, TIMING.sheen, [-48, 48], { ...clamp, easing: Easing.inOut(Easing.cubic) })

  // 3 · participants spiral out from behind the orb
  const dots = Array.from({ length: DOT_COUNT }, (_, i) => {
    const start = TIMING.dots + ORDER.indexOf(i) * TIMING.dotStagger
    const t = interpolate(frame, [start, start + TIMING.dotDuration], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) })
    const grow = spring({ frame: frame - start, fps, config: { damping: 12, stiffness: 160 } })
    const pos = dotPosition(i, 8 + (RING - 8) * t, (1 - t) * -1.3)
    return { i, ...pos, r: DOT_R * grow }
  })

  // 4 · the speaker pulses and sends out rings
  const bump = (at: number) => interpolate(frame, [at, at + 5, at + 14], [0, 1, 0], clamp)
  const pulse = 1 + 0.2 * Math.max(bump(speakAt), bump(speakAt + 16))
  const speaker = dotPosition(SPEAKER)
  const ripples = [0, 9, 18].map((delay) => {
    const p = interpolate(frame, [speakAt + delay, speakAt + delay + 26], [0, 1], { ...clamp, easing: Easing.out(Easing.quad) })
    return { r: DOT_R + p * 13, opacity: p > 0 && p < 1 ? (1 - p) * 0.55 : 0 }
  })

  const h = HIGHLIGHT
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-orb`} cx={ORB_GRADIENT.cx} cy={ORB_GRADIENT.cy} r={ORB_GRADIENT.r}>
          {ORB_GRADIENT.stops.map((s) => (
            <stop key={s.offset} offset={s.offset} stopColor={s.color} />
          ))}
        </radialGradient>
        <radialGradient id={`${id}-flash`}>
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.45" stopColor="#d9f6fc" stopOpacity="0.6" />
          <stop offset="1" stopColor={BRAND.main} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-sheen`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <clipPath id={`${id}-clip`}>
          <circle cx={ORB.cx} cy={ORB.cy} r={ORB.r} />
        </clipPath>
      </defs>

      {ringOpacity > 0 && (
        <g opacity={ringOpacity} fill="none" stroke={BRAND.main}>
          <circle cx={ORB.cx} cy={ORB.cy} r={ringR} strokeWidth={ringWidth * 3} filter={`url(#${id}-glow)`} opacity={0.8} />
          <circle cx={ORB.cx} cy={ORB.cy} r={ringR} strokeWidth={ringWidth} />
        </g>
      )}

      {dots.map((d) =>
        d.r > 0.01 ? (
          <circle
            key={d.i}
            cx={d.x}
            cy={d.y}
            r={d.i === SPEAKER ? d.r * pulse : d.r}
            fill={d.i === SPEAKER ? BRAND.second : ink}
          />
        ) : null,
      )}

      {ripples.map((rp, k) =>
        rp.opacity > 0 ? (
          <circle key={k} cx={speaker.x} cy={speaker.y} r={rp.r} fill="none" stroke={BRAND.second} strokeWidth={1.4} opacity={rp.opacity} />
        ) : null,
      )}

      <g opacity={orbOpacity} transform={`translate(${ORB.cx} ${ORB.cy}) scale(${orbScale}) translate(${-ORB.cx} ${-ORB.cy})`}>
        <circle cx={ORB.cx} cy={ORB.cy} r={ORB.r} fill={`url(#${id}-orb)`} />
        <ellipse
          cx={h.cx}
          cy={h.cy}
          rx={h.rx}
          ry={h.ry}
          fill="#fff"
          opacity={h.opacity}
          transform={`rotate(${h.rotate} ${h.cx} ${h.cy})`}
        />
        <g clipPath={`url(#${id}-clip)`}>
          <rect
            x={ORB.cx + sheenX - 6}
            y={ORB.cy - 40}
            width={12}
            height={80}
            fill={`url(#${id}-sheen)`}
            transform={`rotate(32 ${ORB.cx + sheenX} ${ORB.cy})`}
          />
        </g>
      </g>

      {flash > 0 && <circle cx={ORB.cx} cy={ORB.cy} r={ORB.r * 1.9} fill={`url(#${id}-flash)`} opacity={flash} />}
    </g>
  )
}
