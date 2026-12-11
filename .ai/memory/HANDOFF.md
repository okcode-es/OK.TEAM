# okTeam Handoff (Rolling Window — Latest 2 Deliverables)

> 硬限 `<= 5 KB`（仅保留最近 2 次交付 + 当前待办/运维项）。更早历史已归档至 [.ai/memory/archive/](archive/)。

## 1. Unify Brand Compliance Seal Logo Across Kiosk & Onboarding (2026-12-11)

- **Shared Brand Component**: Extracted `ComplianceSealIcon` (`frontend/src/components/common/BrandMark.tsx`) supporting `variant="small"` (wide-channel optical cut for `<= 28px`) and `variant="standard"` (for `>= 32px`).
- **Legacy Logo Fixes**:
  - `frontend/src/features/attendance/KioskPage.tsx`: replaced legacy blue `ok` text square in the standalone Kiosk header with `<ComplianceSealIcon variant="small" className="h-7 w-7 shrink-0" />`.
  - `frontend/src/features/auth/OnboardingPage.tsx`: replaced legacy blue dot placeholder in the onboarding header with `<ComplianceSealIcon variant="small" className="h-6 w-6 shrink-0" />` and added `translate="no"` to the brand text.
  - `frontend/src/components/layout/AppShell.tsx` & `frontend/src/features/auth/LoginPage.tsx`: deduplicated inline Compliance Seal SVGs to use the shared `ComplianceSealIcon` single source of truth.
- **Full-Repo Audit**: Verified `frontend/index.html`, `frontend/public/` Web/PWA icons & UI-kit illustrations, `orgChartExport.ts`, and `backend/app/` PDF/report templates have no remaining legacy logos.
- **Verification**: `quality-gate.ps1 -Scope frontend -Quiet` PASSED (`i18n`, `tsc`, `eslint`, `vitest`) + `frontend` `npm run build` PASSED. Stopped on branch `bugfix/unify-brand-seal-logo` (branched from `main`, pending review/merge).

## 2. Brand Compliance Seal & Web/PWA Icons (2026-12-10)

- **Web / PWA Assets**: Deployed full icon set in `frontend/public/` (`favicon.ico`, `favicon.svg`, `favicon-16.png`, `favicon-32.png`, `favicon-48.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png`, `site.webmanifest`) and linked them in `frontend/index.html`.
- **In-App Brand Marks**: Replaced `BrandMark` in `frontend/src/features/auth/LoginPage.tsx` with the `#2563EB` Compliance Seal SVG, and replaced both desktop sidebar and mobile drawer marks in `frontend/src/components/layout/AppShell.tsx` with the 24px wide-channel Compliance Seal SVG.
- **Verification**: `quality-gate.ps1 -Scope frontend -Quiet` PASSED (`i18n`, `tsc`, `eslint`, `vitest`) + `frontend` `npm run build` PASSED. Merged to `main` via PR #1.

## Pending Operational Follow-Ups (Free Pilot, ADR-021)

- Apply `0014_kiosk_pin_failures` on any legacy shared dev DB still at `0013`; pilot live doc upload/signed download smoke test + UptimeRobot `/api/v1/health` keep-alive.
