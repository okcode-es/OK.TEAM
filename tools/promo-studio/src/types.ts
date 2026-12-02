import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export type SceneId = 'scene1_mobile' | 'scene2_desktop'

export type BeatId =
  | 'scene1_login'
  | 'scene1_clock_in'
  | 'scene1_sick_leave_upload'
  | 'scene2_whos_in'
  | 'scene2_weekly_attendance'
  | 'scene2_locale_and_export'

export interface TimelineBeat {
  id: BeatId
  sceneId: SceneId
  label: string
  /** Milliseconds relative to the trimmed start of this scene. */
  startMs: number
  /** Milliseconds relative to the trimmed start of this scene. */
  endMs: number
}

export interface TimelineScene {
  id: SceneId
  title: string
  /** Relative path under tools/promo-studio/ (POSIX slashes for portability). */
  rawVideoPath: string
  /** Relative path of packaged 9:16 clip under tools/promo-studio/. */
  renderedVideoPath?: string
  /** Milliseconds to trim off raw video start (e.g., pre-scene login setup). */
  trimStartMs: number
  /** Recorded duration in ms after trimStartMs. */
  durationMs: number
  /** Exact probed duration of rendered MP4 in ms (filled by package.ts). */
  renderedDurationMs?: number
  /** Start offset of this scene inside 03_full_roughcut_9x16.mp4 in ms. */
  roughcutOffsetMs?: number
  viewport: {
    width: number
    height: number
  }
  deviceScaleFactor: number
  beats: TimelineBeat[]
}

export interface TimelineDocument {
  version: 1
  generatedAt: string
  baseUrl: string
  roughcutVideoPath?: string
  scenes: TimelineScene[]
}

export interface PromoConfig {
  baseUrl: string
  authMode: 'dev' | 'password'
  mobileEmail: string
  mobilePassword: string
  desktopEmail: string
  desktopPassword: string
  headless: boolean
  triggerExport: boolean
  collapseSidebarOnAttendance: boolean
  ffmpegPath: string
  ffprobePath: string
}

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url))
export const STUDIO_ROOT = path.resolve(THIS_DIR, '..')
export const OUTPUT_DIR = path.join(STUDIO_ROOT, 'output')
export const RAW_DIR = path.join(OUTPUT_DIR, 'raw')
export const ASSETS_DIR = path.join(OUTPUT_DIR, 'assets')
export const RENDERS_DIR = path.join(OUTPUT_DIR, 'renders')
export const TIMELINE_PATH = path.join(OUTPUT_DIR, 'timeline.json')
export const SUBTITLES_PATH = path.join(RENDERS_DIR, 'subtitles_zh.srt')

export function toStudioRelativePath(absPath: string): string {
  return path.relative(STUDIO_ROOT, absPath).split(path.sep).join('/')
}

export function fromStudioRelativePath(relPath: string): string {
  return path.resolve(STUDIO_ROOT, relPath)
}

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {}
  const content = fs.readFileSync(filePath, 'utf8')
  const parsed: Record<string, string> = {}

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) continue

    const key = line.slice(0, eqIndex).trim()
    let value = line.slice(eqIndex + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    parsed[key] = value
  }
  return parsed
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase())
}

export function loadPromoConfig(): PromoConfig {
  const fileEnv = parseEnvFile(path.join(STUDIO_ROOT, '.env.promo'))
  const get = (key: string, fallback = ''): string => {
    const fromProcess = process.env[key]
    if (fromProcess !== undefined && fromProcess !== '') return fromProcess
    const fromFile = fileEnv[key]
    if (fromFile !== undefined && fromFile !== '') return fromFile
    return fallback
  }

  const rawAuthMode = get('PROMO_AUTH_MODE', 'dev').toLowerCase()
  const authMode: 'dev' | 'password' =
    rawAuthMode === 'password' ? 'password' : 'dev'

  return {
    baseUrl: get('PROMO_BASE_URL', 'http://localhost:5173').replace(/\/+$/, ''),
    authMode,
    mobileEmail: get('PROMO_MOBILE_EMAIL', 'zhou@dragon.es'),
    mobilePassword: get('PROMO_MOBILE_PASSWORD', ''),
    desktopEmail: get('PROMO_DESKTOP_EMAIL', 'owner@dragon.es'),
    desktopPassword: get('PROMO_DESKTOP_PASSWORD', ''),
    headless: parseBool(get('PROMO_HEADLESS', 'true'), true),
    triggerExport: parseBool(get('PROMO_TRIGGER_EXPORT', 'false'), false),
    collapseSidebarOnAttendance: parseBool(
      get('PROMO_COLLAPSE_SIDEBAR_ON_ATTENDANCE', 'false'),
      false,
    ),
    ffmpegPath: get('FFMPEG_PATH', 'ffmpeg'),
    ffprobePath: get('FFPROBE_PATH', 'ffprobe'),
  }
}
