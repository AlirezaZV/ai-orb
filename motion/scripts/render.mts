/**
 * Renders the compositions and encodes them into ../brand/motion:
 *
 *   smart-meeting-symbol.mp4 / .gif                     1000x1000 on white
 *   smart-meeting-logo.mp4 / .gif                       1920x1080 on white (GIF scaled to 1280 wide)
 *   smart-meeting-symbol-dark.mp4                       1000x1000 on the brand dark (#151522)
 *   smart-meeting-logo-dark.mp4                         1920x1080 on the brand dark
 *   smart-meeting-symbol-transparent.mov / .webm        1000x1000 with alpha
 *   smart-meeting-logo-transparent.mov / .webm          1920x1080 with alpha
 *
 * Each composition is rendered once to lossless PNG frames (out/frames/<key>), then encoded with
 * Remotion's bundled ffmpeg:
 *   mp4   H.264, plays everywhere, no transparency
 *   gif   one global 256-colour palette at 25 fps
 *   mov   ProRes 4444 with alpha, for video editors (Premiere, Final Cut, After Effects, DaVinci),
 *         at the best quality that keeps the file under MOV_MAX_MB
 *   webm  VP9 with alpha, small, plays transparent in Chrome, Edge and Firefox
 *
 * Usage:  npm run render                       (everything)
 *         npm run render -- symbol logo-dark   (any of the job keys below)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RENDERS = path.resolve(ROOT, '../brand/motion');
const FPS = 30;
/** GIF frame delays are whole centiseconds, so 25 fps (4 cs per frame) keeps exact timing. */
const GIF_FPS = 25;
/** Largest MOV we write, in MB. GitHub rejects files over 100 MB; this leaves some margin. */
const MOV_MAX_MB = 95;
/**
 * ProRes constant-quality levels, best first (lower is better). The first one whose file fits under
 * MOV_MAX_MB is kept. Measured on these animations: 6 is ~48 dB PSNR, 10 is ~44 dB; both look the
 * same as the source frames.
 */
const PRORES_QUALITIES = [4, 6, 8, 10, 12, 14, 16];

type Format = 'mp4' | 'gif' | 'mov' | 'webm';
type Job = { key: string; composition: string; name: string; formats: Format[]; gifWidth?: number };

const JOBS: Job[] = [
  { key: 'symbol', composition: 'SmartMeetingSymbol', name: 'smart-meeting-symbol', formats: ['mp4', 'gif'] },
  { key: 'logo', composition: 'SmartMeetingLogo', name: 'smart-meeting-logo', formats: ['mp4', 'gif'], gifWidth: 1280 },
  { key: 'symbol-dark', composition: 'SmartMeetingSymbolDark', name: 'smart-meeting-symbol-dark', formats: ['mp4'] },
  { key: 'logo-dark', composition: 'SmartMeetingLogoDark', name: 'smart-meeting-logo-dark', formats: ['mp4'] },
  { key: 'symbol-transparent', composition: 'SmartMeetingSymbolTransparent', name: 'smart-meeting-symbol-transparent', formats: ['mov', 'webm'] },
  { key: 'logo-transparent', composition: 'SmartMeetingLogoTransparent', name: 'smart-meeting-logo-transparent', formats: ['mov', 'webm'] },
];

const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
/** RGB(A) frames to Y'CbCr with the BT.709 matrix that the tags above declare. */
const toYuv = (pixFmt: string) => ['-vf', `scale=out_color_matrix=bt709:out_range=tv,format=${pixFmt}`];

const prores4444 = (quality: number) => [
  ...toYuv('yuva444p10le'),
  '-c:v', 'prores_ks', '-profile:v', '4', '-vendor', 'apl0',
  // The rendered frames have 8-bit alpha, so a 16-bit alpha plane would only add size.
  '-alpha_bits', '8', '-qscale:v', String(quality),
  // prores_ks ignores the colour flags below, so write BT.709 into the ProRes frame headers directly.
  '-bsf:v', 'prores_metadata=color_primaries=bt709:color_trc=bt709:colorspace=bt709',
  ...BT709,
];

const ENCODERS: Record<Exclude<Format, 'mov'>, (job: Job) => string[]> = {
  mp4: () => [
    ...toYuv('yuv420p'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
    '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
    ...BT709, '-movflags', '+faststart',
  ],
  gif: (job) => [
    '-r', String(GIF_FPS),
    '-filter_complex',
    `[0:v]${job.gifWidth ? `scale=${job.gifWidth}:-1:flags=lanczos,` : ''}split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle`,
    '-loop', '0',
  ],
  webm: () => [
    ...toYuv('yuva420p'),
    '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '30', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2',
    // libvpx cannot encode alpha together with alternate reference frames.
    '-auto-alt-ref', '0',
    ...BT709,
  ],
};

const npx = (args: string[]) => execFileSync('npx', args, { cwd: ROOT, stdio: 'inherit' });

const wanted = process.argv.slice(2);
const unknown = wanted.filter((k) => !JOBS.some((j) => j.key === k));
if (unknown.length) throw new Error(`Unknown job(s): ${unknown.join(', ')}. Use: ${JOBS.map((j) => j.key).join(', ')}`);

fs.mkdirSync(RENDERS, { recursive: true });
for (const job of JOBS.filter((j) => wanted.length === 0 || wanted.includes(j.key))) {
  const frames = path.join(ROOT, 'out', 'frames', job.key);
  fs.rmSync(frames, { recursive: true, force: true });
  console.log(`\n> Rendering ${job.composition} frames`);
  // PNG keeps the alpha channel for the transparent compositions.
  npx(['remotion', 'render', job.composition, frames, '--sequence', '--image-format=png', '--image-sequence-pattern=f-[frame].[ext]', '--log=warn']);

  const count = fs.readdirSync(frames).filter((f) => f.endsWith('.png')).length;
  const pattern = path.join(frames, `f-%0${String(count - 1).length}d.png`);
  const input = ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS), '-i', pattern];

  const megabytes = (file: string) => fs.statSync(file).size / 1e6;
  for (const format of job.formats) {
    const file = path.join(RENDERS, `${job.name}.${format}`);
    console.log(`> Encoding ${path.relative(path.resolve(ROOT, '..'), file)}`);
    if (format === 'mov') {
      // Lower the ProRes quality only as far as needed to fit under MOV_MAX_MB.
      for (const quality of PRORES_QUALITIES) {
        npx(['remotion', 'ffmpeg', ...input, ...prores4444(quality), file]);
        const fits = megabytes(file) <= MOV_MAX_MB;
        if (fits || quality === PRORES_QUALITIES.at(-1)) {
          console.log(`  ProRes quality ${quality}${fits ? '' : `, still over ${MOV_MAX_MB} MB`}`);
          break;
        }
      }
      // Stream-copy remux to add the MOV 'colr' atom (BT.709), which some Apple apps read first.
      const tagged = file.replace(/\.mov$/, '.tagged.mov');
      npx(['remotion', 'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', file, '-c', 'copy', ...BT709, '-movflags', '+write_colr', tagged]);
      fs.renameSync(tagged, file);
    } else {
      npx(['remotion', 'ffmpeg', ...input, ...ENCODERS[format](job), file]);
    }
    console.log(`  ${megabytes(file).toFixed(1)} MB`);
  }
}
