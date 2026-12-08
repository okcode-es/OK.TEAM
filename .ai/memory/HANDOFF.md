# okTeam handoff — Admin Direct Leave Approval Workbench, PageHeader Refactor & Pilot

## Admin Direct Pending Leave Approval Workbench & Deep-Link Intents (2026-12-08)

- **Problem Fixed**: Clicking Admin Dashboard KPI buttons「待审批请假 · 待处理」or「待核验病假证明 · 待处理」navigated to `LeavesPage` with no intent, landing on the read-only `团队日历` Gantt tab; even after manually switching to `假期`, admins had to scroll past a 12-month single-employee calendar to find pending requests and filter them manually.
- **Changes**:
  - `frontend/src/lib/router.ts` & `frontend/src/app/App.tsx`: added `TimeManagementTab` (`'team' | 'approvals' | 'absences' | 'attendance'`), `LeaveApprovalQueueMode` (`'pending' | 'actionable' | 'missing_justificante'`), and `WorkspaceNavigationIntent` (`employeeId`, `localDate`, `leavesTab`, `leavesQueue`, `storeId`, `department`, `leaveId`).
  - `frontend/src/features/leaves/PendingApprovalsPanel.tsx` (new): dedicated above-the-fold approval workbench for `owner`/`hr`/`store_manager` with segmented queues (`全部待审批`, role-aware `待我审批` for `store_manager`/`hr`, and `待补病假证明`), store/employee/department filters, desktop high-density table + zero-overflow mobile cards showing `<UserAvatar>`, employee code/store/dept, leave type + missing justificante badge, dates + natural days, stage badge, reason, inline 1-click approve (`批准`/`终审通过`), and `详情 / 驳回` / `上传 / 核验` Review Sheet trigger.
  - `frontend/src/features/leaves/LeavesPage.tsx`: added the `待审批` (`approvals`) tab with live cross-year pending count badge (loaded via `GET /api/v1/leaves` without year restriction so counts match Admin Dashboard KPIs 100% across year boundaries), wired `initialIntent` consumption without mount-reset clobbering, auto-opened target `leaveId` in Detail & Review Sheet, added unified `'pending'` (`全部待审批`) option to `absences` status filter, and synced mutations across `loadData`, `loadApprovalQueue`, and `TeamCalendarGantt`.
  - `frontend/src/features/leaves/TeamCalendarGantt.tsx`: added `refreshKey` and clickable leave bars (`onSelectLeaveId`) so managers can open the Review Sheet directly from the Team Calendar too.
  - `frontend/src/features/dashboard/DashboardPage.tsx` & `frontend/src/features/payroll/PayrollPage.tsx`: wired Admin KPI「待审批请假」(`leavesTab: 'approvals', leavesQueue: 'pending'`, forwarding active store/department filters),「待核验病假证明」(`leavesQueue: 'missing_justificante'`), Employee-view Highlight pending leaves (`approvals`), Employee quick cards (`absences`), and Payroll `PENDING_LEAVE` blockers (`approvals` + `leaveId` auto-open).
  - `frontend/src/i18n/locales/zh-CN.json` & `es-ES.json`: `1247/1247` keys in 100% parity.
- **Verification**:
  - i18n parity `1247/1247`, `.\scripts\quality-gate.ps1 -Scope frontend` (`tsc --noEmit` + `eslint` 0 errors / 0 warnings), `docker compose up -d --build --no-deps frontend` succeeded.
  - Chrome DevTools E2E (`1440×900` & `390×844`, `zh-CN` & `es-ES`): verified Admin Dashboard「待审批请假 1 待处理」→ lands directly on `待审批 1` tab with pending employee row above the fold (`y = 372px`),「待核验病假证明 5 待处理」→ lands directly on `待补病假证明 5` queue (`5` rows), Review Drawer opens & real-time badge updates on withdrawal, `overflowX: 0`, `0` console errors.

## Site-Wide PageHeader Hierarchy, Zero-Wrap & Data Consistency Refactor (2026-12-08)

- **Shared Primitives**:
  - `frontend/src/components/layout/PageHeader.tsx`: unified enterprise header with `min-w-0 flex-1` title column and `flex shrink-0 flex-nowrap items-center justify-end gap-2.5` right action area (strictly single-line at `>= sm` including `1280px` ES).
  - `frontend/src/components/ui/action-menu.tsx` & `frontend/src/index.css`: reusable overflow action menu built on native `popover="auto"`, `focusgroup="menu nomemory"`, invoker commands (`commandfor`/`command="toggle-popover"` with `popovertarget` fallback), CSS Anchor Positioning (`position-area: block-end span-inline-start` + `position-try-fallbacks` + JS viewport fallback), and pure white `#FFFFFF` + `1px #E2E8F0` styling (zero `backdrop-blur`).
- **Priority #1 — Time Management (`frontend/src/features/leaves/LeavesPage.tsx`)**:
  - Moved `< 2026 >` year stepper out of header into the right end of the Tabs bar (`团队日历 | 假期 | 考勤记录`).
  - Reordered header buttons left-to-right by importance with sole solid `#2563EB` primary button anchored far right: Admin sees `调整假期额度` (`outline`) → `更多操作` (`申请休假`) → `+ 为员工安排假期` (`#2563EB`); Employee sees only `+ 申请休假` (`#2563EB`); Accountant sees read-only header (0 buttons).
  - Fixed left type-switcher contradiction (`全部类型` now sums `calendarData.type_counts` across all 6 leave types with explicit `天`/`d` unit, reconciling 100% with each type row).
  - Upgraded vacation balance KPIs to 4 crisp white cards (`剩余可用天数`, `已批准天数`, `审批中天数`, `法定年假总额`) so `remaining + approved + pending = entitled`.
  - Fixed subtitle raw operator (`>=30` → `≥ 30`).
