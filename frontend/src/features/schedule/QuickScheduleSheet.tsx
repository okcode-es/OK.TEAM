import { useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, Check, Clock, Moon, Search, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiClient, extractApiError } from '@/api/client'
import type {
  CreateShiftRequest,
  EmployeeResponse,
  EmployeeScheduleRowResponse,
  ShiftStatus,
  StoreResponse,
} from '@/api/types'
import { formatBatchResultToast } from './batchToast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { InlineNotice } from '@/components/ui/inline-notice'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { UserAvatar } from '@/components/ui/user-avatar'
import { isImeComposing, localDateAndTimeInZoneToUtcIso } from '@/lib/ime'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const MAX_BATCH_ITEMS = 200

const TIME_PRESETS = [
  { key: 'presetMorning', start: '09:00', end: '17:00', breakMins: '30' },
  { key: 'presetAfternoon', start: '14:00', end: '22:00', breakMins: '30' },
  { key: 'presetFullDay', start: '10:00', end: '18:30', breakMins: '30' },
] as const

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

function parseTimeToMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return hours * 60 + minutes
}

function formatDayPill(
  isoDate: string,
  locale: string,
): { weekday: string; dayNum: string } {
  const parsed = new Date(`${isoDate}T12:00:00Z`)
  if (Number.isNaN(parsed.getTime())) {
    return { weekday: isoDate, dayNum: '' }
  }
  const weekday = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(parsed)
  const dayNum = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  }).format(parsed)
  return { weekday, dayNum }
}

function formatHours(value: number | string, locale: string): string {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num)) return String(value)
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(num)
}

export interface QuickScheduleSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  rows: EmployeeScheduleRowResponse[]
  employeesById: Map<string, EmployeeResponse>
  stores: StoreResponse[]
  defaultStoreId: string
  storeTimezone: string
  weekDays: string[]
  preselectedEmployeeId: string | null
  onCreated: () => Promise<void>
}

export function QuickScheduleSheet(props: QuickScheduleSheetProps) {
  const formKey = `${props.open ? 'open' : 'closed'}:${props.preselectedEmployeeId ?? 'all'}:${props.weekDays[0] ?? ''}:${props.defaultStoreId}`

  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent
        side="right"
        className="w-full bg-white p-0 sm:max-w-lg"
      >
        {props.open && <QuickScheduleForm key={formKey} {...props} />}
      </SheetContent>
    </Sheet>
  )
}

