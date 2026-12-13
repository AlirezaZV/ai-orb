// S.Meet logo geometry, shared by the static logo files (scripts/build-logo.mts) and
// the animations. The symbol lives in a 100 × 100 box: the AI orb in the centre, five
// meeting participants around it on a faint "table" ring, and the participant who is
// speaking in orange with an active-speaker ring.

export const BRAND = {
  main: '#1DA9C9',
  second: '#F35B14',
  dark: '#151522',
  white: '#FFFFFF',
} as const

/** Slogan colour on light and on dark backgrounds. */
export const MUTED = { light: '#5D6878', dark: '#9AA6B4' } as const

export const ORB = { cx: 50, cy: 50, r: 23.5 }

/** Glass orb: base gradient, bounce light, rim light and a two-part highlight. */
export const ORB_GRADIENT = {
  cx: 0.36,
  cy: 0.3,
  r: 0.82,
  stops: [
    { offset: 0, color: '#B4F0F9' },
    { offset: 0.42, color: BRAND.main },
    { offset: 0.82, color: '#137E9C' },
    { offset: 1, color: '#0E6580' },
  ],
} as const
export const BOUNCE = { cx: 52, cy: 66, rx: 17, ry: 8, color: '#8BE4F3', opacity: 0.75 }
export const RIM = { inset: 0.8, width: 1.4 }
export const HIGHLIGHT = { cx: 41, cy: 38.5, rx: 7.6, ry: 4.4, rotate: -35, opacity: 0.62 }
export const GLINT = { cx: 48.8, cy: 33.2, r: 1.35, opacity: 0.55 }

/** Participants. */
export const RING = 40
export const DOT_R = 6
export const SPEAKER = 1
export const SPEAKER_R = 6.8
export const HALO = { r: 10.6, width: 1.5, opacity: 0.45 }
export const DOT_COUNT = 5

/** The table ring between participants: gaps around each dot (in ring units). */
export const TABLE = { width: 1.7, opacityLight: 0.5, opacityDark: 0.6, gap: 10.5, speakerGap: 15.5 }

export const dotAngle = (i: number) => ((-90 + i * (360 / DOT_COUNT)) * Math.PI) / 180

export const dotPosition = (i: number, ring = RING, extraAngle = 0) => ({
  x: ORB.cx + ring * Math.cos(dotAngle(i) + extraAngle),
  y: ORB.cy + ring * Math.sin(dotAngle(i) + extraAngle),
})

/** Arc of the table ring from participant i to participant i + 1 (clockwise). */
export function tableArc(i: number) {
  const j = (i + 1) % DOT_COUNT
  const gap = (k: number) => (k === SPEAKER ? TABLE.speakerGap : TABLE.gap) / RING
  const a1 = dotAngle(i) + gap(i)
  const a2 = dotAngle(i) + (2 * Math.PI) / DOT_COUNT - gap(j)
  const p = (a: number) => `${(ORB.cx + RING * Math.cos(a)).toFixed(2)} ${(ORB.cy + RING * Math.sin(a)).toFixed(2)}`
  return `M${p(a1)}A${RING} ${RING} 0 0 1 ${p(a2)}`
}

/** Wordmark "S.Meet" and slogan "a Smart meeting" (outlines generated into wordmark.json). */
export const TYPE = {
  name: 'S.Meet',
  slogan: ['a ', 'Smart', ' meeting'] as const,
  nameTracking: -0.015, // em
  sloganTracking: 0.05, // em
  dotScale: 1.15, // the orange period, relative to the font's own period
} as const