- **Site-Wide Audit & Fixes**:
  - `SchedulePage.tsx`: moved actions out of crowded filter toolbar into `<PageHeader>` (`一键排班` → `更多操作(复制上周排班)` → `发布本周排班`).
  - `PayrollPage.tsx`: moved actions out of filter toolbar into `<PageHeader>` and fixed primary-button-far-right inversion (open: `导出 CSV` left → `月度关账` `#2563EB` far right; closed: `重开当月` left → `导出 CSV` `#2563EB` far right); kept store/month/NIE-NAF toggle in toolbar.
  - `DocumentsPage.tsx`: moved `+ 上传合规文档` out of filter toolbar into `<PageHeader>` far right; replaced `<=60` / `<= 10 MB` with `≤ 60` / `≤ 10 MB`.
  - `EmployeesPage.tsx`: migrated to `<PageHeader>` with `更多操作(批量导入 / 导出 CSV)` → `+ 新建员工` (`#2563EB`); read-only non-employees see `导出 CSV` outline; employees see 0 buttons.
  - `AnnouncementsPage.tsx`: migrated to `<PageHeader>` and unified `+ 发布公告` from `bg-slate-900` to brand cobalt `#2563EB`.
  - `StoresPage.tsx`, `MembersPage.tsx`, `OrganizationSettingsPage.tsx`, `ReportsPage.tsx` (removed extraneous `<h1>` icon), `AttendancePage.tsx` (upgraded hand-rolled menu to `<ActionMenu>`), `DashboardPage.tsx` (moved Store/Dept filters below greeting header; added `pending_days` note to employee vacation card), `ProfileLeavesTab.tsx` (enforced `flex-nowrap` & white `#E2E8F0` KPI cards).
  - `zh-CN.json` & `es-ES.json`: `1223/1223` keys in 100% parity; 0 remaining raw `>=`/`<=`/`!=` operators in UI copy.
- **Verification**:
  - `.\scripts\quality-gate.ps1 -Scope frontend` (`tsc --noEmit` + `eslint` 0 errors / 0 warnings), `docker compose up -d --build --no-deps frontend`, and `1280×900` Chrome DevTools audit across all 11 pages in `es-ES` + `zh-CN` (Admin & Employee): `overflowX: 0`, `singleRowHeader: true`, `primaryIsFarRight: true`, `0` console errors.

## Leave Approval Auto-Cancels Overlapping Shifts (2026-12-08)

- **Bug Fixed**: Approving a leave request (or directly assigning leave) for an employee who already had published shifts on those dates failed with `409 SHIFT_CONFLICT` ("排班时间与该员工现有班次冲突，请调整时段。"), forcing managers to manually delete each shift before approving vacation.
- **Changes**:
  - `backend/app/domain/leaves.py`: replaced `check_leave_published_shift_conflict` with pure stdlib `find_leave_overlapping_shifts(...)` covering all active shifts (`published` and `draft`, respecting per-store timezones via `shift_local_dates`).
  - `backend/app/application/leaves.py`: added `LeaveApprovalResult`, `_find_overlapping_shifts_for_leave(...)` (resolving cross-store timezones and checking closed payroll months on other stores before mutating), and `_cancel_overlapping_shifts(...)` (soft-cancelling shifts with `status=ShiftStatus.CANCELLED`, `deleted_at=now`, `updated_at=now` to preserve 4-year audit retention). Updated `ReviewLeaveRequestUseCase` (on `target_status == LeaveStatus.APPROVED` only; stage-1 manager endorsement, rejections, and validation failures leave shifts untouched) and `DirectAssignLeaveUseCase` to run all validations first and then atomically cancel overlapping shifts in the same transaction.
  - `backend/app/interfaces/api/leaves.py`: added `auto_cancelled_shifts_count: int = 0` to `LeaveRequestResponse` and populated it on `POST /api/v1/leaves/{leave_id}/review` and `POST /api/v1/leaves/assign`; synced `contracts/openapi.json` & `frontend/src/api/generated/schema.d.ts` via `.\scripts\sync-contracts.ps1`.
  - `frontend/src/features/leaves/LeavesPage.tsx`, `AssignLeaveSheet.tsx`, `frontend/src/i18n/locales/{zh-CN,es-ES}.json`: updated leave detail/assign drawer descriptions and added bilingual `toast.success` notifications reporting how many overlapping shifts were automatically cancelled (`1215/1215` i18n keys in parity).
  - `backend/tests/test_phase4_scheduling_leaves_docs.py`, `test_phase5g_hr_leaves_and_breaks.py`, `test_wave1_b3_leave_onestep.py`: updated and added tests covering two-stage approval, one-step approval, direct assignment, published + draft shift cancellation, non-overlapping shift preservation, stage-1 endorsement preservation, rejection preservation, and validation-failure atomicity.
