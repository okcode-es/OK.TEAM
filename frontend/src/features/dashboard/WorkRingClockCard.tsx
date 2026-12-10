import { useMemo, useState } from 'react'
import { CalendarPlus, Clock, Coffee, Laptop, MapPin, Pause, Play, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AttendanceEventType, TodayClockSegmentResponse, WorkMode } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ManualDayClockSheet } from '@/features/attendance/ManualDayClockSheet'
import { useClockState } from '@/features/clock/ClockStateContext'
import { formatDurationHhMm } from '@/lib/spain'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

interface RingGaugeProps {
  percent: number
  color: string
  trackColor?: string
  valueText: string
  label: string
  subLabel: string
}

function RingGauge({
  percent,
  color,
  trackColor = '#E2E8F0',
  valueText,
  label,
  subLabel,
}: RingGaugeProps) {
  const size = 96
  const strokeWidth = 8
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, percent))
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <div className="relative flex h-24 w-24 items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={trackColor}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-300"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
          <span className="text-xs font-bold tracking-tight text-slate-900 tabular-nums">
            {valueText}
          </span>
        </div>
      </div>
      <div className="text-xs font-medium text-slate-700">{label}</div>
      <div className="text-[11px] text-slate-500 tabular-nums">{subLabel}</div>
    </div>
  )
}

function formatTimeShort(
  isoUtc: string,
  locale: string,
  timeZone: string,
): string {
  const date = new Date(isoUtc)
  if (Number.isNaN(date.getTime())) return '--:--'
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(date)
}

function formatNowHhMm(timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date())
}

function localTodayHhMmToUtcIso(hhmm: string, timeZone: string): string | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim())
  if (!match) return null
  const targetH = Number(match[1])
  const targetM = Number(match[2])
  const now = new Date()
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).formatToParts(now)
  const year = Number(parts.find((p) => p.type === 'year')?.value)
  const month = Number(parts.find((p) => p.type === 'month')?.value)
  const day = Number(parts.find((p) => p.type === 'day')?.value)
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null
  }
  // Iteratively resolve exact UTC instant for local wall-clock time in timeZone (DST-safe).
  let guessMs = Date.UTC(year, month - 1, day, targetH, targetM, 0, 0)
  for (let i = 0; i < 3; i += 1) {
    const tzParts = new Intl.DateTimeFormat('en-GB', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
    }).formatToParts(new Date(guessMs))
    const gY = Number(tzParts.find((p) => p.type === 'year')?.value)
    const gMo = Number(tzParts.find((p) => p.type === 'month')?.value)
    const gD = Number(tzParts.find((p) => p.type === 'day')?.value)
    const gH = Number(tzParts.find((p) => p.type === 'hour')?.value)
    const gMi = Number(tzParts.find((p) => p.type === 'minute')?.value)
    const desiredAsUtc = Date.UTC(year, month - 1, day, targetH, targetM, 0, 0)
    const shownAsUtc = Date.UTC(gY, gMo - 1, gD, gH, gMi, 0, 0)
    const diffMs = desiredAsUtc - shownAsUtc
    if (diffMs === 0) break
    guessMs += diffMs
  }
  return new Date(guessMs).toISOString()
}

