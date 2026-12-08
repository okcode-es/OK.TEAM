# okTeam Antigravity Supplements (`GEMINI.md`)

> 仓库通用红线、记忆管理与省 Token 策略以 [AGENTS.md](AGENTS.md) 为准（已自动加载，此处不重复）。本文件仅保留 **Antigravity 专属行为护栏**。

## 1. 会话边界卫生（Session Boundary Hygiene）
- 每次完成阶段性里程碑（Phase 完成、`git commit`/`push`、跨模块交付）或对话已经历 `/compact`、累计较多工具调用/截图时，**必须在回复末尾用 1 句话明确提示是否建议开新对话**，并确认已更新 `.ai/memory/SESSION_STATE.md` 与 `.ai/memory/HANDOFF.md`。上下文仍轻时简短说明可继续当前对话。

## 2. 单 Agent 角色内化
- 即使需求中提及角色名（如 Frontend/Backend Hydrogen），只要属于中小型聚焦任务，直接由当前主 Agent 按 `.ai/` 规范并行批量读写执行，不冷启动子 Agent 或 Swarm Worker 重复加载上下文。

## 3. Windows 与 Chrome DevTools MCP 避坑
- Windows PowerShell 无 `rg` 时直接用 `Get-ChildItem -Recurse ... | Select-String` 精准定位行号；后端 `uv` 若不在 `PATH` 中，使用 `$env:USERPROFILE\.local\bin\uv.exe`。
- `chrome-devtools` 的 `take_screenshot` 仅支持写入工作区根目录内；如需归档至 artifact 目录，先暂存工作区再复制并清理临时文件。
- 浏览器验收用**单次 `evaluate_script`** 批量断言溢出、换行、双语文案与交互回显，常规改动最多 1 张关键截图，力争 1 轮通过。

## 4. Google Drive 外审防缓存细则（`gdrive` Skill）
- 严禁未经用户确认执行 `gdrive mutate`。
- 用户确认上传宣传物料后，**严禁**仅用 `gdrive mutate update` 覆盖旧 File ID（Gemini App 易缓存旧缩略图/版本）；必须在活动目录下新建独立版本子目录（如 `v2/`、`v3/`），以带版本后缀文件名（`*_v2.png`）执行 `gdrive mutate upload` 生成全新 File ID，并附带最新版 `GEMINI_REVIEW_PROMPT.md` 与云端目录链接。
