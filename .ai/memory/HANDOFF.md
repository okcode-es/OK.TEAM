# okTeam Handoff (Rolling Window — Latest 2 Deliverables)

> 硬限 `<= 5 KB`（仅保留最近 2 次交付 + 当前待办/运维项）。更早历史已归档至 [.ai/memory/archive/2026-11-to-12-07.md](archive/2026-11-to-12-07.md)。

## 1. Enterprise AI Workflow — Full Roadmap Complete: P0/P1 + Tasks 1/3, 2/3, 3/3 (2026-12-09, ADR-022)

- **P0/P1 (Context Hygiene & Deterministic Guardrails)**:
  - Deduplicated `AGENTS.md` + `GEMINI.md`, archived `HANDOFF.md` history, compacted `SESSION_STATE.md`, split `okteam-ui-craft/SKILL.md` into core card + `references/`.
  - Added 3-layer `scripts/check_domain_purity.py`, `scripts/check_openapi_sync.py`, `scripts/check_i18n_parity.py`, `scripts/quality_gate.py --quiet`, Ruff `DTZ/S/ASYNC`, ESLint Supabase boundary, `backend/tests/test_route_invariants.py`, `.github/workflows/ci.yml`.
- **Task 1/3 (Frontend Regression Net, Git Hooks & CI Depth)**:
  - Added `vitest` (`5` files / `17` tests), `.githooks/{pre-commit,pre-push}` + `scripts/install-git-hooks.ps1`, CI `pip-audit`/`npm audit`, `scripts/ui-audit.js`.
- **Task 2/3 (Enterprise 7 Standards)**:
  - Added `.ai/evals/` (`scenarios.json`, `README.md`), `scripts/run_agent_evals.py` (with negative-mutation self-tests & local `.ai/evals/.telemetry.jsonl` dashboard), `scripts/check_docs_as_code.py`, `.github/{pull_request_template.md,CODEOWNERS,BRANCH_PROTECTION.md}`, and `backend/tests/test_security_matrix.py` (`17` tests).
- **Task 3/3 (Advanced Token-Saving Engineering)**:
  - **Compact Repo Symbol Map**: added `scripts/gen_repo_map.py` (Python AST + FastAPI routes + Frontend TS/TSX exports) generating deterministic `.ai/memory/REPO_MAP.md` (`122` files / `859` symbols, `24.1 KB`, on-demand only), with `--filter <kw>` instant lookup and `--check` drift check (`eval-08`).
  - **Backend Test Fixture Factories**: added `backend/tests/factories.py` (`make_retail_scenario`, `make_employee` with optional AES-GCM PII & PBKDF2 kiosk PIN, `make_attendance_event`, `make_shift`, `make_leave_request`, `make_compliance_document`, `make_auth_headers`, `utc_dt`) + `backend/tests/test_factories.py` (`3` tests).
  - **Playwright 5-Flow Regression Suite**: added `@playwright/test`, `frontend/playwright.config.ts`, deterministic API mock `frontend/e2e/mockApi.ts`, and `frontend/e2e/critical-flows.spec.ts` covering (1) Login bilingual switch + Dev Auth, (2) Dashboard -> Pending Leave Approval, (3) Mobile `390×844` Employee Live Clock-In, (4) Employees -> 360° Profile masked-PII check, (5) Payroll `PENDING_LEAVE` blocker + Weekly Schedule sweep; wired into `.github/workflows/ci.yml`.
  - **Pre-Code 10-Line Alignment Card**: added `.ai/templates/PRE_CODE_ALIGNMENT_CARD.md`, registered in `scripts/check_docs_as_code.py` and referenced in `AGENTS.md`.
- **CI Parity & Governance Polish**: Isolated pytest from developer `.env` via `backend/tests/conftest.py` and fixed missing `pii_encryption_key` / `storage_signing_secret` in `test_phase5_payroll_closing.py` & `test_phase5i_org_chart.py`; added `DECISIONS.md` no-full-read rule in `AGENTS.md` and synced gate lists in `.ai/agents/{backend,frontend}-hydrogen.md`.
- **Verification**: Full quality gate PASSED (`docs` + `arch` + `openapi` + `ruff` + `mypy` + `182/182` pytest + `1247/1247` i18n + `tsc` + `eslint` + `17/17` vitest); Playwright `5/5` E2E PASSED (`8.3s`); Agent Evals `8/8` PASSED.

## 2. Admin Direct Pending Leave Approval Workbench & Deep-Link Intents (2026-12-08)

- **Changes**: Added `WorkspaceNavigationIntent`, `PendingApprovalsPanel.tsx`, cross-year `待审批` (`approvals`) tab in `LeavesPage.tsx`, clickable `TeamCalendarGantt` leave bars, and deep-links from `DashboardPage` KPIs & `PayrollPage` `PENDING_LEAVE` blockers (`1247/1247` i18n keys).
- **Verification**: `quality-gate.ps1 -Scope frontend`, `--no-deps` Docker rebuild, Chrome DevTools (`1440×900` & `390×844`, `zh-CN` & `es-ES`, `overflowX: 0`, `0` console errors).

## Pending Operational Follow-Ups (Free Pilot, ADR-021)

- Apply `0014_kiosk_pin_failures` on any legacy shared dev DB still at `0013`; pilot live doc upload/signed download smoke test + UptimeRobot `/api/v1/health` keep-alive.
