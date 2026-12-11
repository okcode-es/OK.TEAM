# okTeam Handoff (Rolling Window — Latest 2 Deliverables)

> 硬限 `<= 5 KB`（仅保留最近 2 次交付 + 当前待办/运维项）。更早历史已归档至 [.ai/memory/archive/](archive/)。

## 1. Spanish Holiday Names + Dark-Surface Logo & Favicon Contrast (`bugfix/es-holiday-names`, 2026-12-11)

- **Natural Spanish Holiday Names (`backend/app/domain/holidays.py`)**: Replaced stiff BOE official/ecclesiastical phrasing with idiomatic everyday Spanish used in Spain:
  - `12-25`: `Natividad del Señor` → `Navidad`
  - `01-06`: `Epifanía del Señor` → `Día de los Reyes`
  - `05-01`: `Fiesta del Trabajo` → `Día del Trabajador`
  - `11-01`: `Todos los Santos` → `Día de Todos los Santos`
  - `12-06`: `Día de la Constitución Española` → `Día de la Constitución`
  - `ES-MD 05-02`: `Fiesta de la Comunidad de Madrid` → `Día de la Comunidad de Madrid`
- **Dark-Surface Logo Contrast (`BrandMark.tsx`, `AppShell.tsx`, `KioskPage.tsx`, `LoginPage.tsx`)**: Added `tone?: 'light' | 'dark'` to `ComplianceSealIcon`; renders crisp `#FFFFFF` on all `#0B1120` dark surfaces (desktop sidebar, mobile drawer, Kiosk header, Login desktop panel) while keeping `#2563EB` on light surfaces (Login mobile header, Onboarding).
- **Browser Tab Favicon Visibility (`favicon.svg`, `favicon.ico`, `favicon-{16,32,48}.png`, `index.html`)**: Replaced low-contrast transparent dark-blue favicons with rounded `#2563EB` (dark-mode `#3B82F6` in SVG) badge + crisp `#FFFFFF` Compliance Seal across SVG/ICO/PNG and added `?v=2` cache-busting query params in `frontend/index.html`.
- **Verification**: Added regression assertions in `backend/tests/test_phase5a_workspace_ops.py`; `quality-gate.ps1 -Scope backend -Quiet` PASSED + frontend `tsc --noEmit`, `eslint .`, `npm run build` PASSED. Staying on `bugfix/es-holiday-names` awaiting acceptance/merge.

## 2. Extended Break Absorption + Hide Unpaid Label + Employee Manual Clock Inputs (2026-12-11)

- **Remove "不计薪" / Unpaid Break Labels**: Removed all unpaid-break labels (`不计薪` / `no remunerado` / `No retribuido`) from `WorkRingClockCard.tsx`, `SegmentedProgressBar.tsx`, `AttendancePage.tsx`, `BreakPolicyForm.tsx`, and `zh-CN.json` / `es-ES.json`.
- **Automatic Extended Break on Late Clock-Out**:
  - Backend Domain (`backend/app/domain/attendance.py`, `backend/app/domain/dashboard.py`): added `extended_break_minutes` and `extended_break_reason = "extended_break"` on `WorkSession` and `DailyAttendanceSummary`; excess minutes beyond `target_daily_minutes` automatically fold into break duration and adjust chronological work/break segments.
  - Application & API (`backend/app/application/attendance.py`, `dashboard.py`, `reports.py`, `interfaces/api/attendance.py`): wired `target_daily_minutes` across ledger, dashboard, reports, and CSV export while keeping `BatchReviewAttendanceDaysUseCase` raw-hours statutory checks intact; synced `contracts/openapi.json` & `frontend/src/api/generated/schema.d.ts`.
  - Frontend (`AttendancePage.tsx`, `zh-CN.json`, `es-ES.json`): displays `延长休息 +Nm` / `含延长了休息时间 +N 分钟` (`Prolongado +Nm` / `Incluye descanso prolongado +N min`) in the ledger table, period breakdown sheet, and day detail drawer.
- **Manual Time Input in Employee Clocking (`WorkRingClockCard.tsx` + `AttendancePage.tsx`)**:
  - `WorkRingClockCard.tsx`: inline `实时打卡 / 手动输入时间` (`HH:mm`, DST-safe `Europe/Madrid` -> UTC ISO) toggle for clock-in, break-start, break-end, and clock-out, plus full-day `ManualDayClockSheet` entry (clock-in, break start/end, clock-out).
  - `AttendancePage.tsx`: added a direct primary toolbar CTA (`attendance.manualDay.trigger`) for employee role (`!canCorrect && canSelfClock`) to open `ManualDayClockSheet` directly from the attendance page toolbar.
- **Verification**: Added `backend/tests/test_extended_break_and_manual_clock.py` (`4` tests); `sync-contracts.ps1` + full `quality-gate.ps1 -Quiet` (`191/191` pytest, `i18n`, `tsc`, `eslint`, `17/17` vitest) + `npm run build` PASSED. Merged into `main` and pushed.

## Pending Operational Follow-Ups (Free Pilot, ADR-021)

- Apply `0014_kiosk_pin_failures` on any legacy shared dev DB still at `0013`; pilot live doc upload/signed download smoke test + UptimeRobot `/api/v1/health` keep-alive.
