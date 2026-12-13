import { BRAND, MUTED } from './geometry'

export type Background = 'white' | 'dark' | 'transparent'

export const backgroundColor = (bg: Background) => (bg === 'white' ? BRAND.white : bg === 'dark' ? BRAND.dark : undefined)

/** Participants and "Meet" are dark on light backgrounds (and on transparent ones), white on dark. */
export const inkColor = (bg: Background) => (bg === 'dark' ? BRAND.white : BRAND.dark)

/** Slogan grey. */
export const mutedColor = (bg: Background) => (bg === 'dark' ? MUTED.dark : MUTED.light)
