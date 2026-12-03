import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const DEFAULT_EMPTY_ILLUSTRATION = '/assets/ui-kit/empty-state-workspace.jpg'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  className?: string
  showIllustration?: boolean
  illustrationSrc?: string
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  className,
  showIllustration = true,
  illustrationSrc = DEFAULT_EMPTY_ILLUSTRATION,
}: EmptyStateProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const renderIllustration = showIllustration && !imgFailed

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-slate-200/55 bg-white px-6 py-10 text-center shadow-[0_2px_12px_rgba(15,23,42,0.04)]',
        className,
      )}
    >
      {renderIllustration ? (
        <div className="mb-3 w-36 overflow-hidden rounded-xl">
          <img
            src={illustrationSrc}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="aspect-[4/3] w-full object-contain mix-blend-multiply select-none"
          />
        </div>
      ) : (
        <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-full border border-slate-200/70 bg-slate-50 text-slate-500">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <Button
          type="button"
          size="sm"
          onClick={onAction}
          className="mt-4 bg-[#2563EB] text-white hover:bg-blue-700"
        >
          {actionLabel}
        </Button>
      )}
    </div>
  )
}
