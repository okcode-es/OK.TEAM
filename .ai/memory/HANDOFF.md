# okTeam Handoff (Rolling Window — Latest 2 Deliverables)

> 硬限 `<= 5 KB`（仅保留最近 2 次交付 + 当前待办/运维项）。更早历史已归档至 [.ai/memory/archive/](archive/)。

## 1. Extended Break Absorption + Hide Unpaid Label + Employee Manual Clock Inputs (2026-12-11)

- **Remove "不计薪" / Unpaid Break Labels**: Removed all unpaid-break labels (`不计薪` / `no remunerado` / `No retribuido`) from `WorkRingClockCard.tsx`, `SegmentedProgressBar.tsx`, `AttendancePage.tsx`, `BreakPolicyForm.tsx`, and `zh-CN.json` / `es-ES.json`.
- **Automatic Extended Break on Late Clock-Out**:
  - Backend Domain (`backend/app/domain/attendance.py`, `backend/app/domain/dashboard.py`): added `extended_break_minutes` and `extended_break_reason = "extended_break"` on `WorkSession` and `DailyAttendanceSummary`; excess minutes beyond `target_daily_minutes` automatically fold into break duration and adjust chronological work/break segments.
  - Application & API (`backend/app/application/attendance.py`, `dashboard.py`, `reports.py`, `interfaces/api/attendance.py`): wired `target_daily_minutes` across ledger, dashboard, reports, and CSV export while keeping `BatchReviewAttendanceDaysUseCase` raw-hours statutory checks intact; synced `contracts/openapi.json` & `frontend/src/api/generated/schema.d.ts`.
  - Frontend (`AttendancePage.tsx`, `zh-CN.json`, `es-ES.json`): displays `延长休息 +Nm` / `含延长了休息时间 +N 分钟` (`Prolongado +Nm` / `Incluye descanso prolongado +N min`) in the ledger table, period breakdown sheet, and day detail drawer.
- **Manual Time Input in Employee Clocking (`WorkRingClockCard.tsx` + `AttendancePage.tsx`)**:
  - `WorkRingClockCard.tsx`: inline `实时打卡 / 手动输入时间` (`HH:mm`, DST-safe `Europe/Madrid` -> UTC ISO) toggle for clock-in, break-start, break-end, and clock-out, plus full-day `ManualDayClockSheet` entry (clock-in, break start/end, clock-out).
  - `AttendancePage.tsx`: added a direct primary toolbar CTA (`attendance.manualDay.trigger`) for employee role (`!canCorrect && canSelfClock`) to open `ManualDayClockSheet` directly from the attendance page toolbar.
- **Verification**: Added `backend/tests/test_extended_break_and_manual_clock.py` (`4` tests); `sync-contracts.ps1` + full `quality-gate.ps1 -Quiet` (`191/191` pytest, `i18n`, `tsc`, `eslint`, `17/17` vitest) + `npm run build` PASSED. Merged into `main` and pushed.

## 2. Unify Brand Compliance Seal Logo Across Kiosk & Onboarding (2026-12-11)

- **Shared Brand Component**: Extracted `ComplianceSealIcon` (`frontend/src/components/common/BrandMark.tsx`) supporting `variant="small"` (wide-channel optical cut for `<= 28px`) and `variant="standard"` (for `>= 32px`).
- **Legacy Logo Fixes**:
  - `frontend/src/features/attendance/KioskPage.tsx`: replaced legacy blue `ok` text square in the standalone Kiosk header with `<ComplianceSealIcon variant="small" className="h-7 w-7 shrink-0" />`.
  - `frontend/src/features/auth/OnboardingPage.tsx`: replaced legacy blue dot placeholder in the onboarding header with `<ComplianceSealIcon variant="small" className="h-6 w-6 shrink-0" />` and added `translate="no"` to the brand text.
  - `frontend/src/components/layout/AppShell.tsx` & `frontend/src/features/auth/LoginPage.tsx`: deduplicated inline Compliance Seal SVGs to use `ComplianceSealIcon`.
- **Verification**: `quality-gate.ps1 -Scope frontend -Quiet` + `npm run build` PASSED. Merged into `main` and pushed.

## Pending Operational Follow-Ups (Free Pilot, ADR-021)

- Apply `0014_kiosk_pin_failures` on any legacy shared dev DB still at `0013`; pilot live doc upload/signed download smoke test + UptimeRobot `/api/v1/health` keep-alive.
