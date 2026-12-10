# okTeam Session State

> Hot state (`<= 50` lines, `<= 2.5 KB`). Latest 2 handoffs live in `.ai/memory/HANDOFF.md`.

- **Updated**: 2026-12-10 | **Branch**: `feature/attendance-extended-break-manual-clock` | **Alembic Head**: `0014_kiosk_pin_failures` (local & Supabase pilot at `0014`; legacy shared dev DB at `0013`).
- **Latest (2026-12-10 — Extended Break Absorption + Remove Unpaid Label + Clock Panel Manual Time Input)**:
  - Removed "不计薪" / "no remunerado" / "No retribuido" break labels everywhere (`WorkRingClockCard.tsx`, `SegmentedProgressBar.tsx`, `AttendancePage.tsx`, `BreakPolicyForm.tsx`, `zh-CN.json`, `es-ES.json`).
  - Domain/App/API: excess minutes beyond employee daily target (`target_daily_minutes`) on clock-out automatically fold into break time (`extended_break_minutes`, `extended_break_reason="extended_break"`, updated segments & summaries across ledger, dashboard, reports, CSV export; `day-reviews` approval guard retains raw statutory violation checks). Added `backend/tests/test_extended_break_and_manual_clock.py` (`4` tests).
  - Frontend Clock Panel (`WorkRingClockCard.tsx`): added inline `实时打卡 / 手动输入时间` (`HH:mm`, DST-safe `Europe/Madrid` -> UTC) switcher for clock-in, break-start, break-end, and clock-out; surfaced `延长了休息时间 (+N 分钟)` / `Descanso prolongado (+N min)` in `AttendancePage.tsx`.
  - Verified with `sync-contracts.ps1` + full `quality-gate.ps1 -Quiet` (`docs/arch/openapi/ruff/mypy/pytest 191/191/i18n/tsc/eslint/vitest` ALL PASS) + `frontend` `npm run build` PASS.
- **Previous (2026-12-10 — Brand Compliance Seal & Web/PWA Icons)**: Deployed full Compliance Seal Web/PWA icon set & updated in-app `BrandMark` in `LoginPage.tsx` and `AppShell.tsx` (on `feature/brand-compliance-seal-icons`).
- **Latest Quality Gate**: Full gate PASSED (2026-12-10: `191/191` pytest + `17/17` vitest + `npm run build`).
- **Live €0 Pilot (ADR-021)**: `https://ok-team.pages.dev` + `https://ok-team-api.onrender.com` + Supabase EU (`0014`).
