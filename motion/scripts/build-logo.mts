/**
 * Builds the S.Meet logo files from src/logo/geometry.ts and the Outfit font:
 *
 *   ../brand/logo/s-meet-symbol(-white).svg / .png          symbol (1024 px PNG)
 *   ../brand/logo/s-meet-logo(-white).svg / .png            horizontal logo with slogan (2400 px wide)
 *   ../brand/logo/s-meet-logo-stacked(-white).svg / .png    stacked logo with slogan (1600 px wide)
 *   ../brand/logo/s-meet-app-icon.svg / -1024 / -512 / -180.png
 *   ../public/favicon.svg, ../public/apple-touch-icon.png   the app's icons
 *   ../src/brand/brand.json                                 symbol + wordmark markup for the app's top bar
 *   src/logo/wordmark.json                                  glyph outlines used by the animations
 *
 * "-white" files are for dark backgrounds. All text is converted to outlines, so the SVGs
 * don't need the font installed.
 * Run:  npm run logo
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import opentype from 'opentype.js'
import sharp from 'sharp'
import {
  BOUNCE,
  BRAND,
  DOT_COUNT,
  DOT_R,
  GLINT,
  HALO,
  HIGHLIGHT,
  MUTED,
  ORB,
  ORB_GRADIENT,
  RIM,
  SPEAKER,
  SPEAKER_R,
  TABLE,
  TYPE,
  dotPosition,
  tableArc,
} from '../src/logo/geometry.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const LOGO_DIR = path.resolve(ROOT, '../brand/logo')
const APP = path.resolve(ROOT, '..')

const loadFont = (file: string) => opentype.parse(fs.readFileSync(path.join(ROOT, 'fonts', file)).buffer as ArrayBuffer)
const semibold = loadFont('Outfit-SemiBold.ttf')
const regular = loadFont('Outfit-Regular.ttf')
const CAP = semibold.tables.os2.sCapHeight / semibold.unitsPerEm
const DESCENT = 0.26

// ───────────────────────── text layout ─────────────────────────

type Role = 'main' | 'ink' | 'muted'
export type Glyph = { d: string; x: number; w: number; role: Role }
type Dot = { cx: number; cy: number; r: number }
type Line = { glyphs: Glyph[]; dot?: Dot; width: number }
type Run = { text: string; font: opentype.Font; role: Role }

const r2 = (n: number) => Number(n.toFixed(2))

/** Lays out runs of text glyph by glyph (no ligatures, so every letter can animate on its own). */
function layout(runs: Run[], size: number, trackingEm: number, x0: number, baseline: number): Line {
  const glyphs: Glyph[] = []
  let dot: Dot | undefined
  let pen = x0
  const chars = runs.flatMap((run) => [...run.text].map((ch) => ({ ch, run, g: run.font.charToGlyph(ch) })))
  chars.forEach(({ ch, run, g }, i) => {
    const scale = size / run.font.unitsPerEm
    const w = (g.advanceWidth ?? 0) * scale
    if (ch === '.') {
      // the period becomes the orange "speaker" dot
      const bb = g.getBoundingBox()
      const r = ((bb.x2 - bb.x1) / 2) * scale * TYPE.dotScale
      dot = { cx: r2(pen + ((bb.x1 + bb.x2) / 2) * scale), cy: r2(baseline - r + 0.01 * size), r: r2(r) }
    } else if (ch !== ' ') {
      glyphs.push({ d: g.getPath(pen, baseline, size).toPathData(2), x: r2(pen), w: r2(w), role: run.role })
    }
    const next = chars[i + 1]
    pen += w
    if (next) pen += (next.run.font === run.font ? run.font.getKerningValue(g, next.g) * scale : 0) + trackingEm * size
  })
  return { glyphs, dot, width: pen - x0 }
}

const nameRuns: Run[] = [
  { text: 'S', font: semibold, role: 'main' },
  { text: '.', font: semibold, role: 'main' },
  { text: 'Meet', font: semibold, role: 'ink' },
]
const sloganRuns: Run[] = [
  { text: TYPE.slogan[0], font: regular, role: 'muted' },
  { text: TYPE.slogan[1], font: regular, role: 'main' },
  { text: TYPE.slogan[2], font: regular, role: 'muted' },
]

// horizontal: symbol, then the name and slogan as a block centred on the orb
const H = { name: 58, slogan: 17, gap: 18, lineGap: 26 }
const hTop = 50 - (CAP * H.name + H.lineGap) / 2
const hBase = hTop + CAP * H.name
const hX = 100 + H.gap
const hName = layout(nameRuns, H.name, TYPE.nameTracking, hX, hBase)
const hSlogan = layout(sloganRuns, H.slogan, TYPE.sloganTracking, hX + 1, hBase + H.lineGap)
const hWidth = r2(hX + Math.max(hName.width, hSlogan.width + 1) + 2)

