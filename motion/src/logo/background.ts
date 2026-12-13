import { BRAND } from './geometry'

export type Background = 'white' | 'dark' | 'transparent'

export const backgroundColor = (bg: Background) => (bg === 'white' ? BRAND.white : bg === 'dark' ? BRAND.dark : undefined)

/** Participants and "Meeting" are dark on light backgrounds (and on transparent ones), white on dark. */
export const inkColor = (bg: Background) => (bg === 'dark' ? BRAND.white : BRAND.dark)
