# okTeam UI Craft — Components & Anti-AI-Slop Polish

> 按需加载手册（配合 `SKILL.md` 核心卡使用）。

## 1. 反馈组件铁律（严禁彩色整行横幅）
- **A 类（操作结果反馈：保存成功、补卡、审批、导出、报错）**：统一通过 `src/lib/toast.ts` + 根组件 `<Toaster />` 弹出纯白悬浮卡（`bg-white border border-slate-200/80 shadow-lg rounded-xl` + 左侧语义微图标 + `text-slate-900 text-sm font-medium`），3–4s 自动消失且可点击关闭，严禁撑开页面流。
- **B 类（常驻合规/业务提醒或表单阻断摘要）**：统一使用 `<InlineNotice tone="info|warning|danger|success" />`（纯白/微灰卡片 + 左侧 `3px` 语义色竖条 + 柔和圆点图标 + `text-slate-700` 正文），严禁 `border-*-200` + `bg-*-50` 大面积彩色横幅。

## 2. 页头、顶栏与卡片去 AI 味规范
- **统一页头 `<PageHeader>` & `<ActionMenu>`**：标题 `min-w-0 flex-1`，右侧操作区 `shrink-0 flex-nowrap`，唯一 `#2563EB` 主按钮锚定最右侧；溢出次操作收敛至原生 `popover="auto"` `<ActionMenu>`（零 `backdrop-blur`）。
- **单一全局打卡入口 + 克制顶栏**：全局快捷打卡仅保留左侧边栏底部深色迷你条（含 `MapPin`/`Laptop` 到店/远程切换），严禁顶栏与侧栏重复堆叠；顶栏右侧仅留低饱和浅灰分段语言切换（严禁高饱和亮蓝底）与用户头像菜单。
- **拒绝“彩色气泡墙”与孤立大号 `0`**：状态分布列表（如 `Who's in`）采用 `divide-y divide-slate-100` 极简双行列表：左 `w-8 h-8 rounded-full bg-slate-50` + `8px` 语义圆点，中加粗状态名 + 浅灰人数（`1 人`/`无人`），右仅 `count > 0` 显示叠放头像与 `+N`，为 `0` 时右侧彻底留白。
- **双视角复用与首屏高度**：管理员与员工复用同一组件（如 `HolidayListCard`：仅最近第 1 条用 `bg-blue-600 text-white rounded-xl`，其余 `bg-slate-100 text-slate-700` + `tabular-nums` 倒计时胶囊）；轻量筛选器并入问候行右侧，严禁页面正中横亘整条搜索白框。

## 3. 全站统一企业级智能头像（`src/components/ui/user-avatar.tsx`）
统一调用 `<UserAvatar id="..." name="..." fullName="..." avatarUrl="..." size="xs|sm|md|lg|xl" status="..." />`：
- **智能占位符**：CJK 姓名仅显示单字姓氏（`林小红` → `林`）；拉丁姓名显示首尾词首字母大写（`Javier Morales` → `JM`，若 `preferred_name` 为单词昵称自动回退 `fullName`）；空值显示 `?`。
- **4 组哈希 3D 微渐变**：按 `id || fullName || name` 确定性哈希 `% 4`：`0` 钴蓝 `from-blue-600 to-indigo-700`、`1` 翡翠 `from-emerald-500 to-teal-700`、`2` 琥珀 `from-amber-500 to-orange-600`、`3` 深蓝 `from-indigo-500 to-blue-800`；容器 `shadow-inner ring-1 ring-white/10`，白字 `font-semibold uppercase drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]`。
- **右下角动态状态徽章（`status-badge`）**：占头像 `20%–25%`（`border-2 border-white bg-clip-border`，暗底传 `statusBorderClassName="border-slate-950"`）：`working`/`remote` `bg-emerald-500` + 15s 呼吸动效（`motion-safe:animate-pulse motion-safe:[animation-duration:15s]`）、`on_break` `bg-amber-400`、`vacation` `bg-sky-400`、`absence` `bg-rose-500`、`absenteeism` `bg-slate-300`；未传/未知隐藏。
- **照片容错**：`aspect-square w-full h-full rounded-full object-cover border border-slate-200/40`，内置 `onError` 无缝降级。

## 4. 表单“先读后写”与通知翻译护栏
- 后端劳动法预警/考勤修正通知须经 `notificationTranslator.ts` 双语映射并设兜底，严禁英文直出。
- 可编辑配置表单与作用域工作区必须：① 外层按 `tenant_id + role + scopeId` 设 `key`；② `AbortController` 取消过期请求并忽略 `signal.aborted`；③ 维护 `loading | ready | failed`，读取成功前禁写，失败提供双语重试；④ 保存/删除后通过 `onSaved` 立即刷新父级关联汇总。
