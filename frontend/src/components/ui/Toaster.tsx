import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  dismissToast,
  subscribeToasts,
  type ToastItem,
  type ToastVariant,
} from '@/lib/toast'
import { cn } from '@/lib/utils'

const VARIANT_ICON: Record<
  ToastVariant,
  { Icon: typeof CheckCircle2; iconCls: string }
> = {
  success: { Icon: CheckCircle2, iconCls: 'text-emerald-600' },
  error: { Icon: AlertCircle, iconCls: 'text-rose-600' },
  warning: { Icon: AlertTriangle, iconCls: 'text-amber-600' },
  info: { Icon: Info, iconCls: 'text-[#2563EB]' },
}

function ToastCard({ item }: { item: ToastItem }) {
  const { t } = useTranslation()
  const [paused, setPaused] = useState(false)
  const remainingRef = useRef(item.durationMs)
  const startedAtRef = useRef(Date.now())

  useEffect(() => {
    if (paused) return
    startedAtRef.current = Date.now()
    const timer = window.setTimeout(() => {
      dismissToast(item.id)
    }, Math.max(250, remainingRef.current))

    return () => {
      window.clearTimeout(timer)
      const elapsed = Date.now() - startedAtRef.current
      remainingRef.current = Math.max(0, remainingRef.current - elapsed)
    }
  }, [item.id, paused])

  const { Icon, iconCls } = VARIANT_ICON[item.variant]

  return (
    <div
      role={item.variant === 'error' ? 'alert' : 'status'}
      aria-live={item.variant === 'error' ? 'assertive' : 'polite'}
      data-toast-variant={item.variant}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onClick={() => dismissToast(item.id)}
      className={cn(
        'pointer-events-auto flex w-full max-w-sm cursor-pointer items-start gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-lg transition-all duration-200 motion-reduce:transition-none',
        'hover:border-slate-300/90',
      )}
    >
      <Icon
        className={cn('mt-0.5 h-4 w-4 shrink-0', iconCls)}
        aria-hidden="true"
      />
      <p className="min-w-0 flex-1 text-sm leading-snug font-medium text-slate-900">
        {item.message}
      </p>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          dismissToast(item.id)
        }}
        aria-label={t('common.close')}
        className="mt-0.5 shrink-0 rounded-md p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-blue-600/30 focus-visible:outline-none"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}

export function Toaster() {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  useEffect(() => subscribeToasts(setToasts), [])

  if (toasts.length === 0) return null

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed right-4 bottom-24 left-4 z-[100] flex flex-col items-end gap-2.5 sm:right-5 sm:bottom-5 sm:left-auto"
    >
      {toasts.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </div>
  )
}
