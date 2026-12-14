# 资产管理系统 · 产品需求文档（PRD）

| 版本 | 0.1.0 |
|------|-------|
| 对标 | [jjcode](/Users/xujiong/Desktop/person/jjcode) NiceGUI 版 |
| 技术栈 | Next.js App Router、shadcn/ui、Zustand、TanStack Query |

## 1. 背景与目标

将现有 Python（NiceGUI + akshare + JSON 文件）个人资产后台迁移为 **现代化 Web 管理端**，保留 jjcode 的信息架构与数据语义，并采用业内通用的前端工程实践（组件库、状态管理、分层 API、可观测缓存）。

**目标**

- 单用户本地/私有部署，浏览器访问。
- 只读看板 + 配置维护 + 分析提醒 + AI 助手四模块。
- 与 jjcode 共用 `watchlist.json` 等数据形态，便于双端并行或渐进迁移。

**非目标**

- 证券交易、实时 Level-2、多租户权限（第一期不做）。
- 替换 jjcode 全部 Python 计算逻辑（第一期可接 Python 数据侧车或演示净值）。

## 2. 用户与场景

| 角色 | 场景 |
|------|------|
| 持有人 | 每日查看总资产、浮动盈亏、日盈亏估算 |
| 持有人 | 调整自选基金/理财，刷新净值 |
| 持有人 | 查看配比偏离、盈亏贡献、阈值提醒 |
| 持有人 | 向 AI 提问加仓/减仓与复盘建议 |

## 3. 功能范围（MVP）

### 3.1 收益统计 `/`

- 总资产、基金/理财分栏汇总、四宫格指标。
- 基金表、理财表（中文列名与 jjcode 对齐）。
- 多选基金归一化走势图。
- 「刷新净值」：清空服务端 TTL 缓存并重新拉取。

### 3.2 分析与提醒 `/analysis`

- 当前类目占比、目标配比偏离、建议调整金额。
- 盈亏贡献 Top 列表。
- 基于 `analysis_config.json` 的回撤/到期提醒。

### 3.3 AI 助手 `/assistant`

- 预设提示词、对话历史（客户端状态）。
- 服务端注入组合上下文；未配置 `AI_API_KEY` 时演示回复。
- 完整 SSE 接入见迭代文档 Phase 2。

### 3.4 系统设置 `/settings`

- 基金/理财 CRUD（右侧 Sheet）。
- 持久化 `data/watchlist.json`，写后失效组合缓存。

## 4. 体验与视觉

- **壳**：深色侧栏（176px）+ 毛玻璃顶栏 + 浅灰内容区，Token 与 jjcode `layout.py` 一致。
- **组件**：shadcn/ui（Radix + Tailwind）。
- **图标**：Lucide React（开源 SVG，可配合 Framer Motion 路径动画）。
- **数字**：`tabular-nums`；涨跌 **红涨绿跌**（A 股习惯）。

## 5. 成功指标

- 本地 `npm run dev` 5 分钟内可完成首次浏览。
- 自选保存后 1s 内收益页数据与 jjcode 语义一致（列名/汇总字段）。
- 组合接口 P95 &lt; 500ms（演示净值模式下）。

## 6. 约束与依赖

- 基金历史净值：第一期演示序列；生产需接 akshare 侧车或东方财富 API（见部署文档 `FUND_DATA_URL`）。
- AI：`AI_API_KEY`、`AI_BASE_URL` 仅服务端；禁止打入客户端 bundle。

## 7. 里程碑

| 阶段 | 内容 |
|------|------|
| M0（当前） | Next 壳 + JSON 存储 + API v1 + 文档集 |
| M1 | 真实净值接入 + 资产快照 |
| M2 | AI Responses SSE + 会话持久化 |
| M3 | SQLite/Postgres + 可选登录 |