- **Verification**:
  - `.\scripts\sync-contracts.ps1`, i18n parity `1215/1215`, `.\scripts\quality-gate.ps1 -Scope all` (domain purity 17 files, ruff, mypy 67 files, `157 passed`, `tsc --noEmit`, `eslint` 0 errors/warnings), and `cd frontend; npm run build` all passed.

## Localized Login & Supabase Auth Error Handling (2026-12-08)

- **Root Cause**: `AuthContext.tsx` threw raw `new Error(error.message)` directly from `supabase.auth.signInWithPassword(...)`, causing Supabase GoTrue's English `"Invalid login credentials"` (and other raw auth/network errors) to render verbatim in `LoginPage.tsx`.
- **Changes**:
  - `frontend/src/lib/errorTranslator.ts`: added `TranslatedApiError` (carrying `i18nKey` to prevent double-translation), `resolveApiErrorKey`, `createTranslatedApiError`, Supabase Auth `CODE_ALIASES` (`invalid_credentials`, `email_not_confirmed`, `user_banned`, `over_request_rate_limit`, `too_many_requests`, `email_address_invalid`, `request_timeout`, `session_expired`, `bad_jwt`, `no_authorization`), matching `DETAIL_PATTERNS`, `AuthRetryableFetchError` network detection, and `HTTP_429` status mapping.
  - `frontend/src/features/auth/AuthContext.tsx`: routed `signInWithSupabase`, `signInWithDevEmail`, and `refreshProfile` errors through `createTranslatedApiError(..., 'auth.errorGeneric')`, trimmed submitted emails (`email.trim()`), replaced raw English `'Failed to load profile'` / `'Supabase Auth is not configured'` fallbacks, and fixed the Dev Login error double-translation bug.
  - `frontend/src/features/auth/LoginPage.tsx`: stored structured `{ i18nKey, message }` error state and rendered via `t(i18nKey)` so switching `中文` ↔ `ES` updates an active error alert immediately.
  - `frontend/src/i18n/locales/zh-CN.json` & `es-ES.json`: added 6 bilingual error keys (`AUTH_INVALID_CREDENTIALS`, `AUTH_EMAIL_NOT_CONFIRMED`, `AUTH_USER_BANNED`, `AUTH_RATE_LIMITED`, `AUTH_INVALID_EMAIL`, `HTTP_429`; total `1209/1209` keys in parity), preserving non-enumerating credential messaging.
- **Verification**:
  - i18n parity `1209/1209`, `.\scripts\quality-gate.ps1 -Scope frontend` (`tsc --noEmit` + `eslint` 0 errors / 0 warnings), `npm run build` passed.
  - Rebuilt local frontend container via `docker compose up -d --build --no-deps frontend` and verified in Chrome DevTools (`http://localhost:5173`): `invalid_credentials`, legacy `Invalid login credentials` (no `error_code`), `email_not_confirmed`, `over_request_rate_limit`, and network errors all render in Chinese/Spanish with live `中文` ↔ `ES` switching and `overflowX: 0`.
  - **Deployment**: Committed and pushed to `main` to trigger Cloudflare Pages auto-deploy (`https://ok-team.pages.dev`).

## Free HR Pilot Deployment Live (2026-12-07, ADR-021)

- **Deployed €0/month Stack (from `main` `8b00bdd`, zero secrets in git)**:
  - **Frontend SPA**: Cloudflare Pages (`https://ok-team.pages.dev`, root `frontend`, `npm ci && npm run build` → `dist`, `VITE_DEV_AUTH_ENABLED=false`, SPA routing via `frontend/public/_redirects`).
  - **Backend API**: Render Free (`Frankfurt`, `https://ok-team-api.onrender.com`, root `backend`, Docker `backend/Dockerfile`, `PORT=8000`, `APP_ENV=production`, `DEV_AUTH_ENABLED=false`, `TRUST_PROXY_HEADERS=true`, `STORAGE_BACKEND=supabase`, `CORS_ORIGINS=https://ok-team.pages.dev`, `PUBLIC_API_BASE_URL=https://ok-team-api.onrender.com`).
  - **Database & Storage**: Supabase Free (`Central EU Frankfurt`, Session Pooler `:5432` for IPv4 `asyncpg`, private bucket `compliance-documents`). Executed `alembic upgrade head` (`0001_phase1_org_rbac` → `0014_kiosk_pin_failures`) cleanly.
- **Verification**:
  - Live `GET /api/v1/health` returned `200 OK`; `OPTIONS /api/v1/auth/me` returned `200 OK` with `access-control-allow-origin: https://ok-team.pages.dev`.
  - Verified Supabase Auth email/password login → JWT verification → PostgreSQL `/api/v1/auth/me` → tenant/owner onboarding flow end-to-end.
- **Optional Operational Follow-Ups**:
  - Smoke-test deep-route F5 refresh and private compliance document upload + `<= 60s` signed URL download in the live pilot.
  - Configure UptimeRobot / Better Stack HTTP monitor on `https://ok-team-api.onrender.com/api/v1/health` every 5–10 minutes to avoid Render Free 15-minute idle spin-down.

## One-Click Batch Shift Scheduling (2026-12-04)

