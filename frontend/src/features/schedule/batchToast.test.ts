import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import type { BatchCreateShiftsResponse } from '@/api/types'
import { formatBatchResultToast } from './batchToast'

describe('formatBatchResultToast', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN')
  })

  it('returns success tone when all shifts are created with zero skips', () => {
    const res: BatchCreateShiftsResponse = {
      created: [],
      skipped: [],
      created_count: 10,
      skipped_count: 0,
    }
    const toast = formatBatchResultToast(res, i18n.t.bind(i18n))
    expect(toast.tone).toBe('success')
    expect(toast.message).toContain('10')
  })

  it('aggregates duplicate skip reasons into a concise partial summary', () => {
    const res: BatchCreateShiftsResponse = {
      created: [],
      skipped: [
        {
          index: 0,
          employee_id: 'e1',
          start_at_utc: '2026-12-07T09:00:00Z',
          end_at_utc: '2026-12-07T17:00:00Z',
          reason_code: 'overlap',
          detail: 'overlap',
        },
        {
          index: 1,
          employee_id: 'e1',
          start_at_utc: '2026-12-08T09:00:00Z',
          end_at_utc: '2026-12-08T17:00:00Z',
          reason_code: 'overlap',
          detail: 'overlap',
        },
        {
          index: 2,
          employee_id: 'e2',
          start_at_utc: '2026-12-08T09:00:00Z',
          end_at_utc: '2026-12-08T17:00:00Z',
          reason_code: 'part_time_cap',
          detail: 'cap',
        },
      ],
      created_count: 5,
      skipped_count: 3,
    }
    const toast = formatBatchResultToast(res, i18n.t.bind(i18n))
    expect(toast.tone).toBe('success')
    expect(toast.message).toContain('5')
    expect(toast.message).toContain('3')
    expect(toast.message).toContain('·')
  })

  it('returns info tone when every item is skipped', () => {
    const res: BatchCreateShiftsResponse = {
      created: [],
      skipped: [
        {
          index: 0,
          employee_id: 'e1',
          start_at_utc: '2026-12-07T09:00:00Z',
          end_at_utc: '2026-12-07T17:00:00Z',
          reason_code: 'leave_conflict',
          detail: 'leave',
        },
      ],
      created_count: 0,
      skipped_count: 1,
    }
    const toast = formatBatchResultToast(res, i18n.t.bind(i18n))
    expect(toast.tone).toBe('info')
    expect(toast.message).toContain('1')
  })
})
