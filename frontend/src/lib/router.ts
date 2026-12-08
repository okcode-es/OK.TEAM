import type { NavSection } from '@/components/layout/AppShell'

export type TimeManagementTab = 'team' | 'approvals' | 'absences' | 'attendance'

export type LeaveApprovalQueueMode =
  | 'pending'
  | 'actionable'
  | 'missing_justificante'

export interface WorkspaceNavigationIntent {
  employeeId?: string | null
  localDate?: string | null
  leavesTab?: TimeManagementTab
  leavesQueue?: LeaveApprovalQueueMode
  storeId?: string | null
  department?: string | null
  leaveId?: string | null
}

export interface WorkspaceRoute {
  section: NavSection
  employeeId: string | null
}

const VALID_SECTIONS: ReadonlySet<NavSection> = new Set([
  'dashboard',
  'employees',
  'attendance',
  'kiosk',
  'schedule',
  'leaves',
  'documents',
  'announcements',
  'payroll',
  'reports',
  'stores',
  'members',
  'organization',
  'apps',
  'profile',
])

export function parseWorkspaceLocation(pathname: string): WorkspaceRoute {
  const segments = pathname
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean)

  if (segments.length === 0) {
    return { section: 'dashboard', employeeId: null }
  }

  const head = segments[0] as NavSection
  if (head === 'employees' && segments[1]) {
    try {
      return {
        section: 'employees',
        employeeId: decodeURIComponent(segments[1]),
      }
    } catch {
      return { section: 'employees', employeeId: segments[1] }
    }
  }

  if (VALID_SECTIONS.has(head)) {
    return { section: head, employeeId: null }
  }

  return { section: 'dashboard', employeeId: null }
}

export function buildWorkspacePath(route: WorkspaceRoute): string {
  if (route.section === 'employees' && route.employeeId) {
    return `/employees/${encodeURIComponent(route.employeeId)}`
  }
  if (route.section === 'dashboard' && route.employeeId) {
    return `/employees/${encodeURIComponent(route.employeeId)}`
  }
  if (route.section === 'dashboard') {
    return '/'
  }
  return `/${route.section}`
}
