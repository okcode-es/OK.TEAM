import type { BeatId } from './types.js'

export const MAX_SUBTITLE_CHARS_PER_LINE = 16

export interface ScriptBeatConfig {
  beatId: BeatId
  /** Spoken lines in natural Spanish-Chinese shop-owner tone (<= 16 chars each). */
  lines: readonly string[]
}

/**
 * 去 AI 味的西班牙华人老板口语脚本（严格每行 <= 16 字）。
 * 按 record.ts 写入的 timeline.json 节拍自动对齐生成字幕。
 */
export const PROMO_SCRIPT_BEATS: readonly ScriptBeatConfig[] = [
  {
    beatId: 'scene1_login',
    lines: [
      '在西班牙开店，查工时最怕劳工局',
      '以前纸表记考勤，月底对账头都大',
    ],
  },
  {
    beatId: 'scene1_clock_in',
    lines: [
      '现在店员拿手机，点一下就能打卡',
      '几点上岗几点歇，后台秒级记清楚',
    ],
  },
  {
    beatId: 'scene1_sick_leave_upload',
    lines: [
      '员工请病假，医生证明手机直接传',
      '再也不用翻微信，到处找模糊照片',
    ],
  },
  {
    beatId: 'scene2_whos_in',
    lines: [
      '老板打开电脑，谁在岗谁休假秒懂',
      '几家店今天谁当班，一屏全看清',
    ],
  },
  {
    beatId: 'scene2_weekly_attendance',
    lines: [
      '周考勤蓝条干活，黄条是中间休息',
      '鼠标放上去，几分几秒算得准准的',
    ],
  },
  {
    beatId: 'scene2_locale_and_export',
    lines: [
      '劳工局或做账楼要表，一键切西语',
      '西语PDF直接导，发给做账楼省心',
    ],
  },
] as const

export function getScriptLinesForBeat(beatId: BeatId): readonly string[] {
  const entry = PROMO_SCRIPT_BEATS.find((item) => item.beatId === beatId)
  return entry ? entry.lines : []
}
