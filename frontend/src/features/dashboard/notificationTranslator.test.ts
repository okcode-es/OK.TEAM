import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import type { DashboardNotificationResponse } from '@/api/types'
import { translateDashboardNotification } from './notificationTranslator'

function makeNotif(
  message: string,
  kind: DashboardNotificationResponse['kind'] = 'attendance_alert',
): DashboardNotificationResponse {
  return {
    kind,
    severity: 'warning',
    local_date: '2026-12-08',
    message,
  }
}

describe('translateDashboardNotification', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN')
  })

  it('translates all statutory Spanish labor law alerts without leaking raw English', async () => {
    const samples = [
      'Daily worked hours (10.50h) exceed statutory limit (9.0h)',
      'Inter-shift rest (10.5h) is below statutory minimum of 12h',
      'Continuous shift (7.0h) lacks required >= 15 min break',
      'Part-time employee worked 22.0h exceeding contracted 20.0h/week',
      'Weekly worked hours (44.0h) exceed regular limit (40.0h): 4.0h overtime',
      'Annual overtime (82.0h) exceeds statutory 80h/year cap',
      'Annual overtime (72.0h) approaching statutory 80h/year cap',
    ]

    for (const locale of ['zh-CN', 'es-ES'] as const) {
      await i18n.changeLanguage(locale)
      for (const sample of samples) {
        const translated = translateDashboardNotification(
          makeNotif(sample),
          i18n.t.bind(i18n),
        )
        expect(translated).not.toBe(sample)
        expect(translated).not.toMatch(/Daily worked hours|Inter-shift rest|Continuous shift|Part-time employee|Annual overtime/i)
      }
    }
  })

  it('falls back safely for unknown English attendance alerts', () => {
    const raw = 'Unexpected backend compliance warning'
    const translated = translateDashboardNotification(
      makeNotif(raw, 'attendance_alert'),
      i18n.t.bind(i18n),
    )
    expect(translated).not.toBe(raw)
  })
})
