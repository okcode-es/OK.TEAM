import { Calendar } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { UpcomingHolidayResponse } from '@/api/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface HolidayListCardProps {
  holidays: UpcomingHolidayResponse[]
  limit?: number
  className?: string
}

function computeDaysUntil(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return null
  const targetUtc = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  )
  const now = new Date()
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((targetUtc - todayUtc) / 86_400_000)
}

export function HolidayListCard({
  holidays,
  limit = 4,
  className,
}: HolidayListCardProps) {
  const { t, i18n } = useTranslation()
  const isEs = (i18n.language || 'zh-CN').startsWith('es')
  const visibleHolidays = holidays.slice(0, limit)

  return (
    <Card className={className}>
      <CardHeader className="pb-1">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Calendar className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
          {t('dashboard.holidays.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 pb-2">
        {visibleHolidays.length === 0 ? (
          <p className="py-2 text-xs text-slate-500">
            {t('dashboard.holidays.empty')}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibleHolidays.map((h, idx) => {
              const isPrimary = idx === 0
              const parsedDate = new Date(`${h.date}T12:00:00Z`)
              const monthLabel = Number.isNaN(parsedDate.getTime())
                ? h.date.slice(5, 7)
                : isEs
                  ? new Intl.DateTimeFormat('es-ES', {
                      month: 'short',
                      timeZone: 'UTC',
                    })
                      .format(parsedDate)
                      .replace('.', '')
                      .toUpperCase()
                  : `${parsedDate.getUTCMonth() + 1}月`
              const dayLabel = Number.isNaN(parsedDate.getTime())
                ? h.date.slice(8, 10)
                : String(parsedDate.getUTCDate()).padStart(2, '0')

              const daysUntil = computeDaysUntil(h.date)
              let countdownLabel: string | null = null
              if (daysUntil !== null && daysUntil >= 0) {
                if (daysUntil === 0) {
                  countdownLabel = t('dashboard.holidays.today')
                } else if (daysUntil === 1) {
                  countdownLabel = t('dashboard.holidays.daysCountOne', {
                    count: 1,
                  })
                } else {
                  countdownLabel = t('dashboard.holidays.daysCountOther', {
                    count: daysUntil,
                  })
                }
              }

              return (
                <li
                  key={`${h.date}-${h.name_es}`}
                  className="flex items-center justify-between gap-3 py-3 first:pt-2 last:pb-2"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        'flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl text-center tabular-nums',
                        isPrimary
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-700',
                      )}
                    >
                      <span
                        className={cn(
                          'text-[10px] leading-none font-semibold tracking-wide uppercase',
                          isPrimary ? 'text-blue-100' : 'text-slate-500',
                        )}
                      >
                        {monthLabel}
                      </span>
                      <span className="mt-1 text-sm leading-none font-bold tabular-nums">
                        {dayLabel}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900">
                        {isEs ? h.name_es : h.name_zh}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {isEs ? h.name_zh : h.name_es}
                      </div>
                    </div>
                  </div>

                  {countdownLabel && (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
                      {countdownLabel}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
