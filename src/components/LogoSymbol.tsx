import { useId, type SVGProps } from 'react'

// The Smart Meeting symbol: the AI orb with five meeting participants around it.
// Same geometry as motion/src/logo/geometry.ts. Participants use currentColor; the speaker is orange.
const PARTICIPANTS = [
  [50, 10],
  [88.04, 37.64],
  [73.51, 82.36],
  [26.49, 82.36],
  [11.96, 37.64],
] as const
const SPEAKER = 1

export function LogoSymbol(props: SVGProps<SVGSVGElement>) {
  const id = `orb-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" {...props}>
      <defs>
        <radialGradient id={id} cx="0.38" cy="0.32" r="0.78">
          <stop offset="0" stopColor="#9BE6F4" />
          <stop offset="0.48" stopColor="#1DA9C9" />
          <stop offset="1" stopColor="#11758F" />
        </radialGradient>
      </defs>
      {PARTICIPANTS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={6.2} fill={i === SPEAKER ? '#F35B14' : 'currentColor'} />
      ))}
      <circle cx="50" cy="50" r="23" fill={`url(#${id})`} />
      <ellipse cx="41.5" cy="40" rx="7" ry="4.2" fill="#fff" opacity="0.55" transform="rotate(-35 41.5 40)" />
    </svg>
  )
}