- **Backend Batch Endpoint (`POST /api/v1/shifts/batch`)**:
  - Added `MAX_BATCH_SHIFT_ITEMS = 200`, `BatchShiftSkipReason`, and `ScheduleHardBlockError(ValidationDomainError)` in `backend/app/domain/scheduling.py` (stdlib-only, backwards-compatible with single-shift error handling).
  - Added `BatchCreateShiftsUseCase` (`BatchSkippedShift`, `BatchCreateShiftsResult`) in `backend/app/application/scheduling.py`: enforces write role (`owner`/`hr`/`store_manager`), caches per-employee shift windows and leaves once per batch, validates tenant/store/department scope before reading employee data, and skips conflicting/blocked items without aborting valid ones (`overlap`, `leave_conflict` with generic non-leaking detail, `part_time_cap`, `minor_daily_limit`, `unschedulable`, `forbidden`, `not_found`, `validation_error`), appending newly created shifts in-memory so intra-batch overlaps and incremental part-time weekly hour caps (Art. 12.4.c ET) are enforced accurately.
  - Added Pydantic v2 schemas (`BatchCreateShiftsRequest`, `BatchSkippedShiftResponse`, `BatchCreateShiftsResponse`) and `POST /api/v1/shifts/batch` (`operation_id="batch_create_shifts"`) in `backend/app/interfaces/api/shifts.py`.
  - Added `backend/tests/test_batch_scheduling.py` (4 test suites covering happy path, existing & intra-batch overlap skipping, non-leaking medical leave conflict skipping, incremental part-time cap & minor daily max, and RBAC/scope/unschedulable/validation).
- **Contract Sync & Frontend UI**:
  - Synced `contracts/openapi.json` and `frontend/src/api/generated/schema.d.ts` via `.\scripts\sync-contracts.ps1`; re-exported batch DTO types in `frontend/src/api/types.ts`.
  - Created `frontend/src/features/schedule/QuickScheduleSheet.tsx` and `frontend/src/features/schedule/batchToast.ts`: multi-employee selector with `<UserAvatar>` + weekly hours + search + select-all/clear, Mon–Sun weekday toggle pills with presets (`周一至周五`/`周一至周六`/`整周 7 天`), 3 quick time presets (`09:00–17:00`, `14:00–22:00`, `10:00–18:30`), automatic overnight `+1 day` detection, Art. 34.4 ET 15-min break advisory, live shift/hour preview, and categorized skip-reason toast summary.
  - Updated `frontend/src/features/schedule/SchedulePage.tsx`: added toolbar「一键排班」(`Turnos rápidos`), per-row「排本周」(`Semana`) shortcut that pre-selects only that employee, and multi-day apply toggles inside the single-cell「新建班次」drawer (automatically routes `>1` day to `/api/v1/shifts/batch`).
  - Updated `frontend/src/i18n/locales/zh-CN.json` and `es-ES.json` (`1203/1203` keys in parity).
- **Verification**:
  - `.\scripts\quality-gate.ps1 -Scope all`: domain purity (17 files), ruff, mypy (67 files), pytest (`156 passed`), `tsc --noEmit`, `eslint` (`0 errors, 0 warnings`).
  - `docker compose up -d --build --no-deps backend frontend` succeeded; Chrome DevTools E2E (`1440×900`) verified 35-item batch submission (32 created + 3 skipped for part-time cap), duplicate overlap skipping, per-row single-employee pre-selection, single-cell multi-day batch creation, and `es-ES` rendering with `overflowX: 0`.

## UI/UX Polish Follow-up: Select Unification, Ctrl/Cmd+K + Breadcrumbs & Truncated Tooltips (2026-12-03)

- **Item 2 — Site-Wide Select & Combobox Unification (57 instances)**:
  - Verified `0` native `<select>` and `0` native `<option>` elements remain in `frontend/src` — all 57 dropdowns across 23 files already use Radix `<Select>` (`@/components/ui/select`).
  - Upgraded `frontend/src/components/ui/select.tsx` so all 57 dropdowns inherit `position="popper"` (`sideOffset={4}`, clean trigger-width alignment without viewport clipping), rotating chevron transitions, subtle hover borders, and brand cobalt `#2563EB` active states (`data-[state=checked]`).
  - Preserved dark-surface hover states for the 2 sidebar tenant `<SelectTrigger>` instances in `AppShell.tsx` and aligned `frontend/src/components/EmployeeCombobox.tsx` tokens (`rounded-lg`, `h-10`, `focus-visible:ring-4 focus-visible:ring-blue-600/10`, `rounded-xl` popover) with `Select`.
- **Item 6 — `Ctrl/Cmd+K` Global Quick Search & Topbar Breadcrumbs**:
  - Added `frontend/src/components/layout/CommandPalette.tsx` using a native modal `<dialog>` (`showModal()`, `closedby="any"` + pointerdown/pointerup outside-click fallback for Safari, `overscroll-behavior: contain` on `dialog:modal` & `dialog::backdrop`, `<h1>` accessible title, no redundant `role="dialog"` / `aria-modal`).
  - Supports `Ctrl+K` / `Cmd+K` shortcut (blocked when Kiosk-locked), IME-safe keyboard navigation (`↑↓`, `Enter`, native `Esc`), cross-language (`zh-CN` / `es-ES`) keyword search across RBAC-filtered pages, quick actions, and lazy-loaded tenant-cached employees (`GET /api/v1/employees` for non-employee roles).
  - Upgraded `AppShell.tsx` desktop topbar with clickable 3-level `<nav>` breadcrumbs (`Company > Section > Employee Name` synced via `onEmployeeLoaded` from `EmployeeProfilePage.tsx`) and mobile compact section header, plus low-key topbar search trigger in `QuickClockBar.tsx`.
