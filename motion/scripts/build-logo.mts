/**
 * Builds the Smart Meeting logo files from src/logo/geometry.ts and the Outfit font:
 *
 *   ../brand/logo/smart-meeting-symbol.svg / .png          symbol, dark participants (light backgrounds)
 *   ../brand/logo/smart-meeting-symbol-white.svg / .png    symbol, white participants (dark backgrounds)
 *   ../brand/logo/smart-meeting-logo.svg / .png            symbol + wordmark, dark text
 *   ../brand/logo/smart-meeting-logo-white.svg / .png      symbol + wordmark, white text
 *   ../brand/logo/smart-meeting-app-icon.svg / -1024.png / -512.png / -180.png
 *   ../public/favicon.svg                                  the app's favicon (follows the browser theme)
 *   src/logo/wordmark.json                                 glyph outlines used by the animations
 *
 * The wordmark is converted to outlines, so the SVGs don't need the font installed.
 * Run:  npm run logo
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import opentype from 'opentype.js'
import sharp from 'sharp'
import { BRAND, DOT_COUNT, DOT_R, HIGHLIGHT, LOCKUP_GAP, ORB, ORB_GRADIENT, SPEAKER, dotPosition } from '../src/logo/geometry.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const LOGO_DIR = path.resolve(ROOT, '../brand/logo')
const APP_PUBLIC = path.resolve(ROOT, '../public')
const WORDMARK_JSON = path.join(ROOT, 'src', 'logo', 'wordmark.json')

// ── wordmark: "Smart" in Outfit SemiBold (teal), "Meeting" in Outfit Regular ──
const semibold = opentype.parse(fs.readFileSync(path.join(ROOT, 'fonts/Outfit-SemiBold.ttf')).buffer as ArrayBuffer)
const regular = opentype.parse(fs.readFileSync(path.join(ROOT, 'fonts/Outfit-Regular.ttf')).buffer as ArrayBuffer)

const FONT_SIZE = 54
const capHeight = (semibold.tables.os2.sCapHeight / semibold.unitsPerEm) * FONT_SIZE
// centre the capitals on the orb
const BASELINE = ORB.cy + capHeight / 2
const WORD_GAP = FONT_SIZE * 0.24

type Glyph = { d: string; x: number; w: number; word: 0 | 1 }
const glyphs: Glyph[] = []
let pen = 0
for (const [word, font, text] of [
  [0, semibold, 'Smart'],
  [1, regular, 'Meeting'],
] as const) {
  if (word === 1) pen += WORD_GAP
  const scale = FONT_SIZE / font.unitsPerEm
  const list = font.stringToGlyphs(text)
  list.forEach((g, i) => {
    const d = g.getPath(pen, BASELINE, FONT_SIZE).toPathData(2)
    const w = (g.advanceWidth ?? 0) * scale
    glyphs.push({ d, x: pen, w, word })
    pen += w + (i < list.length - 1 ? font.getKerningValue(g, list[i + 1]) * scale : 0)
  })
}
const WORDMARK_WIDTH = pen
const LOCKUP_WIDTH = 100 + LOCKUP_GAP + WORDMARK_WIDTH

fs.writeFileSync(
  WORDMARK_JSON,
  JSON.stringify({ fontSize: FONT_SIZE, baseline: BASELINE, width: WORDMARK_WIDTH, glyphs }, null, 2) + '\n',
)

// ── SVG pieces ──
const f2 = (n: number) => Number(n.toFixed(2))

function symbolGroup(ink: string, id: string, darkInkMedia = false): string {
  const stops = ORB_GRADIENT.stops.map((s) => `<stop offset="${s.offset}" stop-color="${s.color}"/>`).join('')
  const dots = Array.from({ length: DOT_COUNT }, (_, i) => {
    const { x, y } = dotPosition(i)
    const fill = i === SPEAKER ? ` fill="${BRAND.second}"` : darkInkMedia ? ' class="ink"' : ''
    return `<circle cx="${f2(x)}" cy="${f2(y)}" r="${DOT_R}"${fill}/>`
  }).join('')
  const h = HIGHLIGHT
  return [
    `<defs><radialGradient id="${id}" cx="${ORB_GRADIENT.cx}" cy="${ORB_GRADIENT.cy}" r="${ORB_GRADIENT.r}">${stops}</radialGradient></defs>`,
    `<g fill="${ink}">${dots}</g>`,
    `<circle cx="${ORB.cx}" cy="${ORB.cy}" r="${ORB.r}" fill="url(#${id})"/>`,
    `<ellipse cx="${h.cx}" cy="${h.cy}" rx="${h.rx}" ry="${h.ry}" fill="#fff" opacity="${h.opacity}" transform="rotate(${h.rotate} ${h.cx} ${h.cy})"/>`,
  ].join('')
}

function wordmarkGroup(textInk: string): string {
  const smart = glyphs.filter((g) => g.word === 0).map((g) => g.d).join('')
  const meeting = glyphs.filter((g) => g.word === 1).map((g) => g.d).join('')
  return `<g transform="translate(${100 + LOCKUP_GAP} 0)"><path fill="${BRAND.main}" d="${smart}"/><path fill="${textInk}" d="${meeting}"/></g>`
}

const svg = (viewBox: string, body: string, title: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`

const files: Record<string, string> = {
  'smart-meeting-symbol': svg('0 0 100 100', symbolGroup(BRAND.dark, 'sm-orb'), 'Smart Meeting'),
  'smart-meeting-symbol-white': svg('0 0 100 100', symbolGroup(BRAND.white, 'sm-orb'), 'Smart Meeting'),
  'smart-meeting-logo': svg(`0 0 ${f2(LOCKUP_WIDTH)} 100`, symbolGroup(BRAND.dark, 'sm-orb') + wordmarkGroup(BRAND.dark), 'Smart Meeting'),
  'smart-meeting-logo-white': svg(`0 0 ${f2(LOCKUP_WIDTH)} 100`, symbolGroup(BRAND.white, 'sm-orb') + wordmarkGroup(BRAND.white), 'Smart Meeting'),
  'smart-meeting-app-icon': svg(
    '0 0 100 100',
    `<rect width="100" height="100" rx="22" fill="${BRAND.dark}"/><g transform="translate(11 11) scale(0.78)">${symbolGroup(BRAND.white, 'sm-orb')}</g>`,
    'Smart Meeting',
  ),
}

// favicon: dark participants, white ones when the browser is in dark mode
const favicon = svg(
  '0 0 100 100',
  `<style>.ink{fill:${BRAND.dark}}@media (prefers-color-scheme:dark){.ink{fill:${BRAND.white}}}</style>` + symbolGroup(BRAND.dark, 'sm-orb', true),
  'Smart Meeting',
)

fs.mkdirSync(LOGO_DIR, { recursive: true })
for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(LOGO_DIR, `${name}.svg`), content)
fs.writeFileSync(path.join(APP_PUBLIC, 'favicon.svg'), favicon)

// ── PNG exports ──
async function png(name: string, width: number, out = name) {
  const content = files[name]
  const vbWidth = Number(/viewBox="0 0 ([\d.]+)/.exec(content)![1])
  await sharp(Buffer.from(content), { density: (72 * width) / vbWidth })
    .resize({ width })
    .png()
    .toFile(path.join(LOGO_DIR, `${out}.png`))
}
await png('smart-meeting-symbol', 1024)
await png('smart-meeting-symbol-white', 1024)
await png('smart-meeting-logo', 2400)
await png('smart-meeting-logo-white', 2400)
await png('smart-meeting-app-icon', 1024, 'smart-meeting-app-icon-1024')
await png('smart-meeting-app-icon', 512, 'smart-meeting-app-icon-512')
await png('smart-meeting-app-icon', 180, 'smart-meeting-app-icon-180')

console.log(`wordmark ${f2(WORDMARK_WIDTH)} units wide, lockup ${f2(LOCKUP_WIDTH)} × 100`)
for (const f of fs.readdirSync(LOGO_DIR).sort()) console.log(`  brand/logo/${f}  ${(fs.statSync(path.join(LOGO_DIR, f)).size / 1024).toFixed(1)} KB`)
