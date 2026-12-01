# okTeam session state

- Updated 2026-12-01. Branch `main`. Backend ADR-019/ADR-020 committed at `c6ea3bb`; global UI "Enterprise Breathing Room" upgrade and Topbar / Dashboard / Avatar de-AI polish ready in this commit.
- Global UI & targeted polish completed: `okteam-ui-craft/SKILL.md` (v2.1), `AppShell` (sidebar dark mini clock bar with onsite/remote icon toggle), `QuickClockBar` (removed duplicate topbar clock bar; low-key gray language switcher + user avatar menu), `UserAvatar` (single CJK surname char / Latin initials), `DashboardPage` (inline top filters, minimalist 2-line `Who's in`, unified `HolidayListCard`, bilingual `notificationTranslator` eliminating English labor alert leaks). `Organización` & `Perfil público` preserved untouched.
- Alembic head: `0014_kiosk_pin_failures`. Last recorded shared development database revision: `0013_p1_retail_ops_enhancements`.
- 2026-12-01: Full quality gate passed (`.\scripts\quality-gate.ps1 -Scope all`: domain purity 17 files, ruff, mypy 67 files, 151 backend tests, `tsc --noEmit`, `eslint` 0 errors, 1122/1122 i18n key parity), Docker production build passed, and 1440×900 Chrome DevTools verification (`es-ES` Admin Dashboard + `zh-CN` Employee Dashboard) passed with 0 overflow, 0 clipping, and 0 console errors.
- Deployment pending: apply migration 0014 before running the P2 backend on the shared development database.