- **Item 7 — High-Frequency Truncated Tooltips & Mobile Readability**:
  - Added `frontend/src/components/ui/tooltip.tsx` (`TooltipProvider`, `Tooltip`, `TooltipTrigger`, `TooltipContent`, and `ResizeObserver`-backed `TruncatedText` that mounts a keyboard-accessible tooltip only when `scrollWidth > clientWidth`, hiding redundant tooltip text from AT via `aria-hidden="true"`).
  - Applied `TruncatedText` / Radix `Tooltip` across collapsed sidebar nav items (`AppShell.tsx`), `TeamCalendarGantt.tsx` (member rows & leave bars), `LeavesPage.tsx` (reason column), `DocumentsPage.tsx` (receipt user agent), `OrgChartView.tsx` (card fields), `DashboardPage.tsx` (Celebrations, Personal Quick Card, Who's In drawer), and `EmployeesPage.tsx` (card view).
  - Improved mobile readability: `TeamCalendarGantt.tsx` responsive sticky column (`160px` mobile / `224px` `sm:+` with CSS variable-aligned Today indicator + WCAG AA `text-slate-500` headers), flexible mobile Dashboard filter selects, and `env(safe-area-inset-bottom)` clearance in `MobileBottomNav.tsx` & `MobileClockFloatingBar.tsx`.
- **Verification**: i18n parity `1149/1149` (`zh-CN.json` / `es-ES.json`), `.\scripts\quality-gate.ps1 -Scope frontend` (`tsc --noEmit` + `eslint` 0 errors / 0 warnings), `docker compose up -d --build --no-deps frontend` succeeded, and Chrome DevTools desktop (`1440×900`) + mobile E2E verified 3-level breadcrumbs, `Ctrl+K` native `<dialog>` cross-language search & navigation, `<Select>` popper, `160px` mobile Gantt sticky column, `overflowX: 0`, and `0` console errors.

## UI/UX P0/P1 Craft Sprint (2026-12-03)

- **Typography, Brand Favicon & Dynamic Page Titles**:
  - Installed and bundled self-hosted `@fontsource-variable/inter` in `frontend/src/main.tsx` and `frontend/src/index.css` (EU/GDPR-safe, zero external font requests, full Spanish Latin-ext coverage + crisp `tabular-nums`).
  - Added brand vector favicon `frontend/public/favicon.svg` and `<meta name="theme-color" content="#0B1120" />` in `frontend/index.html`.
  - Added locale- and route-aware `document.title` synchronization in `frontend/src/app/App.tsx` (e.g., `工作台 · okTeam HR`, `Inicio · okTeam HR`, `组织与员工 · okTeam HR`).
- **Compositor Overlay Animations & Tactile Button Feedback**:
  - Replaced non-functioning Tailwind v3 `animate-in`/`animate-out` classes in `sheet.tsx` (added `data-side`), `alert-dialog.tsx`, and `select.tsx` with compositor-only (`opacity`/`transform`) keyframe animations in `frontend/src/index.css` (`160–220ms`) scoped inside `@media (prefers-reduced-motion: no-preference)`, removing the jarring global `animation-duration: 0.01ms` override.
  - Enabled default `cursor: pointer` for interactive buttons in `index.css` and `motion-safe:active:scale-[0.985]` press feedback in `frontend/src/components/ui/button.tsx`.
- **History API URL Routing Sync with Kiosk-Lock Safety**:
  - Added `frontend/src/lib/router.ts` (`parseWorkspaceLocation`, `buildWorkspacePath`) and synced `App.tsx` + controlled `EmployeesPage.tsx` (`selectedEmployeeId` / `onSelectEmployeeId`) so `/`, `/employees`, `/employees/:id`, `/attendance`, etc. survive `F5` reload, support browser Back/Forward (`popstate`), and preserve strict Kiosk-lock containment.
- **Unsaved Changes Protection on High-Value Forms**:
  - Added `frontend/src/lib/unsavedChanges.ts` + `frontend/src/lib/UnsavedChangesContext.tsx` (bilingual Radix `AlertDialog` + `beforeunload`) and wired `useUnsavedChangesGuard` into `EmployeeProfilePage.tsx`, `OrganizationSettingsPage.tsx`, `BreakPolicyForm.tsx`, and `ManualDayClockSheet.tsx` (`1132/1132` i18n keys in parity).
- **Verification**: `.\scripts\quality-gate.ps1 -Scope frontend` (`tsc --noEmit` + `eslint` 0 errors / 0 warnings), `npm run build`, `docker compose up -d --build --no-deps frontend`, and Chrome DevTools E2E verification (`Inter Variable` loaded, `/favicon.svg` 200, dynamic titles in `zh-CN`/`es-ES`, `/employees/:id` full reload + `history.back()`, centered `AlertDialog` with `okteam-dialog-in` animation, 0 overflow, 0 console errors).

## Login Page Restored to Original `HEAD` Fluid Design (2026-12-03)

- Reverted `frontend/src/features/auth/LoginPage.tsx`, `frontend/src/features/auth/LoginFluidBackdrop.tsx`, `frontend/src/index.css`, and `frontend/src/i18n/locales/{zh-CN,es-ES}.json` to `HEAD` (original 45/55 split with pure-SVG sweeping fluid Bezier ribbons, brand headline, 3 trust bullets, and clean white login form; `1128 / 1128` i18n keys).
- Preserved all unrelated UI-kit integrations (`EmptyState.tsx`, `AppShell.tsx`, `OnboardingPage.tsx`).

## UI/UX Graphic Kit Integration (2026-12-02)

- **Generated Assets (`frontend/public/assets/ui-kit/`)**:
  - `empty-state-workspace.jpg` (4:3 editorial spot illustration on `#FFFFFF`), `onboarding-hr-flow.jpg` (16:9 Spanish 4-step HR workflow), `onboarding-hr-flow-zh.jpg` (16:9 Simplified Chinese 4-step HR workflow), and `login-kiosk-hero.jpg` (3:4 architectural dark-navy hero visual).
- **Frontend Integration**:
  - `frontend/src/components/common/EmptyState.tsx`: displays `empty-state-workspace.jpg` (`mix-blend-multiply`, `lazy`, `onError` fallback to `LucideIcon` badge, optional `showIllustration` / `illustrationSrc` props) across all 9 empty states site-wide.
  - `frontend/src/features/auth/LoginPage.tsx`: renders `login-kiosk-hero.jpg` in a hairline-bordered architectural frame inside the desktop `#0B1120` brand panel.
  - `frontend/src/components/layout/AppShell.tsx` & `frontend/src/features/auth/OnboardingPage.tsx`: render the locale-aware HR workflow diagram (`es-ES` → `onboarding-hr-flow.jpg`, `zh-CN` → `onboarding-hr-flow-zh.jpg`) inside the Help dialog and above the onboarding form.
- **Verification**: `.\scripts\quality-gate.ps1 -Scope frontend` (`tsc --noEmit` + `eslint` 0 errors), `docker compose up -d --build --no-deps frontend`, and Chrome DevTools `1440×900` check confirmed Login visual balance (`scrollHeight === 900`, 0 overflow, 0 console errors) and HTTP 200 delivery for all 4 assets.

## Enterprise Smart Avatar & Dynamic Status Badge Upgrade (2026-12-02)

- **Canonical UI Primitive (`frontend/src/components/ui/user-avatar.tsx`, removed legacy `frontend/src/components/common/UserAvatar.tsx`)**:
  - **Smart Fallback Initials (`frontend/src/lib/spain.ts` `extractInitials(name, fullName)`)**: CJK names render single surname character (`林小红` → `林`, `周明` → `周`); Latin names render first + last initials (`Javier Morales` → `JM`, `Elena Chen` → `EC`), automatically falling back to `fullName` when `preferred_name` is a single-word Latin nickname (`Javi` + `Javier Morales` → `JM`); empty renders `?`.
  - **4-Group Deterministic Hash 3D Micro-Gradients (`AVATAR_GRADIENT_PALETTE`, `getAvatarGradientIndex`)**: Hashes `id || fullName || name` (`(hash >>> 0) % 4`) into Cobalt (`from-blue-600 to-indigo-700`), Emerald (`from-emerald-500 to-teal-700`), Amber (`from-amber-500 to-orange-600`), and Deep Indigo (`from-indigo-500 to-blue-800`) with `shadow-inner ring-1 ring-white/10` and crisp white semibold uppercase initials (`drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]`).
  - **Bottom-Right Status Badge Overlay (`status-badge`)**: 20%–25% avatar size (`border-2 border-white bg-clip-border`, dark-surface override via `statusBorderClassName="border-slate-950"`): `working`/`remote` (`bg-emerald-500` + `motion-safe:animate-pulse motion-safe:[animation-duration:15s]`), `on_break` (`bg-amber-400`), `vacation` (`bg-sky-400`), `absence` (`bg-rose-500`), `absenteeism` (`bg-slate-300`); hidden when omitted or unknown.
  - **Photo Fault Tolerance**: `<img>` uses `aspect-square h-full w-full rounded-full object-cover border border-slate-200/40` with `onError` seamless fallback to the hash 3D gradient placeholder.
- **Site-Wide Unification**: Updated `AppShell.tsx`, `QuickClockBar.tsx`, `DashboardPage.tsx` (Celebrations, Who's In preview & drawer status badges, Personal Quick Card live status), `EmployeeProfilePage.tsx`, `EmployeesPage.tsx`, `OrgChartPublicDrawer.tsx`, `OrgChartView.tsx`, `TeamCalendarGantt.tsx`, and `orgChartExport.ts` (matching SVG `<linearGradient>` defs), plus updated `.ai/skills/okteam-ui-craft/SKILL.md`.
- **Verification**: `.\scripts\quality-gate.ps1 -Scope frontend` (`tsc --noEmit` + `eslint` 0 errors), `docker compose up -d --build --no-deps frontend`, and Chrome DevTools 1440×900 inspection across Admin Dashboard, Who's In drawer (`working` 15s pulse + `on_break` amber badge), and Employees table (all 4 gradients, `林/周/CM/LF/JM/SW/PR/CD/AN`, 0 overflow, 0 console errors).

## Manual-Day Approval Flow, Incomplete Profile Filter & Global Toast Unification (2026-12-02)

- **Manual-Day Pending Review Enforcement** (`backend/app/application/attendance.py`, `backend/app/interfaces/api/attendance.py`, `backend/tests/test_phase5e_workflows_and_reports.py`):
  - `POST /api/v1/attendance/manual-day` now queries `AttendanceDayReviewRepository` (tenant-scoped) to reject edits on already-approved days with `409 Conflict`.
  - Submissions by `employee` or self-submitted by `store_manager` always enter `pending` day review instead of auto-approving, returning `approval_status` and `review_status` in `RecordManualDayResponse`.
- **Incomplete Employee Profile Filter** (`backend/app/application/employees.py`, `backend/app/interfaces/api/employees.py`):
  - `GET /api/v1/employees` accepts `incomplete_only: bool = False`, reusing existing tenant/store/department RBAC scoping and checking encrypted field presence (`nie_dni_enc`, `naf_enc`, `iban_enc`) without decrypting PII.
  - Synchronized `contracts/openapi.json` and `frontend/src/api/generated/schema.d.ts` via `.\scripts\sync-contracts.ps1`.
- **Global Feedback & Locale Formatting Unification** (`frontend/src/components/ui/Toaster.tsx`, `frontend/src/components/ui/inline-notice.tsx`, `frontend/src/lib/toast.ts`, `frontend/src/lib/spain.ts`, `frontend/src/app/App.tsx`, feature pages & `frontend/src/i18n/locales/{zh-CN,es-ES}.json`):
  - Replaced scattered page-level status banners with a shared global `Toaster` + `InlineNotice` pattern across core pages.
  - Consolidated locale formatting helpers in `lib/spain.ts` (`extractInitials`, `capitalizeFirstLetter`, `formatIsoDateLocale`) and kept `zh-CN.json` / `es-ES.json` at `1128 / 1128` keys.
- **Guardrails** (`.ai/skills/okteam-ui-craft/SKILL.md`, `AGENTS.md`, `GEMINI.md`):
  - Persisted v2.2 anti-AI-slop UI rules and token-saving execution guardrails. (Rejected `tools/promo-studio/` and its `.gitignore` entries were removed on 2026-12-03.)
- **Verification**: `.\scripts\sync-contracts.ps1`, `.\scripts\quality-gate.ps1 -Scope all` (domain purity 17 files, ruff, mypy 67 files, 152 backend tests, `tsc --noEmit`, `eslint` 0 errors), and i18n parity (`1128/1128`) all passed on 2026-12-02.

## Targeted UI De-AI Polish & Style Unification (2026-12-01)

- **Topbar & Sidebar Clock Consolidation** (`frontend/src/components/layout/QuickClockBar.tsx`, `frontend/src/components/layout/AppShell.tsx`):
  - Removed duplicate desktop clock controls from the global topbar, leaving a low-key gray segmented language switcher (`中文` / `ES`) and a user avatar dropdown menu (Profile 360° + Sign Out, `Escape` & outside-click dismissal).
  - Retained the left sidebar bottom dark mini clock bar as the single global quick-clock entry and added an onsite/remote (`MapPin` / `Laptop`) toggle icon with hover tooltip (interactive when clocked out, read-only indicator during an active shift).
- **Minimalist `Who's in` & Compact Top Filters** (`frontend/src/features/dashboard/DashboardPage.tsx`):
  - Replaced colored outline pills and standalone `0` counts with a minimalist 2-line `divide-y divide-slate-100` list (`w-8 h-8 rounded-full bg-slate-50` + 8px semantic dots, bold status title + muted count `1 人`/`无人`/`1 empleado`/`Nadie`, and right-side stacked avatars only when `count > 0`).
  - Removed the bulky middle white employee-search bar and moved compact Store & Department filters inline to the right of the greeting header alongside the Admin/Employee view switcher.
- **Unified `HolidayListCard` & Zero English Alert Leaks** (`frontend/src/features/dashboard/HolidayListCard.tsx`, `frontend/src/features/dashboard/notificationTranslator.ts`, `frontend/src/i18n/locales/{zh-CN,es-ES}.json`):
  - Extracted `HolidayListCard` shared by both Admin and Employee dashboards (solid cobalt blue `DateBadge` for the nearest upcoming holiday, soft gray `DateBadge` for the rest, right-side `tabular-nums` countdown pills), removing the employee view's 2×2 gray-bordered list.
  - Translated all 7 Spanish statutory labor-law warning messages + attendance corrections into bilingual `zh-CN` / `es-ES` i18n with safe fallback (1122/1122 keys in parity).
- **Site-Wide Avatar Placeholder Rule** (`frontend/src/components/common/UserAvatar.tsx`):
  - CJK names now display only the single surname character (`林小红` → `林`); pure Latin names display first + last initials (`Carlos Manager` → `CM`).
- **Protected Pages**: `Organización` (`EmployeesPage.tsx`) and `Perfil público` (`EmployeeProfilePage.tsx`) were left completely untouched.
- **Verification**: `.\scripts\quality-gate.ps1 -Scope frontend` (`tsc --noEmit` + `eslint` 0 errors), Docker `okteam-frontend` production build, and Chrome DevTools 1440×900 inspection of Admin Dashboard (`es-ES`) and Employee Dashboard (`zh-CN`) passed with 0 overflow, 0 clipping, and 0 console errors.

## Global UI "Enterprise Breathing Room" upgrade (2026-12-01)

- Updated `.ai/skills/okteam-ui-craft/SKILL.md` (v2.1), `frontend/src/index.css`, and `frontend/src/components/layout/AppShell.tsx` (`max-w-[1440px] mx-auto px-4 py-4 pb-36 lg:px-8 lg:py-6 lg:pb-8`) while preserving the okTeam light enterprise palette (`#0B1120` sidebar, `#F3F5F9` canvas, white cards, `#2563EB` cobalt blue).
- Upgraded shared primitives in `frontend/src/components/ui/` and `EmptyState.tsx`:
  - `card.tsx`: `rounded-2xl border-slate-200/55 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.04)]`, `CardTitle` `text-base font-semibold`, `CardDescription` `text-xs font-medium text-slate-500`.
  - `table.tsx`: `TableHeader` `h-11 text-xs font-medium text-slate-500`, `TableBody` `[&_tr]:h-14`, `TableCell` `px-3 py-3.5 first:pl-5 last:pr-5`, zero vertical borders, `border-b border-slate-100`, `hover:bg-slate-50/80`, keyboard-scrollable `tabIndex={0}` wrapper.
  - `sheet.tsx` & `alert-dialog.tsx`: `bg-slate-950/25 backdrop-blur-[2px]` overlay, `p-6` header/footer spacing, `border-t border-slate-100` footer divider, `rounded-2xl` dialog surface.
  - `input.tsx`, `select.tsx`, `button.tsx`, `label.tsx`: `rounded-lg`, `h-10` standard height, soft `focus-visible:ring-4 focus-visible:ring-blue-600/10` focus rings.
- Cleaned legacy hardcoded tight/harsh card, table, and heading overrides across core feature pages (`DashboardPage`, `WorkRingClockCard`, `EmployeesPage`, `EmployeeProfilePage`, `ProfileAttendanceTab`, `ProfileDocumentsTab`, `AttendancePage`, `LeavesPage`, `TeamCalendarGantt`, `DocumentsPage`, `AnnouncementsPage`, `MembersPage`, `StoresPage`, `OrganizationSettingsPage`, `PayrollPage`, `ReportsPage`, `SchedulePage`, `KioskPage`, `App`, `MobileAppsHub`) with zero business logic, state, or API modifications.
- Verified via `.\scripts\quality-gate.ps1 -Scope frontend` (`tsc --noEmit` + `eslint` 0 errors), Docker `okteam-frontend` production build, and Chrome DevTools 1440×900 3-page inspection (`Dashboard`, `Organización` employee table + create drawer, `Empleado 360°` profile edit view) in `es-ES` and `zh-CN` (1 polish round to eliminate 7th-column table scroll clipping at 1440px).

## Scoped leave query and XLSX dependency

- Weekly scheduling now passes the final roster IDs and the store's Monday–Sunday dates to `LeaveRepository.list_approved_overlapping`. The SQL adapter filters by tenant, roster membership, approval, soft deletion and inclusive date overlap. An empty roster skips the SQL read. The employee self-view uses the same query with a single ID.
- `backend/tests/test_weekly_leave_query.py` runs the repository query against in-memory SQLite. The weekly HTTP tests also assert the roster IDs, date bounds and single batch call in both store and self views.
- Employee template download and bulk import receive the domain `XlsxCodec` protocol through FastAPI dependencies. The existing infrastructure module implements the protocol directly. CSV handling and the workbook parser still use the existing code paths.

- Contracts regenerated without changes. The full quality gate passed on 2026-11-29 (151 backend tests, one existing Starlette deprecation warning, domain purity, Ruff, strict mypy, frontend TypeScript and ESLint).

## Prior weekly roster privacy changes

- The weekly roster reuses the manager's employee scope to decide which leave types to show. Host-only managers see the dates plus vacation or generic absence. Managers authorized for the employee's home store and department can see the original types. ADR-019 records the policy.
- Only host-store shifts overlapping the requested week establish visitor visibility. Cross-week rest checks still use the padded window. The weekly schedule endpoint test in `backend/tests/test_wave1_b1_b2_b4.py` covers both manager scopes, medical and ordinary absence, vacation, and an adjacent week.
- Contracts regenerated without changes. Full quality gate passed on 2026-11-29 (150 backend tests, domain purity, Ruff, strict mypy, frontend TypeScript and ESLint). Independent permission review passed after the week-boundary correction.

## Prior P2 delivery (`50deaf2`)

- Payroll export batches encrypted NIE/DNI and NAF reads by tenant and closing employee IDs. Masked exports still use closing snapshots. See the payroll use case and `backend/tests/test_wave1_b5_gestoria_full_ids.py`.
- Kiosk clocking returns `429 KIOSK_PIN_THROTTLED` with `Retry-After` on the fifth failed PIN within five minutes. The cooldown lasts 60 seconds per tenant, employee and store. ADR-018 records the design. The API contract, generated types and both UI locales are synchronized.
- Weekly scheduling reads shifts across stores in one padded date window for the visible roster. Store views display local shifts and check rest and hours across stores. Employee self-view uses published shifts only. See `backend/tests/test_wave1_b1_b2_b4.py` for call count, rest, hours and visibility assertions.

## Verification and deployment

- On 2026-11-28, isolated PostgreSQL checks verified the migration upgrade/downgrade/upgrade, payroll query count and tenant filtering. Ten concurrent invalid PIN attempts produced four invalid-PIN and six throttled responses. The frontend production build passed.
- Apply migration `0014_kiosk_pin_failures` before deploying the updated backend to a persistent database. The shared development database was last recorded at `0013_p1_retail_ops_enhancements`.
- For the P1 handoff, run `git show 3886a55:.ai/memory/HANDOFF.md`. To list this delivery's files, use `git show --stat` on the P2 commit.
