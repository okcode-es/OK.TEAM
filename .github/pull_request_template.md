## Summary
<!-- Briefly describe what changed and why. Link any relevant ADR in `.ai/memory/DECISIONS.md` or issue. -->

## Risk Classification
<!-- Check all that apply. Any High-Risk item requires Red Team Gatekeeper review (`.ai/agents/red-team-gatekeeper.md`). -->
- [ ] Standard change (UI, copy/i18n, docs, non-privileged CRUD, tests)
- [ ] **High-Risk**: Database schema / Alembic migration (`backend/alembic/`)
- [ ] **High-Risk**: RBAC / Multi-tenant (`tenant_id`) / Store & Department scope isolation
- [ ] **High-Risk**: Spain Labor Law calculations (hours, 12h rest, overtime, DST, legal hold)
- [ ] **High-Risk**: PII encryption / GDPR Art. 9 redaction / Private document signed URLs (`<= 60s`)

## Deterministic Quality Gates
- [ ] If backend API/schemas changed: ran `.\scripts\sync-contracts.ps1` (`contracts/openapi.json` & `schema.d.ts` in sync)
- [ ] Passed `.\scripts\quality-gate.ps1 -Quiet` (Arch AST, Docs-as-Code, OpenAPI, Ruff, Mypy, Pytest, i18n parity, `tsc`, ESLint, Vitest)
- [ ] If Alembic migration added: verified reversible `downgrade()` and zero Supabase system schema DDL (`auth`/`storage`/`realtime`/`vault`)
- [ ] If frontend UI/copy changed: `zh-CN.json` and `es-ES.json` 100% key parity + verified production build (`npm run build`)

## Security, Privacy & Compliance Checklist
- [ ] Every DB read/write binds `tenant_id` and enforces role + `store_ids ∩ department_scope`
- [ ] Zero raw PII (`NIE/DNI`, `IBAN`, `NAF`) or `kiosk_pin_hash` in logs, error details, or non-audited response schemas
- [ ] No physical `DELETE` on attendance, contract, or core HR records (soft-delete / 4-year `legal_hold` preserved)
- [ ] Private compliance files served exclusively via `<= 60s` authenticated signed URLs

## Docs-as-Code Handoff
- [ ] Updated `.ai/memory/SESSION_STATE.md` (`<= 50` lines, `<= 2.5 KB`, current Alembic head synced)
- [ ] Updated `.ai/memory/HANDOFF.md` (`<= 5 KB`, `<= 2` rolling deliveries; older entries archived to `.ai/memory/archive/`)
- [ ] Recorded any architectural/compliance decision in `.ai/memory/DECISIONS.md`
