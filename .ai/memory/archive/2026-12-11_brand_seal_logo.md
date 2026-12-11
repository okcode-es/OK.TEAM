# Handoff Archive — 2026-12-11 (Brand Compliance Seal Logo Unification)

## Unify Brand Compliance Seal Logo Across Kiosk & Onboarding (2026-12-11)

- **Shared Brand Component**: Extracted `ComplianceSealIcon` (`frontend/src/components/common/BrandMark.tsx`) supporting `variant="small"` (wide-channel optical cut for `<= 28px`) and `variant="standard"` (for `>= 32px`).
- **Legacy Logo Fixes**:
  - `frontend/src/features/attendance/KioskPage.tsx`: replaced legacy blue `ok` text square in the standalone Kiosk header with `<ComplianceSealIcon variant="small" className="h-7 w-7 shrink-0" />`.
  - `frontend/src/features/auth/OnboardingPage.tsx`: replaced legacy blue dot placeholder in the onboarding header with `<ComplianceSealIcon variant="small" className="h-6 w-6 shrink-0" />` and added `translate="no"` to the brand text.
  - `frontend/src/components/layout/AppShell.tsx` & `frontend/src/features/auth/LoginPage.tsx`: deduplicated inline Compliance Seal SVGs to use `ComplianceSealIcon`.
- **Verification**: `quality-gate.ps1 -Scope frontend -Quiet` + `npm run build` PASSED. Merged into `main` and pushed.
