import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { generateSubtitles } from './subtitles.js'
import {
  ASSETS_DIR,
  fromStudioRelativePath,
  loadPromoConfig,
  RENDERS_DIR,
  SUBTITLES_PATH,
  TIMELINE_PATH,
  toStudioRelativePath,
  type PromoConfig,
  type SceneId,
  type TimelineDocument,
  type TimelineScene,
} from './types.js'

const CANVAS_WIDTH = 1080
const CANVAS_HEIGHT = 1920
const CANVAS_BG = '#F3F5F9'
const TARGET_FPS = 60

// Safe zone: avoid top 15% (288px) and bottom 25% (480px) -> y in [288, 1440]
const SAFE_TOP_Y = Math.round(CANVAS_HEIGHT * 0.15) // 288
const SAFE_BOTTOM_Y = Math.round(CANVAS_HEIGHT * 0.75) // 1440
const SAFE_HEIGHT = SAFE_BOTTOM_Y - SAFE_TOP_Y // 1152

interface FrameSpec {
  outputFileName: string
  width: number
  height: number
  radius: number
  x: number
  y: number
  shadowPad: number
  shadowOffsetY: number
}

const FRAME_SPECS: Record<SceneId, FrameSpec> = {
  // Mobile 390x844 -> 508x1100 centered inside safe zone [288, 1440] -> y=314..1414
  scene1_mobile: {
    outputFileName: '01_mobile_9x16.mp4',
    width: 508,
    height: 1100,
    radius: 40,
    x: (CANVAS_WIDTH - 508) / 2,
    y: SAFE_TOP_Y + Math.floor((SAFE_HEIGHT - 1100) / 2),
    shadowPad: 56,
    shadowOffsetY: 16,
  },
  // Desktop 1280x800 -> 992x620 placed vertically centered slightly upward in safe zone -> y=554..1174
  scene2_desktop: {
    outputFileName: '02_desktop_9x16.mp4',
    width: 992,
    height: 620,
    radius: 24,
    x: (CANVAS_WIDTH - 992) / 2,
    y: SAFE_TOP_Y + Math.floor((SAFE_HEIGHT - 620) / 2),
    shadowPad: 56,
    shadowOffsetY: 16,
  },
}

const ROUGHCUT_FILE_NAME = '03_full_roughcut_9x16.mp4'

// ---- Minimal pure-Node PNG generator (zero native deps, replaces slow ffmpeg geq) ----

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function encodePng(
  width: number,
  height: number,
  colorType: 0 | 6,
  rawScanlines: Buffer,
): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // 8-bit depth
  ihdr[9] = colorType // 0 = Grayscale, 6 = RGBA
  ihdr[10] = 0 // compression
  ihdr[11] = 0 // filter
  ihdr[12] = 0 // interlace

  const idat = zlib.deflateSync(rawScanlines, { level: 6 })
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function roundedRectSdf(
  px: number,
  py: number,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  radius: number,
): number {
  const qx = Math.abs(px - cx) - (hx - radius)
  const qy = Math.abs(py - cy) - (hy - radius)
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  const inside = Math.min(Math.max(qx, qy), 0)
  return outside + inside - radius
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function writeRoundedAlphaMaskPng(
  outPath: string,
  width: number,
  height: number,
  radius: number,
): void {
  const stride = width + 1
  const raw = Buffer.alloc(stride * height)
  const cx = width / 2
  const cy = height / 2
  const hx = width / 2
  const hy = height / 2

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride
    raw[rowStart] = 0 // filter: None
    const py = y + 0.5
    for (let x = 0; x < width; x++) {
      const dist = roundedRectSdf(x + 0.5, py, cx, cy, hx, hy, radius)
      const coverage = clamp01(0.5 - dist)
      raw[rowStart + 1 + x] = Math.round(coverage * 255)
    }
  }

  fs.writeFileSync(outPath, encodePng(width, height, 0, raw))
}

