# ai-orb

A glowing 3D voice-assistant orb for web projects: a glass sphere with liquid light inside, light and dark themes, and a wake animation where light runs around the screen edges and condenses into the sphere.

It is UI only. The listening and speaking audio levels are simulated until you feed it real ones (see [Connecting real audio later](#connecting-real-audio-later)).

- One file, no dependencies: a Web Component (`<ai-orb>`) rendered with a single WebGL shader
- Works in plain HTML, React 18/19, Next.js, Vite, Vue, and anything else that renders HTML
- States: `sleeping` → wake animation → `idle` · `listening` · `thinking` · `speaking`
- Light, dark, or `auto` (follows the OS), with a smooth crossfade between them

## Files

| File | What it is |
| --- | --- |
| `ai-orb.js` | The component. This is the only file you need. |
| `ai-orb.d.ts` | TypeScript types for the element. |
| `AIOrb.tsx` | React/Next.js wrapper (optional). |
| `index.html` | Full-screen demo with simulated states, captions and a scripted conversation. |

## Run the demo

```bash
cd ai-orb && python3 -m http.server 5199
```

Open http://localhost:5199. (ES modules don't load from `file://`, so it needs a local server.)

Controls: **Space** wakes the orb, then toggles listen/idle · **1–4** idle / listen / think / speak · **D** scripted demo · **T** theme · **Esc** sleep. Clicking the orb works too.

## What each state looks like

| State | Look |
| --- | --- |
| `sleeping` | Nothing is drawn and the render loop stops (zero GPU cost). |
| wake (animation) | A glow sweeps in from the bottom-centre and runs around the screen edges, contracts into a ring at the centre, then blooms into the sphere. |
| `idle` | Slow churning liquid with a gentle float and breathing. |
| `listening` | Slightly larger and cooler (more cyan). Faint rings are drawn in towards the sphere and brighten with the incoming voice level. |
| `thinking` | Slightly smaller and more violet. The liquid swirls into a vortex and two comets orbit the rim. |
| `speaking` | Pulses with the voice level: scale, glow, liquid turbulence and a slight wobble of the silhouette. |
| sleep (animation) | The sphere collapses into a ring, which expands back out to the screen edges and fades. |

## Plain HTML

```html
<script type="module" src="/ai-orb.js"></script>

<ai-orb id="orb" theme="auto" style="position: fixed; inset: 0"></ai-orb>

<script type="module">
  const orb = document.getElementById('orb');
  await orb.wake('listening');   // edge glow → sphere, then listening
  orb.state = 'thinking';
  orb.state = 'speaking';
  await orb.sleep();
</script>
```

Give the element a size. By default it has a 280px minimum height and fills its width. The wake glow runs around the element's own edges, so for the "around the screen" effect make it cover the viewport, as above.

## React / Next.js

Copy `ai-orb.js`, `ai-orb.d.ts` and `AIOrb.tsx` into one folder, for example `src/components/ai-orb/`.

```tsx
'use client';
import { useRef, useState } from 'react';
import { AIOrb, type AIOrbHandle, type AIOrbState } from '@/components/ai-orb/AIOrb';

export default function Assistant() {
  const [state, setState] = useState<AIOrbState>('sleeping');

  return (
    <AIOrb state={state} theme="auto" style={{ position: 'fixed', inset: 0 }}>
      {/* children render on top of the orb */}
      <button onClick={() => setState('listening')}>Talk</button>
    </AIOrb>
  );
}
```

Changing `state` from `sleeping` to anything else plays the wake animation, and changing it back plays the sleep animation. If you'd rather drive the orb imperatively, leave `state` undefined and use the ref:

```tsx
const orb = useRef<AIOrbHandle>(null);
<AIOrb ref={orb} onStateChange={({ state, phase }) => console.log(state, phase)} />;
orb.current?.wake('listening');
orb.current?.sleep();
```

The wrapper loads the element only in the browser, so it is safe with SSR. It has been tested with React 18.3 and 19.0, and typechecks against `@types/react` 18 and 19.

## API

### Attributes and properties

| Attribute | Property | Values | Default |
| --- | --- | --- | --- |
| `state` | `state` | `sleeping` `idle` `listening` `thinking` `speaking` | `sleeping` |
| `theme` | `theme` | `light` `dark` `auto` | `auto` |
| `colors` | | 1–4 hex colours, space or comma separated. Neighbouring hues blend best; opposite hues (yellow + violet) mix to grey inside the liquid. | `#25e2f4 #3d7ff8 #8a4df6 #e341d6` |
| `orb-size` | | orb radius in CSS px | responsive (48–230px) |
| `orb-y` | | vertical centre, `0`–`1` (or a percentage) | `0.42` |
| `quality` | | `auto` `high` `medium` `low` | `auto` |
| `reflection` | | `off` hides the floor reflection | on |
| `background` | | `none` removes the built-in gradient | on |
| `autowake` | | wake on first connect; the value is the state to land in | off |

If the markup already says `state="listening"` (or any other awake state), the orb appears without the wake animation.

Read-only properties: `phase` (`sleeping` · `waking` · `awake` · `falling-asleep`), `resolvedTheme`, `level` (current audio level 0–1), and `orbBounds` (`{ x, y, r }` in CSS px). `timeScale` slows every animation down, which helps while you're designing (for example `orb.timeScale = 0.2`).

### Methods

| Method | Description |
| --- | --- |
| `wake(next = 'listening')` | Plays the wake animation if the orb is asleep, then settles into `next`. Resolves when it finishes. |
| `sleep()` | Plays the sleep animation. Resolves when it finishes. |
| `setLevel(value \| null)` | Feeds a real audio level from 0 to 1. Call it every frame. `null` switches back to the simulated voice. |

### Events

`statechange` fires whenever `state` or `phase` changes, with `detail: { state, phase }`.

### Styling

- `--ai-orb-bg-light` and `--ai-orb-bg-dark` set the background gradients, for example `ai-orb { --ai-orb-bg-dark: #000; }`.
- While the element is mounted it sets `--ai-orb-cx`, `--ai-orb-cy` and `--ai-orb-r` on itself, so overlay content can line up with the orb, for example `top: calc(var(--ai-orb-cy) + var(--ai-orb-r) * 1.9)`.
- It also sets a `resolved-theme="light|dark"` attribute you can style against: `ai-orb[resolved-theme="dark"] .caption { … }`.
- Parts: `::part(canvas)`, `::part(background)`, `::part(background-dark)`.

## Connecting real audio later

When you wire up a real assistant:

| Assistant event | Orb |
| --- | --- |
| wake word or button | `orb.wake('listening')` |
| user is talking (microphone open) | `state = 'listening'` and `setLevel(micLevel)` |
| request sent, waiting for the model | `state = 'thinking'` |
| text-to-speech playing | `state = 'speaking'` and `setLevel(ttsLevel)` |
| conversation over | `orb.sleep()` or `state = 'idle'` |

You can get a level from any `MediaStream` (microphone) or `<audio>` element (text-to-speech output) like this:

```js
function followAudio(orb, source /* MediaStreamAudioSourceNode | MediaElementAudioSourceNode */) {
  const analyser = source.context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  let raf;
  (function tick() {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += ((v - 128) / 128) ** 2;
    orb.setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4)); // RMS, boosted
    raf = requestAnimationFrame(tick);
  })();
  return () => { cancelAnimationFrame(raf); orb.setLevel(null); };
}
```

## Performance and support

- Outside the wake/sleep animation, only the area around the orb is shaded. The rest of the canvas is skipped, and nothing renders while the orb sleeps, the tab is hidden, or the element is off screen.
- `quality="auto"` lowers the render resolution if frames get slow. The pixel ratio is capped at 2.
- `prefers-reduced-motion` gets a simple fade instead of the edge sweep, and slower motion overall.
- WebGL 1 only, so it works in every current browser, mobile included. Without WebGL it falls back to a static CSS gradient orb.
- If the element is removed from the page, its WebGL context is released.
