# okTeam session state

- Updated 2026-11-29. Branch `main`. P1 shipped at `3886a55`. P2 includes payroll export batching, Kiosk PIN cooldown and weekly roster batching.
- Alembic head: `0014_kiosk_pin_failures`. Last recorded shared development database revision: `0013_p1_retail_ops_enhancements`.
- 2026-11-29: contracts regenerated and full quality gate passed (149 backend tests, one existing Starlette TestClient deprecation warning, TypeScript and ESLint passed).
- Next deployment step: apply migration 0014 before running the updated backend. See HANDOFF.md for the prior PostgreSQL verification and optional privacy follow-up.
