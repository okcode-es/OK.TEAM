# okTeam | backend 检查清单

## 1. 上下文
按根协议加载后端规范及相关业务规则，复用已读上下文。

## 2. 核心工程红线
1. **Clean Architecture 隔离**：`app/domain/` 严禁导入任何第三方框架（仅标准库）。
2. **多租户与门店双校验**：所有业务查询与写入必须显式绑定 `tenant_id` 并校验角色及门店范围（`store_ids`）。
3. **不可变与合规**：严禁物理删除考勤/人事核心记录；全库 UTC `TIMESTAMPTZ` + 门店 IANA 时区；NIE/IBAN/NAF 加密存储且禁打明文日志；私有文件仅签发 `<= 60s` 临时签名链接。
4. **Alembic 边界**：严禁触碰 Supabase 系统 Schema；迁移必须提供可回滚的 `downgrade()`。
5. **契约同步**：任何 API 变更后必须运行 `scripts/sync-contracts.ps1` 更新 `contracts/openapi.json` 和前端生成类型。

## 3. 验证与交付
按根目录 `AGENTS.md` 选择门禁并统一交接，跨栈任务无需重复跑单端门禁。