// stacked: symbol on top, name and slogan centred below
const S = { name: 46, slogan: 14.5, gap: 16, lineGap: 22 }
const sNameW = layout(nameRuns, S.name, TYPE.nameTracking, 0, 0).width
const sSloganW = layout(sloganRuns, S.slogan, TYPE.sloganTracking, 0, 0).width
const sWidth = r2(Math.max(100, sNameW, sSloganW) + 4)
const sBase = 100 + S.gap + CAP * S.name
const sName = layout(nameRuns, S.name, TYPE.nameTracking, (sWidth - sNameW) / 2, sBase)
const sSlogan = layout(sloganRuns, S.slogan, TYPE.sloganTracking, (sWidth - sSloganW) / 2, sBase + S.lineGap)
const sHeight = r2(sBase + S.lineGap + DESCENT * S.slogan + 2)

// ───────────────────────── SVG ─────────────────────────

type Ink = { ink: string; muted: string; dark: boolean }
const ON_LIGHT: Ink = { ink: BRAND.dark, muted: MUTED.light, dark: false }
const ON_DARK: Ink = { ink: BRAND.white, muted: MUTED.dark, dark: true }

/** The symbol in its 100 × 100 box. `id` prefixes gradient and clip ids. */
function symbol(c: Ink, id: string, inkAttr = `fill="${c.ink}"`): string {
  const stops = ORB_GRADIENT.stops.map((s) => `<stop offset="${s.offset}" stop-color="${s.color}"/>`).join('')
  const table = Array.from({ length: DOT_COUNT }, (_, i) => `<path d="${tableArc(i)}"/>`).join('')
  const people = Array.from({ length: DOT_COUNT }, (_, i) => i)
    .filter((i) => i !== SPEAKER)
    .map((i) => {
      const p = dotPosition(i)
      return `<circle cx="${r2(p.x)}" cy="${r2(p.y)}" r="${DOT_R}"/>`
    })
    .join('')
  const sp = dotPosition(SPEAKER)
  const h = HIGHLIGHT
  return [
    `<defs>`,
    `<radialGradient id="${id}o" cx="${ORB_GRADIENT.cx}" cy="${ORB_GRADIENT.cy}" r="${ORB_GRADIENT.r}">${stops}</radialGradient>`,
    `<radialGradient id="${id}b"><stop offset="0" stop-color="${BOUNCE.color}" stop-opacity="${BOUNCE.opacity}"/><stop offset="1" stop-color="${BOUNCE.color}" stop-opacity="0"/></radialGradient>`,
    `<linearGradient id="${id}r" x1="0.15" y1="0.1" x2="0.85" y2="0.9"><stop offset="0" stop-color="#fff" stop-opacity="0.85"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0.18"/></linearGradient>`,
    `<clipPath id="${id}c"><circle cx="${ORB.cx}" cy="${ORB.cy}" r="${ORB.r}"/></clipPath>`,
    `</defs>`,
    `<g fill="none" stroke="${BRAND.main}" stroke-width="${TABLE.width}" stroke-linecap="round" opacity="${c.dark ? TABLE.opacityDark : TABLE.opacityLight}">${table}</g>`,
    `<g ${inkAttr}>${people}</g>`,
    `<circle cx="${r2(sp.x)}" cy="${r2(sp.y)}" r="${HALO.r}" fill="none" stroke="${BRAND.second}" stroke-width="${HALO.width}" opacity="${HALO.opacity}"/>`,
    `<circle cx="${r2(sp.x)}" cy="${r2(sp.y)}" r="${SPEAKER_R}" fill="${BRAND.second}"/>`,
    `<circle cx="${ORB.cx}" cy="${ORB.cy}" r="${ORB.r}" fill="url(#${id}o)"/>`,
    `<ellipse cx="${BOUNCE.cx}" cy="${BOUNCE.cy}" rx="${BOUNCE.rx}" ry="${BOUNCE.ry}" fill="url(#${id}b)" clip-path="url(#${id}c)"/>`,
    `<circle cx="${ORB.cx}" cy="${ORB.cy}" r="${ORB.r - RIM.inset}" fill="none" stroke="url(#${id}r)" stroke-width="${RIM.width}"/>`,
    `<ellipse cx="${h.cx}" cy="${h.cy}" rx="${h.rx}" ry="${h.ry}" fill="#fff" opacity="${h.opacity}" transform="rotate(${h.rotate} ${h.cx} ${h.cy})"/>`,
    `<circle cx="${GLINT.cx}" cy="${GLINT.cy}" r="${GLINT.r}" fill="#fff" opacity="${GLINT.opacity}"/>`,
  ].join('')
}

