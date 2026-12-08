# okTeam Agent Evals & Local Quality Telemetry (`.ai/evals/`)

> Deterministic regression suite verifying that okTeam's enterprise guardrails, compliance invariants, and AI workflow hygiene remain effective over time.

## 1. Purpose
- **Golden Eval Scenarios** (`.ai/evals/scenarios.json`): 8 repeatable scenarios testing architecture isolation, RBAC/PII security matrix, Spain labor law & DST compliance, contract/i18n determinism, Docs-as-Code hygiene, frontend pure logic, compact repo symbol map & backend fixture factories, and **negative-mutation self-tests** (confirming static guardrails actually catch injected violations).
- **Local Gate Telemetry** (`.ai/evals/.telemetry.jsonl`, gitignored): automatically appended by `scripts/quality_gate.py` on every run (disable via `OKTEAM_DISABLE_TELEMETRY=1`) to measure first-pass rate, bottleneck durations, and top failing gates without polluting git history.

## 2. Commands
- Run the full deterministic eval suite (compact output):
  ```powershell
  backend\.venv\Scripts\python.exe scripts\run_agent_evals.py --quiet
  ```
- Inspect recent local quality-gate telemetry summary:
  ```powershell
  backend\.venv\Scripts\python.exe scripts\run_agent_evals.py --telemetry
  ```
- Export machine-readable JSON scorecard:
  ```powershell
  backend\.venv\Scripts\python.exe scripts\run_agent_evals.py --json
  ```

## 3. Adding New Evals (Closed-Loop Rule)
Whenever an AI agent or human introduces a P0/P1 regression (e.g., missed `tenant_id` filter, broken i18n key, stale handoff doc, DST miscalculation), add a minimal deterministic test or scenario to `.ai/evals/scenarios.json` so the same failure mode can never silently recur.
