# Archive — Admin Proxy Clock + Holiday Comp-Off Loop + Mobile UX Declutter (2026-12-09)

- **Task 1 — Admin Proxy Real-Time Clock**:
  - Backend: `ProxyClockAttendanceUseCase` (`backend/app/application/attendance.py`) + `POST /api/v1/attendance/proxy-clock` (`backend/app/interfaces/api/attendance.py`), zero DB migration (uses existing `source=manager_correction` + `recorded_by_user_id` + mandatory `correction_reason` + 4-year retention); `OWNER/HR/STORE_MANAGER` scoped RBAC; `backend/tests/test_proxy_clock.py` (`3` tests).
  - Frontend: `frontend/src/features/attendance/ProxyClockSheet.tsx` (live employee clock status lookup, valid next-action buttons, quick reason presets, RDL 8/2019 notice) wired into `AttendancePage.tsx`.
- **Task 2 — Holiday Work Detection & Independent Comp-Off Balance**:
  - Backend: Separated `comp_off_days` from statutory Art. 38 ET vacation in `backend/app/domain/leaves.py` (`VacationBalance.comp_off_*` + `validate_comp_off_balance_for_request` deducting `day_off`); added `ListHolidayWorkCandidatesUseCase` & `GrantHolidayCompOffUseCase` (`GET /api/v1/leaves/holiday-work-candidates`, `POST /api/v1/leaves/holiday-comp-off/grant`), idempotent per `(employee_id, holiday_date)` via adjustment reason marker; `backend/tests/test_holiday_comp_off.py` (`2` tests).
  - Frontend: `frontend/src/features/leaves/HolidayCompOffPanel.tsx`, independent comp-off KPI & `day_off` balance check in `LeavesPage.tsx`, separated vacation vs comp-off preview in `LeaveEntitlementDialog.tsx`.
- **Task 3 — Mobile UX Declutter**:
  - Removed global `MobileClockFloatingBar` from `AppShell.tsx` (`pb-36 -> pb-24`), added mobile-only active-shift pill in `QuickClockBar.tsx` (only shown when working/on_break), moved mobile language switcher into drawer, hid redundant mobile `PageHeader` subtitles, prioritized `WorkRingClockCard` first on mobile Employee Dashboard, and added mobile collapse toggle for secondary Admin Dashboard cards.
- **Verification**: `sync-contracts.ps1` + `gen_repo_map.py` + full `quality-gate.ps1 -Quiet` PASSED (`187/187` pytest, i18n parity, `tsc`, `eslint`, `17/17` vitest) + Playwright `5/5` E2E PASSED (incl. Mobile `390×844` Clock-In).
