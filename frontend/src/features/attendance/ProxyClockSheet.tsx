import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Coffee,
  Loader2,
  Pause,
  Play,
  ShieldCheck,
  Square,
  UserCheck,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiClient, extractApiError } from '@/api/client'
import type {
  AttendanceEventType,
  EmployeeResponse,
  ProxyClockAttendanceRequest,
  WorkMode,
} from '@/api/types'
import { EmployeeCombobox } from '@/components/EmployeeCombobox'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { InlineNotice } from '@/components/ui/inline-notice'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

type LiveStatus = 'not_clocked_in' | 'working' | 'on_break'

interface ProxyClockSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  employees: EmployeeResponse[]
  defaultEmployeeId?: string
  onSuccess?: () => void | Promise<void>
}

const REASON_PRESET_KEYS = [
  'seniorAssist',
  'noSignal',
  'deviceIssue',
  'urgentProxy',
] as const

function isoDateOffset(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(
    d,
  )
}

function formatMadridTime(iso: string, locale: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Europe/Madrid',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

export function ProxyClockSheet({
  open,
  onOpenChange,
  employees,
  defaultEmployeeId = '',
  onSuccess,
}: ProxyClockSheetProps) {
  const { t, i18n } = useTranslation()
  const isEs = (i18n.language || 'zh-CN').startsWith('es')

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.employment_status === 'active'),
    [employees],
  )

  const [employeeId, setEmployeeId] = useState<string>(defaultEmployeeId)
  const [workMode, setWorkMode] = useState<WorkMode>('onsite')
  const [reason, setReason] = useState<string>('')
  const [statusLoading, setStatusLoading] = useState(false)
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('not_clocked_in')
  const [openClockInUtc, setOpenClockInUtc] = useState<string | null>(null)
  const [submittingAction, setSubmittingAction] =
    useState<AttendanceEventType | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setErrorMsg(null)
    setReason('')
    const preferred =
      defaultEmployeeId &&
      activeEmployees.some((e) => e.id === defaultEmployeeId)
        ? defaultEmployeeId
        : (activeEmployees[0]?.id ?? '')
    setEmployeeId(preferred)
  }, [open, defaultEmployeeId, activeEmployees])

  const loadEmployeeLiveStatus = useCallback(async (targetId: string) => {
    if (!targetId) {
      setLiveStatus('not_clocked_in')
      setOpenClockInUtc(null)
      return
    }
    setStatusLoading(true)
    setErrorMsg(null)
    try {
      const { data, error } = await apiClient.GET('/api/v1/attendance/ledger', {
        params: {
          query: {
            employee_id: targetId,
            date_from: isoDateOffset(-1),
            date_to: isoDateOffset(0),
          },
        },
      })
      if (error || !data) {
        setErrorMsg(extractApiError(error))
        return
      }
      const item = data.items[0]
      const openSession = item?.sessions.find((s) => s.is_open)
      if (!openSession) {
        setLiveStatus('not_clocked_in')
        setOpenClockInUtc(null)
      } else if (openSession.has_open_break) {
        setLiveStatus('on_break')
        setOpenClockInUtc(openSession.clock_in_utc)
      } else {
        setLiveStatus('working')
        setOpenClockInUtc(openSession.clock_in_utc)
      }
    } catch (err) {
      setErrorMsg(extractApiError(err))
    } finally {
      setStatusLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open || !employeeId) return
    void loadEmployeeLiveStatus(employeeId)
  }, [open, employeeId, loadEmployeeLiveStatus])

  const selectedEmployee = useMemo(
    () => activeEmployees.find((e) => e.id === employeeId) ?? null,
    [activeEmployees, employeeId],
  )

  const handleSubmit = async (eventType: AttendanceEventType) => {
    if (!employeeId) {
      setErrorMsg(t('attendance.proxyClock.errors.selectEmployee'))
      return
    }
    const trimmed = reason.trim()
    if (trimmed.length < 2) {
      setErrorMsg(t('attendance.proxyClock.errors.reasonRequired'))
      return
    }

    setSubmittingAction(eventType)
    setErrorMsg(null)
    try {
      const payload: ProxyClockAttendanceRequest = {
        employee_id: employeeId,
        event_type: eventType,
        reason: trimmed,
        work_mode: workMode,
      }
      const { data, error } = await apiClient.POST(
        '/api/v1/attendance/proxy-clock',
        { body: payload },
      )
      if (error || !data) {
        setErrorMsg(extractApiError(error))
        return
      }
      toast.success(
        t('attendance.proxyClock.success', {
          name: data.employee_name,
          action: t(`attendance.events.${eventType}`),
        }),
      )
      await loadEmployeeLiveStatus(employeeId)
      if (onSuccess) {
        await onSuccess()
      }
    } catch (err) {
      setErrorMsg(extractApiError(err))
    } finally {
      setSubmittingAction(null)
    }
  }

  const statusBadgeClass =
    liveStatus === 'working'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : liveStatus === 'on_break'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-slate-200 bg-slate-100 text-slate-600'

  const statusLabel =
    liveStatus === 'working'
      ? t('clock.status.working')
      : liveStatus === 'on_break'
        ? t('clock.status.onBreak')
        : t('clock.status.clockedOut')

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b border-slate-100 px-6 py-4">
          <SheetTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <UserCheck className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            {t('attendance.proxyClock.title')}
          </SheetTitle>
          <SheetDescription className="text-xs text-slate-500">
            {t('attendance.proxyClock.description')}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-5 px-6 py-5">
          {/* Employee selector */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-700">
              {t('attendance.proxyClock.employeeLabel')}
            </Label>
            <EmployeeCombobox
              employees={activeEmployees}
              value={employeeId}
              onValueChange={setEmployeeId}
              placeholder={t('attendance.proxyClock.employeePlaceholder')}
              triggerClassName="w-full"
            />
          </div>

          {/* Live Status Card */}
          {selectedEmployee && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {selectedEmployee.preferred_name ||
                      selectedEmployee.full_name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {selectedEmployee.employee_code}
                    {openClockInUtc
                      ? ` · ${t('attendance.proxyClock.clockedInAt', {
                          time: formatMadridTime(
                            openClockInUtc,
                            isEs ? 'es-ES' : 'zh-CN',
                          ),
                        })}`
                      : ''}
                  </p>
                </div>
                {statusLoading ? (
                  <Loader2
                    className="h-4 w-4 animate-spin text-slate-400"
                    aria-hidden="true"
                  />
                ) : (
                  <Badge variant="outline" className={statusBadgeClass}>
                    {statusLabel}
                  </Badge>
                )}
              </div>
            </div>
          )}

          {/* Mandatory Reason + Quick Presets */}
          <div className="space-y-2">
            <Label
              htmlFor="proxy-clock-reason"
              className="text-xs font-medium text-slate-700"
            >
              {t('attendance.proxyClock.reasonLabel')}{' '}
              <span className="text-rose-600">*</span>
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {REASON_PRESET_KEYS.map((key) => {
                const presetText = t(`attendance.proxyClock.presets.${key}`)
                const isSelected = reason.trim() === presetText
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReason(presetText)}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                      isSelected
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
                    )}
                  >
                    {presetText}
                  </button>
                )
              })}
            </div>
            <textarea
              id="proxy-clock-reason"
              rows={2}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('attendance.proxyClock.reasonPlaceholder')}
              className="flex w-full resize-none rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none"
            />
          </div>

          <Separator />

          {/* Valid Next Actions */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">
                {t('attendance.proxyClock.actionsLabel')}
              </span>
              {liveStatus === 'not_clocked_in' && (
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5">
                  {(['onsite', 'remote'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setWorkMode(mode)}
                      className={cn(
                        'rounded-md px-2 py-0.5 text-xs font-medium transition-colors',
                        workMode === mode
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      {t(`clock.workMode.${mode}`)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {liveStatus === 'not_clocked_in' && (
              <Button
                type="button"
                disabled={
                  statusLoading || submittingAction !== null || !employeeId
                }
                onClick={() => void handleSubmit('clock_in')}
                className="h-11 w-full bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700"
              >
                {submittingAction === 'clock_in' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
                {t('attendance.proxyClock.actions.clockIn')}
              </Button>
            )}

            {liveStatus === 'working' && (
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  disabled={
                    statusLoading || submittingAction !== null || !employeeId
                  }
                  onClick={() => void handleSubmit('break_start')}
                  className="h-11 bg-amber-500 text-sm font-medium text-slate-950 hover:bg-amber-400"
                >
                  {submittingAction === 'break_start' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Pause className="h-4 w-4" aria-hidden="true" />
                  )}
                  {t('attendance.proxyClock.actions.breakStart')}
                </Button>
                <Button
                  type="button"
                  disabled={
                    statusLoading || submittingAction !== null || !employeeId
                  }
                  onClick={() => void handleSubmit('clock_out')}
                  className="h-11 bg-rose-600 text-sm font-medium text-white hover:bg-rose-500"
                >
                  {submittingAction === 'clock_out' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Square className="h-4 w-4" aria-hidden="true" />
                  )}
                  {t('attendance.proxyClock.actions.clockOut')}
                </Button>
              </div>
            )}

            {liveStatus === 'on_break' && (
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  disabled={
                    statusLoading || submittingAction !== null || !employeeId
                  }
                  onClick={() => void handleSubmit('break_end')}
                  className="h-11 bg-emerald-600 text-sm font-medium text-white hover:bg-emerald-500"
                >
                  {submittingAction === 'break_end' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Coffee className="h-4 w-4" aria-hidden="true" />
                  )}
                  {t('attendance.proxyClock.actions.breakEnd')}
                </Button>
                <Button
                  type="button"
                  disabled={
                    statusLoading || submittingAction !== null || !employeeId
                  }
                  onClick={() => void handleSubmit('clock_out')}
                  className="h-11 bg-rose-600 text-sm font-medium text-white hover:bg-rose-500"
                >
                  {submittingAction === 'clock_out' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Square className="h-4 w-4" aria-hidden="true" />
                  )}
                  {t('attendance.proxyClock.actions.clockOut')}
                </Button>
              </div>
            )}
          </div>

          {errorMsg && (
            <InlineNotice tone="danger" role="alert">
              {errorMsg}
            </InlineNotice>
          )}

          {/* Compliance Audit Notice */}
          <div className="mt-auto flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs text-slate-600">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]"
              aria-hidden="true"
            />
            <span>{t('attendance.proxyClock.complianceNotice')}</span>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
