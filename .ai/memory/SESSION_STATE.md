# okTeam Session State

> Hot state (`<= 50` lines, `<= 2.5 KB`). Latest 2 handoffs live in `.ai/memory/HANDOFF.md`.

- **Updated**: 2026-12-11 | **Branch**: `bugfix/es-holiday-names` | **Alembic Head**: `0014_kiosk_pin_failures` (local & Supabase pilot at `0014`; legacy shared dev DB at `0013`).
- **In Progress (on `bugfix/es-holiday-names`, awaiting merge)**:
  - **Spanish Holiday Names Localization**: Replaced stiff BOE ecclesiastical/legal holiday names in `backend/app/domain/holidays.py` with natural everyday Spanish (`Navidad`, `Día de los Reyes`, `Día del Trabajador`, `Día de Todos los Santos`, `Día de la Constitución`, `Día de la Comunidad de Madrid`); added regression assertions in `backend/tests/test_phase5a_workspace_ops.py`.
- **Latest (2026-12-11 — Merged to `main` & Released)**:
  - **Extended Break Absorption + Employee Manual Clock Inputs** (`feature/attendance-extended-break-manual-clock`): removed unpaid-break labels everywhere; auto-fold excess minutes past daily target into `extended_break_minutes` across ledger, dashboard, reports, CSV export (`4` new backend tests); added inline `实时打卡 / 手动输入时间` (`HH:mm`, DST-safe `Europe/Madrid` -> UTC) in `WorkRingClockCard.tsx` and direct employee manual-entry primary toolbar button in `AttendancePage.tsx`.
  - **Unify Compliance Seal Logo** (`bugfix/unify-brand-seal-logo`): extracted shared `ComplianceSealIcon` (`frontend/src/components/common/BrandMark.tsx`), replaced legacy `ok` badge in `KioskPage.tsx` and legacy dot in `OnboardingPage.tsx`, and deduplicated `AppShell.tsx` / `LoginPage.tsx`.
- **Previous (2026-12-10 — Brand Compliance Seal & Web/PWA Icons)**: Deployed full Web/PWA icon set in `frontend/public/` & wired `frontend/index.html` (PR #1).
- **Latest Quality Gate**: Full gate PASSED (`191/191` pytest + `17/17` vitest + `i18n` + `tsc` + `eslint` + `npm run build`).
- **Live €0 Pilot (ADR-021)**: `https://ok-team.pages.dev` + `https://ok-team-api.onrender.com` + Supabase EU (`0014`).
