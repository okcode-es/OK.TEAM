import type { TFunction } from 'i18next'
import type { DashboardNotificationResponse } from '@/api/types'

function cleanDecimal(raw: string): string {
  const num = Number(raw)
  if (!Number.isFinite(num)) return raw
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)))
}

export function translateDashboardNotification(
  notif: DashboardNotificationResponse,
  t: TFunction,
): string {
  const msg = (notif.message || '').trim()

  // 1. Daily worked hours exceed statutory limit (Art. 34.3 ET)
  const dailyMaxMatch =
    /^Daily worked hours \(([\d.]+)h\) exceed statutory limit \(([\d.]+)h/i.exec(
      msg,
    )
  if (dailyMaxMatch) {
    return t('dashboard.notifications.alerts.dailyMaxExceeded', {
      actual: cleanDecimal(dailyMaxMatch[1]),
      limit: cleanDecimal(dailyMaxMatch[2]),
    })
  }

  // 2. Inter-shift rest below statutory minimum 12h (Art. 34.3 ET)
  const restMatch =
    /^Inter-shift rest \(([\d.]+)h\) is below statutory minimum(?: of ([\d.]+)h)?/i.exec(
      msg,
    )
  if (restMatch) {
    return t('dashboard.notifications.alerts.interShiftRestViolation', {
      actual: cleanDecimal(restMatch[1]),
      limit: cleanDecimal(restMatch[2] ?? '12'),
    })
  }

  // 3. Continuous shift lacks required break (Art. 34.4 ET)
  const breakMatch =
    /^Continuous shift \(([\d.]+)h\) lacks required >=?\s*(\d+)\s*min break/i.exec(
      msg,
    )
  if (breakMatch) {
    return t('dashboard.notifications.alerts.missingContinuousBreak', {
      actual: cleanDecimal(breakMatch[1]),
      limit: breakMatch[2],
    })
  }

  // 4. Part-time overtime prohibited (Art. 12.4.c ET)
  const partTimeMatch =
    /^Part-time employee worked ([\d.]+)h exceeding contracted ([\d.]+)h\/week/i.exec(
      msg,
    )
  if (partTimeMatch) {
    return t('dashboard.notifications.alerts.partTimeOvertimeProhibited', {
      actual: cleanDecimal(partTimeMatch[1]),
      limit: cleanDecimal(partTimeMatch[2]),
    })
  }

  // 5. Weekly regular limit overtime (Art. 34.1 ET)
  const weeklyMatch =
    /^Weekly worked hours \(([\d.]+)h\) exceed regular limit \(([\d.]+)h\):\s*([\d.]+)h overtime/i.exec(
      msg,
    )
  if (weeklyMatch) {
    return t('dashboard.notifications.alerts.weeklyOvertime', {
      actual: cleanDecimal(weeklyMatch[1]),
      limit: cleanDecimal(weeklyMatch[2]),
      overtime: cleanDecimal(weeklyMatch[3]),
    })
  }

  // 6. Annual overtime exceeded 80h cap (Art. 35.2 ET)
  const annualExceededMatch =
    /^Annual overtime \(([\d.]+)h\) exceeds statutory ([\d.]+)h\/year cap/i.exec(
      msg,
    )
  if (annualExceededMatch) {
    return t('dashboard.notifications.alerts.annualOvertimeExceeded', {
      actual: cleanDecimal(annualExceededMatch[1]),
      limit: cleanDecimal(annualExceededMatch[2]),
    })
  }

  // 7. Annual overtime approaching 80h cap (Art. 35.2 ET)
  const annualWarningMatch =
    /^Annual overtime \(([\d.]+)h\) approaching statutory ([\d.]+)h\/year cap/i.exec(
      msg,
    )
  if (annualWarningMatch) {
    return t('dashboard.notifications.alerts.annualOvertimeWarning', {
      actual: cleanDecimal(annualWarningMatch[1]),
      limit: cleanDecimal(annualWarningMatch[2]),
    })
  }

  // 8. Attendance correction entry
  const correctionMatch = /^Corrección de fichaje:\s*(.*)$/i.exec(msg)
  if (correctionMatch) {
    const reason = correctionMatch[1].trim()
    return reason
      ? t('dashboard.notifications.alerts.attendanceCorrectionWithReason', {
          reason,
        })
      : t('dashboard.notifications.alerts.attendanceCorrection')
  }

  // Fallback: never expose raw English compliance text in UI
  if (notif.kind === 'attendance_alert') {
    return t('dashboard.notifications.alerts.genericAttendanceAlert')
  }
  if (notif.kind === 'attendance_correction') {
    return t('dashboard.notifications.alerts.attendanceCorrection')
  }
  return msg || t('dashboard.notifications.alerts.genericAttendanceAlert')
}
