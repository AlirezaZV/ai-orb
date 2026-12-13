import React from 'react'
import { Composition } from 'remotion'
import { LOGO_DURATION, LogoMotion } from './LogoMotion'
import type { Background } from './logo/background'
import { SYMBOL_DURATION, SymbolMotion } from './SymbolMotion'

export const FPS = 30

const BACKGROUNDS: [string, Background][] = [
  ['', 'white'],
  ['Dark', 'dark'],
  ['Transparent', 'transparent'],
]

// Each animation is registered on white (MP4/GIF), on the brand dark (MP4) and transparent (MOV/WebM).
export const RemotionRoot: React.FC = () => (
  <>
    {BACKGROUNDS.map(([suffix, background]) => (
      <React.Fragment key={background}>
        <Composition
          id={`SmartMeetingSymbol${suffix}`}
          component={SymbolMotion}
          width={1000}
          height={1000}
          fps={FPS}
          durationInFrames={SYMBOL_DURATION}
          defaultProps={{ background }}
        />
        <Composition
          id={`SmartMeetingLogo${suffix}`}
          component={LogoMotion}
          width={1920}
          height={1080}
          fps={FPS}
          durationInFrames={LOGO_DURATION}
          defaultProps={{ background }}
        />
      </React.Fragment>
    ))}
  </>
)
