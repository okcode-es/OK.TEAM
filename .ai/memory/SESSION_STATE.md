# okTeam session state

- Updated 2026-12-02. Branch `main` (manual-day pending review, incomplete employee filter, global Toast/InlineNotice unification, locale formatting helpers, UI/token guardrails, and `tools/promo-studio`).
- Recent deliverables: `POST /api/v1/attendance/manual-day` enforces 409 lock on already-approved days and routes employee/self-manager submissions into `pending` day review (`approval_status`/`review_status`); `GET /api/v1/employees` supports `incomplete_only`; frontend unified global `Toaster` + `InlineNotice` and `lib/spain.ts` locale helpers (`extractInitials`, `capitalizeFirstLetter`, `formatIsoDateLocale`); `.ai/skills/okteam-ui-craft/SKILL.md` (v2.2), `AGENTS.md`, `GEMINI.md` updated; `tools/promo-studio/` added (`.env.promo` & `output/` gitignored).
- Alembic head: `0014_kiosk_pin_failures`. Last recorded shared development database revision: `0013_p1_retail_ops_enhancements`.
- 2026-12-02: Contracts synced (`sync-contracts.ps1`) and full quality gate passed (`.\scripts\quality-gate.ps1 -Scope all`: domain purity 17 files, ruff, mypy 67 files, 152 backend tests, `tsc --noEmit`, `eslint` 0 errors, 1128/1128 i18n key parity).
- Deployment pending: apply migration 0014 before running the P2+ backend on the shared development database.
