# Smart Meeting logo and logo motion

The Smart Meeting logo files and two logo animations, written in TSX with [Remotion](https://www.remotion.dev).

**The symbol** is the AI orb at the centre of a meeting, with five participants around it. The orange participant is the one speaking. The colours are the brand's: teal `#1DA9C9`, orange `#F35B14` used sparingly, and dark `#151522`. The wordmark is set in [Outfit](https://github.com/Outfitio/Outfit-Fonts) and converted to outlines: "Smart" in SemiBold teal, "Meeting" in Regular.

## Logo files: `../brand/logo`

| File | Use |
| --- | --- |
| `smart-meeting-logo.svg` / `.png` | Full logo, dark text, for light backgrounds (PNG is 2400 px wide) |
| `smart-meeting-logo-white.svg` / `.png` | Full logo, white text, for dark backgrounds |
| `smart-meeting-symbol.svg` / `.png` | Symbol only, dark participants (PNG 1024 px) |
| `smart-meeting-symbol-white.svg` / `.png` | Symbol only, white participants |
| `smart-meeting-app-icon.svg`, `-1024.png`, `-512.png`, `-180.png` | App icon on the brand dark |

The build also writes the app's `public/favicon.svg`, which switches to white participants when the browser is in dark mode.

## Animations: `../brand/motion`

| Animation | Size | Length | On white | On brand dark | Transparent |
| --- | --- | --- | --- | --- | --- |
| Symbol | 1000×1000 | 5.5 s | `smart-meeting-symbol.mp4`, `.gif` | `smart-meeting-symbol-dark.mp4` | `smart-meeting-symbol-transparent.mov`, `.webm` |
| Full logo | 1920×1080 | 7.5 s | `smart-meeting-logo.mp4`, `.gif` (GIF at 1280×720) | `smart-meeting-logo-dark.mp4` | `smart-meeting-logo-transparent.mov`, `.webm` |

**Symbol:** a ring of teal light condenses onto the centre, the same way the app wakes up. It blooms into the glass orb, and a sheen crosses it. The participants spiral out from behind the orb one by one. The orange one arrives last, then speaks: it pulses and sends out rings. The animation ends on the exact static logo.

**Full logo:** the same build, large and centred. The symbol then glides into place and "Smart Meeting" rises in letter by letter. The speaker pulses once more before the hold.

| Format | Use it for |
| --- | --- |
| `.mp4` (H.264) | Sharing and websites. Plays everywhere. |
| `.gif` | Chats and places that only take GIFs. 256 colours, 25 fps. |
| `.mov` (ProRes 4444 + alpha) | Video editing over other footage (Premiere, Final Cut, After Effects, DaVinci Resolve). These files are large, so they aren't committed: run `npm run render` to make them. |
| `.webm` (VP9 + alpha) | Transparent video on websites (Chrome, Edge, Firefox). |

The transparent versions use dark text, which suits light backgrounds. For dark backgrounds, use the `-dark.mp4` files.

## Commands

```bash
npm install
npm run logo      # rebuild ../brand/logo, the app favicon and src/logo/wordmark.json
npm run studio    # live preview and timeline in the browser
npm run render    # render everything into ../brand/motion
npm run render -- symbol logo-dark   # or only some of: symbol, logo, symbol-dark, logo-dark, symbol-transparent, logo-transparent
```

## How it works

- `src/logo/geometry.ts` holds the symbol's geometry and brand colours. Both the static files (`scripts/build-logo.mts`) and the animations read it, so they always match.
- `scripts/build-logo.mts` lays out the wordmark with the Outfit fonts in `fonts/`, converts it to outlines, and writes the SVGs and PNGs.
- `src/logo/AnimatedSymbol.tsx` is the symbol as a function of the frame. `src/SymbolMotion.tsx` and `src/LogoMotion.tsx` place it in the two formats.
- `scripts/render.mts` renders lossless PNG frames, then encodes every format with Remotion's bundled ffmpeg.

Outfit is licensed under the SIL Open Font License (`fonts/OFL.txt`).
