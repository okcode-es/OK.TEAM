import { expect, type Page, type Route } from '@playwright/test'

export const MOCK_API_BASE = 'http://127.0.0.1:18000'

export const IDS = {
  tenant: '11111111-1111-4111-8111-111111111111',
  storeMadrid: '22222222-2222-4222-8222-222222222221',
  storeBarcelona: '22222222-2222-4222-8222-222222222222',
  ownerUser: '33333333-3333-4333-8333-333333333331',
  employeeUser: '33333333-3333-4333-8333-333333333332',
  empZhou: '44444444-4444-4444-8444-444444444441',
  empElena: '44444444-4444-4444-8444-444444444442',
  leavePending: '55555555-5555-4555-8555-555555555551',
  shiftOne: '66666666-6666-4666-8666-666666666661',
} as const

export type MockRole = 'owner' | 'employee'

export interface MockApiState {
  role: MockRole
  clockedIn: boolean
  clockInAtUtc: string | null
  leaveStatus: 'pending_manager' | 'approved' | 'rejected'
  reviewCalls: Array<{ leaveId: string; approve: boolean }>
  clockCalls: Array<{ event_type: string }>
}

function jsonResponse(route: Route, body: unknown, status = 200): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    },
    body: JSON.stringify(body),
  })
}

const NOW_ISO = '2026-05-15T09:00:00Z'
const RETENTION_ISO = '2030-05-15T23:59:59Z'