function writeSoftShadowPng(
  outPath: string,
  width: number,
  height: number,
  radius: number,
  pad: number,
  offsetY: number,
): void {
  const totalW = width + pad * 2
  const totalH = height + pad * 2
  const stride = totalW * 4 + 1
  const raw = Buffer.alloc(stride * totalH)

  const cx = pad + width / 2
  const cyKey = pad + height / 2 + offsetY
  const cyAmbient = pad + height / 2 + 3
  const hx = width / 2
  const hy = height / 2

  // Deep slate shadow (#0F172A) matching okTeam's clean SaaS aesthetic
  const r = 15
  const g = 23
  const b = 42
  const keySigma = 18
  const keyMaxAlpha = 0.16
  const ambientSigma = 4.5
  const ambientMaxAlpha = 0.06
  const cutoffDist = pad - 2

  for (let y = 0; y < totalH; y++) {
    const rowStart = y * stride
    raw[rowStart] = 0
    const py = y + 0.5

    for (let x = 0; x < totalW; x++) {
      const px = x + 0.5
      const dKey = roundedRectSdf(px, py, cx, cyKey, hx, hy, radius)
      const dAmb = roundedRectSdf(px, py, cx, cyAmbient, hx, hy, radius)

      let aKey = 0
      if (dKey <= 0) {
        aKey = keyMaxAlpha
      } else if (dKey < cutoffDist) {
        aKey = keyMaxAlpha * Math.exp(-(dKey * dKey) / (2 * keySigma * keySigma))
      }

      let aAmb = 0
      if (dAmb <= 0) {
        aAmb = ambientMaxAlpha
      } else if (dAmb < cutoffDist) {
        aAmb =
          ambientMaxAlpha *
          Math.exp(-(dAmb * dAmb) / (2 * ambientSigma * ambientSigma))
      }

      const alpha = Math.round(clamp01(1 - (1 - aKey) * (1 - aAmb)) * 255)
      const p = rowStart + 1 + x * 4
      raw[p] = r
      raw[p + 1] = g
      raw[p + 2] = b
      raw[p + 3] = alpha
    }
  }

  fs.writeFileSync(outPath, encodePng(totalW, totalH, 6, raw))
}

// ---- FFmpeg / FFprobe runners ----

function runCommandOrThrow(bin: string, args: string[], label: string): string {
  const res = spawnSync(bin, args, { encoding: 'utf8' })
  if (res.error) {
    throw new Error(
      `${label}: failed to execute "${bin}". Make sure FFmpeg is installed and on PATH. (${res.error.message})`,
    )
  }
  if (res.status !== 0) {
    throw new Error(
      `${label} exited with code ${res.status}:\n${res.stderr || res.stdout}`,
    )
  }
  return res.stdout
}

function probeDurationMs(
  ffprobePath: string,
  videoPath: string,
  fallbackMs: number,
): number {
  const res = spawnSync(
    ffprobePath,
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      videoPath,
    ],
    { encoding: 'utf8' },
  )
  if (res.status !== 0 || !res.stdout) return fallbackMs
  const sec = Number.parseFloat(res.stdout.trim())
  return Number.isFinite(sec) && sec > 0 ? Math.round(sec * 1000) : fallbackMs
}

function packageSingleScene(
  scene: TimelineScene,
  config: PromoConfig,
): { renderedAbsPath: string; renderedDurationMs: number } {
  const spec = FRAME_SPECS[scene.id]
  const rawAbsPath = fromStudioRelativePath(scene.rawVideoPath)
  if (!fs.existsSync(rawAbsPath)) {
    throw new Error(`Raw recording not found for ${scene.id}: ${rawAbsPath}`)
  }

  const maskPath = path.join(ASSETS_DIR, `${scene.id}_mask_${spec.width}x${spec.height}.png`)
  const shadowPath = path.join(ASSETS_DIR, `${scene.id}_shadow_${spec.width}x${spec.height}.png`)

  writeRoundedAlphaMaskPng(maskPath, spec.width, spec.height, spec.radius)
  writeSoftShadowPng(
    shadowPath,
    spec.width,
    spec.height,
    spec.radius,
    spec.shadowPad,
    spec.shadowOffsetY,
  )

  const renderedAbsPath = path.join(RENDERS_DIR, spec.outputFileName)
  const shadowX = spec.x - spec.shadowPad
  const shadowY = spec.y - spec.shadowPad

  const filterComplex = [
    `color=c=${CANVAS_BG}:s=${CANVAS_WIDTH}x${CANVAS_HEIGHT}:r=${TARGET_FPS},format=rgba[bg]`,
    `[2:v]format=rgba,loop=loop=-1:size=1:start=0[shadow]`,
    `[bg][shadow]overlay=${shadowX}:${shadowY}:format=rgb[bg_shadow]`,
    `[0:v]fps=${TARGET_FPS},scale=${spec.width}:${spec.height}:flags=lanczos,setsar=1,format=rgba[vid]`,
    `[1:v]format=gray,loop=loop=-1:size=1:start=0[mask]`,
    `[vid][mask]alphamerge=shortest=1[masked]`,
    `[bg_shadow][masked]overlay=${spec.x}:${spec.y}:shortest=1:format=rgb,format=yuv420p[out]`,
  ].join(';')

  const ffmpegArgs: string[] = ['-y']
  if (scene.trimStartMs > 0) {
    ffmpegArgs.push('-ss', (scene.trimStartMs / 1000).toFixed(3))
  }
  ffmpegArgs.push(
    '-i',
    rawAbsPath,
    '-i',
    maskPath,
    '-i',
    shadowPath,
    '-filter_complex',
    filterComplex,
    '-map',
    '[out]',
    '-an',
    '-c:v',
    'libx264',
    '-crf',
    '16',
    '-r',
    String(TARGET_FPS),
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    renderedAbsPath,
  )

  console.log(`[promo-studio] Rendering ${spec.outputFileName}...`)
  runCommandOrThrow(config.ffmpegPath, ffmpegArgs, `Render ${scene.id}`)

  const renderedDurationMs = probeDurationMs(
    config.ffprobePath,
    renderedAbsPath,
    scene.durationMs,
  )

  return { renderedAbsPath, renderedDurationMs }
}

