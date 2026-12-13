import React from 'react'
import { Easing, interpolate, spring } from 'remotion'
import {
  BOUNCE,
  BRAND,
  DOT_COUNT,
  DOT_R,
  GLINT,
  HALO,
  HIGHLIGHT,
  ORB,
  ORB_GRADIENT,
  RIM,
  RING,
  SPEAKER,
  SPEAKER_R,
  TABLE,
  dotPosition,
  tableArc,
} from './geometry'

/** Frame timeline of the symbol (30 fps). */
const T = {
  ring: [0, 28] as [number, number], // a ring of light closes in on the centre (like the app waking up)
  orb: 24, // it collapses into a seed of light and the orb grows out of it
  swirl: [32, 74] as [number, number], // liquid light swirls inside the glass
  glass: [38, 62] as [number, number], // rim light and highlight appear
  glint: 62, // a sparkle on the glass
  sheen: [46, 76] as [number, number], // a sheen sweeps across
  dots: 56, // participants arrive, one every few frames
  dotStagger: 7,
  dotDuration: 26,
  table: 92, // the table ring draws on between them
}

/** Default moment the speaker switches on. */
export const SPEAK_AT = 128

/** Participants arrive in this order; the speaker comes last. */
const ORDER = [0, 2, 4, 3, 1]
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const ease = (from: number, to: number, frame: number, fn = Easing.inOut(Easing.cubic)) =>
  interpolate(frame, [from, to], [0, 1], { ...clamp, easing: fn })

interface Props {
  frame: number
  fps: number
  /** Participant colour: dark on light backgrounds, white on dark. */
  ink: string
  /** Dark background (brighter table ring). */
  dark: boolean
  /** Prefix for gradient, filter and clip ids (unique per SVG). */
  id: string
  /** Start radius of the wake ring, in symbol units. */
  ringFrom?: number
  /** Frame at which the speaker switches on. */
  speakAt?: number
}

