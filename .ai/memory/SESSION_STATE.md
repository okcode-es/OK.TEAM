# okTeam session state

- Updated 2026-12-03. Branch `main` (Login page restored to original HEAD fluid-ribbon SVG design; UI/UX graphic asset kit integration, enterprise `UserAvatar` upgrade, manual-day review, incomplete employee filter, and global Toast/InlineNotice unification intact; removed rejected `tools/promo-studio/`).
- Recent deliverables: restored `LoginPage.tsx`, `LoginFluidBackdrop.tsx`, `frontend/src/index.css`, and `auth.*` keys in `zh-CN.json` / `es-ES.json` (`1128/1128` keys) to the original `HEAD` fluid-ribbon enterprise login design; `EmptyState.tsx`, `AppShell.tsx`, and `OnboardingPage.tsx` UI-kit integrations remain intact.
- Alembic head: `0014_kiosk_pin_failures`. Last recorded shared development database revision: `0013_p1_retail_ops_enhancements`.
- 2026-12-03: Frontend quality gate passed (`.\scripts\quality-gate.ps1 -Scope frontend`: `tsc --noEmit`, `eslint` 0 errors) and Docker `okteam-frontend` production build succeeded (`--no-deps`) after restoring the original login design.
- Deployment pending: apply migration 0014 before running the P2+ backend on the shared development database.
- Planned free HR pilot stack (not yet executed): Option 1 — Cloudflare Pages (`frontend/`) + Koyeb/Render (`backend/Dockerfile`) + Supabase Free EU (`Frankfurt`, Session Pooler `:5432` + private `compliance-documents` bucket) + UptimeRobot keep-alive. See `ADR-021`.
- 2026-12-03: Updated `.gitignore` to exclude non-application marketing/media production projects (`marketing/`, `tools/promo-studio/`, `.env.promo`, local media/screenshot folders, and video/audio/design source extensions) while preserving runtime UI assets under `frontend/public/` and `.ai/`.
