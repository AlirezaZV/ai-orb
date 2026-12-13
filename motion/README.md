# S.Meet logo and logo motion

The S.Meet logo files and two logo animations, written in TSX with [Remotion](https://www.remotion.dev).

**The symbol** is the AI orb at the centre of a meeting. Five participants sit around it on a faint teal "table" ring, and the one who is speaking is orange, with an active-speaker ring. The orb is a glass sphere with rim light, bounce light and a two-part highlight.

**The name** "S.Meet" is set in [Outfit](https://github.com/Outfitio/Outfit-Fonts) SemiBold. The S is teal, and the period is an orange dot that echoes the speaker. The slogan "a Smart meeting" is set in Outfit Regular, with "Smart" in teal to tie it back to the S. All text is converted to outlines.

Colours: teal `#1DA9C9` (main), orange `#F35B14` (small accent), dark `#151522`.

## Logo files: `../brand/logo`

| File | Use |
| --- | --- |
| `s-meet-logo.svg` / `.png` | Horizontal logo with slogan, for light backgrounds (PNG 2400 px wide) |
| `s-meet-logo-white.svg` / `.png` | The same, for dark backgrounds |
| `s-meet-logo-stacked.svg` / `.png` | Symbol above the name and slogan, for splash screens and social posts (PNG 1600 px wide) |
| `s-meet-logo-stacked-white.svg` / `.png` | The same, for dark backgrounds |
| `s-meet-symbol.svg` / `.png` | Symbol only, dark participants (PNG 1024 px) |
| `s-meet-symbol-white.svg` / `.png` | Symbol only, white participants |
| `s-meet-app-icon.svg`, `-1024.png`, `-512.png`, `-180.png` | App icon on the brand dark |

The build also writes the app's `public/favicon.svg` (which switches to white participants when the browser is in dark mode), `public/apple-touch-icon.png`, and `src/brand/brand.json` (the symbol and wordmark used in the app's top bar).

## Animations: `../brand/motion`

| Animation | Size | Length | On white | On brand dark | Transparent |
| --- | --- | --- | --- | --- | --- |
| Symbol | 1000×1000 | 6 s | `s-meet-symbol.mp4`, `.gif` | `s-meet-symbol-dark.mp4` | `s-meet-symbol-transparent.mov`, `.webm` |
| Full logo | 1920×1080 | 8.5 s | `s-meet-logo.mp4`, `.gif` (GIF at 1280×720) | `s-meet-logo-dark.mp4` | `s-meet-logo-transparent.mov`, `.webm` |

**Symbol:**
1. A ring of teal light closes in on the centre, with a short orange comet running along it (the same wake-up as the app).
2. The ring collapses into a seed of light, and the orb grows out of it white-hot, then cools to teal.
3. Liquid light swirls inside the glass, the rim light draws on, a glint sparkles, and a sheen sweeps across.
4. The participants spiral out from behind the orb one by one, each leaving a short trail.
5. The table ring draws on between them.
6. The speaker switches on: its active ring opens, it pulses and sends out ripples, and the orb answers with a glow.

The animation ends on the exact static logo.

**Full logo:** the symbol builds large in the centre, then glides into the lockup. The S rises in, the orange dot bounces into place and "Meet" follows. The slogan's letters close in from wide spacing. Then the speaker switches on, and the dot in "S.Meet" pulses with it.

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
npm run logo      # rebuild ../brand/logo, the app's icons and wordmark, and src/logo/wordmark.json
npm run studio    # live preview and timeline in the browser
npm run render    # render everything into ../brand/motion
npm run render -- symbol logo-dark   # or only some of: symbol, logo, symbol-dark, logo-dark, symbol-transparent, logo-transparent
```

## How it works

- `src/logo/geometry.ts` holds the symbol's geometry, the colours and the type settings. Both the static files and the animations read it, so they always match.
- `scripts/build-logo.mts` lays out "S.Meet" and the slogan with the Outfit fonts in `fonts/`, glyph by glyph. It turns the period into the orange dot, converts everything to outlines, and writes the SVGs and PNGs.
- `src/logo/AnimatedSymbol.tsx` is the symbol as a function of the frame. `src/SymbolMotion.tsx` and `src/LogoMotion.tsx` place it in the two formats.
- `scripts/render.mts` renders lossless PNG frames, then encodes every format with Remotion's bundled ffmpeg. The first run downloads Remotion's headless browser (about 240 MB).

Outfit is licensed under the SIL Open Font License (`fonts/OFL.txt`).
