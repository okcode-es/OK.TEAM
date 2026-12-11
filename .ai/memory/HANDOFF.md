# okTeam Handoff (Rolling Window — Latest 2 Deliverables)

> 硬限 `<= 5 KB`（仅保留最近 2 次交付 + 当前待办/运维项）。更早历史已归档至 [.ai/memory/archive/](archive/)。

## 1. Extended Break Absorption + Hide Unpaid Label + Clock Panel Manual Time Input (2026-12-10)

- **Remove "不计薪" / Unpaid Break Labels**: Removed all unpaid-break labels (`不计薪` / `no remunerado` / `No retribuido`) from `WorkRingClockCard.tsx`, `SegmentedProgressBar.tsx`, `AttendancePage.tsx`, `BreakPolicyForm.tsx`, and `zh-CN.json` / `es-ES.json`.
- **Automatic Extended Break on Late Clock-Out**:
  - Backend Domain (`backend/app/domain/attendance.py`, `backend/app/domain/dashboard.py`): added `extended_break_minutes` and `extended_break_reason = "extended_break"` on `WorkSession` and `DailyAttendanceSummary`; when `target_daily_minutes` is provided, any excess minutes past the daily target (e.g. 08:00–17:20 with 60m break on 8h target -> +20m) automatically fold into break duration and adjust chronological work/break segments.
  - Application & API (`backend/app/application/attendance.py`, `dashboard.py`, `reports.py`, `interfaces/api/attendance.py`): wired `target_daily_minutes` across ledger, dashboard, reports, and CSV export while keeping `BatchReviewAttendanceDaysUseCase` raw-hours statutory compliance checks intact; synced `contracts/openapi.json` & `frontend/src/api/generated/schema.d.ts`.
  - Frontend (`AttendancePage.tsx`, `zh-CN.json`, `es-ES.json`): displays `延长休息 +Nm` / `含延长了休息时间 +N 分钟` (`Prolongado +Nm` / `Incluye descanso prolongado +N min`) in the ledger table, period breakdown sheet, and day detail drawer.
- **Manual Time Input in Employee Clocking (`WorkRingClockCard.tsx` + `AttendancePage.tsx`)**:
  - `WorkRingClockCard.tsx`: inline `实时打卡 / 手动输入时间` (`HH:mm`, DST-safe `Europe/Madrid` -> UTC ISO) toggle for clock-in, break-start, break-end, and clock-out, plus full-day `ManualDayClockSheet` entry (clock-in, break start/end, clock-out).
  - `AttendancePage.tsx`: added a direct primary toolbar CTA (`attendance.manualDay.trigger`) for employee role (`!canCorrect && canSelfClock`) so employees can open `ManualDayClockSheet` directly from the attendance page toolbar without hunting inside the `...` overflow menu.
- **Verification**: Added `backend/tests/test_extended_break_and_manual_clock.py` (`4` tests); `sync-contracts.ps1` + full `quality-gate.ps1 -Quiet` (`191/191` pytest) + latest `quality-gate.ps1 -Scope frontend -Quiet` (`i18n`, `tsc`, `eslint`, `vitest`) + `npm run build` PASSED. Staying on `feature/attendance-extended-break-manual-clock` (pending review/merge to `main`; note `bugfix/unify-brand-seal-logo` also pending merge to `main`).

## 2. Brand Compliance Seal & Web/PWA Icons (2026-12-10)

- **Web / PWA Assets**: Deployed full icon set in `frontend/public/` (`favicon.ico`, `favicon.svg`, `favicon-16.png`, `favicon-32.png`, `favicon-48.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png`, `site.webmanifest`) and linked them in `frontend/index.html`.
- **In-App Brand Marks**: Replaced `BrandMark` in `frontend/src/features/auth/LoginPage.tsx` with the `#2563EB` Compliance Seal SVG, and replaced both desktop sidebar and mobile drawer marks in `frontend/src/components/layout/AppShell.tsx` with the 24px wide-channel Compliance Seal SVG.
- **Verification**: `quality-gate.ps1 -Scope frontend -Quiet` PASSED (`i18n`, `tsc`, `eslint`, `vitest`) + `frontend` `npm run build` PASSED. Committed on branch `feature/brand-compliance-seal-icons` (pending review/merge to `main`).

## Pending Operational Follow-Ups (Free Pilot, ADR-021)

- Apply `0014_kiosk_pin_failures` on any legacy shared dev DB still at `0013`; pilot live doc upload/signed download smoke test + UptimeRobot `/api/v1/health` keep-alive.
