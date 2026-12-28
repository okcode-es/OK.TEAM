# okTeam Handoff (Rolling Window — Latest 2 Deliverables)

> 硬限 `<= 5 KB`（仅保留最近 2 次交付 + 当前待办/运维项）。更早历史已归档至 [.ai/memory/archive/](archive/)。

## 1. Codex 工作流整理（2026-12-28，`chore/codex-workflow`）

- AGENTS.md 统一任务分流、门禁与交接。GEMINI.md 保留工具补充。前后端和红队清单可由当前 Agent 直接使用。
- 已从 main 创建工作分支，待验收。仅涉及工作流文档和交接记录。
- 验证见 SESSION_STATE.md。上期记录已[归档](archive/2026-12-11-extended-break-manual-clock.md)。

## 2. Spanish Holiday Names + Dark-Surface Logo & Favicon Contrast (`bugfix/es-holiday-names`, 2026-12-11)

- **Natural Spanish Holiday Names (`backend/app/domain/holidays.py`)**: Replaced stiff BOE official/ecclesiastical phrasing with idiomatic everyday Spanish used in Spain:
  - `12-25`: `Natividad del Señor` → `Navidad`
  - `01-06`: `Epifanía del Señor` → `Día de los Reyes`
  - `05-01`: `Fiesta del Trabajo` → `Día del Trabajador`
  - `11-01`: `Todos los Santos` → `Día de Todos los Santos`
  - `12-06`: `Día de la Constitución Española` → `Día de la Constitución`
  - `ES-MD 05-02`: `Fiesta de la Comunidad de Madrid` → `Día de la Comunidad de Madrid`
- **Dark-Surface Logo Contrast (`BrandMark.tsx`, `AppShell.tsx`, `KioskPage.tsx`, `LoginPage.tsx`)**: Added `tone?: 'light' | 'dark'` to `ComplianceSealIcon`; renders crisp `#FFFFFF` on all `#0B1120` dark surfaces (desktop sidebar, mobile drawer, Kiosk header, Login desktop panel) while keeping `#2563EB` on light surfaces (Login mobile header, Onboarding).
- **Browser Tab Favicon Visibility (`favicon.svg`, `favicon.ico`, `favicon-{16,32,48}.png`, `index.html`)**: Replaced low-contrast transparent dark-blue favicons with rounded `#2563EB` (dark-mode `#3B82F6` in SVG) badge + crisp `#FFFFFF` Compliance Seal across SVG/ICO/PNG and added `?v=2` cache-busting query params in `frontend/index.html`.
- **Verification**: Added regression assertions in `backend/tests/test_phase5a_workspace_ops.py`; `quality-gate.ps1 -Scope backend -Quiet` PASSED + frontend `tsc --noEmit`, `eslint .`, `npm run build` PASSED. Merged into `main` and pushed.

## Pending Operational Follow-Ups (Free Pilot, ADR-021)

- Apply `0014_kiosk_pin_failures` on any legacy shared dev DB still at `0013`; pilot live doc upload/signed download smoke test + UptimeRobot `/api/v1/health` keep-alive.
