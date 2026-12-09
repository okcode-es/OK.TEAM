import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  Cake,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  FileText,
  Megaphone,
  Paperclip,
  Pin,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiClient, extractApiError } from '@/api/client'
import type {
  AdminDashboardResponse,
  AnnouncementResponse,
  DocumentListItemResponse,
  StoreResponse,
  UpcomingAnniversaryResponse,
  UpcomingBirthdayResponse,
  WhoIsInGroupResponse,
  WhoIsInStatus,
} from '@/api/types'
import { EmptyState } from '@/components/common/EmptyState'
import { UserAvatar } from '@/components/ui/user-avatar'
import type { NavSection } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { InlineNotice } from '@/components/ui/inline-notice'
import { TruncatedText } from '@/components/ui/tooltip'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/AuthContext'
import { useClockState } from '@/features/clock/ClockStateContext'
import { HolidayListCard } from '@/features/dashboard/HolidayListCard'
import { translateDashboardNotification } from '@/features/dashboard/notificationTranslator'
import { WorkRingClockCard } from '@/features/dashboard/WorkRingClockCard'
import { formatUtcDateTime } from '@/lib/ime'
import type { WorkspaceNavigationIntent } from '@/lib/router'
import { capitalizeFirstLetter, formatIsoDateLocale } from '@/lib/spain'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

interface DashboardPageProps {
  onNavigate: (section: NavSection, intent?: WorkspaceNavigationIntent) => void
  onOpenEmployeeProfile?: (employeeId: string) => void
}

const WHO_IS_IN_ORDER: WhoIsInStatus[] = [
  'working',
  'remote',
  'on_break',
  'vacation',
  'absence',
  'absenteeism',
]

const WHO_IS_IN_DOT: Record<WhoIsInStatus, string> = {
  working: 'bg-emerald-500',
  remote: 'bg-sky-500',
  on_break: 'bg-amber-500',
  vacation: 'bg-cyan-500',
  absence: 'bg-rose-500',
  absenteeism: 'bg-slate-400',
}

function getGreeting(isEs: boolean, name: string): string {
  const hour = new Date().getHours()
  if (isEs) {
    if (hour < 12) return `Buenos días, ${name}`
    if (hour < 20) return `Buenas tardes, ${name}`
    return `Buenas noches, ${name}`
  }
  if (hour < 12) return `早上好，${name}`
  if (hour < 18) return `下午好，${name}`
  return `晚上好，${name}`
}

type CelebrationItem =
  | {
      kind: 'birthday'
      key: string
      employee_id: string
      full_name: string
      preferred_name: string
      store_name: string
      avatar_url: string | null
      days_until: number
      month: number
      day: number
      birthday: UpcomingBirthdayResponse
    }
  | {
      kind: 'anniversary'
      key: string
      employee_id: string
      full_name: string
      preferred_name: string
      store_name: string
      avatar_url: string | null
      days_until: number
      month: number
      day: number
      years: number
      anniversary: UpcomingAnniversaryResponse
    }

