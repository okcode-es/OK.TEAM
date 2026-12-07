import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarClock,
  CalendarDays,
  Clock,
  CornerDownLeft,
  FileSpreadsheet,
  FileText,
  Globe,
  Home,
  IdCard,
  Megaphone,
  Search,
  Store as StoreIcon,
  Tablet,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiClient } from '@/api/client'
import type { EmployeeResponse } from '@/api/types'
import type { NavSection } from '@/components/layout/AppShell'
import { UserAvatar } from '@/components/ui/user-avatar'
import { useAuth } from '@/features/auth/AuthContext'
import { isImeComposing } from '@/lib/ime'
import { cn } from '@/lib/utils'

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onNavigate: (section: NavSection) => void
  onOpenEmployeeProfile: (employeeId: string, employeeName?: string) => void
  disabled?: boolean
}

type PaletteEntry =
  | {
      id: string
      group: 'pages' | 'actions'
      label: string
      subtitle?: string
      keywords: string
      icon: typeof Home
      onSelect: () => void
    }
  | {
      id: string
      group: 'employees'
      label: string
      subtitle?: string
      keywords: string
      employee: EmployeeResponse
      onSelect: () => void
    }

const SECTION_KEYWORDS: Record<NavSection, string> = {
  dashboard: 'dashboard inicio home 工作台 首页 仪表盘',
  employees: 'employees personal organizacion 员工 花名册 组织 通讯录',
  attendance: 'attendance fichaje registro jornada 考勤 打卡 工时',
  schedule: 'schedule turnos horario 排班 班次',
  leaves: 'leaves ausencias vacaciones baja 请假 假期 年假 病假 日历',
  kiosk: 'kiosk terminal tablet 平板 打卡终端',
  documents: 'documents documentos nomina contrato 文档 合同 工资单 签收',
  announcements: 'announcements comunicados avisos 公告 通知 制度',
  payroll: 'payroll nomina cierre gestoria 薪资 工资 关账',
  reports: 'reports informes estadisticas pdf csv 报表 统计 导出',
  stores: 'stores centros tiendas 门店 店铺',
  members: 'members usuarios permisos roles 成员 账号 权限',
  organization: 'organization empresa configuracion 企业设置 公司 规则',
  apps: 'apps aplicaciones 应用',
  profile: 'profile perfil cuenta 我的 档案 个人资料',
}

