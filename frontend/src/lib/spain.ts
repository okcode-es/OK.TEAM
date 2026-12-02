export interface SpainRegionOption {
  code: string
  nameEs: string
  nameZh: string
}

export const SPAIN_REGIONS: SpainRegionOption[] = [
  { code: 'ES-MD', nameEs: 'Comunidad de Madrid', nameZh: '马德里自治区' },
  { code: 'ES-CT', nameEs: 'Cataluña', nameZh: '加泰罗尼亚' },
  { code: 'ES-AN', nameEs: 'Andalucía', nameZh: '安达卢西亚' },
  { code: 'ES-VC', nameEs: 'Comunitat Valenciana', nameZh: '瓦伦西亚自治区' },
  { code: 'ES-GA', nameEs: 'Galicia', nameZh: '加利西亚' },
  { code: 'ES-PV', nameEs: 'País Vasco', nameZh: '巴斯克' },
  { code: 'ES-CL', nameEs: 'Castilla y León', nameZh: '卡斯蒂利亚-莱昂' },
  { code: 'ES-CM', nameEs: 'Castilla-La Mancha', nameZh: '卡斯蒂利亚-拉曼恰' },
  { code: 'ES-CN', nameEs: 'Canarias', nameZh: '加那利群岛' },
  { code: 'ES-IB', nameEs: 'Illes Balears', nameZh: '巴利阿里群岛' },
  { code: 'ES-AR', nameEs: 'Aragón', nameZh: '阿拉贡' },
  { code: 'ES-AS', nameEs: 'Principado de Asturias', nameZh: '阿斯图里亚斯' },
  { code: 'ES-CB', nameEs: 'Cantabria', nameZh: '坎塔布里亚' },
  { code: 'ES-EX', nameEs: 'Extremadura', nameZh: '埃斯特雷马杜拉' },
  { code: 'ES-MC', nameEs: 'Región de Murcia', nameZh: '穆尔西亚' },
  { code: 'ES-NC', nameEs: 'Comunidad Foral de Navarra', nameZh: '纳瓦拉' },
  { code: 'ES-RI', nameEs: 'La Rioja', nameZh: '拉里奥哈' },
  { code: 'ES-CE', nameEs: 'Ceuta', nameZh: '休达' },
  { code: 'ES-ML', nameEs: 'Melilla', nameZh: '梅利利亚' },
]

export function formatDurationHhMm(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes))
  const hours = Math.floor(safe / 60)
  const minutes = safe % 60
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}min`
}

export function formatSignedSaldoMinutes(saldoMinutes: number): string {
  const sign = saldoMinutes >= 0 ? '+' : '-'
  const abs = Math.abs(Math.round(saldoMinutes))
  const hours = Math.floor(abs / 60)
  const minutes = abs % 60
  return `${sign}${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}min`
}

const CJK_CHAR_RE = /[\u3400-\u4DBF\u4E00-\u9FFF]/

/**
 * Site-wide avatar placeholder initials rule:
 * - Chinese / CJK names -> single surname character ("林小红" -> "林")
 * - Latin names -> first + last initials ("Javier Morales" -> "JM", "Elena Chen" -> "EC")
 * - When a single-word Latin preferred name (e.g. "Javi") is paired with a multi-word fullName
 *   ("Javier Morales"), falls back to fullName so initials are "JM" instead of "JA".
 * - Empty -> "?"
 */
export function extractInitials(
  name?: string | null,
  fullName?: string | null,
): string {
  const primary = (name ?? '').trim()
  const secondary = (fullName ?? '').trim()
  if (!primary && !secondary) return '?'

  for (const candidate of [primary, secondary]) {
    if (!candidate) continue
    const chars = Array.from(candidate)
    if (CJK_CHAR_RE.test(chars[0] ?? '')) {
      return chars[0]
    }
    const cjkMatch = candidate.match(CJK_CHAR_RE)
    if (cjkMatch) {
      return cjkMatch[0]
    }
  }

  for (const candidate of [primary, secondary]) {
    if (!candidate) continue
    const parts = candidate.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      const first = Array.from(parts[0])[0] ?? ''
      const last = Array.from(parts[parts.length - 1])[0] ?? ''
      return `${first}${last}`.toUpperCase()
    }
  }

  const fallback = primary || secondary
  return Array.from(fallback).slice(0, 2).join('').toUpperCase()
}

/**
 * Capitalizes only the first Unicode letter of a string so Spanish dates keep
 * lowercase month names and prepositions (e.g. "Martes, 1 de diciembre de 2026").
 */
export function capitalizeFirstLetter(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

/**
 * Formats an ISO YYYY-MM-DD date string in locale-native form:
 * - es-ES -> DD/MM/YYYY (e.g. "28/11/1990")
 * - zh-CN -> YYYY-MM-DD (e.g. "1990-11-28")
 */
export function formatIsoDateLocale(
  isoDate: string | null | undefined,
  locale: string,
  emptyFallback = '—',
): string {
  if (!isoDate) return emptyFallback
  const trimmed = isoDate.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed)
  if (!match) return trimmed
  const [, year, month, day] = match
  if (locale.startsWith('es')) {
    return `${day}/${month}/${year}`
  }
  return `${year}-${month}-${day}`
}

