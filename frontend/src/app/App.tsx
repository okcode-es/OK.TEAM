import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { AppShell, type NavSection } from '@/components/layout/AppShell'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { MobileAppsHub } from '@/components/layout/MobileAppsHub'
import { Skeleton } from '@/components/ui/skeleton'
import { Toaster } from '@/components/ui/Toaster'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AnnouncementsPage } from '@/features/announcements/AnnouncementsPage'
import { AuthProvider, useAuth } from '@/features/auth/AuthContext'
import { LoginPage } from '@/features/auth/LoginPage'
import { OnboardingPage } from '@/features/auth/OnboardingPage'
import {
  canRoleOperateKiosk,
  KIOSK_LOCK_STORAGE_KEY,
  readKioskLockForSession,
} from '@/features/attendance/kioskLock'
import { KioskPage } from '@/features/attendance/KioskPage'
import type { AttendanceNavigationIntent } from '@/features/attendance/AttendancePage'
import { ClockStateProvider, useClockState } from '@/features/clock/ClockStateContext'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { DocumentsPage } from '@/features/documents/DocumentsPage'
import { EmployeeProfilePage } from '@/features/employees/EmployeeProfilePage'
import { EmployeesPage } from '@/features/employees/EmployeesPage'
import { LeavesPage } from '@/features/leaves/LeavesPage'
import { MembersPage } from '@/features/members/MembersPage'
import { OrganizationSettingsPage } from '@/features/organization/OrganizationSettingsPage'
import { PayrollPage } from '@/features/payroll/PayrollPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { SchedulePage } from '@/features/schedule/SchedulePage'
import { StoresPage } from '@/features/stores/StoresPage'
import {
  buildWorkspacePath,
  parseWorkspaceLocation,
} from '@/lib/router'
import { UnsavedChangesProvider } from '@/lib/UnsavedChangesContext'
import { useConfirmUnsavedNavigation } from '@/lib/unsavedChanges'

