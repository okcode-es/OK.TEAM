import { describe, expect, it } from 'vitest'
import {
  SPAIN_REGIONS,
  capitalizeFirstLetter,
  extractInitials,
  formatDurationHhMm,
  formatIsoDateLocale,
  formatSignedSaldoMinutes,
} from './spain'

describe('spain utilities', () => {
  it('covers all 19 Spanish autonomous communities and cities', () => {
    expect(SPAIN_REGIONS).toHaveLength(19)
    expect(SPAIN_REGIONS.some((r) => r.code === 'ES-MD')).toBe(true)
    expect(SPAIN_REGIONS.some((r) => r.code === 'ES-CN')).toBe(true)
  })

  it('extracts CJK single surname character and Latin first+last initials', () => {
    expect(extractInitials('林小红')).toBe('林')
    expect(extractInitials('周明', 'Zhou Ming')).toBe('周')
    expect(extractInitials('Javier Morales')).toBe('JM')
    expect(extractInitials('Elena Chen')).toBe('EC')
    expect(extractInitials('Javi', 'Javier Morales')).toBe('JM')
    expect(extractInitials('Ana')).toBe('AN')
    expect(extractInitials('', '')).toBe('?')
    expect(extractInitials(null, undefined)).toBe('?')
  })

  it('capitalizes only the first letter for Spanish dates', () => {
    expect(capitalizeFirstLetter('martes, 1 de diciembre de 2026')).toBe(
      'Martes, 1 de diciembre de 2026',
    )
    expect(capitalizeFirstLetter('')).toBe('')
  })

  it('formats ISO dates as DD/MM/YYYY for es-ES and YYYY-MM-DD for zh-CN', () => {
    expect(formatIsoDateLocale('2026-12-08', 'es-ES')).toBe('08/12/2026')
    expect(formatIsoDateLocale('2026-12-08T10:00:00Z', 'es')).toBe('08/12/2026')
    expect(formatIsoDateLocale('2026-12-08', 'zh-CN')).toBe('2026-12-08')
    expect(formatIsoDateLocale(null, 'es-ES')).toBe('—')
    expect(formatIsoDateLocale('', 'zh-CN', 'N/A')).toBe('N/A')
  })

  it('formats durations and signed balance minutes cleanly', () => {
    expect(formatDurationHhMm(0)).toBe('00h 00min')
    expect(formatDurationHhMm(-15)).toBe('00h 00min')
    expect(formatDurationHhMm(125)).toBe('02h 05min')
    expect(formatSignedSaldoMinutes(90)).toBe('+01h 30min')
    expect(formatSignedSaldoMinutes(-45)).toBe('-00h 45min')
  })
})
