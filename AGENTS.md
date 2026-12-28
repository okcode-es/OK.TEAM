# okTeam | Codex 工作流

本文件是所有工具的共同入口。业务与合规细则以 `.ai/` 为准，按任务加载。默认由当前 Agent 负责实现、验证和交付，角色文件是检查清单，无需切换模型或启动子 Agent。

## 1. 接手与定位
- 每次接手依次读 `.ai/memory/SESSION_STATE.md`、`.ai/memory/HANDOFF.md`，执行 `git status -sb`。以实际分支和文件为准，保留用户改动。同一任务继续时只补读变化部分。
- 只读问答或审查不切分支、不写记忆。改代码或配置前若在 `main`，先 `git switch -c <type>/<slug>`（feature、bugfix、hotfix、chore、refactor）。建分支失败时说明阻塞，保留主干保护。未经指示不提交、推送或合并。
- 大源码先用 `python scripts/gen_repo_map.py --filter <词>` 或查 `.ai/memory/REPO_MAP.md` 定位，再局部读取。禁止通读 `contracts/openapi.json`、`frontend/src/api/generated/schema.d.ts`、`.ai/memory/DECISIONS.md`。按关键词或 ADR 编号检索，缺少 `rg` 时用 `Select-String`。

## 2. 按风险执行
- 后端读 `.ai/rules/BACKEND_ARCHITECTURE.md` 和 `.ai/agents/backend-hydrogen.md`。新增测试复用 `backend/tests/factories.py`。
- 前端读 `.ai/agents/frontend-hydrogen.md`。界面与交互再读 `.ai/skills/okteam-ui-craft/SKILL.md`，按需查 references。
- 工时、考勤、休假读 `.ai/rules/SPAIN_LABOR_LAW.md`。权限、个人数据、文件和导出读 `.ai/rules/DATA_AND_SECURITY.md`。
- 跨栈或高风险变更编码前按 `.ai/templates/PRE_CODE_ALIGNMENT_CARD.md` 输出 10 行对齐卡。迁移、权限隔离、劳动法计算、敏感数据和阶段总验收按 `.ai/agents/red-team-gatekeeper.md` 自查，最多两轮。独立复核需明确授权，区分自查与独立审查。

## 3. 不可违反的红线（优先由本地门禁机器硬拦截）
1. **四层 Clean Architecture 边界**：`domain/` 仅限 Python 标准库；`application/` 严禁导入 `infrastructure`/`interfaces`/FastAPI/SQLAlchemy；`infrastructure/` 严禁导入 `application`/`interfaces`/FastAPI（`scripts/check_domain_purity.py` 强制拦截）。
2. **多租户与作用域隔离**：所有读写必须绑定 `tenant_id` 并校验角色及 `store_ids ∩ department_scope`；新增路由必须声明鉴权依赖、`operation_id` 与 `response_model`（`test_route_invariants.py` 强制拦截）。
3. **隐私、时区与不可变留存**：全库 UTC `TIMESTAMPTZ`（Ruff `DTZ` 拦截 naive `datetime`）；NIE/DNI/IBAN/NAF 加密存储、`kiosk_pin_hash` 加盐哈希且严禁回传/打日志；严禁物理删除考勤/合同/核心人事记录；私有文件仅签发 `<= 60s` 临时签名链接。
4. **Alembic 边界**：严禁触碰 Supabase 系统 Schema（`auth`/`storage`/`realtime`/`supabase_functions`/`extensions`/`vault`），每个迁移必须含可回滚 `downgrade()`（`test_route_invariants.py` 强制校验）。
5. **契约先行与前端边界**：前端仅允许 `src/lib/supabase.ts` 导入 `@supabase/supabase-js`（ESLint 硬拦截），严禁直连业务表或 Storage Bucket；严禁手写后端 DTO，所有类型来自 `frontend/src/api/generated/schema.d.ts`（门禁自动校验 OpenAPI 漂移）。
6. **双语齐平**：可见文案同步写入 `frontend/src/i18n/locales/zh-CN.json` 与 `es-ES.json`，保持键名 100% 齐平且禁止原始 `>=`/`<=`/`!=` 符号泄露（门禁自动校验）。
7. **主干保护**：严禁直提 `main`，开发必须走分支并停在分支待验收/PR 合并（`.githooks/pre-commit` 本地硬拦截，仅放行 `git merge` 与 `ALLOW_MAIN_COMMIT=1`）。

## 4. 验证与交付
先做定向验证，再按影响范围选择门禁。多项命中取并集，全量覆盖单端。命令从仓库根执行。

| 改动 | 验证 |
| --- | --- |
| 仅说明文档、交接或 Agent 指南 | `python scripts/check_docs_as_code.py --quiet`，核对改动的命令和路径 |
| 仅后端或仅前端 | `.\scripts\quality-gate.ps1 -Scope backend -Quiet` 或 `-Scope frontend` |
| 跨栈、共享脚本、CI 或影响范围不明 | `.\scripts\quality-gate.ps1 -Quiet` |
| API / Schema | 先 `.\scripts\sync-contracts.ps1`，检查生成差异，再跑全量 |
| 前端构建或发布 | 另在 `frontend/` 执行 `npm run build` |

- Linux/CI 用 `python scripts/quality_gate.py --scope all --quiet`，可选 backend 或 frontend。单端 Docker 验收加 `--no-deps`。失败只展开相关日志，修复后复测，无法验证时说明原因。
- 有改动的交付或工具交接只更新一次记忆。SESSION_STATE 记录日期、实际分支、当前结果与下一步（≤50 行、2560 字节）。HANDOFF 保留最近两次交付和待办（≤5120 字节），旧条目移入 `.ai/memory/archive/`。重大架构或业务决定追加 ADR。
- 更新后复查文档门禁（本轮已覆盖最终文件则跳过）、`git diff --check`、`git status -sb`。交付说明结果、验证和遗留风险，停在当前分支。
- 阶段结束或长对话时，用用户语言简述理由，建议继续、`/compact` 保留上下文或 `/clear` 开始无关任务，不代执行。
- **宣传物料 Google Drive 外审闭环**：每次生成或更新营销图文、短视频/关键帧、演示 PDF 等宣传物件后，**必须主动询问用户是否上传至 Google Drive** 交由 Gemini App/网页版审片与写配文（未经确认不擅自上传；确认后按版本新建子目录如 `v2/` 上传生成新 File ID，防缓存旧图）。
