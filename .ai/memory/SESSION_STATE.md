# okTeam Session State

> Hot state (`<= 50` lines, `<= 2.5 KB`). Latest 2 handoffs live in `.ai/memory/HANDOFF.md`.

- **Updated**: 2026-12-10 | **Branch**: `feature/brand-compliance-seal-icons` | **Alembic Head**: `0014_kiosk_pin_failures` (local & Supabase pilot at `0014`; legacy shared dev DB at `0013`).
- **Latest (2026-12-10 — Brand Compliance Seal & Web/PWA Icons)**:
  - Replaced frontend Web/PWA icons (`frontend/public/favicon.{ico,svg}`, `favicon-{16,32,48}.png`, `apple-touch-icon.png`, `icon-{192,512}.png`, `maskable-512.png`, `site.webmanifest`) & wired `frontend/index.html`.
  - Updated `BrandMark` in `LoginPage.tsx` and desktop sidebar + mobile drawer brand marks in `AppShell.tsx` to `#2563EB` Compliance Seal SVG.
  - Verified with `quality-gate.ps1 -Scope frontend -Quiet` (`i18n`, `tsc`, `eslint`, `vitest` PASS) + `npm run build` PASS (Docker Desktop was stopped, so local container rebuild skipped).
- **Previous (2026-12-10 — Lightweight GitHub Flow)**: Branch isolation in `AGENTS.md` + `main` commit guard in `.githooks/pre-commit`.
- **Earlier (2026-12-09)**: Admin Proxy Clock (`POST /api/v1/attendance/proxy-clock`), Holiday Comp-Off Loop (`comp_off_days` pool + grant flow), and Mobile UX Declutter (see `HANDOFF.md`).
- **Latest Quality Gate**: Frontend gate PASSED (2026-12-10: `i18n`, `tsc`, `eslint`, `vitest`, `npm run build`); full gate PASSED (2026-12-09: `187/187` pytest + `5/5` Playwright E2E).
- **Live €0 Pilot (ADR-021)**: `https://ok-team.pages.dev` + `https://ok-team-api.onrender.com` + Supabase EU (`0014`).
