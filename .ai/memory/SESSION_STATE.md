# okTeam Session State

> Hot state (`<= 50` lines, `<= 2.5 KB`). Latest 2 handoffs live in `.ai/memory/HANDOFF.md`.

- **Updated**: 2026-12-09 | **Branch**: `main` | **Alembic Head**: `0014_kiosk_pin_failures` (local & Supabase pilot at `0014`; legacy shared dev DB at `0013`).
- **Latest (2026-12-09 — Enterprise AI Workflow Roadmap COMPLETE: P0/P1 + Tasks 1/3, 2/3, 3/3, ADR-022)**:
  - **P0/P1**: cut cold-start context 76% (`71.7 -> 17.3 KB`), 3-layer Arch AST, deterministic OpenAPI sync, i18n parity, `scripts/quality_gate.py --quiet`, Ruff `DTZ/S/ASYNC`, ESLint Supabase boundary, `test_route_invariants.py`, `.github/workflows/ci.yml`.
  - **Task 1/3**: `vitest` (`5` files / `17` tests), `.githooks/{pre-commit,pre-push}` + `scripts/install-git-hooks.ps1`, CI `pip-audit`/`npm audit`, `scripts/ui-audit.js`.
  - **Task 2/3**: `.ai/evals/` (`8` golden evals + negative-mutation traps) & `scripts/run_agent_evals.py` + gitignored `.ai/evals/.telemetry.jsonl`, `scripts/check_docs_as_code.py`, `.github/{pull_request_template.md,CODEOWNERS,BRANCH_PROTECTION.md}`, `backend/tests/test_security_matrix.py` (`17` tests).
  - **Task 3/3**: compact AST+TS symbol map `scripts/gen_repo_map.py` -> `.ai/memory/REPO_MAP.md` (`122` files / `859` symbols, `--filter` & `--check`), reusable `backend/tests/factories.py` + `backend/tests/test_factories.py`, Playwright 5-flow E2E suite (`frontend/playwright.config.ts`, `frontend/e2e/critical-flows.spec.ts`, wired into CI), and `.ai/templates/PRE_CODE_ALIGNMENT_CARD.md`.
- **Latest Quality Gate (2026-12-09)**: Docs-as-Code + Backend `182/182` pytest (`.env`-isolated via `backend/tests/conftest.py`) + Arch/OpenAPI/Ruff/Mypy PASSED; Frontend `1247/1247` i18n + `tsc` + ESLint + `17/17` Vitest + `5/5` Playwright E2E PASSED; Agent Evals `8/8` PASSED.
- **Live €0 Pilot (ADR-021)**: `https://ok-team.pages.dev` + `https://ok-team-api.onrender.com` + Supabase EU (`0014`).
