// Smart Meeting logo geometry, shared by the static logo files (scripts/build-logo.mts)
// and the animations. The symbol lives in a 100 × 100 box: the AI orb in the centre,
// with five meeting participants around it. The orange one is the person speaking.

export const BRAND = {
  main: '#1DA9C9',
  second: '#F35B14',
  dark: '#151522',
  white: '#FFFFFF',
} as const

export const ORB = { cx: 50, cy: 50, r: 23 }

/** Radial gradient of the orb (objectBoundingBox units). */
export const ORB_GRADIENT = {
  cx: 0.38,
  cy: 0.32,
  r: 0.78,
  stops: [
    { offset: 0, color: '#9BE6F4' },
    { offset: 0.48, color: BRAND.main },
    { offset: 1, color: '#11758F' },
  ],
} as const

/** Glass highlight on the orb. */
export const HIGHLIGHT = { cx: 41.5, cy: 40, rx: 7, ry: 4.2, rotate: -35, opacity: 0.55 }

/** Participants: distance from the centre, dot radius, and which one is speaking. */
export const RING = 40
export const DOT_R = 6.2
export const DOT_COUNT = 5
export const SPEAKER = 1

export const dotAngle = (i: number) => ((-90 + i * (360 / DOT_COUNT)) * Math.PI) / 180

export const dotPosition = (i: number, ring = RING, extraAngle = 0) => ({
  x: ORB.cx + ring * Math.cos(dotAngle(i) + extraAngle),
  y: ORB.cy + ring * Math.sin(dotAngle(i) + extraAngle),
})

/** Lockup: the symbol, a gap, then the wordmark (outlines in wordmark.json). */
export const LOCKUP_GAP = 16
