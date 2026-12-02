import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  getScriptLinesForBeat,
  MAX_SUBTITLE_CHARS_PER_LINE,
} from './script-config.js'
import {
  RENDERS_DIR,
  SUBTITLES_PATH,
  TIMELINE_PATH,
  type TimelineDocument,
} from './types.js'

export interface SrtCue {
  index: number
  startMs: number
  endMs: number
  text: string
}

function formatSrtTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms))
  const hours = Math.floor(clamped / 3_600_000)
  const minutes = Math.floor((clamped % 3_600_000) / 60_000)
  const seconds = Math.floor((clamped % 60_000) / 1_000)
  const millis = clamped % 1_000
  return (
    `${String(hours).padStart(2, '0')}:` +
    `${String(minutes).padStart(2, '0')}:` +
    `${String(seconds).padStart(2, '0')},` +
    `${String(millis).padStart(3, '0')}`
  )
}

function enforceMaxLineLength(line: string, maxChars: number): string[] {
  const trimmed = line.trim()
  const chars = Array.from(trimmed)
  if (chars.length <= maxChars) return [trimmed]

  const parts: string[] = []
  for (let i = 0; i < chars.length; i += maxChars) {
    parts.push(chars.slice(i, i + maxChars).join(''))
  }
  return parts
}

export function buildSrtCuesFromTimeline(timeline: TimelineDocument): SrtCue[] {
  const cues: SrtCue[] = []
  let runningOffsetMs = 0
  let cueIndex = 1
  const minCueGapMs = 60

  for (const scene of timeline.scenes) {
    const sceneOffsetMs = scene.roughcutOffsetMs ?? runningOffsetMs
    const sceneDurationMs = scene.renderedDurationMs ?? scene.durationMs

    for (const beat of scene.beats) {
      const rawLines = getScriptLinesForBeat(beat.id)
      const lines = rawLines.flatMap((line) =>
        enforceMaxLineLength(line, MAX_SUBTITLE_CHARS_PER_LINE),
      )
      if (lines.length === 0) continue

      const beatStart = Math.max(0, beat.startMs)
      const beatEnd = Math.min(
        Math.max(beatStart + 400, beat.endMs),
        Math.max(beatStart + 400, sceneDurationMs),
      )
      const beatSpan = beatEnd - beatStart

      const weights = lines.map((line) => Math.max(4, Array.from(line).length))
      const totalWeight = weights.reduce((acc, w) => acc + w, 0)

      let cursorMs = beatStart
      for (let i = 0; i < lines.length; i++) {
        const isLast = i === lines.length - 1
        const sliceMs = isLast
          ? beatEnd - cursorMs
          : Math.round((beatSpan * weights[i]) / totalWeight)

        const rawStart = sceneOffsetMs + cursorMs
        const rawEnd = sceneOffsetMs + cursorMs + Math.max(300, sliceMs) - (isLast ? 0 : minCueGapMs)

        const prevCue = cues[cues.length - 1]
        const startMs = prevCue
          ? Math.max(rawStart, prevCue.endMs + minCueGapMs)
          : rawStart
        const endMs = Math.max(startMs + 320, rawEnd)

        cues.push({
          index: cueIndex++,
          startMs,
          endMs,
          text: lines[i],
        })

        cursorMs += sliceMs
      }
    }

    runningOffsetMs = sceneOffsetMs + sceneDurationMs
  }

  return cues
}

export function renderSrtText(cues: readonly SrtCue[]): string {
  return (
    cues
      .map(
        (cue) =>
          `${cue.index}\n` +
          `${formatSrtTimestamp(cue.startMs)} --> ${formatSrtTimestamp(cue.endMs)}\n` +
          `${cue.text}`,
      )
      .join('\n\n') + '\n'
  )
}

export function generateSubtitles(
  timelinePath = TIMELINE_PATH,
  outputPath = SUBTITLES_PATH,
): SrtCue[] {
  if (!fs.existsSync(timelinePath)) {
    throw new Error(
      `Timeline file not found: ${timelinePath}. Run "npm run promo:record" first.`,
    )
  }

  const timeline = JSON.parse(
    fs.readFileSync(timelinePath, 'utf8'),
  ) as TimelineDocument

  const cues = buildSrtCuesFromTimeline(timeline)
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, renderSrtText(cues), 'utf8')
  return cues
}

const isDirectEntry =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectEntry) {
  fs.mkdirSync(RENDERS_DIR, { recursive: true })
  const cues = generateSubtitles()
  console.log(
    `[promo-studio] Generated ${cues.length} UTF-8 subtitle cues -> ${SUBTITLES_PATH}`,
  )
}