export function DashboardPage({
  onNavigate,
  onOpenEmployeeProfile,
}: DashboardPageProps) {
  const { t, i18n } = useTranslation()
  const { activeTenant } = useAuth()
  const {
    myDashboard,
    clockState,
    loading: myLoading,
    refreshClockState,
  } = useClockState()

  const locale = i18n.language || 'zh-CN'
  const isEs = locale.startsWith('es')
  const role = activeTenant?.role
  const isEmployeeRole = role === 'employee'

  const [viewMode, setViewMode] = useState<'admin' | 'employee'>(() =>
    isEmployeeRole ? 'employee' : 'admin',
  )

  useEffect(() => {
    setViewMode(isEmployeeRole ? 'employee' : 'admin')
  }, [isEmployeeRole, activeTenant?.tenant_id])

  // Admin state
  const [stores, setStores] = useState<StoreResponse[]>([])
  const [storeFilter, setStoreFilter] = useState<string>('all')
  const [departmentFilter, setDepartmentFilter] = useState<string>('all')
  const [adminData, setAdminData] = useState<AdminDashboardResponse | null>(
    null,
  )
  const [adminLoading, setAdminLoading] = useState(false)
  const [adminError, setAdminError] = useState<string | null>(null)
  const [announcementTab, setAnnouncementTab] = useState<
    'all' | 'notice' | 'policy'
  >('all')
  const [showMoreMobileCards, setShowMoreMobileCards] = useState(false)

  // Celebrations congratulate state
  const [congratulated, setCongratulated] = useState<Record<string, boolean>>(
    {},
  )

  // Drawers
  const [activeWhoGroup, setActiveWhoGroup] =
    useState<WhoIsInGroupResponse | null>(null)
  const [selectedAnnouncement, setSelectedAnnouncement] =
    useState<AnnouncementResponse | null>(null)
  const [annLoading, setAnnLoading] = useState(false)
  const [ackBusyId, setAckBusyId] = useState<string | null>(null)
  const [docBusyId, setDocBusyId] = useState<string | null>(null)

  const loadStores = useCallback(async () => {
    try {
      const res = await apiClient.GET('/api/v1/stores')
      if (res.data) {
        setStores(res.data.items)
      }
    } catch {
      // ignore non-critical store metadata failure
    }
  }, [])

  const loadAdminDashboard = useCallback(async () => {
    if (isEmployeeRole) return
    setAdminLoading(true)
    setAdminError(null)
    try {
      const res = await apiClient.GET('/api/v1/dashboard/admin', {
        params: {
          query: {
            store_id: storeFilter !== 'all' ? storeFilter : undefined,
            department:
              departmentFilter !== 'all' ? departmentFilter : undefined,
          },
        },
      })
      if (res.error || !res.data) {
        setAdminError(extractApiError(res.error, t('common.error')))
        return
      }
      setAdminData(res.data)
    } finally {
      setAdminLoading(false)
    }
  }, [isEmployeeRole, storeFilter, departmentFilter, t])

  useEffect(() => {
    if (!isEmployeeRole) {
      void loadStores()
    }
  }, [isEmployeeRole, loadStores, activeTenant?.tenant_id])

  useEffect(() => {
    void loadAdminDashboard()
  }, [loadAdminDashboard, activeTenant?.tenant_id])

  const openAnnouncementDetail = async (announcementId: string) => {
    setAnnLoading(true)
    try {
      const res = await apiClient.GET(
        '/api/v1/announcements/{announcement_id}',
        {
          params: { path: { announcement_id: announcementId } },
        },
      )
      if (res.data) {
        setSelectedAnnouncement(res.data)
      }
    } finally {
      setAnnLoading(false)
    }
  }

  const handleAcknowledgeAnnouncement = async (announcementId: string) => {
    setAckBusyId(announcementId)
    try {
      const res = await apiClient.POST(
        '/api/v1/announcements/{announcement_id}/acknowledge',
        {
          params: { path: { announcement_id: announcementId } },
        },
      )
      if (res.error) {
        toast.error(extractApiError(res.error, t('common.error')))
        return
      }
      toast.success(t('announcements.acknowledgedSuccess'))
      if (selectedAnnouncement?.id === announcementId) {
        await openAnnouncementDetail(announcementId)
      }
      await Promise.all([refreshClockState(), loadAdminDashboard()])
    } finally {
      setAckBusyId(null)
    }
  }

  const handleAnnouncementAttachment = async (announcementId: string) => {
    setAnnLoading(true)
    try {
      const res = await apiClient.POST(
        '/api/v1/announcements/{announcement_id}/attachment/signed-url',
        {
          params: { path: { announcement_id: announcementId } },
        },
      )
      if (res.data) {
        window.open(res.data.url, '_blank', 'noopener,noreferrer')
      }
    } finally {
      setAnnLoading(false)
    }
  }

  const handleDownloadDocument = async (docId: string) => {
    setDocBusyId(docId)
    try {
      const res = await apiClient.POST(
        '/api/v1/documents/{document_id}/signed-url',
        {
          params: { path: { document_id: docId } },
          body: { ttl_seconds: 60 },
        },
      )
      if (res.data) {
        window.open(res.data.url, '_blank', 'noopener,noreferrer')
      }
    } finally {
      setDocBusyId(null)
    }
  }

  const handleSignDocument = async (docId: string) => {
    setDocBusyId(docId)
    try {
      const res = await apiClient.POST(
        '/api/v1/documents/{document_id}/receipts',
        {
          params: { path: { document_id: docId } },
        },
      )
      if (res.error) {
        toast.error(extractApiError(res.error, t('common.error')))
        return
      }
      toast.success(t('documents.detailDrawer.signedSuccess'))
      await refreshClockState()
    } finally {
      setDocBusyId(null)
    }
  }

  const filteredAdminAnnouncements = useMemo(() => {
    const list = adminData?.recent_announcements ?? []
    if (announcementTab === 'all') return list
    return list.filter((a) => a.category === announcementTab)
  }, [adminData?.recent_announcements, announcementTab])

  const whoIsInMap = useMemo(() => {
    const map = new Map<WhoIsInStatus, WhoIsInGroupResponse>()
    for (const g of adminData?.who_is_in ?? []) {
      map.set(g.status, g)
    }
    return map
  }, [adminData?.who_is_in])

  const todayFormatted = useMemo(() => {
    const formatted = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date())
    return isEs ? capitalizeFirstLetter(formatted) : formatted
  }, [locale, isEs])

  const userDisplayName =
    myDashboard?.employee?.preferred_name ||
    myDashboard?.employee?.full_name ||
    activeTenant?.display_name ||
    ''

  const celebrations = useMemo<CelebrationItem[]>(() => {
    const sourceBirthdays =
      viewMode === 'admin'
        ? (adminData?.upcoming_birthdays ?? [])
        : (myDashboard?.upcoming_birthdays ?? [])
    const sourceAnniversaries =
      viewMode === 'admin'
        ? (adminData?.upcoming_anniversaries ?? [])
        : (myDashboard?.upcoming_anniversaries ?? [])

    const items: CelebrationItem[] = [
      ...sourceBirthdays.map((b) => ({
        kind: 'birthday' as const,
        key: `b-${b.employee_id}`,
        employee_id: b.employee_id,
        full_name: b.full_name,
        preferred_name: b.preferred_name,
        store_name: b.store_name,
        avatar_url: b.avatar_url,
        days_until: b.days_until,
        month: b.birth_month,
        day: b.birth_day,
        birthday: b,
      })),
      ...sourceAnniversaries.map((a) => ({
        kind: 'anniversary' as const,
        key: `a-${a.employee_id}`,
        employee_id: a.employee_id,
        full_name: a.full_name,
        preferred_name: a.preferred_name,
        store_name: a.store_name,
        avatar_url: a.avatar_url,
        days_until: a.days_until,
        month: a.anniversary_month,
        day: a.anniversary_day,
        years: a.years_of_service,
        anniversary: a,
      })),
    ]
    return items.sort((x, y) => x.days_until - y.days_until)
  }, [viewMode, adminData, myDashboard])

  const renderCelebrationList = (limit = 6) => {
    if (celebrations.length === 0) {
      return (
        <p className="text-xs text-slate-500">
          {isEs
            ? 'No hay cumpleaños ni aniversarios próximos.'
            : '近期暂无生日或入职周年纪念。'}
        </p>
      )
    }
    return (
      <ul className="space-y-2.5">
        {celebrations.slice(0, limit).map((item) => {
          const isSent = Boolean(congratulated[item.key])
          return (
            <li
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative shrink-0">
                  <UserAvatar
                    id={item.employee_id}
                    avatarUrl={item.avatar_url}
                    name={item.preferred_name || item.full_name}
                    fullName={item.full_name}
                    size="sm"
                  />
                  <span
                    className={cn(
                      'absolute -right-1 -bottom-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-white px-1 text-[9px] font-bold tabular-nums',
                      item.kind === 'anniversary'
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-amber-500 text-white',
                    )}
                  >
                    {item.kind === 'anniversary' ? (
                      isEs ? (
                        `${item.years}a`
                      ) : (
                        `${item.years}年`
                      )
                    ) : (
                      <Cake className="h-2.5 w-2.5" aria-hidden="true" />
                    )}
                  </span>
                </div>
                <div className="min-w-0">
                  {viewMode === 'admin' && !isEmployeeRole && onOpenEmployeeProfile ? (
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeProfile(item.employee_id)}
                      className="block max-w-full text-left text-xs font-semibold text-slate-900 hover:text-[#2563EB] hover:underline"
                    >
                      <TruncatedText interactive text={item.full_name} />
                    </button>
                  ) : (
                    <TruncatedText
                      as="div"
                      text={item.full_name}
                      className="text-xs font-semibold text-slate-900"
                    />
                  )}
                  <div className="truncate text-[11px] text-slate-500">
                    {item.kind === 'anniversary'
                      ? isEs
                        ? `Aniversario laboral · ${item.years} años`
                        : `入职 ${item.years} 周年`
                      : isEs
                        ? 'Cumpleaños'
                        : '生日快乐'}{' '}
                    ·{' '}
                    <span className="tabular-nums">
                      {String(item.month).padStart(2, '0')}-
                      {String(item.day).padStart(2, '0')}
                    </span>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                size="xs"
                variant={isSent ? 'outline' : 'secondary'}
                onClick={() =>
                  setCongratulated((prev) => ({
                    ...prev,
                    [item.key]: !prev[item.key],
                  }))
                }
                className={cn(
                  'shrink-0 text-[11px]',
                  isSent &&
                    'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
                )}
              >
                {isSent ? (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    {isEs ? 'Enviado' : '已祝贺'}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    {isEs ? 'Felicitar' : '祝贺'}
                  </>
                )}
              </Button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <div className="space-y-6">
      {/* Top Greeting Header (only view switcher on right; filters live below) */}
      <PageHeader
        eyebrow={todayFormatted}
        title={getGreeting(isEs, userDisplayName)}
        actions={
          !isEmployeeRole ? (
            <div
              className="inline-flex h-9 shrink-0 flex-nowrap items-center rounded-xl border border-slate-200 bg-white p-1"
              role="group"
              aria-label={t('dashboard.viewSwitchLabel')}
            >
              <button
                type="button"
                onClick={() => setViewMode('admin')}
                className={cn(
                  'h-7 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors',
                  viewMode === 'admin'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                {t('dashboard.views.admin')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('employee')}
                className={cn(
                  'h-7 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors',
                  viewMode === 'employee'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                {t('dashboard.views.employee')}
              </button>
            </div>
          ) : undefined
        }
      />

      {/* ADMIN VIEW */}
      {viewMode === 'admin' && !isEmployeeRole && (
        <div className="space-y-6">
          {/* Compact Filter Strip below Header */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Select value={storeFilter} onValueChange={setStoreFilter}>
              <SelectTrigger
                aria-label={t('dashboard.allStores')}
                className="h-9 min-w-[160px] rounded-lg border-slate-200 bg-white text-xs text-slate-700 sm:w-auto sm:max-w-[220px]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t('dashboard.allStores')}
                </SelectItem>
                {stores.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={departmentFilter}
              onValueChange={setDepartmentFilter}
            >
              <SelectTrigger
                aria-label={
                  isEs ? 'Todos los departamentos' : '全部部门'
                }
                className="h-9 min-w-[160px] rounded-lg border-slate-200 bg-white text-xs text-slate-700 sm:w-auto sm:max-w-[220px]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {isEs ? 'Todos los departamentos' : '全部部门'}
                </SelectItem>
                {(adminData?.available_departments ?? []).map((dept) => (
                  <SelectItem key={dept} value={dept}>
                    {dept}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {/* 3 Top Compact KPI Strip */}
          <div className="grid grid-cols-1 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/55 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[
              {
                key: 'pending_leaves',
                label: isEs ? 'Solicitudes pendientes' : '待审批请假',
                count: adminData?.pending_leaves_count ?? 0,
                icon: CalendarClock,
                dotClass: 'bg-amber-500',
                alertLabel: isEs ? 'Pendiente' : '待处理',
                onClick: () =>
                  onNavigate('leaves', {
                    leavesTab: 'approvals',
                    leavesQueue: 'pending',
                    storeId: storeFilter !== 'all' ? storeFilter : null,
                    department:
                      departmentFilter !== 'all' ? departmentFilter : null,
                  }),
                disabled: false,
              },
              {
                key: 'attendance_alerts',
                label: isEs ? 'Alertas de jornada' : '考勤异常 / 法规预警',
                count: adminData?.attendance_alerts_count ?? 0,
                icon: AlertTriangle,
                dotClass: 'bg-rose-500',
                alertLabel: isEs ? 'Revisar' : '需核查',
                onClick: () => onNavigate('attendance'),
                disabled: false,
              },
              {
                key: 'pending_justificantes',
                label: isEs ? 'Justificantes pendientes' : '待核验病假证明',
                count:
                  role === 'accountant'
                    ? 0
                    : (adminData?.pending_justificantes_count ?? 0),
                icon: FileCheck2,
                dotClass: 'bg-amber-500',
                alertLabel: isEs ? 'Pendiente' : '待处理',
                onClick: () =>
                  onNavigate('leaves', {
                    leavesTab: 'approvals',
                    leavesQueue: 'missing_justificante',
                    storeId: storeFilter !== 'all' ? storeFilter : null,
                    department:
                      departmentFilter !== 'all' ? departmentFilter : null,
                  }),
                disabled: role === 'accountant',
              },
            ].map((kpi) => {
              const Icon = kpi.icon
              const hasAlert = kpi.count > 0 && !kpi.disabled

              return (
                <button
                  key={kpi.key}
                  type="button"
                  disabled={kpi.disabled}
                  onClick={kpi.onClick}
                  className="group flex w-full flex-col justify-between gap-3 px-6 py-5 text-left transition-colors hover:bg-slate-50/80 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] focus-visible:outline-none disabled:cursor-default disabled:opacity-65 disabled:hover:bg-transparent"
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <Icon
                        className={cn(
                          'mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-colors',
                          !kpi.disabled && 'group-hover:text-[#2563EB]',
                        )}
                        aria-hidden="true"
                      />
                      <span className="text-xs leading-snug font-medium text-slate-600">
                        {kpi.label}
                      </span>
                    </div>
                    {!kpi.disabled && (
                      <ArrowRight
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-[#2563EB]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="flex w-full items-baseline justify-between gap-2">
                    <span
                      className={cn(
                        'text-2xl font-semibold tracking-tight tabular-nums',
                        hasAlert ? 'text-slate-900' : 'text-slate-500',
                      )}
                    >
                      {kpi.count}
                    </span>
                    {hasAlert ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                        <span
                          className={cn('h-1.5 w-1.5 rounded-full', kpi.dotClass)}
                          aria-hidden="true"
                        />
                        {kpi.alertLabel}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-600">
                        {kpi.disabled
                          ? isEs
                            ? 'Solo RR. HH.'
                            : '仅 HR 核验'
                          : isEs
                            ? 'Al día'
                            : '无待办'}
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {adminError && (
            <InlineNotice tone="danger" role="alert">
              {adminError}
            </InlineNotice>
          )}

          {adminLoading && !adminData ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-12">
              <Skeleton className="h-72 rounded-2xl xl:col-span-4" />
              <Skeleton className="h-72 rounded-2xl xl:col-span-4" />
              <Skeleton className="h-72 rounded-2xl xl:col-span-4" />
            </div>
          ) : (
            adminData && (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-12">
                {/* Who's in */}
                <Card className="xl:col-span-4">
                  <CardHeader className="pb-1">
                    <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                      <Users className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                      {t('dashboard.whoIsIn.title')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0 pb-2">
                    <div className="divide-y divide-slate-100">
                      {WHO_IS_IN_ORDER.map((statusKey) => {
                        const group = whoIsInMap.get(statusKey) ?? {
                          status: statusKey,
                          count: 0,
                          preview_members: [],
                          overflow_count: 0,
                          members: [],
                        }
                        const countText =
                          group.count === 0
                            ? t('dashboard.whoIsIn.nobody')
                            : group.count === 1
                              ? t('dashboard.whoIsIn.memberCountOne', {
                                  count: 1,
                                })
                              : t('dashboard.whoIsIn.memberCountOther', {
                                  count: group.count,
                                })

                        return (
                          <button
                            key={statusKey}
                            type="button"
                            onClick={() => setActiveWhoGroup(group)}
                            className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-slate-50/80 focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-50"
                                aria-hidden="true"
                              >
                                <span
                                  className={cn(
                                    'h-2 w-2 rounded-full',
                                    WHO_IS_IN_DOT[statusKey],
                                  )}
                                />
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium text-slate-900">
                                  {t(`dashboard.whoIsIn.statuses.${statusKey}`)}
                                </div>
                                <div className="text-xs text-slate-500 tabular-nums">
                                  {countText}
                                </div>
                              </div>
                            </div>

                            {group.count > 0 && (
                              <div className="flex shrink-0 items-center -space-x-2">
                                {group.preview_members.slice(0, 4).map((m) => (
                                  <UserAvatar
                                    key={m.employee_id}
                                    id={m.employee_id}
                                    avatarUrl={m.avatar_url}
                                    name={m.preferred_name || m.full_name}
                                    fullName={m.full_name}
                                    size="xs"
                                    className="ring-2 ring-white"
                                  />
                                ))}
                                {group.overflow_count > 0 && (
                                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-100 px-1.5 text-[10px] font-medium text-slate-600 tabular-nums ring-2 ring-white">
                                    +{group.overflow_count}
                                  </span>
                                )}
                              </div>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Mobile-only expand/collapse button for secondary cards */}
                <div className="md:hidden">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowMoreMobileCards((v) => !v)}
                    className="h-9 w-full border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    {showMoreMobileCards
                      ? t('dashboard.mobile.showLess')
                      : t('dashboard.mobile.showMore')}
                  </Button>
                </div>

                {/* Middle Column: Celebrations + Holidays + Quick Reports */}
                <div
                  className={cn(
                    'space-y-6 xl:col-span-4',
                    !showMoreMobileCards && 'hidden md:block',
                  )}
                >
                  <Card className={cn(celebrations.length === 0 && 'gap-3 py-5')}>
                    <CardHeader className={cn(celebrations.length === 0 ? 'pb-0' : 'pb-1')}>
                      <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                        <Award className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                        {isEs ? 'Celebraciones' : '生日与周年'}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className={cn(celebrations.length === 0 && 'py-0')}>
                      {renderCelebrationList(5)}
                    </CardContent>
                  </Card>

                  <HolidayListCard holidays={adminData.upcoming_holidays} />

                  {(role === 'owner' ||
                    role === 'hr' ||
                    role === 'store_manager') &&
                    adminData.expiry_alerts_count > 0 && (
                      <Card>
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between gap-2">
                            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                              <AlertTriangle
                                className="h-4 w-4 text-amber-600"
                                aria-hidden="true"
                              />
                              {t('dashboard.expiryAlerts.title')}
                            </CardTitle>
                            <Badge
                              variant="outline"
                              className="border-amber-200 bg-amber-50 text-amber-800 tabular-nums"
                            >
                              {adminData.expiry_alerts_count}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          {adminData.expiry_alerts.slice(0, 6).map((item) => {
                            const displayName =
                              item.preferred_name || item.full_name
                            const isExpired = item.days_remaining <= 0
                            return (
                              <button
                                key={`${item.employee_id}-${item.kind}`}
                                type="button"
                                onClick={() =>
                                  onOpenEmployeeProfile?.(item.employee_id)
                                }
                                className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-medium text-slate-900">
                                    {displayName}{' '}
                                    <span className="text-slate-600 tabular-nums">
                                      ({item.employee_code})
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 tabular-nums">
                                    <span>
                                      {t(
                                        `dashboard.expiryAlerts.kinds.${item.kind}`,
                                      )}
                                    </span>
                                    <span>·</span>
                                    <span>{item.expiry_date}</span>
                                  </div>
                                </div>
                                <Badge
                                  variant="outline"
                                  className={
                                    isExpired
                                      ? 'shrink-0 border-rose-200 bg-rose-50 text-rose-700 tabular-nums'
                                      : 'shrink-0 border-amber-200 bg-amber-50 text-amber-800 tabular-nums'
                                  }
                                >
                                  {isExpired
                                    ? t('dashboard.expiryAlerts.expired')
                                    : t('dashboard.expiryAlerts.daysRemaining', {
                                        count: item.days_remaining,
                                      })}
                                </Badge>
                              </button>
                            )
                          })}
                        </CardContent>
                      </Card>
                    )}

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                        <FileText className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                        {t('dashboard.quickReports.title')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1.5">
                      {adminData.quick_reports.map((rep) => (
                        <button
                          key={rep.key}
                          type="button"
                          disabled={!rep.available}
                          onClick={() => onNavigate('reports')}
                          className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                        >
                          <span className="truncate">
                            {isEs ? rep.title_es : rep.title_zh}
                          </span>
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </CardContent>
                  </Card>
                </div>

                {/* Right Column: Announcements */}
                <Card
                  className={cn(
                    'md:col-span-2 xl:col-span-4',
                    !showMoreMobileCards && 'hidden md:flex',
                  )}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                        <Megaphone
                          className="h-4 w-4 text-[#2563EB]"
                          aria-hidden="true"
                        />
                        {t('dashboard.announcements.title')}
                      </CardTitle>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onNavigate('announcements')}
                        className="h-7 px-2 text-xs text-[#2563EB] hover:text-blue-700"
                      >
                        {t('dashboard.announcements.viewAll')}
                      </Button>
                    </div>
                    <div className="mt-2 flex gap-1">
                      {(['all', 'notice', 'policy'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setAnnouncementTab(tab)}
                          className={cn(
                            'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                            announcementTab === tab
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-slate-100 text-slate-600 hover:text-slate-900',
                          )}
                        >
                          {t(`announcements.categories.${tab}`)}
                        </button>
                      ))}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {filteredAdminAnnouncements.length === 0 ? (
                      <div className="flex flex-col items-center gap-3 py-6 text-center">
                        <p className="text-xs text-slate-500">
                          {t('dashboard.announcements.empty')}
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => onNavigate('announcements')}
                          className="h-8 bg-[#2563EB] text-xs text-white hover:bg-blue-700"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          {isEs ? 'Nuevo comunicado' : '发布新公告'}
                        </Button>
                      </div>
                    ) : (
                      filteredAdminAnnouncements.map((ann) => (
                        <button
                          key={ann.id}
                          type="button"
                          onClick={() => void openAnnouncementDetail(ann.id)}
                          className="w-full rounded-lg border border-slate-200/80 p-3 text-left transition-colors hover:bg-slate-50"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {ann.is_pinned && (
                                <Pin
                                  className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate text-xs font-semibold text-slate-900">
                                {ann.title}
                              </span>
                            </div>
                            <Badge
                              variant="outline"
                              className="shrink-0 border-slate-200 bg-slate-50 text-[10px]"
                            >
                              {t(`announcements.categories.${ann.category}`)}
                            </Badge>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                            <span>
                              {formatUtcDateTime(ann.published_at_utc, locale)}
                            </span>
                            {ann.requires_acknowledgement && (
                              <span>
                                {ann.acknowledged_count}/{ann.target_count}
                              </span>
                            )}
                          </div>
                        </button>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            )
          )}
        </div>
      )}

      {/* EMPLOYEE VIEW (Personio 2-Column Layout) */}
      {(viewMode === 'employee' || isEmployeeRole) && (
        <div className="space-y-6">
          {myLoading && !myDashboard ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-8">
                <Skeleton className="h-44 rounded-2xl" />
                <Skeleton className="h-44 rounded-2xl" />
              </div>
              <div className="space-y-6 lg:col-span-4">
                <Skeleton className="h-80 rounded-2xl" />
                <Skeleton className="h-44 rounded-2xl" />
              </div>
            </div>
          ) : !myDashboard || !myDashboard.has_employee_profile ? (
            <EmptyState
              icon={Users}
              title={t('dashboard.noEmployeeProfileTitle')}
              description={t('dashboard.noEmployeeProfileDesc')}
              actionLabel={t('nav.employees')}
              onAction={() => onNavigate('employees')}
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Wide Column (lg:col-span-8) */}
              <div className="space-y-6 lg:col-span-8">
                {/* 1. Destacados (Highlights & Approvals) */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                      <Bell
                        className="h-4 w-4 text-[#2563EB]"
                        aria-hidden="true"
                      />
                      {isEs ? 'Destacados' : '待办与高亮'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {/* Pending Leaves (Approver) */}
                    {adminData && adminData.pending_leaves_count > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate('leaves', {
                            leavesTab: 'approvals',
                            leavesQueue: 'pending',
                          })
                        }
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 border-l-[3px] border-l-[#2563EB] bg-white px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50/80"
                      >
                        <div className="flex items-center gap-2.5">
                          <CalendarClock
                            className="h-4 w-4 shrink-0 text-[#2563EB]"
                            aria-hidden="true"
                          />
                          <span className="text-xs font-medium text-slate-900 tabular-nums">
                            {t('dashboard.pendingLeavesBadge', {
                              count: adminData.pending_leaves_count,
                            })}
                          </span>
                        </div>
                        <ArrowRight
                          className="h-4 w-4 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                      </button>
                    )}

                    {/* Pending Announcements */}
                    {myDashboard.pending_announcements.map((ann) => (
                      <div
                        key={ann.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 border-l-[3px] border-l-amber-500 bg-white px-3.5 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => void openAnnouncementDetail(ann.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-xs font-semibold text-slate-900">
                            {ann.title}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {formatUtcDateTime(ann.published_at_utc, locale)}
                          </div>
                        </button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={ackBusyId === ann.id}
                          onClick={() =>
                            void handleAcknowledgeAnnouncement(ann.id)
                          }
                          className="h-7 shrink-0 bg-[#2563EB] px-2.5 text-xs text-white hover:bg-blue-700"
                        >
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {t('announcements.acknowledgeBtn')}
                        </Button>
                      </div>
                    ))}

                    {/* Actionable Notifications (Bilingual i18n — zero raw English alerts) */}
                    {myDashboard.notifications.map((notif, idx) => (
                      <button
                        key={`${notif.kind}-${notif.local_date}-${idx}`}
                        type="button"
                        onClick={() =>
                          onNavigate(
                            notif.kind.includes('leave')
                              ? 'leaves'
                              : notif.kind.includes('doc')
                                ? 'documents'
                                : 'attendance',
                          )
                        }
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/75 bg-slate-50/60 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-100/80"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <AlertTriangle
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="text-xs leading-relaxed font-medium text-slate-800">
                              {translateDashboardNotification(notif, t)}
                            </div>
                            {notif.local_date && (
                              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                {formatIsoDateLocale(notif.local_date, locale)}
                              </div>
                            )}
                          </div>
                        </div>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                      </button>
                    ))}

                    {myDashboard.pending_announcements.length === 0 &&
                      myDashboard.notifications.length === 0 &&
                      (!adminData || adminData.pending_leaves_count === 0) && (
                        <div className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/50 px-3.5 py-3 text-xs text-slate-500">
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span>
                            {isEs
                              ? 'Todo al día. No tiene tareas pendientes.'
                              : '全部已处理，当前暂无待办事项。'}
                          </span>
                        </div>
                      )}
                  </CardContent>
                </Card>

                {/* 2. Unified Holiday List Card (shared with Admin Dashboard) */}
                <HolidayListCard holidays={myDashboard.upcoming_holidays} />

                {/* 3. Personal Documents Quick Access */}
                <Card>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                        <FileText
                          className="h-4 w-4 text-[#2563EB]"
                          aria-hidden="true"
                        />
                        {t('dashboard.myDocuments.title')}
                      </CardTitle>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onNavigate('documents')}
                        className="h-7 px-2 text-xs text-[#2563EB] hover:text-blue-700"
                      >
                        {t('dashboard.announcements.viewAll')}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {myDashboard.recent_documents.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {t('dashboard.myDocuments.empty')}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {myDashboard.recent_documents
                          .slice(0, 4)
                          .map((item: DocumentListItemResponse) => (
                            <div
                              key={item.document.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/75 bg-white px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-slate-900">
                                  {item.document.title}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {t(
                                    `documents.categories.${item.document.category}`,
                                  )}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="outline"
                                  disabled={docBusyId === item.document.id}
                                  onClick={() =>
                                    void handleDownloadDocument(
                                      item.document.id,
                                    )
                                  }
                                  aria-label={t(
                                    'documents.detailDrawer.downloadButton',
                                  )}
                                  title={t(
                                    'documents.detailDrawer.downloadButton',
                                  )}
                                >
                                  <Download
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </Button>
                                {item.document.requires_signature &&
                                  !item.signed_by_self && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      disabled={docBusyId === item.document.id}
                                      onClick={() =>
                                        void handleSignDocument(
                                          item.document.id,
                                        )
                                      }
                                      className="bg-[#2563EB] text-white hover:bg-blue-700"
                                    >
                                      {t('dashboard.myDocuments.sign')}
                                    </Button>
                                  )}
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* 3. Celebraciones (Birthdays & Anniversaries) */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                      <Award
                        className="h-4 w-4 text-[#2563EB]"
                        aria-hidden="true"
                      />
                      {isEs ? 'Celebraciones' : '生日与周年'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>{renderCelebrationList(6)}</CardContent>
                </Card>
              </div>

              {/* Right Narrow Column (lg:col-span-4) — prioritized first on mobile */}
              <div className="order-first space-y-6 lg:order-none lg:col-span-4">
                <WorkRingClockCard />

                {/* Personal Quick Card */}
                {myDashboard.employee && (
                  <Card className="gap-5 py-6">
                    <CardContent className="space-y-4 px-6">
                      <button
                        type="button"
                        onClick={() => onNavigate('profile')}
                        className="flex w-full items-center gap-3 text-left transition-opacity hover:opacity-85"
                      >
                        <UserAvatar
                          id={myDashboard.employee.id}
                          avatarUrl={myDashboard.employee.avatar_url}
                          name={
                            myDashboard.employee.preferred_name ||
                            myDashboard.employee.full_name
                          }
                          fullName={myDashboard.employee.full_name}
                          size="md"
                          status={clockState?.status}
                        />
                        <div className="min-w-0 flex-1">
                          <TruncatedText
                            as="div"
                            interactive
                            text={myDashboard.employee.full_name}
                            className="text-sm font-semibold text-slate-900"
                          />
                          <TruncatedText
                            as="div"
                            interactive
                            text={
                              myDashboard.employee.job_title ||
                              myDashboard.employee.department ||
                              myDashboard.employee.store_name ||
                              ''
                            }
                            className="text-xs text-slate-500"
                          />
                        </div>
                      </button>

                      {/* 3 Non-Truncated Quick Action Buttons */}
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate('attendance')}
                          className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-2.5 text-center transition-colors hover:border-blue-200 hover:bg-blue-50/50"
                        >
                          <Clock
                            className="h-4 w-4 text-[#2563EB]"
                            aria-hidden="true"
                          />
                          <span className="text-[11px] leading-tight font-medium text-slate-800">
                            {isEs ? 'Fichar' : '打卡'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate('leaves', { leavesTab: 'absences' })
                          }
                          className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-2.5 text-center transition-colors hover:border-blue-200 hover:bg-blue-50/50"
                        >
                          <CalendarClock
                            className="h-4 w-4 text-[#2563EB]"
                            aria-hidden="true"
                          />
                          <span className="text-[11px] leading-tight font-medium text-slate-800">
                            {isEs ? 'Ausencias' : '请假'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('documents')}
                          className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-2.5 text-center transition-colors hover:border-blue-200 hover:bg-blue-50/50"
                        >
                          <FileText
                            className="h-4 w-4 text-[#2563EB]"
                            aria-hidden="true"
                          />
                          <span className="text-[11px] leading-tight font-medium text-slate-800">
                            {isEs ? 'Documentos' : '文档'}
                          </span>
                        </button>
                      </div>

                      {/* Standalone Large Remaining Vacation Days Card */}
                      {myDashboard.vacation_balance && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate('leaves', { leavesTab: 'absences' })
                          }
                          className="flex w-full items-center justify-between rounded-xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 text-left transition-colors hover:bg-blue-50"
                        >
                          <div>
                            <div className="text-xs font-medium text-slate-600">
                              {isEs ? 'Vacaciones disponibles' : '剩余年假天数'}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                              {isEs ? 'Total anual' : '全年额度'}:{' '}
                              {myDashboard.vacation_balance.entitled_days} d
                              {myDashboard.vacation_balance.pending_days > 0 && (
                                <>
                                  {' · '}
                                  {isEs ? 'Pendiente' : '审批中'}:{' '}
                                  {myDashboard.vacation_balance.pending_days} d
                                </>
                              )}
                            </div>
                          </div>
                          <div className="text-2xl font-bold tracking-tight text-[#2563EB] tabular-nums">
                            {myDashboard.vacation_balance.remaining_days} d
                          </div>
                        </button>
                      )}
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Who's In Member Drawer */}
      <Sheet
        open={Boolean(activeWhoGroup)}
        onOpenChange={(open) => {
          if (!open) setActiveWhoGroup(null)
        }}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto bg-white sm:max-w-md"
        >
          <SheetHeader>
            <SheetTitle>
              {activeWhoGroup
                ? `${t(`dashboard.whoIsIn.statuses.${activeWhoGroup.status}`)} (${activeWhoGroup.count})`
                : ''}
            </SheetTitle>
            <SheetDescription>
              {t('dashboard.whoIsIn.drawerDescription')}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-2 px-4">
            {activeWhoGroup && activeWhoGroup.members.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {t('dashboard.whoIsIn.emptyGroup')}
              </p>
            ) : (
              activeWhoGroup?.members.map((m) => (
                <button
                  key={m.employee_id}
                  type="button"
                  onClick={() => {
                    setActiveWhoGroup(null)
                    onOpenEmployeeProfile?.(m.employee_id)
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 p-2.5 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar
                      id={m.employee_id}
                      avatarUrl={m.avatar_url}
                      name={m.preferred_name || m.full_name}
                      fullName={m.full_name}
                      size="sm"
                      status={activeWhoGroup?.status}
                      statusLabel={
                        activeWhoGroup
                          ? t(`dashboard.whoIsIn.statuses.${activeWhoGroup.status}`)
                          : undefined
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <TruncatedText
                        as="div"
                        interactive
                        text={m.full_name}
                        className="text-sm font-medium text-slate-900"
                      />
                      <TruncatedText
                        as="div"
                        interactive
                        text={`${m.employee_code} · ${m.store_name}${m.department ? ` · ${m.department}` : ''}`}
                        className="text-xs text-slate-500 tabular-nums"
                      />
                    </div>
                  </div>
                  {m.since_utc && (
                    <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                      {formatUtcDateTime(m.since_utc, locale)}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Announcement Detail Drawer */}
      <Sheet
        open={Boolean(selectedAnnouncement)}
        onOpenChange={(open) => {
          if (!open) setSelectedAnnouncement(null)
        }}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto bg-white sm:max-w-lg"
        >
          <SheetHeader>
            <SheetTitle>{selectedAnnouncement?.title}</SheetTitle>
            <SheetDescription>
              {selectedAnnouncement &&
                formatUtcDateTime(
                  selectedAnnouncement.published_at_utc,
                  locale,
                )}
            </SheetDescription>
          </SheetHeader>
          {selectedAnnouncement && (
            <div className="mt-4 space-y-4 px-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className="border-slate-200 bg-slate-50">
                  {t(`announcements.categories.${selectedAnnouncement.category}`)}
                </Badge>
                {selectedAnnouncement.requires_acknowledgement && (
                  <Badge
                    variant="outline"
                    className="border-blue-200 bg-blue-50 text-[#2563EB] tabular-nums"
                  >
                    {selectedAnnouncement.acknowledged_count}/
                    {selectedAnnouncement.target_count}
                  </Badge>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm whitespace-pre-wrap text-slate-800">
                {selectedAnnouncement.body}
              </div>

              {selectedAnnouncement.attachment_document_id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={annLoading}
                  onClick={() =>
                    void handleAnnouncementAttachment(selectedAnnouncement.id)
                  }
                >
                  <Paperclip className="h-4 w-4" aria-hidden="true" />
                  {t('announcements.downloadAttachment')}
                </Button>
              )}

              {selectedAnnouncement.requires_acknowledgement && (
                <div className="pt-2">
                  {selectedAnnouncement.acknowledged_by_self ? (
                    <InlineNotice tone="success">
                      {t('announcements.alreadyAcknowledged')}
                    </InlineNotice>
                  ) : (
                    <Button
                      type="button"
                      disabled={ackBusyId === selectedAnnouncement.id}
                      onClick={() =>
                        void handleAcknowledgeAnnouncement(
                          selectedAnnouncement.id,
                        )
                      }
                      className="w-full bg-[#2563EB] text-white hover:bg-blue-700"
                    >
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      {t('announcements.acknowledgeBtn')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
