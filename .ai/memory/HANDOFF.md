# okTeam Handoff (Rolling Window — Latest 2 Deliverables)

> 硬限 `<= 5 KB`（仅保留最近 2 次交付 + 当前待办/运维项）。更早历史已归档至 [.ai/memory/archive/2026-11-to-12-07.md](archive/2026-11-to-12-07.md)。

## 1. Admin Proxy Clock + Holiday Comp-Off Loop + Mobile UX Declutter (2026-12-09)

- **Task 1 — Admin Proxy Real-Time Clock**:
  - Backend: `ProxyClockAttendanceUseCase` (`backend/app/application/attendance.py`) + `POST /api/v1/attendance/proxy-clock` (`backend/app/interfaces/api/attendance.py`), zero DB migration (uses existing `source=manager_correction` + `recorded_by_user_id` + mandatory `correction_reason` + 4-year retention); `OWNER/HR/STORE_MANAGER` scoped RBAC; `backend/tests/test_proxy_clock.py` (`3` tests).
  - Frontend: `frontend/src/features/attendance/ProxyClockSheet.tsx` (live employee clock status lookup, valid next-action buttons, quick reason presets, RDL 8/2019 notice) wired into `AttendancePage.tsx`.
- **Task 2 — Holiday Work Detection & Independent Comp-Off Balance**:
  - Backend: Separated `comp_off_days` from statutory Art. 38 ET vacation in `backend/app/domain/leaves.py` (`VacationBalance.comp_off_*` + `validate_comp_off_balance_for_request` deducting `day_off`); added `ListHolidayWorkCandidatesUseCase` & `GrantHolidayCompOffUseCase` (`GET /api/v1/leaves/holiday-work-candidates`, `POST /api/v1/leaves/holiday-comp-off/grant`), idempotent per `(employee_id, holiday_date)` via adjustment reason marker; `backend/tests/test_holiday_comp_off.py` (`2` tests).
  - Frontend: `frontend/src/features/leaves/HolidayCompOffPanel.tsx`, independent comp-off KPI & `day_off` balance check in `LeavesPage.tsx`, separated vacation vs comp-off preview in `LeaveEntitlementDialog.tsx`.
- **Task 3 — Mobile UX Declutter**:
  - Removed global `MobileClockFloatingBar` from `AppShell.tsx` (`pb-36 -> pb-24`), added mobile-only active-shift pill in `QuickClockBar.tsx` (only shown when working/on_break), moved mobile language switcher into drawer, hid redundant mobile `PageHeader` subtitles, prioritized `WorkRingClockCard` first on mobile Employee Dashboard, and added mobile collapse toggle for secondary Admin Dashboard cards.
- **Verification**: `sync-contracts.ps1` + `gen_repo_map.py` + full `quality-gate.ps1 -Quiet` PASSED (`187/187` pytest, i18n parity, `tsc`, `eslint`, `17/17` vitest) + Playwright `5/5` E2E PASSED (incl. Mobile `390×844` Clock-In).

## 2. Enterprise AI Workflow — Full Roadmap Complete: P0/P1 + Tasks 1/3, 2/3, 3/3 (2026-12-09, ADR-022)

- **P0/P1**: Deduplicated `AGENTS.md` + `GEMINI.md`, compacted `SESSION_STATE.md`, added 3-layer `check_domain_purity.py`, `check_openapi_sync.py`, `check_i18n_parity.py`, `quality_gate.py --quiet`, Ruff `DTZ/S/ASYNC`, ESLint Supabase boundary, `test_route_invariants.py`, `.github/workflows/ci.yml`.
- **Tasks 1/3–3/3**: Added `vitest`, `.githooks/*`, `.ai/evals/` (`8/8`), `check_docs_as_code.py`, `test_security_matrix.py`, `gen_repo_map.py` -> `.ai/memory/REPO_MAP.md`, `backend/tests/factories.py`, Playwright 5-flow E2E suite, and `.ai/templates/PRE_CODE_ALIGNMENT_CARD.md`.

## Pending Operational Follow-Ups (Free Pilot, ADR-021)

- Apply `0014_kiosk_pin_failures` on any legacy shared dev DB still at `0013`; pilot live doc upload/signed download smoke test + UptimeRobot `/api/v1/health` keep-alive.
