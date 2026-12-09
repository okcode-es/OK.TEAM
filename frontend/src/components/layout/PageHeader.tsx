import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: ReactNode
  titleId?: string
  subtitle?: ReactNode
  eyebrow?: ReactNode
  actions?: ReactNode
  className?: string
}

export function PageHeader({
  title,
  titleId,
  subtitle,
  eyebrow,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6',
        className,
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        {eyebrow && (
          <div className="text-xs font-medium text-slate-500 tabular-nums">
            {eyebrow}
          </div>
        )}
        <h1
          id={titleId}
          className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl"
        >
          {title}
        </h1>
        {subtitle && (
          <p className="hidden text-sm leading-relaxed text-slate-600 sm:block">
            {subtitle}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex shrink-0 flex-nowrap items-center justify-end gap-2.5 overflow-x-auto sm:overflow-visible">
          {actions}
        </div>
      )}
    </header>
  )
}
