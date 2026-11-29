# okTeam handoff — P2 retail operations

## Changes in this commit

- Payroll export batches encrypted NIE/DNI and NAF reads by tenant and closing employee IDs. Masked exports still use closing snapshots. See the payroll use case and `backend/tests/test_wave1_b5_gestoria_full_ids.py`.
- Kiosk clocking returns `429 KIOSK_PIN_THROTTLED` with `Retry-After` on the fifth failed PIN within five minutes. The cooldown lasts 60 seconds per tenant, employee and store. ADR-018 records the design. The API contract, generated types and both UI locales are synchronized.
- Weekly scheduling reads shifts across stores in one padded date window for the visible roster. Store views display local shifts and check rest and hours across stores. Employee self-view uses published shifts only. See `backend/tests/test_wave1_b1_b2_b4.py` for call count, rest, hours and visibility assertions.

## Verification and deployment

- On 2026-11-28, isolated PostgreSQL checks verified the migration upgrade/downgrade/upgrade, payroll query count and tenant filtering. Ten concurrent invalid PIN attempts produced four invalid-PIN and six throttled responses. The frontend production build passed.
- Apply migration `0014_kiosk_pin_failures` before deploying the updated backend to a persistent database. The shared development database was last recorded at `0013_p1_retail_ops_enhancements`.
- Optional privacy follow-up: minimize non-vacation leave types shown to a host store for visiting employees.
- For the P1 handoff, run `git show 3886a55:.ai/memory/HANDOFF.md`. To list this delivery's files, use `git show --stat` on the P2 commit.
