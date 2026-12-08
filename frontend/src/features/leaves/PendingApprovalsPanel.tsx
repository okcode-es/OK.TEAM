import { useMemo } from 'react'
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  Loader2,
  Paperclip,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type {
  EmployeeResponse,
  LeaveRequestResponse,
  LeaveStatus,
  StoreResponse,
  UserRole,
} from '@/api/types'
import { EmptyState } from '@/components/common/EmptyState'
import { EmployeeCombobox } from '@/components/EmployeeCombobox'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import { UserAvatar } from '@/components/ui/user-avatar'
import type { LeaveApprovalQueueMode } from '@/lib/router'
import { formatIsoDateLocale } from '@/lib/spain'
import { cn } from '@/lib/utils'

const STATUS_BADGE_STYLE: Record<LeaveStatus, string> = {
  pending_manager: 'border-amber-200 bg-amber-50 text-amber-800',
  pending_hr: 'border-sky-200 bg-sky-50 text-sky-700',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
  cancelled: 'border-slate-200 bg-slate-100 text-slate-600',
}

function isPendingLeaveRequest(req: LeaveRequestResponse): boolean {
  return req.status === 'pending_manager' || req.status === 'pending_hr'
}

function isMissingMedicalJustificante(
  req: LeaveRequestResponse,
): boolean {
  return (
    (req.leave_type === 'sick_leave' ||
      req.leave_type === 'medical_appointment') &&
    (req.status === 'pending_manager' ||
      req.status === 'pending_hr' ||
      req.status === 'approved') &&
    !req.medical_document_id
  )
}

function canRoleActOnLeave(
  req: LeaveRequestResponse,
  role: UserRole | undefined,
): boolean {
  if (req.status === 'pending_manager') {
    return role === 'store_manager' || role === 'owner'
  }
  if (req.status === 'pending_hr') {
    return role === 'hr' || role === 'owner'
  }
  return false
}

interface PendingApprovalsPanelProps {
  requests: LeaveRequestResponse[]
  loading: boolean
  role: UserRole | undefined
  stores: StoreResponse[]
  employees: EmployeeResponse[]
  queueMode: LeaveApprovalQueueMode
  onQueueModeChange: (mode: LeaveApprovalQueueMode) => void
  storeFilter: string
  onStoreFilterChange: (storeId: string) => void
  departmentFilter: string | null
  onClearDepartmentFilter: () => void
  employeeFilter: string
  onEmployeeFilterChange: (employeeId: string) => void
  quickApprovingId: string | null
  onQuickApprove: (request: LeaveRequestResponse) => void
  onSelectRequest: (request: LeaveRequestResponse) => void
  onSwitchToAllHistory: () => void
}

