---
name: okteam-ui-craft
description: >-
  okTeam 企业级前端 UI 设计与开发唯一规范（Personio 企业级布局架构 + okTeam 专业浅色企业配色体系）。
  开发任何前端页面、组件、表单、表格、排班/缺勤时间轴、员工档案、双语文案或公用平板打卡终端前加载本核心卡，并按需读取 references/。
---

# okTeam UI Craft — Core Spec (v2.4 Progressive)

> 本文件为**核心速查红线（~3 KB）**；具体组件细则与 5 套页面母版按需加载：
> - 组件/去 AI 味/智能头像/表单读后写规范：`references/components-and-polish.md`
> - 5 套标准页面母版骨架（Dashboard / 组织 / 时间管理 / 员工 360° / 移动端）：`references/page-templates.md`

## 1. 视觉系统红线（浅色企业风，严禁暗黑工作区与浅蓝侧栏）
- **侧栏**：深海夜蓝 `#0B1120`（`bg-slate-950`），柔白文字（`text-slate-300` / `hover:text-white`），激活态钴蓝胶囊 `bg-[#2563EB] text-white`；左下角固定帮助、头像与唯一全局快捷打卡条。
- **画布与卡片**：画布 `#F3F5F9`；主容器 `max-w-[1440px] mx-auto px-4 py-4 lg:px-8 lg:py-6`（移动端保留 `pb-36`）；区块间距 `gap-6` / `space-y-6`；卡片 `bg-white rounded-2xl border border-slate-200/55 shadow-[0_2px_12px_rgba(15,23,42,0.04)]`（内边距 `p-5`/`p-6`），严禁 `border-gray-300`。
- **排版与数字**：页标题 `text-2xl font-semibold tracking-tight text-slate-900`；卡标题 `text-base font-semibold`；辅助/表头 `text-xs font-medium text-slate-500`；所有工时/时间/日期/薪资/人数/周次强制 `tabular-nums`。
- **对比度（WCAG AA）**：白底辅助文字 ≥ `text-slate-500`，正文/合规条款 ≥ `text-slate-600`，严禁 `text-slate-400` 放可读正文。
- **主色与语义胶囊**：品牌主色 `#2563EB`（唯一主按钮固定在页头最右）；低饱和状态胶囊：成功 `emerald`、信息 `sky`、警告 `amber`、危险 `rose`、中性 `slate`。
- **基础组件标准**：Table 表头 `h-11`、数据行 `h-14`、`border-b border-slate-100`、**零竖线**；Dialog/Sheet 遮罩 `backdrop-blur-[2px] bg-slate-950/25`、内边距 `p-6`；Input/Select/Button `rounded-lg h-10`、`focus-visible:ring-4 focus-visible:ring-blue-600/10`。

## 2. 绝对禁止清单
- 禁止暗黑工作区、浅蓝侧栏、大面积渐变/发光霓虹（仅 `<UserAvatar />` 无图占位允许 4 组确定性哈希微渐变）。
- 禁止 Emoji 作功能图标（统一 `lucide-react`）；禁止多层重阴影嵌套。
- 禁止彩色整行结果横幅（操作反馈统一 `<Toaster />`，常驻提示统一 `<InlineNotice />`）。
- 禁止向界面透出原始后端英文异常/JS 堆栈（统一走 `errorTranslator.ts` + `ErrorBoundary`）或原始 `>=`/`<=`/`!=` 运算符。
- 局部精修严禁顺手改坏非目标已达标页面（如 `Organización`、`Perfil público`）。

## 3. 中西双语（`zh-CN` / `es-ES`）、IME 与 Kiosk 红线
- **西语防爆版**：西语长度常为中文 2–3 倍，严禁按钮/Tab/表头写死窄宽度与 `...` 硬截断；390px 移动端 KPI 标题禁止 `truncate`。
- **格式化与文案**：日期/时间/数字统一原生 `Intl` + 门店 IANA 时区；西语长日期用 `capitalizeFirstLetter()`，短日期用 `formatIsoDateLocale()`（`DD/MM/YYYY`）；自由文本筛选统一 `trim().toLowerCase()` 并显示 `shown / total`。
- **IME 防误触**：所有监听 `Enter` 的输入框必须判断 `!e.nativeEvent.isComposing && e.keyCode !== 229`。
- **表单安全**：严禁 `= []`/`= {}` 作为 `useEffect` 依赖；配置表单遵循 `key` 隔离 + `AbortController` + 未就绪禁写 + 失败重试 + `onSaved` 实时刷新父级。
- **Kiosk 终端**：打卡反馈后 **3 秒内**必须自动清屏并重置本地状态。

## 4. 分层浏览器验收（硬上限 ≤ 2 轮）
- **常规改动**：单次 `chrome-devtools` 脚本断言（溢出、换行、console error、保存→刷新→重开回显）+ **最多 1 张关键截图**。
- **整页大改版 / 移动端重构**：`es-ES` + `zh-CN` × `1440×900` + `390×844` 实测，核查对比度 ≥ 4.5:1 与 `prefers-reduced-motion`。
- 达 2 轮上限立即停手汇报，严禁无限微调样式。