export function CommandPalette({
  open,
  onOpenChange,
  onNavigate,
  onOpenEmployeeProfile,
  disabled = false,
}: CommandPaletteProps) {
  const { t, i18n } = useTranslation()
  const { activeTenant } = useAuth()
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const employeeCacheRef = useRef<Map<string, EmployeeResponse[]>>(new Map())

  const titleId = useId()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [employees, setEmployees] = useState<EmployeeResponse[]>([])
  const [loadingEmployees, setLoadingEmployees] = useState(false)

  const role = activeTenant?.role
  const tenantId = activeTenant?.tenant_id ?? null
  const canSearchEmployees = Boolean(tenantId && role && role !== 'employee')
  const isEs = (i18n.language || 'zh-CN').startsWith('es')

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    if (disabled) return
    const onGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onGlobalKeyDown)
    return () => window.removeEventListener('keydown', onGlobalKeyDown)
  }, [disabled, open, onOpenChange])

  // Sync native <dialog> showModal() / close() and light-dismiss fallback
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !disabled) {
      if (!dialog.open) {
        dialog.showModal()
      }
      setQuery('')
      setActiveIndex(0)
      const raf = window.requestAnimationFrame(() => {
        inputRef.current?.focus()
      })
      return () => window.cancelAnimationFrame(raf)
    } else if (dialog.open) {
      dialog.close()
    }
  }, [open, disabled])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const handleClose = () => {
      dialog.returnValue = ''
      onOpenChange(false)
    }
    dialog.addEventListener('close', handleClose)

    // Progressive enhancement fallback where <dialog closedby="any"> is unsupported (Safari)
    let cleanupOutside: (() => void) | undefined
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect()
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        )
      }
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e)
      }
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && dialog.open) {
          dialog.close()
        }
        pressedOutside = false
      }
      dialog.addEventListener('pointerdown', onPointerDown)
      dialog.addEventListener('pointerup', onPointerUp)
      cleanupOutside = () => {
        dialog.removeEventListener('pointerdown', onPointerDown)
        dialog.removeEventListener('pointerup', onPointerUp)
      }
    }

    return () => {
      dialog.removeEventListener('close', handleClose)
      cleanupOutside?.()
    }
  }, [onOpenChange])

  // Lazy-fetch RBAC-scoped employee directory when opened (cached per tenant)
  useEffect(() => {
    if (!open || !canSearchEmployees || !tenantId) return
    const cached = employeeCacheRef.current.get(tenantId)
    if (cached) {
      setEmployees(cached)
      return
    }
    const controller = new AbortController()
    setLoadingEmployees(true)
    void (async () => {
      try {
        const res = await apiClient.GET('/api/v1/employees', {
          signal: controller.signal,
        })
        if (!controller.signal.aborted && res.data?.items) {
          employeeCacheRef.current.set(tenantId, res.data.items)
          setEmployees(res.data.items)
        }
      } catch {
        // Ignore abort / permission errors cleanly
      } finally {
        if (!controller.signal.aborted) {
          setLoadingEmployees(false)
        }
      }
    })()
    return () => controller.abort()
  }, [open, canSearchEmployees, tenantId])

  const closeAndRun = (fn: () => void) => {
    const dialog = dialogRef.current
    if (dialog?.open) {
      dialog.close()
    }
    onOpenChange(false)
    fn()
  }

  const allEntries = useMemo<PaletteEntry[]>(() => {
    const canOperateKiosk =
      role === 'owner' || role === 'hr' || role === 'store_manager'
    const canViewAdmin = role !== 'employee'
    const canViewOrgSettings = role === 'owner'

    const pageItems: Array<{
      id: NavSection
      label: string
      icon: typeof Home
    }> = [
      { id: 'dashboard', label: t('nav.dashboard'), icon: Home },
      { id: 'employees', label: t('nav.employees'), icon: IdCard },
      { id: 'attendance', label: t('nav.attendance'), icon: Clock },
      { id: 'schedule', label: t('nav.schedule'), icon: CalendarDays },
      { id: 'leaves', label: t('nav.leaves'), icon: CalendarClock },
      ...(canOperateKiosk
        ? [{ id: 'kiosk' as const, label: t('nav.kiosk'), icon: Tablet }]
        : []),
      { id: 'documents', label: t('nav.documents'), icon: FileText },
      { id: 'announcements', label: t('nav.announcements'), icon: Megaphone },
      ...(canViewAdmin
        ? [
            {
              id: 'payroll' as const,
              label: t('nav.payroll'),
              icon: FileSpreadsheet,
            },
            {
              id: 'reports' as const,
              label: t('nav.reports'),
              icon: BarChart3,
            },
            {
              id: 'stores' as const,
              label: t('nav.stores'),
              icon: StoreIcon,
            },
            { id: 'members' as const, label: t('nav.members'), icon: Users },
          ]
        : []),
      ...(canViewOrgSettings
        ? [
            {
              id: 'organization' as const,
              label: t('nav.organization'),
              icon: Building2,
            },
          ]
        : []),
    ]

    const list: PaletteEntry[] = pageItems.map((p) => ({
      id: `page:${p.id}`,
      group: 'pages',
      label: p.label,
      keywords: `${p.label} ${SECTION_KEYWORDS[p.id]}`.toLowerCase(),
      icon: p.icon,
      onSelect: () => onNavigate(p.id),
    }))

    if (canSearchEmployees) {
      for (const emp of employees) {
        const subParts = [emp.employee_code, emp.job_title, emp.department]
          .filter(Boolean)
          .join(' · ')
        list.push({
          id: `emp:${emp.id}`,
          group: 'employees',
          label: emp.full_name,
          subtitle: subParts || undefined,
          keywords: [
            emp.full_name,
            emp.preferred_name,
            emp.employee_code,
            emp.job_title,
            emp.department,
            emp.email,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase(),
          employee: emp,
          onSelect: () => onOpenEmployeeProfile(emp.id, emp.full_name),
        })
      }
    }

    list.push({
      id: 'action:profile',
      group: 'actions',
      label: t('commandPalette.actions.openMyProfile'),
      keywords: `${t('commandPalette.actions.openMyProfile')} ${SECTION_KEYWORDS.profile}`.toLowerCase(),
      icon: UserRound,
      onSelect: () => onNavigate('profile'),
    })

    list.push({
      id: 'action:lang',
      group: 'actions',
      label: isEs
        ? t('commandPalette.actions.switchToZh')
        : t('commandPalette.actions.switchToEs'),
      keywords: 'language idioma 语言 中文 spanish español locale',
      icon: Globe,
      onSelect: () => {
        void i18n.changeLanguage(isEs ? 'zh-CN' : 'es-ES')
      },
    })

    return list
  }, [
    role,
    t,
    canSearchEmployees,
    employees,
    isEs,
    i18n,
    onNavigate,
    onOpenEmployeeProfile,
  ])

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pages = allEntries.filter(
      (e) => e.group === 'pages' && (!q || e.keywords.includes(q)),
    )
    const emps = allEntries
      .filter((e) => e.group === 'employees' && (!q || e.keywords.includes(q)))
      .slice(0, q ? 8 : 5)
    const actions = allEntries.filter(
      (e) => e.group === 'actions' && (!q || e.keywords.includes(q)),
    )
    return [...pages, ...emps, ...actions]
  }, [allEntries, query])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  useEffect(() => {
    const container = listRef.current
    if (!container) return
    const activeEl = container.querySelector<HTMLElement>(
      `[data-palette-index="${activeIndex}"]`,
    )
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) =>
        filteredEntries.length === 0 ? 0 : (prev + 1) % filteredEntries.length,
      )
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) =>
        filteredEntries.length === 0
          ? 0
          : (prev - 1 + filteredEntries.length) % filteredEntries.length,
      )
      return
    }
    if (event.key === 'Enter' && !isImeComposing(event)) {
      event.preventDefault()
      const target = filteredEntries[activeIndex]
      if (target) {
        closeAndRun(target.onSelect)
      }
    }
  }

  const groupedSections = useMemo(() => {
    const groups: Array<{
      key: 'pages' | 'employees' | 'actions'
      title: string
      items: Array<{ entry: PaletteEntry; flatIndex: number }>
    }> = []

    const order: Array<'pages' | 'employees' | 'actions'> = [
      'pages',
      'employees',
      'actions',
    ]
    for (const key of order) {
      const items: Array<{ entry: PaletteEntry; flatIndex: number }> = []
      filteredEntries.forEach((entry, idx) => {
        if (entry.group === key) {
          items.push({ entry, flatIndex: idx })
        }
      })
      if (items.length > 0) {
        groups.push({
          key,
          title: t(`commandPalette.groups.${key}`),
          items,
        })
      }
    }
    return groups
  }, [filteredEntries, t])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, unknown>)}
      className="okteam-command-dialog m-auto mt-[12vh] w-[min(92vw,36rem)] max-w-xl overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-0 text-slate-900 shadow-[0_24px_64px_rgba(15,23,42,0.18)]"
    >
      <h1 id={titleId} className="sr-only">
        {t('commandPalette.title')}
      </h1>

      {/* Search Header */}
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
        <Search
          className="h-4 w-4 shrink-0 text-slate-400"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder={t('commandPalette.placeholder')}
          aria-label={t('commandPalette.title')}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label={t('common.close')}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Results Body */}
      <div
        ref={listRef}
        role="listbox"
        aria-label={t('commandPalette.title')}
        className="max-h-[min(60vh,24rem)] overflow-y-auto p-2"
      >
        {groupedSections.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-500">
            {t('commandPalette.noResults')}
          </div>
        ) : (
          <div className="space-y-3">
            {groupedSections.map((group) => (
              <div key={group.key}>
                <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  {group.title}
                </div>
                <div className="mt-0.5 space-y-0.5">
                  {group.items.map(({ entry, flatIndex }) => {
                    const isActive = flatIndex === activeIndex
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        data-palette-index={flatIndex}
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={() => closeAndRun(entry.onSelect)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors',
                          isActive
                            ? 'bg-blue-50/90 text-[#2563EB]'
                            : 'text-slate-700 hover:bg-slate-50',
                        )}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          {entry.group === 'employees' ? (
                            <UserAvatar
                              id={entry.employee.id}
                              avatarUrl={entry.employee.avatar_url}
                              name={
                                entry.employee.preferred_name ||
                                entry.employee.full_name
                              }
                              fullName={entry.employee.full_name}
                              size="xs"
                            />
                          ) : (
                            <span
                              className={cn(
                                'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors',
                                isActive
                                  ? 'border-blue-200 bg-white text-[#2563EB]'
                                  : 'border-slate-200/80 bg-slate-50 text-slate-500',
                              )}
                            >
                              <entry.icon
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <div
                              className={cn(
                                'truncate text-sm font-medium',
                                isActive ? 'text-[#2563EB]' : 'text-slate-900',
                              )}
                            >
                              {entry.label}
                            </div>
                            {entry.subtitle && (
                              <div className="truncate text-xs text-slate-500 tabular-nums">
                                {entry.subtitle}
                              </div>
                            )}
                          </div>
                        </div>
                        <ArrowRight
                          className={cn(
                            'h-3.5 w-3.5 shrink-0 transition-opacity',
                            isActive
                              ? 'text-[#2563EB] opacity-100'
                              : 'opacity-0',
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
            {loadingEmployees && canSearchEmployees && (
              <div className="px-3 py-2 text-xs text-slate-500">
                {t('commandPalette.loadingEmployees')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Keyboard Hints */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-4 py-2 text-[11px] text-slate-500">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
              ↑↓
            </kbd>
            {t('commandPalette.hints.navigate')}
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
              <CornerDownLeft className="h-2.5 w-2.5" aria-hidden="true" />
            </kbd>
            {t('commandPalette.hints.select')}
          </span>
        </div>
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
            Esc
          </kbd>
          {t('commandPalette.hints.close')}
        </span>
      </div>
    </dialog>
  )
}