export function PendingApprovalsPanel({
  requests,
  loading,
  role,
  stores,
  employees,
  queueMode,
  onQueueModeChange,
  storeFilter,
  onStoreFilterChange,
  departmentFilter,
  onClearDepartmentFilter,
  employeeFilter,
  onEmployeeFilterChange,
  quickApprovingId,
  onQuickApprove,
  onSelectRequest,
  onSwitchToAllHistory,
}: PendingApprovalsPanelProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language || 'zh-CN'

  const employeeMap = useMemo(() => {
    const map = new Map<string, EmployeeResponse>()
    for (const emp of employees) map.set(emp.id, emp)
    return map
  }, [employees])

  const storeMap = useMemo(() => {
    const map = new Map<string, StoreResponse>()
    for (const store of stores) map.set(store.id, store)
    return map
  }, [stores])

  const normalizedDepartmentFilter = departmentFilter?.trim().toLowerCase() || ''

  const scopedRequests = useMemo(() => {
    return requests.filter((req) => {
      if (storeFilter !== 'all' && req.store_id !== storeFilter) return false
      if (employeeFilter !== 'all' && req.employee_id !== employeeFilter) {
        return false
      }
      if (normalizedDepartmentFilter) {
        const empDept = (employeeMap.get(req.employee_id)?.department ?? '')
          .trim()
          .toLowerCase()
        if (empDept !== normalizedDepartmentFilter) return false
      }
      return true
    })
  }, [
    requests,
    storeFilter,
    employeeFilter,
    normalizedDepartmentFilter,
    employeeMap,
  ])

  const { pendingList, actionableList, missingJustificanteList } =
    useMemo(() => {
      const pending: LeaveRequestResponse[] = []
      const actionable: LeaveRequestResponse[] = []
      const missing: LeaveRequestResponse[] = []

      for (const req of scopedRequests) {
        if (isPendingLeaveRequest(req)) {
          pending.push(req)
          if (canRoleActOnLeave(req, role)) {
            actionable.push(req)
          }
        }
        if (isMissingMedicalJustificante(req)) {
          missing.push(req)
        }
      }

      const sortQueue = (list: LeaveRequestResponse[]) =>
        [...list].sort((a, b) => {
          const aAct = canRoleActOnLeave(a, role) ? 0 : 1
          const bAct = canRoleActOnLeave(b, role) ? 0 : 1
          if (aAct !== bAct) return aAct - bAct
          if (a.start_date !== b.start_date) {
            return a.start_date.localeCompare(b.start_date)
          }
          return a.created_at.localeCompare(b.created_at)
        })

      return {
        pendingList: sortQueue(pending),
        actionableList: sortQueue(actionable),
        missingJustificanteList: sortQueue(missing),
      }
    }, [scopedRequests, role])

  const showActionableTab = role === 'store_manager' || role === 'hr'
  const effectiveQueueMode: LeaveApprovalQueueMode =
    queueMode === 'actionable' && !showActionableTab ? 'pending' : queueMode

  const visibleRequests =
    effectiveQueueMode === 'actionable'
      ? actionableList
      : effectiveQueueMode === 'missing_justificante'
        ? missingJustificanteList
        : pendingList

  const hasActiveFilters =
    storeFilter !== 'all' ||
    employeeFilter !== 'all' ||
    Boolean(normalizedDepartmentFilter)

  const handleResetFilters = () => {
    onStoreFilterChange('all')
    onEmployeeFilterChange('all')
    if (departmentFilter) {
      onClearDepartmentFilter()
    }
  }

  const queueTabs: Array<{
    id: LeaveApprovalQueueMode
    label: string
    count: number
  }> = [
    {
      id: 'pending',
      label: t('leaves.approvals.queues.pending'),
      count: pendingList.length,
    },
    ...(showActionableTab
      ? [
          {
            id: 'actionable' as const,
            label: t('leaves.approvals.queues.actionable'),
            count: actionableList.length,
          },
        ]
      : []),
    {
      id: 'missing_justificante',
      label: t('leaves.approvals.queues.missingJustificante'),
      count: missingJustificanteList.length,
    },
  ]

  const renderWaitingHint = (req: LeaveRequestResponse) => {
    if (req.status === 'pending_manager' && role === 'hr') {
      return t('leaves.approvals.waitingManager')
    }
    if (req.status === 'pending_hr' && role === 'store_manager') {
      return t('leaves.approvals.waitingHr')
    }
    return null
  }

  const renderRowActions = (req: LeaveRequestResponse, compact = false) => {
    const actionable = canRoleActOnLeave(req, role)
    const missingProof = isMissingMedicalJustificante(req)
    const isBusy = quickApprovingId === req.id

    if (actionable) {
      return (
        <div
          className={cn(
            'flex items-center gap-2',
            compact ? 'w-full justify-end' : 'justify-end',
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={quickApprovingId !== null}
            onClick={() => onQuickApprove(req)}
            className="h-8 border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 whitespace-nowrap"
          >
            {isBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {req.status === 'pending_hr'
              ? t('leaves.approvals.quickFinalApprove')
              : t('leaves.approvals.quickApprove')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isBusy}
            onClick={() => onSelectRequest(req)}
            className="h-8 border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-[#2563EB] whitespace-nowrap"
          >
            {t('leaves.approvals.reviewAction')}
          </Button>
        </div>
      )
    }

    return (
      <div
        className={cn(
          'flex items-center',
          compact ? 'w-full justify-end' : 'justify-end',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onSelectRequest(req)}
          className="h-8 border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-[#2563EB] whitespace-nowrap"
        >
          {missingProof
            ? t('leaves.approvals.verifyJustificanteAction')
            : t('leaves.approvals.viewDetailAction')}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Queue Switcher & Scoped Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/55 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] lg:flex-row lg:items-center lg:justify-between">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/70 p-1"
          role="group"
          aria-label={t('leaves.approvals.queueGroupLabel')}
        >
          {queueTabs.map((tab) => {
            const active = effectiveQueueMode === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => onQueueModeChange(tab.id)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none',
                  active
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums',
                    active
                      ? tab.count > 0
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                      : tab.count > 0
                        ? 'bg-slate-200/80 text-slate-700'
                        : 'bg-slate-100 text-slate-500',
                  )}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {stores.length > 0 && (
            <Select value={storeFilter} onValueChange={onStoreFilterChange}>
              <SelectTrigger
                aria-label={t('leaves.allStores')}
                className="h-9 min-w-40 bg-white text-xs sm:w-auto"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('leaves.allStores')}</SelectItem>
                {stores.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {employees.length > 0 && (
            <EmployeeCombobox
              employees={employees}
              value={employeeFilter}
              onValueChange={onEmployeeFilterChange}
              includeAllOption
              allValue="all"
              allowClear
              ariaLabel={t('leaves.employeeLabel')}
              className="min-w-48"
            />
          )}

          {departmentFilter && (
            <button
              type="button"
              onClick={onClearDepartmentFilter}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-medium text-[#2563EB] transition-colors hover:bg-blue-100"
            >
              <span>
                {t('leaves.approvals.departmentChip', {
                  department: departmentFilter,
                })}
              </span>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Pending Approval List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/55 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
        {loading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : visibleRequests.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={
                effectiveQueueMode === 'missing_justificante'
                  ? ClipboardCheck
                  : CheckCircle2
              }
              showIllustration={false}
              title={
                hasActiveFilters
                  ? t('leaves.approvals.emptyFilteredTitle')
                  : effectiveQueueMode === 'missing_justificante'
                    ? t('leaves.approvals.emptyJustificanteTitle')
                    : t('leaves.approvals.emptyTitle')
              }
              description={
                hasActiveFilters
                  ? t('leaves.approvals.emptyFilteredDesc')
                  : effectiveQueueMode === 'missing_justificante'
                    ? t('leaves.approvals.emptyJustificanteDesc')
                    : t('leaves.approvals.emptyDesc')
              }
              actionLabel={
                hasActiveFilters
                  ? t('leaves.approvals.resetFilters')
                  : t('leaves.approvals.viewAllHistory')
              }
              onAction={
                hasActiveFilters ? handleResetFilters : onSwitchToAllHistory
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('leaves.columns.employee')}</TableHead>
                    <TableHead>{t('leaves.columns.type')}</TableHead>
                    <TableHead>{t('leaves.columns.dates')}</TableHead>
                    <TableHead>{t('leaves.columns.status')}</TableHead>
                    <TableHead>{t('leaves.columns.reason')}</TableHead>
                    <TableHead className="text-right">
                      {t('leaves.approvals.actionsColumn')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleRequests.map((req) => {
                    const emp = employeeMap.get(req.employee_id)
                    const store = storeMap.get(req.store_id)
                    const missingProof = isMissingMedicalJustificante(req)
                    const waitingHint = renderWaitingHint(req)
                    const displayName =
                      emp?.full_name ?? req.employee_id.slice(0, 8)
                    const metaLine = [
                      emp?.employee_code,
                      store?.name,
                      emp?.department,
                    ]
                      .filter(Boolean)
                      .join(' · ')

                    return (
                      <TableRow
                        key={req.id}
                        className="cursor-pointer transition-colors hover:bg-slate-50/80"
                        onClick={() => onSelectRequest(req)}
                      >
                        <TableCell>
                          <div className="flex min-w-[180px] items-center gap-3">
                            <UserAvatar
                              id={req.employee_id}
                              avatarUrl={emp?.avatar_url}
                              name={emp?.preferred_name || displayName}
                              fullName={emp?.full_name}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-medium text-slate-900">
                                {displayName}
                              </div>
                              {metaLine && (
                                <div className="truncate text-xs text-slate-500 tabular-nums">
                                  {metaLine}
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className={cn(
                                req.leave_type === 'sick_leave' ||
                                  req.leave_type === 'medical_appointment'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                                  : 'border-slate-200 bg-slate-50 text-slate-700',
                              )}
                            >
                              {t(`leaves.types.${req.leave_type}`)}
                            </Badge>
                            {req.medical_document_id && (
                              <span
                                className="inline-flex items-center gap-1 text-xs text-[#2563EB]"
                                title={t('leaves.justificante.attached')}
                              >
                                <Paperclip
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </span>
                            )}
                            {missingProof && (
                              <Badge
                                variant="outline"
                                className="gap-1 border-amber-200 bg-amber-50 text-[11px] text-amber-800"
                              >
                                <FileWarning
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                {t('leaves.approvals.missingProofBadge')}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="whitespace-nowrap text-slate-900 tabular-nums">
                            {formatIsoDateLocale(req.start_date, locale)}
                            {req.end_date !== req.start_date
                              ? ` — ${formatIsoDateLocale(req.end_date, locale)}`
                              : ''}
                          </div>
                          <div className="text-xs font-medium text-slate-500 tabular-nums">
                            {t('leaves.typeCountDays', {
                              count: req.natural_days,
                            })}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <Badge
                              variant="outline"
                              className={STATUS_BADGE_STYLE[req.status]}
                            >
                              {t(`leaves.statuses.${req.status}`)}
                            </Badge>
                            {waitingHint && (
                              <div className="text-[11px] text-slate-500">
                                {waitingHint}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <TruncatedText
                            text={req.reason || '—'}
                            className="max-w-[220px] text-slate-600"
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          {renderRowActions(req)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile Card List (< md) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {visibleRequests.map((req) => {
                const emp = employeeMap.get(req.employee_id)
                const store = storeMap.get(req.store_id)
                const missingProof = isMissingMedicalJustificante(req)
                const waitingHint = renderWaitingHint(req)
                const displayName =
                  emp?.full_name ?? req.employee_id.slice(0, 8)
                const metaLine = [emp?.employee_code, store?.name]
                  .filter(Boolean)
                  .join(' · ')

                return (
                  <div
                    key={req.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectRequest(req)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelectRequest(req)
                      }
                    }}
                    className="space-y-3 p-4 transition-colors hover:bg-slate-50/80 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] focus-visible:outline-none"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar
                          id={req.employee_id}
                          avatarUrl={emp?.avatar_url}
                          name={emp?.preferred_name || displayName}
                          fullName={emp?.full_name}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {displayName}
                          </div>
                          {metaLine && (
                            <div className="truncate text-xs text-slate-500 tabular-nums">
                              {metaLine}
                            </div>
                          )}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          'shrink-0',
                          STATUS_BADGE_STYLE[req.status],
                        )}
                      >
                        {t(`leaves.statuses.${req.status}`)}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <Badge
                        variant="outline"
                        className={cn(
                          req.leave_type === 'sick_leave' ||
                            req.leave_type === 'medical_appointment'
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : 'border-slate-200 bg-slate-50 text-slate-700',
                        )}
                      >
                        {t(`leaves.types.${req.leave_type}`)}
                      </Badge>
                      <span className="font-medium text-slate-800 tabular-nums">
                        {formatIsoDateLocale(req.start_date, locale)}
                        {req.end_date !== req.start_date
                          ? ` — ${formatIsoDateLocale(req.end_date, locale)}`
                          : ''}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        ({t('leaves.typeCountDays', { count: req.natural_days })})
                      </span>
                      {missingProof && (
                        <Badge
                          variant="outline"
                          className="gap-1 border-amber-200 bg-amber-50 text-[11px] text-amber-800"
                        >
                          <FileWarning
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          {t('leaves.approvals.missingProofBadge')}
                        </Badge>
                      )}
                    </div>

                    {req.reason && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {req.reason}
                      </p>
                    )}

                    {waitingHint && (
                      <p className="text-[11px] text-slate-500">{waitingHint}</p>
                    )}

                    {renderRowActions(req, true)}
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
