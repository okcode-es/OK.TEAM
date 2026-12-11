# okTeam Session State

> Hot state (`<= 50` lines, `<= 2.5 KB`). Latest 2 handoffs live in `.ai/memory/HANDOFF.md`.

- **Updated**: 2026-12-11 | **Branch**: `bugfix/unify-brand-seal-logo` | **Alembic Head**: `0014_kiosk_pin_failures` (local & Supabase pilot at `0014`; legacy shared dev DB at `0013`).
- **Latest (2026-12-11 — Unify Brand Compliance Seal Logo Across Kiosk & Onboarding)**:
  - Extracted shared `ComplianceSealIcon` (`frontend/src/components/common/BrandMark.tsx`) with `small` (wide-channel optical cut) and `standard` variants.
  - Replaced legacy blue `ok` badge in `KioskPage.tsx` and legacy blue dot in `OnboardingPage.tsx` with `ComplianceSealIcon`; deduplicated inline SVGs in `AppShell.tsx` and `LoginPage.tsx`.
  - Verified with `quality-gate.ps1 -Scope frontend -Quiet` (`i18n`, `tsc`, `eslint`, `vitest` PASS) + `frontend` `npm run build` PASS.
- **Previous (2026-12-10 — Brand Compliance Seal & Web/PWA Icons)**: Deployed full Web/PWA icon set in `frontend/public/` & updated `LoginPage.tsx` / `AppShell.tsx` (merged to `main` via PR #1).
- **Latest Quality Gate**: Frontend gate PASSED (2026-12-11: `i18n`, `tsc`, `eslint`, `vitest`, `npm run build`); full gate PASSED (2026-12-09: `187/187` pytest + `5/5` Playwright E2E).
- **Live €0 Pilot (ADR-021)**: `https://ok-team.pages.dev` + `https://ok-team-api.onrender.com` + Supabase EU (`0014`).
