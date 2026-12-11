# okTeam Session State

> Hot state (`<= 50` lines, `<= 2.5 KB`). Latest 2 handoffs live in `.ai/memory/HANDOFF.md`.

- **Updated**: 2026-12-11 | **Branch**: `main` | **Alembic Head**: `0014_kiosk_pin_failures` (local & Supabase pilot at `0014`; legacy shared dev DB at `0013`).
- **Latest (2026-12-11 — Merged to `main` & Released)**:
  - **Spanish Holiday Names + Dark-Surface Logo & Favicon Contrast** (`bugfix/es-holiday-names`): replaced stiff BOE holiday names in `backend/app/domain/holidays.py` with everyday Spanish (`Navidad`, `Día de los Reyes`, `Día del Trabajador`, `Día de Todos los Santos`, `Día de la Constitución`, `Día de la Comunidad de Madrid`); added `tone="dark"` white Compliance Seal across `#0B1120` dark surfaces (`AppShell`, `KioskPage`, `LoginPage`) and regenerated rounded brand-blue + white Compliance Seal favicons (`favicon.svg`, `favicon.ico`, `favicon-{16,32,48}.png`, `?v=2`).
  - **Extended Break Absorption + Employee Manual Clock Inputs** (`feature/attendance-extended-break-manual-clock`): removed unpaid-break labels everywhere; auto-fold excess minutes past daily target into `extended_break_minutes` across ledger, dashboard, reports, CSV export (`4` new backend tests); added inline `实时打卡 / 手动输入时间` (`HH:mm`, DST-safe `Europe/Madrid` -> UTC) in `WorkRingClockCard.tsx` and direct employee manual-entry primary toolbar button in `AttendancePage.tsx`.
- **Previous (2026-12-10 — Brand Compliance Seal & Web/PWA Icons)**: Deployed full Web/PWA icon set in `frontend/public/` & wired `frontend/index.html` (PR #1).
- **Latest Quality Gate**: Full gate PASSED (`191/191` pytest + `17/17` vitest + `i18n` + `tsc` + `eslint` + `npm run build`).
- **Live €0 Pilot (ADR-021)**: `https://ok-team.pages.dev` + `https://ok-team-api.onrender.com` + Supabase EU (`0014`).
