import { useEffect, useRef, useState } from 'react'
import { ChevronDown, LogOut, UserRound, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { UserAvatar } from '@/components/common/UserAvatar'
import { useAuth } from '@/features/auth/AuthContext'
import { useClockState } from '@/features/clock/ClockStateContext'
import { SUPPORTED_LOCALES, type SupportedLocale } from '@/i18n'
import { cn } from '@/lib/utils'

interface QuickClockBarProps {
  onOpenProfile?: () => void
}

export function QuickClockBar({ onOpenProfile }: QuickClockBarProps) {
  const { t, i18n } = useTranslation()
  const { activeTenant, signOut } = useAuth()
  const { employee, error: clockError, clearError } = useClockState()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const activeLocale = (i18n.language as SupportedLocale) || 'zh-CN'
  const displayName =
    employee?.preferred_name ||
    employee?.full_name ||
    activeTenant?.display_name ||
    ''

  useEffect(() => {
    if (!menuOpen) return
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  return (
    <div className="relative flex shrink-0 items-center gap-3">
      {clockError && (
        <div
          role="alert"
          aria-live="polite"
          className="fixed top-14 right-4 z-50 flex max-w-sm items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 shadow-sm"
        >
          <span className="flex-1">{clockError}</span>
          <button
            type="button"
            onClick={clearError}
            aria-label={t('common.close')}
            className="shrink-0 text-rose-500 hover:text-rose-800"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Low-Key Segmented Language Switcher */}
      <div
        className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-slate-900 p-0.5 lg:border lg:border-slate-200/80 lg:bg-slate-100/90"
        role="group"
        aria-label={t('locale.label')}
      >
        {SUPPORTED_LOCALES.map((locale) => {
          const isActive = activeLocale === locale
          return (
            <button
              key={locale}
              type="button"
              aria-pressed={isActive}
              onClick={() => void i18n.changeLanguage(locale)}
              className={cn(
                'h-7 rounded-md px-2.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none',
                isActive
                  ? 'bg-slate-700 font-semibold text-white lg:bg-white lg:text-slate-900 lg:shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                  : 'font-medium text-slate-400 hover:text-slate-200 lg:text-slate-500 lg:hover:text-slate-800',
              )}
            >
              {locale === 'zh-CN' ? '中文' : 'ES'}
            </button>
          )
        })}
      </div>

      {/* User Avatar Menu */}
      <div ref={menuRef} className="relative hidden lg:block">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={t('nav.userMenuLabel')}
          title={displayName}
          className="flex items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none"
        >
          <UserAvatar
            avatarUrl={employee?.avatar_url}
            name={displayName}
            size="sm"
          />
          <span className="max-w-36 truncate text-xs font-medium text-slate-700">
            {displayName}
          </span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform',
              menuOpen && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute top-full right-0 z-40 mt-2 w-52 rounded-2xl border border-slate-200/75 bg-white p-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.08)]"
          >
            <div className="border-b border-slate-100 px-3 py-2">
              <div className="truncate text-xs font-semibold text-slate-900">
                {displayName}
              </div>
              {activeTenant && (
                <div className="truncate text-[11px] text-slate-500">
                  {t(`roles.${activeTenant.role}`)}
                </div>
              )}
            </div>
            <div className="mt-1 space-y-0.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  onOpenProfile?.()
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:bg-slate-50 focus-visible:outline-none"
              >
                <UserRound className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t('nav.myProfile')}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  void signOut()
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 focus-visible:bg-rose-50 focus-visible:outline-none"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('nav.signOut')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
