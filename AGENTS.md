# okTeam Repository Agent Guide (`AGENTS.md`)

> 跨平台 Agent（Codex / Antigravity 等）唯一根协议。业务、架构与合规细则以 `.ai/` 为单一真源，按需加载，严禁全仓乱读。

## 1. 启动与交接（Antigravity ↔ Codex 双向接力）
每次接手任务前，仅按序执行：
1. 读取 `.ai/memory/SESSION_STATE.md`（热状态，硬限 `<= 50` 行且 `<= 2.5 KB`）
2. 读取 `.ai/memory/HANDOFF.md`（最近 2 次交付与待办，硬限 `<= 5 KB`；更早历史见 `.ai/memory/archive/`，非必要不读）
3. 执行 `git status -s` 检查工作区现场
4. **分支隔离（轻量 GitHub Flow）**：纯问答不切分支；改代码/配置且当前在 `main` 时，立即 `git switch -c <type>/<slug>`（`feature/`、`bugfix/`、`hotfix/`、`chore/`、`refactor/`），严禁直提 `main`。

每次交付或切回另一工具前，必须：
1. 改动后端 API/Schema 时，先跑 `.\scripts\sync-contracts.ps1`；
2. 跑通 `.\scripts\quality-gate.ps1 -Quiet`（或对应 `-Scope backend` / `-Scope frontend`）；
3. 更新 `.ai/memory/SESSION_STATE.md`（同步分支名）与 `.ai/memory/HANDOFF.md`（超 2 次交付时将旧条目滚动归档至 `.ai/memory/archive/`）；重大架构/业务决策同步记入 `.ai/memory/DECISIONS.md`；
4. **停在当前分支交付**：除非用户指令合回 `main`，否则停留在当前分支待验收/PR 合并。

## 2. 单一真源路由（按任务按需加载）
- **后端架构**：`.ai/rules/BACKEND_ARCHITECTURE.md`、`.ai/agents/backend-hydrogen.md`
- **西班牙劳动法**：`.ai/rules/SPAIN_LABOR_LAW.md`
- **数据安全与 GDPR**：`.ai/rules/DATA_AND_SECURITY.md`
- **前端设计与交互**：`.ai/skills/okteam-ui-craft/SKILL.md`（按需读 `references/`）、`.ai/agents/frontend-hydrogen.md`
- **红队对抗审查**：`.ai/agents/red-team-gatekeeper.md`

## 3. 不可违反的红线（优先由本地门禁机器硬拦截）
1. **四层 Clean Architecture 边界**：`domain/` 仅限 Python 标准库；`application/` 严禁导入 `infrastructure`/`interfaces`/FastAPI/SQLAlchemy；`infrastructure/` 严禁导入 `application`/`interfaces`/FastAPI（`scripts/check_domain_purity.py` 强制拦截）。
2. **多租户与作用域隔离**：所有读写必须绑定 `tenant_id` 并校验角色及 `store_ids ∩ department_scope`；新增路由必须声明鉴权依赖、`operation_id` 与 `response_model`（`test_route_invariants.py` 强制拦截）。
3. **隐私、时区与不可变留存**：全库 UTC `TIMESTAMPTZ`（Ruff `DTZ` 拦截 naive `datetime`）；NIE/DNI/IBAN/NAF 加密存储、`kiosk_pin_hash` 加盐哈希且严禁回传/打日志；严禁物理删除考勤/合同/核心人事记录；私有文件仅签发 `<= 60s` 临时签名链接。
4. **Alembic 边界**：严禁触碰 Supabase 系统 Schema（`auth`/`storage`/`realtime`/`supabase_functions`/`extensions`/`vault`），每个迁移必须含可回滚 `downgrade()`（`test_route_invariants.py` 强制校验）。
5. **契约先行与前端边界**：前端仅允许 `src/lib/supabase.ts` 导入 `@supabase/supabase-js`（ESLint 硬拦截），严禁直连业务表或 Storage Bucket；严禁手写后端 DTO，所有类型来自 `frontend/src/api/generated/schema.d.ts`（门禁自动校验 OpenAPI 漂移）。
6. **双语齐平**：可见文案同步写入 `frontend/src/i18n/locales/zh-CN.json` 与 `es-ES.json`，保持键名 100% 齐平且禁止原始 `>=`/`<=`/`!=` 符号泄露（门禁自动校验）。
7. **主干保护**：严禁直提 `main`，开发必须走分支并停在分支待验收/PR 合并（`.githooks/pre-commit` 本地硬拦截，仅放行 `git merge` 与 `ALLOW_MAIN_COMMIT=1`）。

## 4. 省 Token 与自适应执行策略（ADR-016）
- **模型/推理挡位**：架构/迁移/RBAC/GDPR/劳动法红队审查 → 旗舰模型 + `high`；常规前后端开发与重构 → 主力模型 + `medium`；文案/i18n/样式微调/文档 → 轻量模型 + `low`。
- **默认单 Agent 直改**：中小型改动由当前 Agent 端到端完成并内联对照 `.ai/rules/` 自查；仅大型跨栈并行模块或高危权限/迁移/关账改动才按需唤醒独立红队审查（`<= 2` 轮熔断）。
- **上下文节流**：
  - 严禁整文件读取 `contracts/openapi.json`、`frontend/src/api/generated/schema.d.ts` 或 `.ai/memory/DECISIONS.md`（`DECISIONS.md` 一律按关键词检索 ADR 编号局部查阅）；大源码先用 `python scripts/gen_repo_map.py --filter <词>`（或按需查 `.ai/memory/REPO_MAP.md`）定位行号再局部读取；
  - 跨栈/高危改动编码前按 `.ai/templates/PRE_CODE_ALIGNMENT_CARD.md` 输出 10 行对齐卡；新后端测试复用 `backend/tests/factories.py`；
  - 门禁默认使用 `-Quiet` 输出紧凑摘要，仅失败时展开报错切片；
  - 仅改单端做 Docker 验收时一律加 `--no-deps`；
  - 浏览器验收优先单次脚本断言 + 最多 1 张关键截图；仅大改版或移动端溢出修复才做双语 × 双视口全套截屏。
- **宣传物料 Google Drive 外审闭环**：每次生成或更新营销图文、短视频/关键帧、演示 PDF 等宣传物件后，**必须主动询问用户是否上传至 Google Drive** 交由 Gemini App/网页版审片与写配文（未经确认不擅自上传；确认后按版本新建子目录如 `v2/` 上传生成新 File ID，防缓存旧图）。

## 5. 常用本地命令（仓库根目录）
- 同步契约（改完后端 API 必跑）：`.\scripts\sync-contracts.ps1`
- 全量零 Token 质量门禁：`.\scripts\quality-gate.ps1 -Quiet`（支持 `-Scope all|backend|frontend`；Linux/CI 用 `python scripts/quality_gate.py --scope all --quiet`）
- 仅重建前端容器验证：`docker compose up -d --build --no-deps frontend`
- 前端生产构建：`cd frontend; npm run build`
- 后端定向测试：`cd backend; uv run pytest -q tests/<file>.py`