function QuickScheduleForm({
  onOpenChange,
  rows,
  employeesById,
  stores,
  defaultStoreId,
  storeTimezone,
  weekDays,
  preselectedEmployeeId,
  onCreated,
}: QuickScheduleSheetProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language || 'zh-CN'

  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>(() => {
    if (preselectedEmployeeId) {
      return [preselectedEmployeeId]
    }
    return rows.slice(0, 28).map((r) => r.employee_id)
  })
  const [employeeQuery, setEmployeeQuery] = useState('')
  const [selectedDays, setSelectedDays] = useState<string[]>(() =>
    weekDays.slice(0, 5),
  )
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('17:00')
  const [plannedBreakMinutes, setPlannedBreakMinutes] = useState('30')
  const [targetStoreId, setTargetStoreId] = useState<string>(
    defaultStoreId || 'auto',
  )
  const [shiftStatus, setShiftStatus] = useState<ShiftStatus>('draft')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const selectedEmpSet = useMemo(
    () => new Set(selectedEmployeeIds),
    [selectedEmployeeIds],
  )
  const selectedDaySet = useMemo(() => new Set(selectedDays), [selectedDays])

  const visibleEmployees = useMemo(() => {
    const q = employeeQuery.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        r.full_name.toLowerCase().includes(q) ||
        r.employee_code.toLowerCase().includes(q),
    )
  }, [rows, employeeQuery])

  const timeMetrics = useMemo(() => {
    const startMins = parseTimeToMinutes(startTime)
    const endMins = parseTimeToMinutes(endTime)
    const breakMins = Math.max(0, Number.parseInt(plannedBreakMinutes, 10) || 0)
    if (startMins === null || endMins === null || startMins === endMins) {
      return {
        valid: false,
        isOvernight: false,
        grossMinutes: 0,
        netMinutes: 0,
        breakMins,
      }
    }
    const isOvernight = endMins < startMins
    const grossMinutes = isOvernight
      ? 24 * 60 - startMins + endMins
      : endMins - startMins
    const netMinutes = grossMinutes - breakMins
    return {
      valid: grossMinutes > 0 && breakMins >= 0 && breakMins < grossMinutes,
      isOvernight,
      grossMinutes,
      netMinutes,
      breakMins,
    }
  }, [startTime, endTime, plannedBreakMinutes])

  const totalShiftsCount = selectedEmployeeIds.length * selectedDays.length
  const exceedsBatchLimit = totalShiftsCount > MAX_BATCH_ITEMS
  const needsBreakWarning =
    timeMetrics.valid &&
    timeMetrics.netMinutes > 360 &&
    timeMetrics.breakMins < 15

  const toggleEmployee = (employeeId: string) => {
    setSelectedEmployeeIds((prev) =>
      prev.includes(employeeId)
        ? prev.filter((id) => id !== employeeId)
        : [...prev, employeeId],
    )
  }

  const toggleDay = (dayIso: string) => {
    setSelectedDays((prev) =>
      prev.includes(dayIso)
        ? prev.filter((d) => d !== dayIso)
        : [...prev, dayIso].sort(),
    )
  }

  const handleSelectAllVisible = () => {
    setSelectedEmployeeIds((prev) => {
      const next = new Set(prev)
      for (const r of visibleEmployees) {
        next.add(r.employee_id)
      }
      return Array.from(next)
    })
  }

  const handleClearEmployees = () => {
    setSelectedEmployeeIds([])
  }

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault()
    if (
      submitting ||
      totalShiftsCount === 0 ||
      exceedsBatchLimit ||
      !timeMetrics.valid
    ) {
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const sortedDays = [...selectedDays].sort()
      const orderedEmployees = rows
        .filter((r) => selectedEmpSet.has(r.employee_id))
        .map((r) => r.employee_id)

      const storeById = new Map(stores.map((s) => [s.id, s]))
      const explicitStore =
        targetStoreId && targetStoreId !== 'auto'
          ? storeById.get(targetStoreId)
          : undefined

      const items: CreateShiftRequest[] = []
      for (const employeeId of orderedEmployees) {
        const emp = employeesById.get(employeeId)
        const empPrimaryStore = emp?.primary_store_id
          ? storeById.get(emp.primary_store_id)
          : undefined
        const effectiveTz =
          explicitStore?.timezone ?? empPrimaryStore?.timezone ?? storeTimezone
        const resolvedStoreId =
          targetStoreId && targetStoreId !== 'auto'
            ? targetStoreId
            : (emp?.primary_store_id ?? (defaultStoreId || null))

        for (const dayIso of sortedDays) {
          const endDayIso = timeMetrics.isOvernight
            ? addDaysIso(dayIso, 1)
            : dayIso
          items.push({
            employee_id: employeeId,
            start_at_utc: localDateAndTimeInZoneToUtcIso(
              dayIso,
              startTime,
              effectiveTz,
            ),
            end_at_utc: localDateAndTimeInZoneToUtcIso(
              endDayIso,
              endTime,
              effectiveTz,
            ),
            planned_break_minutes: timeMetrics.breakMins,
            status: shiftStatus === 'cancelled' ? 'draft' : shiftStatus,
            notes: notes.trim(),
            store_id: resolvedStoreId,
          })
        }
      }

      const res = await apiClient.POST('/api/v1/shifts/batch', {
        body: { items },
      })
      if (res.error || !res.data) {
        setFormError(extractApiError(res.error, t('common.error')))
        return
      }

      const summary = formatBatchResultToast(res.data, t)
      if (summary.tone === 'success') {
        toast.success(summary.message)
      } else {
        toast.info(summary.message)
      }

      onOpenChange(false)
      await onCreated()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="flex h-full min-h-0 flex-col"
    >
      <SheetHeader>
        <SheetTitle>{t('schedule.batch.title')}</SheetTitle>
        <SheetDescription>
          {t('schedule.batch.description', { timezone: storeTimezone })}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
        {formError && (
          <InlineNotice tone="danger" role="alert">
            {formError}
          </InlineNotice>
        )}

        {/* 1. Employee selection */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              {t('schedule.batch.employeesLabel')}
              <span className="font-normal text-slate-500 tabular-nums">
                (
                {t('schedule.batch.employeesSelected', {
                  selected: selectedEmployeeIds.length,
                  total: rows.length,
                })}
                )
              </span>
            </Label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className="rounded-md px-2 py-1 text-xs font-medium text-[#2563EB] transition-colors hover:bg-blue-50"
              >
                {t('schedule.batch.selectAll')}
              </button>
              <span className="text-slate-300" aria-hidden="true">
                |
              </span>
              <button
                type="button"
                onClick={handleClearEmployees}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100"
              >
                {t('schedule.batch.clearSelection')}
              </button>
            </div>
          </div>

          {rows.length > 5 && (
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={employeeQuery}
                onChange={(e) => setEmployeeQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isImeComposing(e)) {
                    e.preventDefault()
                  }
                }}
                placeholder={t('schedule.batch.searchEmployees')}
                className="h-9 pl-8 text-xs"
              />
            </div>
          )}

          <div className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200/80 bg-white">
            {visibleEmployees.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500">
                {t('schedule.batch.noMatchingEmployees')}
              </p>
            ) : (
              visibleEmployees.map((row) => {
                const checked = selectedEmpSet.has(row.employee_id)
                const emp = employeesById.get(row.employee_id)
                const isPartTime = row.work_schedule_type === 'part_time'
                return (
                  <button
                    key={row.employee_id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleEmployee(row.employee_id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors hover:bg-slate-50/90 focus-visible:bg-blue-50/50 focus-visible:outline-none',
                      checked && 'bg-blue-50/40',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                          checked
                            ? 'border-[#2563EB] bg-[#2563EB] text-white'
                            : 'border-slate-300 bg-white',
                        )}
                      >
                        {checked && (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        )}
                      </span>
                      <UserAvatar
                        id={row.employee_id}
                        name={emp?.preferred_name || row.full_name}
                        fullName={row.full_name}
                        avatarUrl={emp?.avatar_url}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-slate-900">
                          {row.full_name}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="tabular-nums">{row.employee_code}</span>
                          <span>·</span>
                          <span>
                            {isPartTime
                              ? t('schedule.partTimeTag')
                              : t('schedule.fullTimeTag')}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-medium text-slate-600 tabular-nums">
                      {formatHours(row.weekly_net_hours, locale)}h /{' '}
                      {formatHours(row.contracted_weekly_hours, locale)}h
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </section>

        {/* 2. Weekdays selection */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <CalendarDays
                className="h-3.5 w-3.5 text-slate-500"
                aria-hidden="true"
              />
              {t('schedule.batch.daysLabel')}
            </Label>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedDays(weekDays.slice(0, 5))}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-blue-50 hover:text-[#2563EB]"
              >
                {t('schedule.batch.presetWeekdays')}
              </button>
              <button
                type="button"
                onClick={() => setSelectedDays(weekDays.slice(0, 6))}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-blue-50 hover:text-[#2563EB]"
              >
                {t('schedule.batch.presetMonSat')}
              </button>
              <button
                type="button"
                onClick={() => setSelectedDays([...weekDays])}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-blue-50 hover:text-[#2563EB]"
              >
                {t('schedule.batch.presetFullWeek')}
              </button>
              <button
                type="button"
                onClick={() => setSelectedDays([])}
                className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                {t('schedule.batch.clearDays')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((dayIso) => {
              const active = selectedDaySet.has(dayIso)
              const { weekday, dayNum } = formatDayPill(dayIso, locale)
              return (
                <button
                  key={dayIso}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDay(dayIso)}
                  className={cn(
                    'flex flex-col items-center justify-center rounded-lg border px-1 py-2 text-center transition-colors focus-visible:ring-4 focus-visible:ring-blue-600/10 focus-visible:outline-none',
                    active
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40',
                  )}
                >
                  <span className="text-[11px] font-medium leading-tight">
                    {weekday}
                  </span>
                  <span
                    className={cn(
                      'mt-0.5 text-[10px] tabular-nums',
                      active ? 'text-blue-100' : 'text-slate-500',
                    )}
                  >
                    {dayNum}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* 3. Shift time presets & inputs */}
        <section className="space-y-3">
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              {t('schedule.batch.timePresetsLabel')}
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {TIME_PRESETS.map((preset) => {
                const isSelected =
                  startTime === preset.start &&
                  endTime === preset.end &&
                  plannedBreakMinutes === preset.breakMins
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => {
                      setStartTime(preset.start)
                      setEndTime(preset.end)
                      setPlannedBreakMinutes(preset.breakMins)
                    }}
                    className={cn(
                      'rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors',
                      isSelected
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
                    )}
                  >
                    {t(`schedule.batch.${preset.key}`)}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="batch-start-time">
                {t('schedule.batch.startTime')}
              </Label>
              <Input
                id="batch-start-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <Label htmlFor="batch-end-time">
                  {t('schedule.batch.endTime')}
                </Label>
                {timeMetrics.isOvernight && (
                  <Badge
                    variant="outline"
                    className="border-indigo-200 bg-indigo-50 px-1.5 py-0 text-[10px] text-indigo-700"
                  >
                    <Moon className="mr-0.5 h-2.5 w-2.5" aria-hidden="true" />
                    {t('schedule.batch.overnightBadge')}
                  </Badge>
                )}
              </div>
              <Input
                id="batch-end-time"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="batch-break">
                {t('schedule.batch.plannedBreak')}
              </Label>
              <Input
                id="batch-break"
                type="number"
                min={0}
                max={240}
                value={plannedBreakMinutes}
                onChange={(e) => setPlannedBreakMinutes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="batch-status">{t('schedule.batch.status')}</Label>
              <Select
                value={shiftStatus}
                onValueChange={(v) => setShiftStatus(v as ShiftStatus)}
              >
                <SelectTrigger id="batch-status" className="w-full bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">
                    {t('schedule.statuses.draft')}
                  </SelectItem>
                  <SelectItem value="published">
                    {t('schedule.statuses.published')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {stores.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="batch-store">
                {t('schedule.batch.targetStore')}
              </Label>
              <Select value={targetStoreId} onValueChange={setTargetStoreId}>
                <SelectTrigger id="batch-store" className="w-full bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">
                    {t('schedule.batch.storeAuto')}
                  </SelectItem>
                  {stores.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.code} · {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="batch-notes">{t('schedule.batch.notes')}</Label>
            <Input
              id="batch-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isImeComposing(e)) {
                  e.preventDefault()
                  void handleSubmit()
                }
              }}
              placeholder={t('schedule.batch.notesPlaceholder')}
            />
          </div>
        </section>

        {/* 4. Validation & Preview */}
        {!timeMetrics.valid && (
          <InlineNotice tone="danger">
            {t('schedule.batch.invalidTime')}
          </InlineNotice>
        )}

        {exceedsBatchLimit && (
          <InlineNotice tone="danger">
            {t('schedule.batch.limitExceeded', {
              max: MAX_BATCH_ITEMS,
              count: totalShiftsCount,
            })}
          </InlineNotice>
        )}

        {needsBreakWarning && (
          <InlineNotice tone="warning">
            {t('schedule.batch.breakWarning')}
          </InlineNotice>
        )}

        {timeMetrics.valid && totalShiftsCount > 0 && !exceedsBatchLimit && (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs text-slate-700">
            <div className="font-semibold text-slate-900">
              {t('schedule.batch.previewTitle')}
            </div>
            <p className="mt-1 font-medium text-slate-800 tabular-nums">
              {t('schedule.batch.previewShiftsCount', {
                total: totalShiftsCount,
                employees: selectedEmployeeIds.length,
                days: selectedDays.length,
              })}
            </p>
            <p className="mt-0.5 text-slate-600 tabular-nums">
              {t('schedule.batch.previewHours', {
                perShift: formatHours(timeMetrics.netMinutes / 60, locale),
                perEmployee: formatHours(
                  (timeMetrics.netMinutes * selectedDays.length) / 60,
                  locale,
                ),
              })}
            </p>
            <p className="mt-1.5 leading-relaxed text-slate-500">
              {t('schedule.batch.previewSkipNote')}
            </p>
          </div>
        )}
      </div>

      <SheetFooter className="flex-row flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={() => onOpenChange(false)}
        >
          {t('schedule.batch.cancel')}
        </Button>
        <Button
          type="submit"
          disabled={
            submitting ||
            totalShiftsCount === 0 ||
            exceedsBatchLimit ||
            !timeMetrics.valid
          }
          className="tabular-nums"
        >
          {submitting
            ? t('schedule.batch.submitting')
            : t('schedule.batch.submit', { count: totalShiftsCount })}
        </Button>
      </SheetFooter>
    </form>
  )
}
