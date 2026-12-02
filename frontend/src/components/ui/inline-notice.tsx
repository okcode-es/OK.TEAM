import type { ReactNode } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
} from 'lucide-react'
import { cn } from '@/lib/utils'

export type InlineNoticeTone = 'info' | 'warning' | 'danger' | 'success'

interface InlineNoticeProps {
  tone?: InlineNoticeTone
  title?: ReactNode
  children: ReactNode
  className?: string
  role?: 'alert' | 'status'
  hideIcon?: boolean
}

const TONE_CONFIG: Record<
  InlineNoticeTone,
  {
    accentBorder: string
    iconBg: string
    Icon: typeof Info
  }
> = {
  info: {
    accentBorder: 'border-l-[#2563EB]',
    iconBg: 'bg-slate-100 text-[#2563EB]',
    Icon: Info,
  },
  warning: {
    accentBorder: 'border-l-amber-500',
    iconBg: 'bg-amber-50/90 text-amber-600',
    Icon: AlertTriangle,
  },
  danger: {
    accentBorder: 'border-l-rose-500',
    iconBg: 'bg-rose-50/90 text-rose-600',
    Icon: AlertCircle,
  },
  success: {
    accentBorder: 'border-l-emerald-500',
    iconBg: 'bg-emerald-50/90 text-emerald-600',
    Icon: CheckCircle2,
  },
}

/**
 * Restrained persistent inline notice for compliance warnings, read-only locks,
 * and blocking form validation messages. Uses a neutral white/soft-gray card
 * with a crisp 3px semantic left accent bar instead of full colored banners.
 */
export function InlineNotice({
  tone = 'info',
  title,
  children,
  className,
  role,
  hideIcon = false,
}: InlineNoticeProps) {
  const { accentBorder, iconBg, Icon } = TONE_CONFIG[tone]
  const resolvedRole = role ?? (tone === 'danger' ? 'alert' : 'status')

  return (
    <div
      role={resolvedRole}
      className={cn(
        'flex items-start gap-2.5 rounded-xl border border-slate-200/80 border-l-[3px] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.03)]',
        accentBorder,
        className,
      )}
    >
      {!hideIcon && (
        <span
          className={cn(
            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
            iconBg,
          )}
          aria-hidden="true"
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        {title && (
          <div className="font-semibold text-slate-900">{title}</div>
        )}
        <div>{children}</div>
      </div>
    </div>
  )
}