export async function installMockApi(
  page: Page,
  options: { role?: MockRole; preAuthenticate?: boolean; locale?: 'zh-CN' | 'es-ES' } = {},
): Promise<MockApiState> {
  const state: MockApiState = {
    role: options.role ?? 'owner',
    clockedIn: false,
    clockInAtUtc: null,
    leaveStatus: 'pending_manager',
    reviewCalls: [],
    clockCalls: [],
  }

  const locale = options.locale ?? 'zh-CN'

  await page.addInitScript(
    ({ preAuth, tenantId, initialLocale, role }) => {
      window.localStorage.setItem('okteam.locale', initialLocale)
      window.localStorage.setItem('i18nextLng', initialLocale)
      if (preAuth) {
        window.sessionStorage.setItem('okteam.dev_token', `mock-dev-token-${role}`)
        window.localStorage.setItem('okteam.active_tenant_id', tenantId)
      } else {
        window.sessionStorage.removeItem('okteam.dev_token')
      }
    },
    {
      preAuth: Boolean(options.preAuthenticate),
      tenantId: IDS.tenant,
      initialLocale: locale,
      role: state.role,
    },
  )

  const stores = [
    {
      id: IDS.storeMadrid,
      tenant_id: IDS.tenant,
      name: 'Madrid Gran Via',
      code: 'MAD-01',
      timezone: 'Europe/Madrid',
      address: 'Calle Gran Via 28',
      city: 'Madrid',
      postal_code: '28013',
      region_code: 'ES-MD',
      is_active: true,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
    {
      id: IDS.storeBarcelona,
      tenant_id: IDS.tenant,
      name: 'Barcelona Diagonal',
      code: 'BCN-01',
      timezone: 'Europe/Madrid',
      address: 'Av. Diagonal 400',
      city: 'Barcelona',
      postal_code: '08008',
      region_code: 'ES-CT',
      is_active: true,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
  ]

  const employees = [
    {
      id: IDS.empZhou,
      tenant_id: IDS.tenant,
      primary_store_id: IDS.storeMadrid,
      user_id: IDS.employeeUser,
      employee_code: 'EMP-001',
      full_name: 'Zhou Lin',
      preferred_name: 'Zhou',
      department: 'Retail',
      job_title: 'Store Associate',
      emergency_contact_name: 'Li Mei',
      emergency_contact_phone: '+34 600 999 888',
      email: 'zhou@dragon.es',
      phone: '+34 600 111 222',
      birth_date: '1994-06-12',
      contract_type: 'indefinido',
      work_schedule_type: 'full_time',
      contracted_weekly_hours: '40.00',
      annual_vacation_days: 30,
      default_break_minutes: 30,
      manager_id: null,
      is_overtime_prohibited: false,
      hire_date: '2024-01-15',
      termination_date: null,
      work_permit_expiry_date: null,
      contract_end_date: null,
      has_kiosk_pin: true,
      nie_dni_masked: '****5678Z',
      iban_masked: 'ES91 **** **** **** 1332',
      naf_masked: '2812****7890',
      has_nie_dni: true,
      has_iban: true,
      has_naf: true,
      employment_status: 'active',
      avatar_url: null,
      retention_until: null,
      anonymized_at: null,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
    {
      id: IDS.empElena,
      tenant_id: IDS.tenant,
      primary_store_id: IDS.storeBarcelona,
      user_id: null,
      employee_code: 'EMP-002',
      full_name: 'Elena Garcia Lopez',
      preferred_name: 'Elena',
      department: 'Logistics',
      job_title: 'Shift Lead',
      emergency_contact_name: '',
      emergency_contact_phone: '',
      email: 'elena@dragon.es',
      phone: '+34 600 333 444',
      birth_date: '1991-09-20',
      contract_type: 'indefinido',
      work_schedule_type: 'full_time',
      contracted_weekly_hours: '40.00',
      annual_vacation_days: 30,
      default_break_minutes: 30,
      manager_id: null,
      is_overtime_prohibited: false,
      hire_date: '2023-03-01',
      termination_date: null,
      work_permit_expiry_date: null,
      contract_end_date: null,
      has_kiosk_pin: false,
      nie_dni_masked: '****1234A',
      iban_masked: 'ES76 **** **** **** 9012',
      naf_masked: '0812****4321',
      has_nie_dni: true,
      has_iban: true,
      has_naf: true,
      employment_status: 'active',
      avatar_url: null,
      retention_until: null,
      anonymized_at: null,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
  ]

  const buildPendingLeave = () => ({
    id: IDS.leavePending,
    tenant_id: IDS.tenant,
    store_id: IDS.storeMadrid,
    employee_id: IDS.empZhou,
    leave_type: 'vacation',
    start_date: '2026-07-06',
    end_date: '2026-07-10',
    natural_days: 5,
    status: state.leaveStatus,
    reason: 'Summer family trip',
    requested_by_user_id: IDS.employeeUser,
    reviewed_by_user_id: state.leaveStatus === 'pending_manager' ? null : IDS.ownerUser,
    reviewed_at_utc: state.leaveStatus === 'pending_manager' ? null : NOW_ISO,
    review_note: state.leaveStatus === 'pending_manager' ? '' : 'Approved in E2E',
    manager_reviewed_by_user_id: null,
    manager_reviewed_at_utc: null,
    manager_review_note: '',
    hr_reviewed_by_user_id: state.leaveStatus === 'pending_manager' ? null : IDS.ownerUser,
    hr_reviewed_at_utc: state.leaveStatus === 'pending_manager' ? null : NOW_ISO,
    hr_review_note: state.leaveStatus === 'pending_manager' ? '' : 'Approved in E2E',
    assigned_directly: false,
    assigned_by_user_id: null,
    medical_document_id: null,
    retention_until: RETENTION_ISO,
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
    auto_cancelled_shifts_count: 0,
  })

  await page.route(`${MOCK_API_BASE}/api/v1/**`, async (route) => {
    const req = route.request()
    const method = req.method().toUpperCase()
    if (method === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        },
      })
    }

    const url = new URL(req.url())
    const path = url.pathname

    // 1. Dev Auth Token
    if (path === '/api/v1/dev/token' && method === 'POST') {
      const body = (req.postDataJSON() as { email?: string } | null) ?? {}
      if (body.email?.includes('zhou')) {
        state.role = 'employee'
      } else {
        state.role = 'owner'
      }
      return jsonResponse(route, {
        access_token: `mock-dev-token-${state.role}`,
        token_type: 'bearer',
      })
    }

    // 2. Auth Me
    if (path === '/api/v1/auth/me' && method === 'GET') {
      const isEmployee = state.role === 'employee'
      return jsonResponse(route, {
        user_id: isEmployee ? IDS.employeeUser : IDS.ownerUser,
        email: isEmployee ? 'zhou@dragon.es' : 'owner@dragon.es',
        dev_auth_enabled: true,
        tenants: [
          {
            tenant_id: IDS.tenant,
            tenant_legal_name: 'Dragon Retail Spain S.L.',
            tenant_trade_name: 'Dragon Market',
            default_timezone: 'Europe/Madrid',
            default_locale: 'es-ES',
            role: state.role,
            status: 'active',
            display_name: isEmployee ? 'Zhou Lin' : 'Admin Owner',
            store_ids: isEmployee
              ? [IDS.storeMadrid]
              : [IDS.storeMadrid, IDS.storeBarcelona],
            department_scope: null,
          },
        ],
      })
    }

    // 3. Stores & Tenant
    if (path === '/api/v1/stores' && method === 'GET') {
      return jsonResponse(route, { items: stores })
    }
    if (path === '/api/v1/tenants/current' && method === 'GET') {
      return jsonResponse(route, {
        id: IDS.tenant,
        legal_name: 'Dragon Retail Spain S.L.',
        trade_name: 'Dragon Market',
        cif_nif: 'B12345678',
        default_timezone: 'Europe/Madrid',
        default_locale: 'es-ES',
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      })
    }

    // 4. Dashboards
    if (path === '/api/v1/dashboard/admin' && method === 'GET') {
      const pendingCount = state.leaveStatus === 'pending_manager' ? 1 : 0
      return jsonResponse(route, {
        who_is_in: [
          {
            status: 'in_office',
            count: 1,
            preview_members: [
              {
                employee_id: IDS.empZhou,
                full_name: 'Zhou Lin',
                preferred_name: 'Zhou',
                employee_code: 'EMP-001',
                department: 'Retail',
                store_name: 'Madrid Gran Via',
                avatar_url: null,
                since_utc: NOW_ISO,
                job_title: 'Store Associate',
              },
            ],
            overflow_count: 0,
            members: [
              {
                employee_id: IDS.empZhou,
                full_name: 'Zhou Lin',
                preferred_name: 'Zhou',
                employee_code: 'EMP-001',
                department: 'Retail',
                store_name: 'Madrid Gran Via',
                avatar_url: null,
                since_utc: NOW_ISO,
                job_title: 'Store Associate',
              },
            ],
          },
          {
            status: 'not_in_yet',
            count: 1,
            preview_members: [
              {
                employee_id: IDS.empElena,
                full_name: 'Elena Garcia Lopez',
                preferred_name: 'Elena',
                employee_code: 'EMP-002',
                department: 'Logistics',
                store_name: 'Barcelona Diagonal',
                avatar_url: null,
                since_utc: null,
                job_title: 'Shift Lead',
              },
            ],
            overflow_count: 0,
            members: [],
          },
        ],
        upcoming_birthdays: [],
        upcoming_holidays: [
          {
            date: '2026-08-15',
            name_es: 'Asunción de la Virgen',
            name_zh: '圣母升天节',
            scope: 'national',
            region_code: null,
          },
        ],
        quick_reports: [],
        recent_announcements: [],
        pending_leaves_count: pendingCount,
        upcoming_anniversaries: [],
        attendance_alerts_count: 0,
        pending_justificantes_count: 0,
        unacknowledged_announcements_count: 0,
        available_departments: ['Retail', 'Logistics'],
        expiry_alerts_count: 0,
        expiry_alerts: [],
      })
    }

    if (path === '/api/v1/dashboard/me' && method === 'GET') {
      const hasProfile = state.role === 'employee'
      return jsonResponse(route, {
        has_employee_profile: hasProfile,
        employee: hasProfile
          ? {
              id: IDS.empZhou,
              employee_code: 'EMP-001',
              full_name: 'Zhou Lin',
              preferred_name: 'Zhou',
              department: 'Retail',
              store_id: IDS.storeMadrid,
              store_name: 'Madrid Gran Via',
              avatar_url: null,
              contracted_weekly_hours: '40.00',
              job_title: 'Store Associate',
            }
          : null,
        clock_state: hasProfile
          ? {
              status: state.clockedIn ? 'working' : 'not_clocked_in',
              work_mode: 'onsite',
              active_clock_in_utc: state.clockInAtUtc,
              active_break_start_utc: null,
              worked_minutes_today: state.clockedIn ? 1 : 0,
              break_minutes_today: 0,
              target_daily_minutes: 480,
              today_shift_start_utc: null,
              today_shift_end_utc: null,
              saldo_minutes: 0,
              today_segments: state.clockedIn
                ? [
                    {
                      kind: 'work',
                      start_utc: state.clockInAtUtc ?? NOW_ISO,
                      end_utc: null,
                      duration_minutes: 1,
                      work_mode: 'onsite',
                    },
                  ]
                : [],
              default_break_minutes: 30,
              auto_break_end_utc: null,
              effective_break_policy: null,
            }
          : null,
        teammates: [],
        attendance_approvers: [],
        leave_approvers: [],
        notifications: [],
        vacation_balance: hasProfile
          ? {
              employee_id: IDS.empZhou,
              year: 2026,
              entitled_days: 30,
              approved_days: 5,
              pending_days: 5,
              remaining_days: 20,
            }
          : null,
        pending_announcements: [],
        recent_announcements: [],
        recent_documents: [],
        upcoming_birthdays: [],
        upcoming_holidays: [],
        upcoming_anniversaries: [],
      })
    }

    // 5. Attendance Clock
    if (path === '/api/v1/attendance/clock' && method === 'POST') {
      const body = (req.postDataJSON() as { event_type?: string } | null) ?? {}
      const eventType = body.event_type ?? 'clock_in'
      state.clockCalls.push({ event_type: eventType })
      if (eventType === 'clock_in') {
        state.clockedIn = true
        state.clockInAtUtc = new Date().toISOString()
      } else if (eventType === 'clock_out') {
        state.clockedIn = false
        state.clockInAtUtc = null
      }
      return jsonResponse(
        route,
        {
          event: {
            id: '77777777-7777-4777-8777-777777777771',
            tenant_id: IDS.tenant,
            store_id: IDS.storeMadrid,
            employee_id: IDS.empZhou,
            event_type: eventType,
            occurred_at_utc: state.clockInAtUtc ?? NOW_ISO,
            store_timezone: 'Europe/Madrid',
            source: 'web',
            recorded_by_user_id: IDS.employeeUser,
            recorded_at_utc: NOW_ISO,
            retention_until: RETENTION_ISO,
            supersedes_event_id: null,
            corrected_event_type: null,
            correction_reason: '',
            work_mode: 'onsite',
          },
          alerts: [],
        },
        201,
      )
    }

    if (path === '/api/v1/attendance/ledger' && method === 'GET') {
      return jsonResponse(route, {
        from_date: '2026-05-01',
        to_date: '2026-05-31',
        employees: [],
      })
    }

    // 6. Employees & 360 Profile
    if (path === '/api/v1/employees' && method === 'GET') {
      const search = (url.searchParams.get('search') ?? '').trim().toLowerCase()
      const filtered = search
        ? employees.filter(
            (e) =>
              e.full_name.toLowerCase().includes(search) ||
              e.employee_code.toLowerCase().includes(search),
          )
        : employees
      return jsonResponse(route, { items: filtered })
    }
    const empMatch = path.match(/^\/api\/v1\/employees\/([^/]+)$/)
    if (empMatch && method === 'GET') {
      const found = employees.find((e) => e.id === empMatch[1]) ?? employees[0]
      return jsonResponse(route, found)
    }

    // 7. Leaves & Approvals
    if (path === '/api/v1/leaves' && method === 'GET') {
      const statusFilter = url.searchParams.get('status')
      const leave = buildPendingLeave()
      const items =
        !statusFilter || leave.status === statusFilter ? [leave] : []
      return jsonResponse(route, { items })
    }
    const reviewMatch = path.match(/^\/api\/v1\/leaves\/([^/]+)\/review$/)
    if (reviewMatch && method === 'POST') {
      const body = (req.postDataJSON() as { approve?: boolean } | null) ?? {}
      const approve = Boolean(body.approve)
      state.leaveStatus = approve ? 'approved' : 'rejected'
      state.reviewCalls.push({ leaveId: reviewMatch[1], approve })
      return jsonResponse(route, buildPendingLeave())
    }
    if (path === '/api/v1/leaves/team-calendar' && method === 'GET') {
      return jsonResponse(route, {
        from_date: '2026-05-01',
        to_date: '2026-05-31',
        holidays: [],
        members: [
          {
            employee_id: IDS.empZhou,
            full_name: 'Zhou Lin',
            preferred_name: 'Zhou',
            job_title: 'Store Associate',
            department: 'Retail',
            store_id: IDS.storeMadrid,
            store_name: 'Madrid Gran Via',
            avatar_url: null,
            entries: [
              {
                leave_id: IDS.leavePending,
                display_type: 'vacation',
                status: state.leaveStatus,
                start_date: '2026-05-18',
                end_date: '2026-05-20',
                natural_days: 3,
              },
            ],
          },
        ],
      })
    }
    if (path === '/api/v1/leaves/calendar' && method === 'GET') {
      return jsonResponse(route, {
        year: 2026,
        employee_id: IDS.empZhou,
        region_code: 'ES-MD',
        vacation_balance: {
          employee_id: IDS.empZhou,
          year: 2026,
          entitled_days: 30,
          approved_days: 5,
          pending_days: state.leaveStatus === 'pending_manager' ? 5 : 0,
          remaining_days: 20,
        },
        type_counts: { vacation: 5 },
        holidays: [],
        leaves: [buildPendingLeave()],
      })
    }
    if (path === '/api/v1/leaves/balance' && method === 'GET') {
      return jsonResponse(route, {
        employee_id: IDS.empZhou,
        year: 2026,
        entitled_days: 30,
        approved_days: 5,
        pending_days: state.leaveStatus === 'pending_manager' ? 5 : 0,
        remaining_days: 20,
      })
    }

    // 8. Payroll Monthly Closing
    if (path === '/api/v1/payroll/closings' && method === 'GET') {
      return jsonResponse(route, { items: [] })
    }
    if (path === '/api/v1/payroll/preview' && method === 'GET') {
      const periodMonth = url.searchParams.get('period_month') ?? '2026-12'
      return jsonResponse(route, {
        store_id: IDS.storeMadrid,
        period_month: periodMonth,
        month_start: `${periodMonth}-01`,
        month_end: `${periodMonth}-28`,
        existing_closing: null,
        can_close: false,
        blockers: [
          {
            code: 'PENDING_LEAVE',
            employee_id: IDS.empZhou,
            employee_code: 'EMP-001',
            employee_full_name: 'Zhou Lin',
            reference_id: IDS.leavePending,
            local_date: `${periodMonth}-18`,
            message: 'Pending leave request overlaps closing month',
          },
        ],
        employees: [
          {
            employee_id: IDS.empZhou,
            employee_code: 'EMP-001',
            employee_full_name: 'Zhou Lin',
            nie_dni_masked: '****5678Z',
            contract_type: 'indefinido',
            work_schedule_type: 'full_time',
            contracted_weekly_hours: '40.00',
            worked_days: 20,
            total_net_hours: '160.00',
            regular_hours: '160.00',
            overtime_hours: '0.00',
            annual_overtime_hours: '0.00',
            total_break_minutes: 600,
            vacation_days: 0,
            sick_leave_days: 0,
            paid_leave_days: 0,
            unpaid_leave_days: 0,
            warning_alerts_count: 0,
            violation_alerts_count: 0,
          },
        ],
      })
    }

    // 9. Weekly Schedule
    if (path === '/api/v1/shifts/weekly' && method === 'GET') {
      return jsonResponse(route, {
        store_id: IDS.storeMadrid,
        store_code: 'MAD-01',
        store_name: 'Madrid Gran Via',
        store_timezone: 'Europe/Madrid',
        week_start: '2026-05-11',
        week_end: '2026-05-17',
        rows: [
          {
            employee_id: IDS.empZhou,
            employee_code: 'EMP-001',
            full_name: 'Zhou Lin',
            work_schedule_type: 'full_time',
            contracted_weekly_hours: '40.00',
            weekly_net_hours: '8.00',
            shifts: [
              {
                id: IDS.shiftOne,
                tenant_id: IDS.tenant,
                store_id: IDS.storeMadrid,
                employee_id: IDS.empZhou,
                start_at_utc: '2026-05-15T07:00:00Z',
                end_at_utc: '2026-05-15T15:30:00Z',
                planned_break_minutes: 30,
                net_hours: '8.00',
                status: 'published',
                notes: 'Morning retail shift',
                created_by_user_id: IDS.ownerUser,
                published_by_user_id: IDS.ownerUser,
                published_at_utc: NOW_ISO,
                retention_until: RETENTION_ISO,
                created_at: NOW_ISO,
                updated_at: NOW_ISO,
              },
            ],
            approved_leaves: [],
            alerts: [],
          },
        ],
      })
    }

    // 10. Break policies & auxiliary list endpoints
    if (path.startsWith('/api/v1/break-policies/effective/') && method === 'GET') {
      return jsonResponse(route, {
        source: 'system_default',
        mode: 'fixed_duration',
        tracking_mode: 'manual_punch',
        is_paid: false,
        duration_minutes: 30,
        min_shift_minutes: 360,
        windows: [],
        policy_id: null,
      })
    }

    return jsonResponse(route, { items: [] })
  })

  return state
}

export function attachRuntimeErrorGuard(page: Page): () => void {
  const errors: string[] = []
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`)
    }
  })
  return () => {
    expect(errors, `Unexpected browser runtime errors:\n${errors.join('\n')}`).toEqual([])
  }
}

export async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(
    metrics.scrollWidth,
    `Horizontal overflow detected: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1)
}
