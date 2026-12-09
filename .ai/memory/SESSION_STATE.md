# okTeam Session State

> Hot state (`<= 50` lines, `<= 2.5 KB`). Latest 2 handoffs live in `.ai/memory/HANDOFF.md`.

- **Updated**: 2026-12-10 | **Branch**: `main` | **Alembic Head**: `0014_kiosk_pin_failures` (local & Supabase pilot at `0014`; legacy shared dev DB at `0013`).
- **Latest (2026-12-10 — Lightweight GitHub Flow Rule + Hook Guard)**:
  - Added branch isolation rule to `AGENTS.md` (auto-branch `feature/`|`bugfix/`|`hotfix/`|`chore/`|`refactor/` from `main`, stop on branch for review/PR merge) and hard-blocked direct `main` commits in `.githooks/pre-commit` (allowing merges & `ALLOW_MAIN_COMMIT=1`).
- **Previous (2026-12-09 — Admin Proxy Clock + Holiday Comp-Off Loop + Mobile UX Declutter)**:
  - **Task 1 (Admin Proxy Clock)**: Added `POST /api/v1/attendance/proxy-clock` (`ProxyClockAttendanceUseCase`, `source=manager_correction`, mandatory reason, `OWNER/HR/STORE_MANAGER` scoped RBAC, RDL 8/2019 append-only 4-year retention) + `ProxyClockSheet.tsx` with live status lookup & quick reason presets + `backend/tests/test_proxy_clock.py` (`3` tests).
  - **Task 2 (Holiday Comp-Off Loop)**: Separated `comp_off_days` into an independent comp-off balance pool (`day_off` deducts `comp_off_remaining_days`, statutory vacation stays `>= 30d` Art. 38 ET), added `GET /api/v1/leaves/holiday-work-candidates` & `POST /api/v1/leaves/holiday-comp-off/grant` (`ListHolidayWorkCandidatesUseCase`, `GrantHolidayCompOffUseCase`), `HolidayCompOffPanel.tsx`, independent comp-off KPI & validation in `LeavesPage.tsx` / `LeaveEntitlementDialog.tsx`, + `backend/tests/test_holiday_comp_off.py` (`2` tests).
  - **Task 3 (Mobile UX Declutter)**: Removed global `MobileClockFloatingBar` from `AppShell.tsx` (`pb-36 -> pb-24`), added compact mobile-only active-shift pill in `QuickClockBar.tsx`, moved mobile language switcher into drawer, compacted `PageHeader.tsx` on mobile, prioritized `WorkRingClockCard` first on mobile Employee Dashboard and added mobile secondary-cards collapse toggle on Admin Dashboard.
- **Latest Quality Gate (2026-12-09)**: Full Quality Gate PASSED (`docs` + `arch` + `openapi` + `ruff` + `mypy` + `187/187` pytest + i18n parity + `tsc` + `eslint` + `17/17` vitest) + Playwright `5/5` E2E PASSED (incl. Mobile `390×844` Clock-In).
- **Live €0 Pilot (ADR-021)**: `https://ok-team.pages.dev` + `https://ok-team-api.onrender.com` + Supabase EU (`0014`).
