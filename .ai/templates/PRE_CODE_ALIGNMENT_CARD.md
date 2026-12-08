# Pre-Code 10-Line Alignment Card (okTeam)

> Use before any multi-file, cross-stack, schema, RBAC, or labor-law change to prevent expensive rework.
> Locate target files first with `python scripts/gen_repo_map.py --filter <keyword>` (do NOT read full large files).

```markdown
1. Goal & Non-Goal: <1-sentence outcome> | Out of scope: <explicit boundary>
2. Target Files: <path:Lstart-Lend, ...>
3. Layer & Contract: <domain|application|infra|api|frontend> | OpenAPI sync needed: <yes/no>
4. Alembic Migration: <none | 00XX_slug (reversible downgrade, no Supabase system schemas)>
5. RBAC & Scope: <roles> | Isolation: <tenant_id + store_ids ∩ department_scope + legal_hold>
6. Spain Law & GDPR: <UTC TIMESTAMPTZ / 4y retention / PII cipher+mask / Art. 9 redaction>
7. Bilingual i18n: <zh-CN & es-ES keys added/updated; no raw >=/<= /!=>
8. Test Strategy: <backend factories/pytest + vitest + Playwright flow(s)>
9. Blast Radius & Rollback: <affected modules + safe revert path>
10. Open Decisions: <none | explicit choice requiring user confirmation>
```

## When to Skip
- Pure 1–2 file typo, copy/i18n tweak, or trivial CSS spacing fix: edit directly without ceremony.
- Any change touching Auth/RBAC, PII, Alembic, Payroll Closing, or Spanish Labor Law calculations: fill out all 10 lines before writing code.