function concatRoughCut(
  clipPaths: readonly string[],
  outPath: string,
  config: PromoConfig,
): void {
  const inputArgs: string[] = []
  const streamRefs: string[] = []
  clipPaths.forEach((clipPath, idx) => {
    inputArgs.push('-i', clipPath)
    streamRefs.push(`[${idx}:v]`)
  })

  const filterComplex = `${streamRefs.join('')}concat=n=${clipPaths.length}:v=1:a=0,format=yuv420p[out]`
  const args = [
    '-y',
    ...inputArgs,
    '-filter_complex',
    filterComplex,
    '-map',
    '[out]',
    '-an',
    '-c:v',
    'libx264',
    '-crf',
    '16',
    '-r',
    String(TARGET_FPS),
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    outPath,
  ]

  console.log(`[promo-studio] Concatenating ${ROUGHCUT_FILE_NAME}...`)
  runCommandOrThrow(config.ffmpegPath, args, 'Concat rough cut')
}

function main(): void {
  if (!fs.existsSync(TIMELINE_PATH)) {
    throw new Error(
      `Timeline file not found: ${TIMELINE_PATH}. Run "npm run promo:record" first.`,
    )
  }

  const config = loadPromoConfig()
  fs.mkdirSync(ASSETS_DIR, { recursive: true })
  fs.mkdirSync(RENDERS_DIR, { recursive: true })

  const timeline = JSON.parse(
    fs.readFileSync(TIMELINE_PATH, 'utf8'),
  ) as TimelineDocument

  const renderedClips: string[] = []
  let roughcutOffsetMs = 0

  for (const scene of timeline.scenes) {
    const { renderedAbsPath, renderedDurationMs } = packageSingleScene(
      scene,
      config,
    )
    scene.renderedVideoPath = toStudioRelativePath(renderedAbsPath)
    scene.renderedDurationMs = renderedDurationMs
    scene.roughcutOffsetMs = roughcutOffsetMs
    roughcutOffsetMs += renderedDurationMs
    renderedClips.push(renderedAbsPath)
  }

  const roughcutAbsPath = path.join(RENDERS_DIR, ROUGHCUT_FILE_NAME)
  concatRoughCut(renderedClips, roughcutAbsPath, config)
  timeline.roughcutVideoPath = toStudioRelativePath(roughcutAbsPath)

  fs.writeFileSync(TIMELINE_PATH, JSON.stringify(timeline, null, 2) + '\n', 'utf8')

  const cues = generateSubtitles(TIMELINE_PATH, SUBTITLES_PATH)
  console.log(
    `[promo-studio] Done!\n` +
      `  - Clips: ${renderedClips.join(', ')}\n` +
      `  - Rough cut: ${roughcutAbsPath}\n` +
      `  - Subtitles (${cues.length} cues): ${SUBTITLES_PATH}`,
  )
}

main()