function text(line: Line, c: Ink, inkAttr?: string): string {
  const fill = (role: Role) => (role === 'main' ? `fill="${BRAND.main}"` : role === 'muted' ? `fill="${c.muted}"` : (inkAttr ?? `fill="${c.ink}"`))
  const roles: Role[] = ['main', 'ink', 'muted']
  const paths = roles
    .map((role) => {
      const d = line.glyphs.filter((g) => g.role === role).map((g) => g.d).join('')
      return d ? `<path ${fill(role)} d="${d}"/>` : ''
    })
    .join('')
  const dot = line.dot ? `<circle cx="${line.dot.cx}" cy="${line.dot.cy}" r="${line.dot.r}" fill="${BRAND.second}"/>` : ''
  return paths + dot
}

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="S.Meet — a Smart meeting"><title>S.Meet — a Smart meeting</title>${body}</svg>\n`

const files: Record<string, string> = {}
for (const [suffix, c] of [
  ['', ON_LIGHT],
  ['-white', ON_DARK],
] as const) {
  files[`s-meet-symbol${suffix}`] = svg(100, 100, symbol(c, 'sm-'))
  files[`s-meet-logo${suffix}`] = svg(hWidth, 100, symbol(c, 'sm-') + text(hName, c) + text(hSlogan, c))
  files[`s-meet-logo-stacked${suffix}`] = svg(
    sWidth,
    sHeight,
    `<g transform="translate(${r2((sWidth - 100) / 2)} 0)">${symbol(c, 'sm-')}</g>` + text(sName, c) + text(sSlogan, c),
  )
}
files['s-meet-app-icon'] = svg(
  100,
  100,
  `<rect width="100" height="100" rx="22" fill="${BRAND.dark}"/><g transform="translate(11 11) scale(0.78)">${symbol(ON_DARK, 'sm-')}</g>`,
)

// favicon: dark participants, white ones when the browser is in dark mode
const favicon = svg(
  100,
  100,
  `<style>.ink{fill:${BRAND.dark}}@media (prefers-color-scheme:dark){.ink{fill:${BRAND.white}}}</style>` + symbol(ON_LIGHT, 'sm-', 'class="ink"'),
)

fs.mkdirSync(LOGO_DIR, { recursive: true })
for (const f of fs.readdirSync(LOGO_DIR)) fs.rmSync(path.join(LOGO_DIR, f))
for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(LOGO_DIR, `${name}.svg`), content)
fs.writeFileSync(path.join(APP, 'public', 'favicon.svg'), favicon)

// the app's top bar: symbol and "S.Meet" with currentColor for the dark parts (ID_ is replaced per instance)
fs.mkdirSync(path.join(APP, 'src', 'brand'), { recursive: true })
const nameOnly = layout(nameRuns, 58, TYPE.nameTracking, 0, CAP * 58)
fs.writeFileSync(
  path.join(APP, 'src', 'brand', 'brand.json'),
  JSON.stringify(
    {
      symbol: { viewBox: '0 0 100 100', markup: symbol(ON_LIGHT, 'ID_', 'fill="currentColor"') },
      wordmark: {
        viewBox: `0 0 ${r2(nameOnly.width + 1)} ${r2(CAP * 58 + 1)}`,
        markup: text(nameOnly, ON_LIGHT, 'fill="currentColor"'),
      },
    },
    null,
    2,
  ) + '\n',
)

// glyph outlines for the animations (horizontal lockup)
fs.writeFileSync(
  path.join(ROOT, 'src', 'logo', 'wordmark.json'),
  JSON.stringify({ width: hWidth, name: hName, slogan: hSlogan }, null, 2) + '\n',
)

// ───────────────────────── PNG exports ─────────────────────────

async function png(name: string, width: number, out = name) {
  const content = files[name]
  const vbWidth = Number(/viewBox="0 0 ([\d.]+)/.exec(content)![1])
  await sharp(Buffer.from(content), { density: (72 * width) / vbWidth })
    .resize({ width })
    .png()
    .toFile(path.join(LOGO_DIR, `${out}.png`))
}
for (const suffix of ['', '-white']) {
  await png(`s-meet-symbol${suffix}`, 1024)
  await png(`s-meet-logo${suffix}`, 2400)
  await png(`s-meet-logo-stacked${suffix}`, 1600)
}
await png('s-meet-app-icon', 1024, 's-meet-app-icon-1024')
await png('s-meet-app-icon', 512, 's-meet-app-icon-512')
await png('s-meet-app-icon', 180, 's-meet-app-icon-180')
fs.copyFileSync(path.join(LOGO_DIR, 's-meet-app-icon-180.png'), path.join(APP, 'public', 'apple-touch-icon.png'))

console.log(`horizontal ${hWidth} × 100, stacked ${sWidth} × ${sHeight}`)
for (const f of fs.readdirSync(LOGO_DIR).sort()) console.log(`  brand/logo/${f}  ${(fs.statSync(path.join(LOGO_DIR, f)).size / 1024).toFixed(1)} KB`)
