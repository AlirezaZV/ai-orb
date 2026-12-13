// Remotion CLI settings: https://www.remotion.dev/docs/config
import { Config } from '@remotion/cli/config'

// Lossless frames: the MP4, GIF, MOV and WebM are encoded from them in scripts/render.mts.
Config.setVideoImageFormat('png')
Config.setOverwriteOutput(true)
