import type { TFunction } from 'i18next'
import type {
  BatchCreateShiftsResponse,
  BatchShiftSkipReason,
} from '@/api/types'

export function formatBatchResultToast(
  result: BatchCreateShiftsResponse,
  t: TFunction,
): { tone: 'success' | 'info'; message: string } {
  if (result.skipped_count === 0) {
    return {
      tone: 'success',
      message: t('schedule.batch.successSummary', {
        created: result.created_count,
      }),
    }
  }

  const reasonCounts = new Map<BatchShiftSkipReason, number>()
  for (const item of result.skipped) {
    reasonCounts.set(
      item.reason_code,
      (reasonCounts.get(item.reason_code) ?? 0) + 1,
    )
  }
  const reasons = Array.from(reasonCounts.entries())
    .map(([code, count]) =>
      t(`schedule.batch.skipReasons.${code}`, { count }),
    )
    .join(' · ')

  if (result.created_count === 0) {
    return {
      tone: 'info',
      message: t('schedule.batch.allSkippedSummary', {
        skipped: result.skipped_count,
        reasons,
      }),
    }
  }

  return {
    tone: 'success',
    message: t('schedule.batch.partialSummary', {
      created: result.created_count,
      skipped: result.skipped_count,
      reasons,
    }),
  }
}