function ProfileRouteView({
  onNavigate,
}: {
  onNavigate: (section: NavSection) => void
}) {
  const { t } = useTranslation()
  const { profile, activeTenant, signOut } = useAuth()
  const { hasEmployeeProfile, employee } = useClockState()

  if (hasEmployeeProfile && employee) {
    return (
      <EmployeeProfilePage
        employeeId={employee.id}
        onBack={() => onNavigate('dashboard')}
        backLabel={t('nav.dashboard')}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/55 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
        <div className="text-base font-semibold text-slate-900">
          {profile?.email ?? ''}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          {activeTenant?.tenant_trade_name} ·{' '}
          {activeTenant ? t(`roles.${activeTenant.role}`) : ''}
        </div>
        <p className="mt-3 text-xs text-slate-600">
          {t('dashboard.noEmployeeProfileDesc')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onNavigate('documents')}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          {t('nav.documents')}
        </button>
        <button
          type="button"
          onClick={() => onNavigate('leaves')}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          {t('nav.leaves')}
        </button>
        <button
          type="button"
          onClick={() => void signOut()}
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {t('nav.signOut')}
        </button>
      </div>
    </div>
  )
}

const EMPLOYEE_FORBIDDEN_SECTIONS: ReadonlySet<NavSection> = new Set([
  'payroll',
  'reports',
  'kiosk',
  'stores',
  'members',
  'organization',
])

function WorkspaceRouter() {
  const { t, i18n } = useTranslation()
  const { isLoading, isAuthenticated, profile, activeTenant } = useAuth()
  const confirmUnsavedNavigation = useConfirmUnsavedNavigation()
  const initialRoute = useMemo(
    () => parseWorkspaceLocation(window.location.pathname),
    [],
  )
  const [section, setSection] = useState<NavSection>(initialRoute.section)
  const [viewedEmployeeId, setViewedEmployeeId] = useState<string | null>(
    initialRoute.employeeId,
  )
  const [viewedEmployeeName, setViewedEmployeeName] = useState<string | null>(
    null,
  )
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [navIntent, setNavIntent] = useState<AttendanceNavigationIntent | null>(
    null,
  )
  const [kioskLockVersion, setKioskLockVersion] = useState(0)
  const prevTenantIdRef = useRef<string | null>(null)

  const canOperateKiosk = canRoleOperateKiosk(activeTenant?.role)
  const lockedKioskRecord = useMemo(() => {
    if (kioskLockVersion < 0) return null
    return readKioskLockForSession(
      activeTenant?.tenant_id,
      profile?.user_id,
      activeTenant?.role,
    )
  }, [activeTenant?.tenant_id, activeTenant?.role, profile?.user_id, kioskLockVersion])
  const isKioskLocked = lockedKioskRecord !== null
  const effectiveSection: NavSection = isKioskLocked ? 'kiosk' : section

  const syncHistory = useCallback(
    (
      nextSection: NavSection,
      nextEmployeeId: string | null,
      mode: 'push' | 'replace' = 'push',
    ) => {
      const targetPath = buildWorkspacePath({
        section: nextSection,
        employeeId: nextEmployeeId,
      })
      if (window.location.pathname === targetPath) return
      if (mode === 'replace') {
        window.history.replaceState(null, '', targetPath)
      } else {
        window.history.pushState(null, '', targetPath)
      }
    },
    [],
  )

  const handleNavigate = (
    next: NavSection,
    intent?: AttendanceNavigationIntent,
  ) => {
    if (isKioskLocked && next !== 'kiosk') {
      return
    }
    confirmUnsavedNavigation(() => {
      setViewedEmployeeId(null)
      setViewedEmployeeName(null)
      setNavIntent(intent ?? null)
      setSection(next)
      syncHistory(next, null, 'push')
    })
  }

  const handleOpenEmployeeProfile = (
    empId: string,
    targetSection: NavSection = 'employees',
    empName?: string,
  ) => {
    if (isKioskLocked) return
    confirmUnsavedNavigation(() => {
      setSection(targetSection)
      setViewedEmployeeId(empId)
      setViewedEmployeeName(empName ?? null)
      syncHistory(targetSection, empId, 'push')
    })
  }

  const handleCloseEmployeeProfile = (fallbackSection: NavSection) => {
    confirmUnsavedNavigation(() => {
      setViewedEmployeeId(null)
      setViewedEmployeeName(null)
      setSection(fallbackSection)
      syncHistory(fallbackSection, null, 'push')
    })
  }

  const handleKioskLockStateChange = () => {
    setKioskLockVersion((v) => v + 1)
  }

  const handleKioskExit = () => {
    setKioskLockVersion((v) => v + 1)
    setViewedEmployeeId(null)
    setSection('dashboard')
    syncHistory('dashboard', null, 'replace')
  }

  useEffect(() => {
    const onPopState = () => {
      if (isKioskLocked) {
        syncHistory('kiosk', null, 'replace')
        return
      }
      const parsed = parseWorkspaceLocation(window.location.pathname)
      setSection(parsed.section)
      setViewedEmployeeId(parsed.employeeId)
      setViewedEmployeeName(null)
      setNavIntent(null)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [isKioskLocked, syncHistory])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KIOSK_LOCK_STORAGE_KEY || e.key === null) {
        setKioskLockVersion((v) => v + 1)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    document.documentElement.lang = i18n.language || 'zh-CN'
  }, [i18n.language])

  useEffect(() => {
    const brand = t('brand')
    if (isLoading) {
      document.title = brand
      return
    }
    if (!isAuthenticated) {
      document.title = `${t('auth.signIn')} · ${brand}`
      return
    }
    if (!activeTenant) {
      document.title = `${t('onboarding.title')} · ${brand}`
      return
    }
    if (viewedEmployeeId) {
      document.title = `${viewedEmployeeName || t('nav.employees')} · ${brand}`
      return
    }
    const sectionTitleKey: Record<NavSection, string> = {
      dashboard: 'nav.dashboard',
      employees: 'nav.employees',
      attendance: 'nav.attendance',
      kiosk: 'nav.kiosk',
      schedule: 'nav.schedule',
      leaves: 'nav.leaves',
      documents: 'nav.documents',
      announcements: 'nav.announcements',
      payroll: 'nav.payroll',
      reports: 'nav.reports',
      stores: 'nav.stores',
      members: 'nav.members',
      organization: 'nav.organization',
      apps: 'mobile.appsTitle',
      profile: 'nav.myProfile',
    }
    const titleLabel = t(sectionTitleKey[effectiveSection], {
      defaultValue: brand,
    })
    document.title =
      titleLabel && titleLabel !== brand ? `${titleLabel} · ${brand}` : brand
  }, [
    activeTenant,
    effectiveSection,
    i18n.language,
    isAuthenticated,
    isLoading,
    t,
    viewedEmployeeId,
    viewedEmployeeName,
  ])

  useEffect(() => {
    const nextTenantId = activeTenant?.tenant_id ?? null
    if (
      prevTenantIdRef.current !== null &&
      nextTenantId !== null &&
      prevTenantIdRef.current !== nextTenantId
    ) {
      setViewedEmployeeId(null)
      setNavIntent(null)
      syncHistory(section, null, 'replace')
    }
    prevTenantIdRef.current = nextTenantId
  }, [activeTenant?.tenant_id, section, syncHistory])

  useEffect(() => {
    if (!isAuthenticated || !activeTenant) return
    if (isKioskLocked) {
      if (section !== 'kiosk') {
        setSection('kiosk')
      }
      syncHistory('kiosk', null, 'replace')
      return
    }
    if (
      activeTenant.role === 'employee' &&
      EMPLOYEE_FORBIDDEN_SECTIONS.has(section)
    ) {
      setSection('dashboard')
      setViewedEmployeeId(null)
      syncHistory('dashboard', null, 'replace')
    } else if (section === 'kiosk' && !canOperateKiosk) {
      setSection('dashboard')
      setViewedEmployeeId(null)
      syncHistory('dashboard', null, 'replace')
    } else if (
      section === 'organization' &&
      activeTenant.role !== 'owner'
    ) {
      setSection('dashboard')
      setViewedEmployeeId(null)
      syncHistory('dashboard', null, 'replace')
    }
  }, [
    activeTenant,
    canOperateKiosk,
    isAuthenticated,
    isKioskLocked,
    section,
    syncHistory,
  ])

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md space-y-3 rounded-md border border-slate-200 bg-white p-6">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <LoginPage />
  }

  if (!activeTenant) {
    return <OnboardingPage />
  }

  if (effectiveSection === 'kiosk' && canOperateKiosk) {
    return (
      <KioskPage
        key={`${activeTenant.tenant_id}:${profile?.user_id ?? ''}`}
        lockedRecord={lockedKioskRecord}
        onLockStateChange={handleKioskLockStateChange}
        onExit={handleKioskExit}
      />
    )
  }

  const breadcrumbDetailLabel = viewedEmployeeId
    ? viewedEmployeeName || t('commandPalette.employeeDetailFallback')
    : null

  return (
    <>
      <AppShell
        activeSection={effectiveSection}
        onNavigate={handleNavigate}
        breadcrumbDetailLabel={breadcrumbDetailLabel}
        onClearBreadcrumbDetail={
          viewedEmployeeId
            ? () => handleCloseEmployeeProfile(effectiveSection)
            : undefined
        }
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      >
        {effectiveSection === 'dashboard' &&
          (viewedEmployeeId ? (
            <EmployeeProfilePage
              employeeId={viewedEmployeeId}
              onEmployeeLoaded={setViewedEmployeeName}
              onBack={() => handleCloseEmployeeProfile('dashboard')}
              backLabel={t('nav.dashboard')}
            />
          ) : (
            <DashboardPage
              onNavigate={handleNavigate}
              onOpenEmployeeProfile={(empId) =>
                handleOpenEmployeeProfile(empId, 'dashboard')
              }
            />
          ))}
        {effectiveSection === 'employees' && (
          <EmployeesPage
            selectedEmployeeId={viewedEmployeeId}
            onSelectedEmployeeNameChange={setViewedEmployeeName}
            onSelectEmployeeId={(empId) => {
              if (empId) {
                handleOpenEmployeeProfile(empId, 'employees')
              } else {
                handleCloseEmployeeProfile('employees')
              }
            }}
          />
        )}
        {effectiveSection === 'attendance' && (
          <LeavesPage
            key="time-attendance"
            initialTab="attendance"
            initialIntent={navIntent}
            onConsumeIntent={() => setNavIntent(null)}
          />
        )}
        {effectiveSection === 'schedule' && <SchedulePage />}
        {effectiveSection === 'leaves' && (
          <LeavesPage
            key="time-leaves"
            initialTab="team"
            initialIntent={navIntent}
            onConsumeIntent={() => setNavIntent(null)}
          />
        )}
        {effectiveSection === 'documents' && <DocumentsPage />}
        {effectiveSection === 'announcements' && <AnnouncementsPage />}
        {effectiveSection === 'payroll' && activeTenant.role !== 'employee' && (
          <PayrollPage onNavigate={handleNavigate} />
        )}
        {effectiveSection === 'reports' && activeTenant.role !== 'employee' && (
          <ReportsPage />
        )}
        {effectiveSection === 'stores' && activeTenant.role !== 'employee' && (
          <StoresPage />
        )}
        {effectiveSection === 'members' && activeTenant.role !== 'employee' && (
          <MembersPage />
        )}
        {effectiveSection === 'organization' && activeTenant.role === 'owner' && (
          <OrganizationSettingsPage />
        )}
        {effectiveSection === 'apps' && (
          <MobileAppsHub onNavigate={handleNavigate} />
        )}
        {effectiveSection === 'profile' && (
          <ProfileRouteView onNavigate={handleNavigate} />
        )}
      </AppShell>

      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        onNavigate={handleNavigate}
        onOpenEmployeeProfile={(empId, empName) =>
          handleOpenEmployeeProfile(empId, 'employees', empName)
        }
        disabled={isKioskLocked}
      />
    </>
  )
}

export function App() {
  return (
    <ErrorBoundary>
      <TooltipProvider>
        <AuthProvider>
          <ClockStateProvider>
            <UnsavedChangesProvider>
              <WorkspaceRouter />
              <Toaster />
            </UnsavedChangesProvider>
          </ClockStateProvider>
        </AuthProvider>
      </TooltipProvider>
    </ErrorBoundary>
  )
}
