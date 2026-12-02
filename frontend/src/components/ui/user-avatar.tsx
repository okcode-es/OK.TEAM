import { useEffect, useMemo, useState } from 'react'
import { getApiBaseUrl } from '@/api/client'
import { extractInitials } from '@/lib/spain'
import { cn } from '@/lib/utils'

export type UserAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

export type UserAvatarStatus =
  | 'working'
  | 'remote'
  | 'on_break'
  | 'break'
  | 'paused'
  | 'vacation'
  | 'leave'
  | 'absence'
  | 'sick'
  | 'absenteeism'
  | 'offline'
  | (string & {})

export interface UserAvatarProps {
  /** Employee or user ID used as the primary hash seed (falls back to name). */
  id?: string | null
  /** Display name or preferred name used for smart initials and accessible labels. */
  name?: string | null
  /** Optional legal/full name used when `name` is a single-word Latin nickname (e.g. "Javi" + "Javier Morales" -> "JM"). */
  fullName?: string | null
  /** Optional uploaded photo URL (absolute or API-relative path). */
  avatarUrl?: string | null
  /** Avatar visual size preset (default: 'sm'). */
  size?: UserAvatarSize
  /** Optional live status for the bottom-right status badge. Unknown or omitted hides the badge. */
  status?: UserAvatarStatus | null
  /** Optional accessible label / tooltip for the status badge. */
  statusLabel?: string
  /** Optional override for the status badge cutout border color (defaults to 'border-white'). */
  statusBorderClassName?: string
  /** Extra classes applied to the outer circular avatar container. */
  className?: string
}

export const AVATAR_GRADIENT_PALETTE = [
  {
    id: 'cobalt',
    className: 'bg-gradient-to-br from-blue-600 to-indigo-700',
    from: '#2563EB',
    to: '#4338CA',
  },
  {
    id: 'emerald',
    className: 'bg-gradient-to-br from-emerald-500 to-teal-700',
    from: '#10B981',
    to: '#0F766E',
  },
  {
    id: 'amber',
    className: 'bg-gradient-to-br from-amber-500 to-orange-600',
    from: '#F59E0B',
    to: '#EA580C',
  },
  {
    id: 'deep-indigo',
    className: 'bg-gradient-to-br from-indigo-500 to-blue-800',
    from: '#6366F1',
    to: '#1E40AF',
  },
] as const

const CONTAINER_SIZE_CLASSES: Record<UserAvatarSize, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-16 w-16 text-xl',
}

const STATUS_BADGE_SIZE_CLASSES: Record<UserAvatarSize, string> = {
  xs: 'h-2 w-2 border-[1.5px]',
  sm: 'h-2.5 w-2.5 border-2',
  md: 'h-2.5 w-2.5 border-2',
  lg: 'h-3.5 w-3.5 border-2',
  xl: 'h-4 w-4 border-2',
}

interface StatusBadgeVisual {
  colorClass: string
  pulse?: boolean
}

export function getAvatarGradientIndex(seed?: string | null): 0 | 1 | 2 | 3 {
  const normalized = (seed ?? '').trim()
  if (!normalized) return 0
  let hash = 0
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash << 5) - hash + normalized.charCodeAt(i)) | 0
  }
  return ((hash >>> 0) % 4) as 0 | 1 | 2 | 3
}

function resolveAvatarUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null
  const trimmed = raw.trim()
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed
  }
  if (trimmed.startsWith('/')) {
    return `${getApiBaseUrl()}${trimmed}`
  }
  return trimmed
}

function resolveStatusBadge(status?: string | null): StatusBadgeVisual | null {
  if (!status) return null
  const normalized = status.trim().toLowerCase()
  switch (normalized) {
    case 'working':
    case 'remote':
    case 'onsite':
    case 'trabajando':
      return { colorClass: 'bg-emerald-500', pulse: true }
    case 'on_break':
    case 'break':
    case 'paused':
    case 'descanso':
      return { colorClass: 'bg-amber-400' }
    case 'vacation':
    case 'leave':
    case 'vacaciones':
      return { colorClass: 'bg-sky-400' }
    case 'absence':
    case 'sick':
    case 'ausencia':
    case 'ausencias':
      return { colorClass: 'bg-rose-500' }
    case 'absenteeism':
    case 'absentismo':
    case 'offline':
      return { colorClass: 'bg-slate-300' }
    default:
      return null
  }
}

export function UserAvatar({
  id,
  name,
  fullName,
  avatarUrl,
  size = 'sm',
  status,
  statusLabel,
  statusBorderClassName,
  className,
}: UserAvatarProps) {
  const resolvedUrl = useMemo(() => resolveAvatarUrl(avatarUrl), [avatarUrl])
  const [hasError, setHasError] = useState(false)

  useEffect(() => {
    setHasError(false)
  }, [resolvedUrl])

  const displayLabel = (name ?? '').trim() || (fullName ?? '').trim() || '?'
  const initials = useMemo(
    () => extractInitials(name, fullName),
    [name, fullName],
  )
  const gradient = useMemo(() => {
    const seed = id?.trim() || fullName?.trim() || name?.trim()
    return AVATAR_GRADIENT_PALETTE[getAvatarGradientIndex(seed)]
  }, [id, fullName, name])
  const statusBadge = useMemo(() => resolveStatusBadge(status), [status])

  return (
    <span
      data-slot="user-avatar"
      className={cn(
        'relative inline-flex shrink-0 rounded-full select-none',
        CONTAINER_SIZE_CLASSES[size],
        className,
      )}
    >
      {resolvedUrl && !hasError ? (
        <img
          src={resolvedUrl}
          alt={displayLabel}
          loading="lazy"
          onError={() => setHasError(true)}
          className="aspect-square h-full w-full rounded-full border border-slate-200/40 bg-slate-100 object-cover"
        />
      ) : (
        <span
          role="img"
          aria-label={displayLabel}
          data-gradient={gradient.id}
          className={cn(
            'inline-flex h-full w-full items-center justify-center rounded-full font-sans font-semibold text-white uppercase shadow-inner ring-1 ring-white/10',
            gradient.className,
          )}
        >
          <span className="leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]">
            {initials}
          </span>
        </span>
      )}

      {statusBadge && (
        <span
          data-slot="status-badge"
          data-status={status ?? undefined}
          aria-label={statusLabel}
          aria-hidden={statusLabel ? undefined : true}
          title={statusLabel}
          className={cn(
            'status-badge pointer-events-none absolute right-0 bottom-0 block rounded-full border-2 border-white bg-clip-border',
            STATUS_BADGE_SIZE_CLASSES[size],
            statusBadge.colorClass,
            statusBadge.pulse &&
              'motion-safe:animate-pulse motion-safe:[animation-duration:15s]',
            statusBorderClassName,
          )}
        />
      )}
    </span>
  )
}
