import React from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { AnimatedSymbol } from './logo/AnimatedSymbol'
import { backgroundColor, inkColor, type Background } from './logo/background'

export const SYMBOL_DURATION = 180

/** Symbol only: the symbol fills 60% of a square frame. */
export const SymbolMotion: React.FC<{ background: Background }> = ({ background }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  return (
    <AbsoluteFill style={{ backgroundColor: backgroundColor(background) }}>
      <svg viewBox="-33.333 -33.333 166.667 166.667" width="100%" height="100%">
        <AnimatedSymbol frame={frame} fps={fps} ink={inkColor(background)} dark={background === 'dark'} id="sym" />
      </svg>
    </AbsoluteFill>
  )
}
