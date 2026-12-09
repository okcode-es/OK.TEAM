import { useEffect, useRef, useState } from 'react'
import { ChevronDown, LogOut, Search, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { UserAvatar } from '@/components/ui/user-avatar'
import { useAuth } from '@/features/auth/AuthContext'
import { useClockState } from '@/features/clock/ClockStateContext'
import { SUPPORTED_LOCALES, type SupportedLocale } from '@/i18n'
import { formatDurationHhMm } from '@/lib/spain'
import { cn } from '@/lib/utils'

interface QuickClockBarProps {
  onOpenProfile?: () => void
  onOpenAttendance?: () => void
  onOpenCommandPalette?: () => void
}

export function QuickClockBar({
  onOpenProfile,
  onOpenAttendance,
  onOpenCommandPalette,
}: QuickClockBarProps) {
  const { t, i18n } = useTranslation()
  const { activeTenant, signOut } = useAuth()
  const { employee, clockState, hasEmployeeProfile, liveWorkedMinutes } =
    useClockState()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)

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

  const clockStatus = clockState?.status ?? 'not_clocked_in'
  const isActiveShift =
    hasEmployeeProfile &&
    (clockStatus === 'working' ||
      clockStatus === 'remote' ||
      clockStatus === 'on_break')
  const isOnBreak = clockStatus === 'on_break'

  return (
    <div className="relative flex shrink-0 items-center gap-2 sm:gap-3">
      {/* Mobile-Only Compact Active-Shift Pill (only shown when working or on break) */}
      {isActiveShift && (
        <button
          type="button"
          onClick={() => onOpenAttendance?.()}
          aria-label={t('clock.mobilePillAria', {
            duration: formatDurationHhMm(liveWorkedMinutes),
          })}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none lg:hidden',
            isOnBreak
              ? 'border-amber-400/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
              : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30',
          )}
        >
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              isOnBreak ? 'bg-amber-400' : 'animate-pulse bg-emerald-400',
            )}
            aria-hidden="true"
          />
          <span>{formatDurationHhMm(liveWorkedMinutes)}</span>
        </button>
      )}

      {/* Global Quick Search Trigger (Ctrl/Cmd+K) */}
      {onOpenCommandPalette && (
        <>
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label={t('commandPalette.title')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-900 hover:text-white focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none lg:hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label={t('commandPalette.title')}
            className="hidden h-8 items-center gap-2 rounded-lg border border-slate-200/85 bg-slate-50/90 px-2.5 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100/80 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none lg:inline-flex"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="xl:hidden">{t('commandPalette.triggerShort')}</span>
            <span className="hidden xl:inline">{t('commandPalette.triggerLabel')}</span>
            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500">
              {isMac ? '⌘K' : 'Ctrl K'}
            </kbd>
          </button>
        </>
      )}

      {/* Low-Key Segmented Language Switcher (Desktop header; moved to drawer on mobile) */}
      <div
        className="hidden shrink-0 items-center gap-0.5 rounded-lg border border-slate-200/80 bg-slate-100/90 p-0.5 lg:inline-flex"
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
            id={employee?.id ?? activeTenant?.tenant_id}
            avatarUrl={employee?.avatar_url}
            name={displayName}
            fullName={employee?.full_name}
            size="sm"
            status={clockState?.status}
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
