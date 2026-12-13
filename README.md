# ai-orb

A glowing 3D voice-assistant orb, built as a Vite + React + TypeScript app. It's a glass sphere with liquid light inside, with light and dark themes and an animation for every step of a conversation: waking up, listening, thinking and answering.

It is UI only. Answers are canned and the voice levels are simulated. The orb is ready to be driven by a real assistant later (see [Connecting a real assistant](#connecting-a-real-assistant)).

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5199 in Chrome, Edge, Firefox or Safari.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-checks, then builds static files into `dist/` |
| `npm run preview` | Serves the built `dist/` |
| `npm run typecheck` / `npm run lint` | TypeScript / oxlint |

The build uses relative paths, so `dist/` can be hosted from any folder or sub-path, GitHub Pages included.

## What you can do in the app

- **Wake** it with the power button, Space, or a click anywhere.
- **Type a question** and press Enter. The orb thinks, then answers with a streamed caption.
- **Tap the mic** to "talk". A simulated question is heard, then answered.
- **Demo** plays a scripted two-turn conversation.
- The chips at the top show each state on its own, and you can switch between light, dark and auto themes.

Shortcuts: **Space** talk · **/** type · **1–4** states · **D** demo · **T** theme · **Esc** sleep.

## The animations

| Moment | What the sphere does |
| --- | --- |
| Wake up | Light sweeps in from the bottom and runs around the screen edges, condenses into a ring, and blooms into an **empty glass sphere**. Liquid light then **swirls in and fills it** while a sheen of light passes over the glass. |
| Idle | Slow churning liquid, gentle floating and breathing. |
| Listening | Slightly larger and more cyan. Faint rings are drawn in towards the sphere and brighten with the incoming voice. |
| Thinking | A small inhale, then the sphere turns more violet and the liquid twists into a fast vortex. **Three comets on tilted 3D orbits** circle it, passing behind and in front of the glass. |
| Answering | Starts with a **sheen sweep and a little bounce**. Then the sphere pulses with the voice: it swells, the liquid churns, the glow reaches out in lobes that follow three voice bands, and a **ring of light leaves the sphere on each syllable**. |
| Sleep | The liquid drains, the glass folds into a ring, and the ring expands back out to the screen edges and fades. |

Everything is drawn by a single WebGL fragment shader in [src/orb/shader.ts](src/orb/shader.ts).

## Project structure

```
src/
  orb/                  ← the reusable orb (copy this folder into other projects)
    Orb.tsx             React component <Orb>
    engine.ts           framework-free renderer + state machine (OrbEngine)
    shader.ts           GLSL shader
    orb.css             component styles (backgrounds, fallback)
    index.ts            exports
  assistant/
    useAssistant.ts     fake assistant: listening → thinking → answering
    replies.ts          canned answers, demo script, sample questions
  components/           top bar, captions, composer, icons
  App.tsx               the full-screen assistant screen
  app.css               app styles (follow the orb's light/dark theme)
```

## Using the orb in another React project

Copy `src/orb/` into the project. It has no dependencies besides React 18 or 19.

```tsx
import { useRef } from 'react'
import { Orb, type OrbHandle } from './orb'

export function Assistant() {
  const orb = useRef<OrbHandle>(null)

  return (
    <Orb ref={orb} theme="auto" style={{ position: 'fixed', inset: 0 }}>
      {/* children render on top of the orb */}
      <button onClick={() => orb.current?.wake('listening')}>Wake</button>
    </Orb>
  )
}
```

You can drive it with the ref: `wake()`, `setState('thinking')`, `setState('speaking')`, `sleep()`. All of them return promises that resolve when the wake or sleep animation finishes. Or pass a controlled `state` prop instead. Moving from `sleeping` to any other state plays the wake animation, and moving back plays the sleep animation.

In Next.js, put it in a `'use client'` component.

### Props

| Prop | Type | Default |
| --- | --- | --- |
| `state` | `'sleeping' \| 'idle' \| 'listening' \| 'thinking' \| 'speaking'` | uncontrolled |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'auto'` |
| `colors` | 1–4 hex colours (string or array). Neighbouring hues blend best. | cyan · blue · violet · magenta |
| `orbSize` | orb radius in CSS px | responsive (48–230) |
| `orbY` | vertical centre, 0–1 of the element's height | `0.42` |
| `quality` | `'auto' \| 'high' \| 'medium' \| 'low'` | `'auto'` (lowers resolution on slow devices) |
| `reflection` | floor reflection | `true` |
| `background` | built-in light/dark gradient | `true` |
| `onStateChange` | `({ state, phase }) => void`, where phase is `sleeping \| waking \| awake \| falling-asleep` | |

Any other `div` props (`className`, `style`, `data-*`, events) go to the root element.

The handle (`ref`) also exposes `state`, `phase`, `level` (current voice level 0–1), `bounds` (orb centre and radius in px) and `engine`.

### Styling

- Override the backgrounds with `--orb-bg-light` and `--orb-bg-dark`.
- The root gets `data-theme="light|dark"`, which is the resolved theme, so your overlay can follow it.
- The root also gets `--orb-cx`, `--orb-cy` and `--orb-r`, so overlay content can line up with the sphere, for example `top: calc(var(--orb-cy) + var(--orb-r) * 1.7)`.

## Connecting a real assistant

| Assistant event | Orb |
| --- | --- |
| wake word or button | `orb.wake('listening')` |
| user is talking (microphone open) | `setState('listening')` and `setLevel(micLevel)` |
| request sent, waiting for the model | `setState('thinking')` |
| reply audio playing | `setState('speaking')` and `setLevel(ttsLevel)` |
| conversation over | `orb.sleep()` or `setState('idle')` |

To get a level from a microphone `MediaStream` or a playing `<audio>` element:

```ts
function followAudio(orb: OrbHandle, source: AudioNode) {
  const analyser = source.context.createAnalyser()
  analyser.fftSize = 512
  source.connect(analyser)
  const data = new Uint8Array(analyser.fftSize)
  let raf = 0
  const tick = () => {
    analyser.getByteTimeDomainData(data)
    let sum = 0
    for (const v of data) sum += ((v - 128) / 128) ** 2
    orb.setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4)) // RMS, boosted
    raf = requestAnimationFrame(tick)
  }
  tick()
  return () => {
    cancelAnimationFrame(raf)
    orb.setLevel(null) // back to the simulated voice
  }
}
```

The canned answers live in [src/assistant/replies.ts](src/assistant/replies.ts), and the flow in [src/assistant/useAssistant.ts](src/assistant/useAssistant.ts) is where a real API call would go.

## Tips

- In dev, `window.__orb` is the engine. Run `__orb.timeScale = 0.2` in the console to watch any animation in slow motion.
- Only the area around the sphere is shaded, except during the wake and sleep animations. Nothing renders while it sleeps, while the tab is hidden, or while it's off screen.
- `prefers-reduced-motion` gets a simple fade instead of the edge sweep, and slower motion overall.
- It uses WebGL 1, so it works in all current browsers, mobile included. Without WebGL it falls back to a CSS gradient orb.
- If `npm run dev` on Windows fails with `Cannot find module @rollup/rollup-win32-…`, delete `node_modules` and `package-lock.json`, then run `npm install` again. npm sometimes skips native packages from a lockfile made on another OS.
- The earlier single-file Web Component version (`<ai-orb>`, no build step) is in this repo's first commit.
