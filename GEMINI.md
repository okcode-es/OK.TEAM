# okTeam | Gemini / Antigravity 兼容入口

先读取 [AGENTS.md](AGENTS.md)，已加载则直接复用。启动、验证、交接与会话建议统一按根协议执行。

## 工具补充
- `chrome-devtools` 的 `take_screenshot` 仅支持写入工作区根目录内；如需归档至 artifact 目录，先暂存工作区再复制并清理临时文件。

## Google Drive 外审防缓存细则（`gdrive` Skill）
- 严禁未经用户确认执行 `gdrive mutate`。
- 用户确认上传宣传物料后，**严禁**仅用 `gdrive mutate update` 覆盖旧 File ID（Gemini App 易缓存旧缩略图/版本）；必须在活动目录下新建独立版本子目录（如 `v2/`、`v3/`），以带版本后缀文件名（`*_v2.png`）执行 `gdrive mutate upload` 生成全新 File ID，并附带最新版 `GEMINI_REVIEW_PROMPT.md` 与云端目录链接。
