import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck2, CheckCircle2, Gift, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiClient, extractApiError } from '@/api/client'
import type { HolidayWorkCandidateResponse } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { InlineNotice } from '@/components/ui/inline-notice'
import { toast } from '@/lib/toast'

interface HolidayCompOffPanelProps {
  year: number
  onGranted?: () => void | Promise<void>
}

export function HolidayCompOffPanel({
  year,
  onGranted,
}: HolidayCompOffPanelProps) {
  const { t, i18n } = useTranslation()
  const isEs = (i18n.language || 'zh-CN').startsWith('es')

  const [candidates, setCandidates] = useState<HolidayWorkCandidateResponse[]>(
    [],
  )
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [daysByKey, setDaysByKey] = useState<Record<string, number>>({})
  const [grantingKey, setGrantingKey] = useState<string | null>(null)
  const [showGranted, setShowGranted] = useState(false)

  const loadCandidates = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const { data, error } = await apiClient.GET(
        '/api/v1/leaves/holiday-work-candidates',
        { params: { query: { year } } },
      )
      if (error || !data) {
        setErrorMsg(extractApiError(error))
        return
      }
      setCandidates(data.items)
    } catch (err) {
      setErrorMsg(extractApiError(err))
    } finally {
      setLoading(false)
    }
  }, [year])

  useEffect(() => {
    void loadCandidates()
  }, [loadCandidates])

  const pendingItems = candidates.filter((c) => !c.already_granted)
  const grantedItems = candidates.filter((c) => c.already_granted)
  const visibleItems = showGranted ? candidates : pendingItems

  const handleGrant = async (c: HolidayWorkCandidateResponse) => {
    const key = `${c.employee_id}:${c.holiday_date}`
    const days = Math.max(1, Math.min(5, daysByKey[key] ?? 1))
    setGrantingKey(key)
    setErrorMsg(null)
    try {
      const { error } = await apiClient.POST(
        '/api/v1/leaves/holiday-comp-off/grant',
        {
          body: {
            employee_id: c.employee_id,
            holiday_date: c.holiday_date,
            days,
            note: '',
          },
        },
      )
      if (error) {
        setErrorMsg(extractApiError(error))
        return
      }
      toast.success(
        t('leaves.holidayCompOff.grantSuccess', {
          name: c.employee_name,
          days,
        }),
      )
      await loadCandidates()
      if (onGranted) {
        await onGranted()
      }
    } catch (err) {
      setErrorMsg(extractApiError(err))
    } finally {
      setGrantingKey(null)
    }
  }

  if (loading || (candidates.length === 0 && !errorMsg)) {
    return null
  }

  return (
    <section className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarCheck2
            className="h-4 w-4 text-amber-700"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-slate-900">
            {t('leaves.holidayCompOff.title')}
          </h3>
          {pendingItems.length > 0 && (
            <Badge
              variant="outline"
              className="border-amber-300 bg-amber-100/80 text-amber-900"
            >
              {t('leaves.holidayCompOff.pendingCount', {
                count: pendingItems.length,
              })}
            </Badge>
          )}
        </div>

        {grantedItems.length > 0 && (
          <button
            type="button"
            onClick={() => setShowGranted((v) => !v)}
            className="text-xs font-medium text-[#2563EB] hover:underline"
          >
            {showGranted
              ? t('leaves.holidayCompOff.hideGranted')
              : t('leaves.holidayCompOff.showGranted', {
                  count: grantedItems.length,
                })}
          </button>
        )}
      </div>

      <p className="mt-1 text-xs text-slate-600">
        {t('leaves.holidayCompOff.subtitle')}
      </p>

      {errorMsg && (
        <div className="mt-2.5">
          <InlineNotice tone="danger" role="alert">
            {errorMsg}
          </InlineNotice>
        </div>
      )}

      {visibleItems.length > 0 && (
        <div className="mt-3 divide-y divide-amber-200/60 rounded-lg border border-amber-200/70 bg-white">
          {visibleItems.map((c) => {
            const key = `${c.employee_id}:${c.holiday_date}`
            const daysVal = daysByKey[key] ?? 1
            const isGranting = grantingKey === key
            const holidayTitle = isEs ? c.holiday_name_es : c.holiday_name_zh

            return (
              <div
                key={key}
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-slate-900">
                    <span className="truncate">{c.employee_name}</span>
                    <span className="text-xs font-normal text-slate-500">
                      ({c.employee_code})
                    </span>
                    <Badge
                      variant="outline"
                      className="border-rose-200 bg-rose-50 text-[11px] text-rose-700"
                    >
                      {c.holiday_date} · {holidayTitle}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {c.store_name} ·{' '}
                    {t('leaves.holidayCompOff.workedHours', {
                      hours: Number(c.worked_hours).toFixed(1),
                    })}
                  </p>
                </div>

                {c.already_granted ? (
                  <Badge
                    variant="outline"
                    className="border-emerald-200 bg-emerald-50 text-emerald-700"
                  >
                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                    {t('leaves.holidayCompOff.grantedBadge', {
                      days: c.granted_days ?? 1,
                    })}
                  </Badge>
                ) : (
                  <div className="flex shrink-0 items-center gap-2">
                    <label className="flex items-center gap-1 text-xs text-slate-600">
                      <span>+</span>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        step={1}
                        value={daysVal}
                        onChange={(e) =>
                          setDaysByKey((prev) => ({
                            ...prev,
                            [key]: Math.max(
                              1,
                              Math.min(5, Number(e.target.value) || 1),
                            ),
                          }))
                        }
                        aria-label={t('leaves.holidayCompOff.daysInputAria')}
                        className="h-8 w-14 rounded-md border border-slate-200 bg-white px-2 text-center text-xs font-medium text-slate-900 tabular-nums focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none"
                      />
                      <span>{t('leaves.holidayCompOff.dayUnit')}</span>
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isGranting}
                      onClick={() => void handleGrant(c)}
                      className="h-8 bg-[#2563EB] px-3 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      {isGranting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {t('leaves.holidayCompOff.grantButton')}
                    </Button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