export function WorkRingClockCard() {
  const { t, i18n } = useTranslation()
  const {
    hasEmployeeProfile,
    clockState,
    clockBusy,
    workMode,
    setWorkMode,
    liveWorkedMinutes,
    liveBreakMinutes,
    autoBreakRemainingSeconds,
    performClockAction,
  } = useClockState()

  const locale = i18n.language || 'zh-CN'
  const isEs = locale.startsWith('es')
  const timeZone = 'Europe/Madrid'
  const [manualOpen, setManualOpen] = useState(false)
  const [timeInputMode, setTimeInputMode] = useState<'live' | 'manual'>('live')
  const [manualTimeHhMm, setManualTimeHhMm] = useState<string>(() =>
    formatNowHhMm(timeZone),
  )

  const handlePunchClick = async (
    eventType: Exclude<AttendanceEventType, 'correction'>,
  ) => {
    if (timeInputMode === 'live') {
      await performClockAction(eventType)
      return
    }
    const utcIso = localTodayHhMmToUtcIso(manualTimeHhMm, timeZone)
    if (!utcIso) {
      toast.error(t('clock.manualPanel.invalidTime'))
      return
    }
    const ok = await performClockAction(eventType, utcIso)
    if (ok) {
      setManualTimeHhMm(formatNowHhMm(timeZone))
    }
  }

  const status = clockState?.status ?? 'not_clocked_in'
  const isWorking = status === 'working' || status === 'remote'
  const isOnBreak = status === 'on_break'
  const isClockedOut = !isWorking && !isOnBreak

  const targetMinutes = clockState?.target_daily_minutes || 480
  const breakMinutes = liveBreakMinutes
  const effectivePolicy = clockState?.effective_break_policy ?? null
  const breakTargetMinutes =
    effectivePolicy?.effective_duration_minutes ??
    effectivePolicy?.duration_minutes ??
    clockState?.default_break_minutes ??
    60

  const effectiveRuleSummary = useMemo(() => {
    if (!effectivePolicy) return null
    const paidSuffix = effectivePolicy.is_paid
      ? isEs
        ? ' · Retribuido'
        : ' · 带薪'
      : ''
    if (
      effectivePolicy.break_mode === 'fixed_window' &&
      effectivePolicy.windows.length > 0
    ) {
      const winStr = effectivePolicy.windows
        .map((w) => `${w.start}–${w.end}`)
        .join(', ')
      return isEs
        ? `Pausa programada: ${winStr}${paidSuffix}`
        : `午休时段：${winStr}${paidSuffix}`
    }
    const mins =
      effectivePolicy.effective_duration_minutes ??
      effectivePolicy.duration_minutes ??
      30
    return isEs
      ? `Descanso previsto: ${mins} min${paidSuffix}`
      : `预设休息：${mins} 分钟${paidSuffix}`
  }, [effectivePolicy, isEs])

  const countdownFormatted = useMemo(() => {
    if (autoBreakRemainingSeconds === null) return null
    const m = Math.floor(autoBreakRemainingSeconds / 60)
    const s = autoBreakRemainingSeconds % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }, [autoBreakRemainingSeconds])

  const workedPercent = useMemo(() => {
    if (targetMinutes <= 0) return 0
    return Math.min(100, Math.round((liveWorkedMinutes / targetMinutes) * 100))
  }, [liveWorkedMinutes, targetMinutes])

  const breakPercent = useMemo(() => {
    if (breakMinutes <= 0 || breakTargetMinutes <= 0) return 0
    return Math.min(100, Math.round((breakMinutes / breakTargetMinutes) * 100))
  }, [breakMinutes, breakTargetMinutes])

  if (!hasEmployeeProfile || !clockState) {
    return null
  }

  const segments: TodayClockSegmentResponse[] = clockState.today_segments ?? []

  const statusBadge = isWorking
    ? {
        label:
          status === 'remote'
            ? t('clock.workMode.remote')
            : t('clock.status.working'),
        cls:
          status === 'remote'
            ? 'border-sky-200 bg-sky-50 text-sky-700'
            : 'border-emerald-200 bg-emerald-50 text-emerald-700',
      }
    : isOnBreak
      ? {
          label: t('clock.status.onBreak'),
          cls: 'border-amber-200 bg-amber-50 text-amber-800',
        }
      : {
          label: t('clock.status.clockedOut'),
          cls: 'border-slate-200 bg-slate-100 text-slate-600',
        }

  return (
    <Card className="gap-5 py-6">
      <CardHeader className="flex flex-row items-center justify-between gap-2 px-6 pb-0">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Clock className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
          <span>{isEs ? 'Registro de jornada' : '今日工时打卡'}</span>
        </CardTitle>
        <Badge variant="outline" className={cn('text-[11px]', statusBadge.cls)}>
          {statusBadge.label}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4 px-6">
        {effectiveRuleSummary && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5">
              <Coffee className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              {effectiveRuleSummary}
            </span>
            {isOnBreak && countdownFormatted && (
              <Badge
                variant="outline"
                className="border-amber-200 bg-amber-50 text-[11px] text-amber-800 tabular-nums"
              >
                {isEs
                  ? `Fin auto ${countdownFormatted}`
                  : `自动结束倒计时 ${countdownFormatted}`}
              </Badge>
            )}
          </div>
        )}

        {/* Live vs Manual Time Mode Switcher */}
        <div className="space-y-2">
          <div
            className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200/80 bg-slate-100/80 p-0.5"
            role="group"
            aria-label={t('clock.manualPanel.modeManual')}
          >
            <button
              type="button"
              disabled={clockBusy}
              aria-pressed={timeInputMode === 'live'}
              onClick={() => setTimeInputMode('live')}
              className={cn(
                'h-7 rounded-md text-xs font-medium transition-colors',
                timeInputMode === 'live'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {t('clock.manualPanel.modeLive')}
            </button>
            <button
              type="button"
              disabled={clockBusy}
              aria-pressed={timeInputMode === 'manual'}
              onClick={() => {
                setTimeInputMode('manual')
                setManualTimeHhMm(formatNowHhMm(timeZone))
              }}
              className={cn(
                'h-7 rounded-md text-xs font-medium transition-colors',
                timeInputMode === 'manual'
                  ? 'bg-white text-[#2563EB] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {t('clock.manualPanel.modeManual')}
            </button>
          </div>

          {timeInputMode === 'manual' && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-200/80 bg-blue-50/40 px-3 py-2">
              <Label
                htmlFor="clock-panel-manual-time"
                className="text-xs font-medium text-slate-700"
              >
                {isClockedOut
                  ? t('clock.manualPanel.clockInLabel')
                  : isWorking
                    ? t('clock.manualPanel.breakOrOutLabel')
                    : t('clock.manualPanel.resumeOrOutLabel')}
              </Label>
              <Input
                id="clock-panel-manual-time"
                type="time"
                value={manualTimeHhMm}
                onChange={(e) => setManualTimeHhMm(e.target.value)}
                disabled={clockBusy}
                className="h-8 w-28 border-slate-200 bg-white text-xs tabular-nums"
              />
            </div>
          )}
        </div>

        {/* State-Locked Clock Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {isClockedOut && (
            <>
              <Select
                value={workMode}
                onValueChange={(v) => setWorkMode(v as WorkMode)}
                disabled={clockBusy}
              >
                <SelectTrigger
                  className="h-9 min-w-28 flex-1 border-slate-200 bg-white text-xs"
                  aria-label={t('clock.workModeLabel')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="onsite">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('clock.workMode.onsite')}
                    </span>
                  </SelectItem>
                  <SelectItem value="remote">
                    <span className="inline-flex items-center gap-1.5">
                      <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('clock.workMode.remote')}
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                size="sm"
                disabled={clockBusy}
                onClick={() => void handlePunchClick('clock_in')}
                className="h-9 flex-1 bg-[#2563EB] text-xs text-white hover:bg-blue-700"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {t('clock.actions.clockIn')}
              </Button>
            </>
          )}

          {isWorking && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={clockBusy}
                onClick={() => void handlePunchClick('break_start')}
                className="h-9 flex-1 border-amber-200 bg-amber-50 text-xs text-amber-800 hover:bg-amber-100"
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                {t('clock.actions.pause')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={clockBusy}
                onClick={() => void handlePunchClick('clock_out')}
                className="h-9 flex-1 border-rose-200 bg-rose-50 text-xs text-rose-700 hover:bg-rose-100"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                {t('clock.actions.clockOut')}
              </Button>
            </>
          )}

          {isOnBreak && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={clockBusy}
                onClick={() => void handlePunchClick('break_end')}
                className="h-9 flex-1 border-amber-200 bg-amber-50 text-xs text-amber-800 hover:bg-amber-100"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {t('clock.actions.resume')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={clockBusy}
                onClick={() => void handlePunchClick('clock_out')}
                className="h-9 flex-1 border-rose-200 bg-rose-50 text-xs text-rose-700 hover:bg-rose-100"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                {t('clock.actions.clockOut')}
              </Button>
            </>
          )}
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setManualOpen(true)}
          className="h-8 w-full border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <CalendarPlus className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
          {t('attendance.manualDay.trigger')}
        </Button>

        {/* Two Pure-SVG Progress Rings */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
          <RingGauge
            percent={workedPercent}
            color="#2563EB"
            valueText={formatDurationHhMm(liveWorkedMinutes)}
            label={isEs ? 'Trabajado' : '已工作'}
            subLabel={`${isEs ? 'Meta' : '目标'} ${formatDurationHhMm(targetMinutes)}`}
          />
          <RingGauge
            percent={breakPercent}
            color="#D97706"
            valueText={formatDurationHhMm(breakMinutes)}
            label={isEs ? 'Descanso' : '已休息'}
            subLabel={`${workedPercent}%`}
          />
        </div>

        {/* Real-time Today's Segments */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            {isEs ? 'Tramos de hoy' : '今日时段明细'}
          </div>
          {segments.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2.5 text-xs text-slate-500">
              {isEs
                ? 'Aún no hay fichajes registrados hoy.'
                : '今日暂无打卡分段记录。'}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {segments.map((seg, idx) => {
                const startStr = formatTimeShort(
                  seg.start_utc,
                  locale,
                  timeZone,
                )
                const endStr = seg.end_utc
                  ? formatTimeShort(seg.end_utc, locale, timeZone)
                  : isEs
                    ? 'En curso'
                    : '进行中'
                const isBreak = seg.kind === 'break'
                return (
                  <li
                    key={`${seg.start_utc}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/75 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {isBreak ? (
                        <Coffee
                          className="h-3.5 w-3.5 shrink-0 text-amber-600"
                          aria-hidden="true"
                        />
                      ) : (
                        <Clock
                          className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="font-medium text-slate-800">
                        {isBreak
                          ? isEs
                            ? 'Descanso'
                            : '休息'
                          : isEs
                            ? 'Trabajo'
                            : '工作'}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {startStr} → {endStr}
                      </span>
                    </div>
                    <span className="shrink-0 font-medium text-slate-700 tabular-nums">
                      {formatDurationHhMm(seg.duration_minutes)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </CardContent>
      <ManualDayClockSheet
        open={manualOpen}
        onOpenChange={setManualOpen}
      />
    </Card>
  )
}