/** The S.Meet symbol in its 100 × 100 box, animated by `frame`. The last frames match the static logo exactly. */
export const AnimatedSymbol: React.FC<Props> = ({ frame: f, fps, ink, dark, id, ringFrom = 80, speakAt = SPEAK_AT }) => {
  const c = ORB.cx
  const cy = ORB.cy

  // 1 · wake ring closing in, with a short orange comet running along it
  const ringT = ease(T.ring[0], T.ring[1], f)
  const ringR = ringFrom + (2.5 - ringFrom) * ringT
  const ringOpacity = interpolate(f, [0, 6, 22, 30], [0, 1, 1, 0], clamp)
  const ringWidth = interpolate(ringT, [0, 1], [3.2, 1])
  const comet = -Math.PI / 2 + f * 0.2
  const arcPoint = (a: number) => `${c + ringR * Math.cos(a)} ${cy + ringR * Math.sin(a)}`

  // 2 · seed of light → the orb grows out of it, white-hot at first
  const seed = interpolate(f, [18, 25, 34], [0, 1, 0], clamp)
  const grow = spring({ frame: f - T.orb, fps, config: { damping: 12, stiffness: 110, mass: 0.8 } })
  const orbOpacity = interpolate(f, [T.orb, T.orb + 4], [0, 1], clamp)
  const hot = interpolate(f, [T.orb, T.orb + 8, T.orb + 34], [0, 0.85, 0], clamp)
  const flash = interpolate(f, [T.orb, T.orb + 5, T.orb + 30], [0, 0.7, 0], clamp)

  // 3 · liquid swirl, glass details, sparkle and sheen
  const swirl = interpolate(f, [T.swirl[0], T.swirl[0] + 8, T.swirl[1] - 10, T.swirl[1]], [0, 1, 1, 0], clamp)
  const glass = ease(T.glass[0], T.glass[1], f)
  const sparkle = interpolate(f, [T.glint, T.glint + 6, T.glint + 16], [0, 1, 0], clamp)
  const sheenX = interpolate(f, T.sheen, [-48, 48], { ...clamp, easing: Easing.inOut(Easing.cubic) })

  // 4 · participants spiral out from behind the orb, leaving short light trails
  const path = (i: number, t: number) => dotPosition(i, 8 + (RING - 8) * t, (1 - t) * -1.4)
  const dots = Array.from({ length: DOT_COUNT }, (_, i) => {
    const start = T.dots + ORDER.indexOf(i) * T.dotStagger
    const t = ease(start, start + T.dotDuration, f, Easing.out(Easing.cubic))
    const size = spring({ frame: f - start, fps, config: { damping: 11, stiffness: 150 } })
    const r = (i === SPEAKER ? SPEAKER_R : DOT_R) * size
    const trail =
      t > 0 && t < 1
        ? [1, 2, 3, 4, 5].map((k) => ({ ...path(i, Math.max(0, t - k * 0.055)), r: r * (1 - k * 0.14), o: (1 - k / 6) * 0.35 * (1 - t) }))
        : []
    return { i, ...path(i, t), r, trail }
  })

  // 5 · the table ring connects them
  const table = Array.from({ length: DOT_COUNT }, (_, i) => ease(T.table + i * 3, T.table + i * 3 + 22, f))

  // 6 · the speaker switches on: active ring, pulses, ripples; the orb glows back
  const bump = (at: number) => interpolate(f, [at, at + 5, at + 14], [0, 1, 0], clamp)
  const pulse = 1 + 0.2 * Math.max(bump(speakAt), bump(speakAt + 16))
  const halo = spring({ frame: f - speakAt, fps, config: { damping: 10, stiffness: 120 } })
  const haloOpacity = interpolate(f, [speakAt, speakAt + 8], [0, HALO.opacity], clamp)
  const ripples = [0, 9, 18].map((delay) => {
    const p = ease(speakAt + delay, speakAt + delay + 28, f, Easing.out(Easing.quad))
    return { r: SPEAKER_R + p * 14, o: p > 0 && p < 1 ? (1 - p) * 0.55 : 0 }
  })
  const answer = interpolate(f, [speakAt + 4, speakAt + 12, speakAt + 36], [0, 0.55, 0], clamp)
  const sp = dotPosition(SPEAKER)

  // rim light as a full-circle path starting at the upper left, so it draws on from there
  const rr = ORB.r - RIM.inset
  const ra = (-150 * Math.PI) / 180
  const rimPath = `M${c + rr * Math.cos(ra)} ${cy + rr * Math.sin(ra)}A${rr} ${rr} 0 1 1 ${c - rr * Math.cos(ra)} ${cy - rr * Math.sin(ra)}A${rr} ${rr} 0 1 1 ${c + rr * Math.cos(ra)} ${cy + rr * Math.sin(ra)}`

  const h = HIGHLIGHT
  return (
    <g>
      <defs>
        <radialGradient id={`${id}o`} cx={ORB_GRADIENT.cx} cy={ORB_GRADIENT.cy} r={ORB_GRADIENT.r}>
          {ORB_GRADIENT.stops.map((s) => (
            <stop key={s.offset} offset={s.offset} stopColor={s.color} />
          ))}
        </radialGradient>
        <radialGradient id={`${id}b`}>
          <stop offset="0" stopColor={BOUNCE.color} stopOpacity={BOUNCE.opacity} />
          <stop offset="1" stopColor={BOUNCE.color} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}r`} x1="0.15" y1="0.1" x2="0.85" y2="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.18" />
        </linearGradient>
        <radialGradient id={`${id}f`}>
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.45" stopColor="#d9f6fc" stopOpacity="0.6" />
          <stop offset="1" stopColor={BRAND.main} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}g`}>
          <stop offset="0.45" stopColor={BRAND.main} stopOpacity="0.7" />
          <stop offset="1" stopColor={BRAND.main} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}s`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}blur`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <clipPath id={`${id}c`}>
          <circle cx={c} cy={cy} r={ORB.r} />
        </clipPath>
      </defs>

      {/* wake ring + comet */}
      {ringOpacity > 0 && (
        <g opacity={ringOpacity} fill="none" strokeLinecap="round">
          <circle cx={c} cy={cy} r={ringR} stroke={BRAND.main} strokeWidth={ringWidth * 3} filter={`url(#${id}blur)`} opacity={0.8} />
          <circle cx={c} cy={cy} r={ringR} stroke={BRAND.main} strokeWidth={ringWidth} />
          {ringR > 8 && (
            <path d={`M${arcPoint(comet)}A${ringR} ${ringR} 0 0 1 ${arcPoint(comet + 0.55)}`} stroke={BRAND.second} strokeWidth={ringWidth * 1.4} />
          )}
        </g>
      )}
      {seed > 0 && (
        <g opacity={seed}>
          <circle cx={c} cy={cy} r={7} fill={BRAND.main} filter={`url(#${id}blur)`} />
          <circle cx={c} cy={cy} r={3.2} fill="#fff" />
        </g>
      )}

      {/* the orb answers the speaker with a glow */}
      {answer > 0 && <circle cx={c} cy={cy} r={ORB.r * 1.9} fill={`url(#${id}g)`} opacity={answer} />}

      {/* table ring */}
      <g fill="none" stroke={BRAND.main} strokeWidth={TABLE.width} strokeLinecap="round" opacity={dark ? TABLE.opacityDark : TABLE.opacityLight}>
        {table.map((p, i) =>
          p > 0 ? <path key={i} d={tableArc(i)} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p} /> : null,
        )}
      </g>

      {/* participants and their trails */}
      {dots.flatMap((d) =>
        d.trail.map((g, k) => (
          <circle key={`${d.i}-${k}`} cx={g.x} cy={g.y} r={Math.max(g.r, 0)} fill={d.i === SPEAKER ? BRAND.second : ink} opacity={g.o} />
        )),
      )}
      {dots.map((d) =>
        d.i === SPEAKER || d.r <= 0.01 ? null : <circle key={d.i} cx={d.x} cy={d.y} r={d.r} fill={ink} />,
      )}

      {/* speaker: active ring, ripples, dot */}
      {haloOpacity > 0 && (
        <circle cx={sp.x} cy={sp.y} r={HALO.r * (0.4 + 0.6 * halo)} fill="none" stroke={BRAND.second} strokeWidth={HALO.width} opacity={haloOpacity} />
      )}
      {ripples.map((rp, k) =>
        rp.o > 0 ? <circle key={k} cx={sp.x} cy={sp.y} r={rp.r} fill="none" stroke={BRAND.second} strokeWidth={1.4} opacity={rp.o} /> : null,
      )}
      {dots[SPEAKER].r > 0.01 && <circle cx={dots[SPEAKER].x} cy={dots[SPEAKER].y} r={dots[SPEAKER].r * pulse} fill={BRAND.second} />}

      {/* the orb */}
      <g opacity={orbOpacity} transform={`translate(${c} ${cy}) scale(${Math.max(grow, 0.001)}) translate(${-c} ${-cy})`}>
        <circle cx={c} cy={cy} r={ORB.r} fill={`url(#${id}o)`} />
        <ellipse cx={BOUNCE.cx} cy={BOUNCE.cy} rx={BOUNCE.rx} ry={BOUNCE.ry} fill={`url(#${id}b)`} clipPath={`url(#${id}c)`} />
        <g clipPath={`url(#${id}c)`}>
          {swirl > 0 && (
            <g fill="none" stroke="#fff" strokeLinecap="round" opacity={swirl}>
              <path
                d={`M${c + 15 * Math.cos(f * 0.16)} ${cy + 15 * Math.sin(f * 0.16)}A15 15 0 0 1 ${c + 15 * Math.cos(f * 0.16 + 2.2)} ${cy + 15 * Math.sin(f * 0.16 + 2.2)}`}
                strokeWidth={2.6}
                opacity={0.55}
              />
              <path
                d={`M${c + 8.5 * Math.cos(1 - f * 0.22)} ${cy + 8.5 * Math.sin(1 - f * 0.22)}A8.5 8.5 0 0 1 ${c + 8.5 * Math.cos(2.8 - f * 0.22)} ${cy + 8.5 * Math.sin(2.8 - f * 0.22)}`}
                strokeWidth={2}
                opacity={0.45}
              />
            </g>
          )}
          {hot > 0 && <circle cx={c} cy={cy} r={ORB.r} fill="#fff" opacity={hot} />}
          <rect
            x={c + sheenX - 6}
            y={cy - 40}
            width={12}
            height={80}
            fill={`url(#${id}s)`}
            transform={`rotate(32 ${c + sheenX} ${cy})`}
          />
        </g>
        <path
          d={rimPath}
          fill="none"
          stroke={`url(#${id}r)`}
          strokeWidth={RIM.width}
          pathLength={1}
          strokeDasharray="1"
          strokeDashoffset={1 - glass}
        />
        <ellipse cx={h.cx} cy={h.cy} rx={h.rx} ry={h.ry} fill="#fff" opacity={h.opacity * glass} transform={`rotate(${h.rotate} ${h.cx} ${h.cy})`} />
        <circle cx={GLINT.cx} cy={GLINT.cy} r={GLINT.r} fill="#fff" opacity={GLINT.opacity * glass} />
        {sparkle > 0 && (
          <g transform={`translate(${GLINT.cx} ${GLINT.cy}) rotate(${f * 2}) scale(${sparkle})`} stroke="#fff" strokeLinecap="round" strokeWidth={0.9}>
            <path d="M-5 0H5M0 -5V5" />
          </g>
        )}
      </g>

      {flash > 0 && <circle cx={c} cy={cy} r={ORB.r * 2} fill={`url(#${id}f)`} opacity={flash} />}
    </g>
  )
}
