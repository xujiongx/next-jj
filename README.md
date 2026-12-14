# 资产管理系统（Next.js）

多用户基金和银行理财管理网站，使用 Next.js、OpenNext、Cloudflare Workers 和 D1。访问 [线上登录页](https://next-jj.xujiong520.workers.dev/login) 注册账号。每个账号从空持仓开始。

## 快速开始

```bash
npm ci
npm run dev
```

打开 http://localhost:6688

## 功能

| 路由 | 说明 |
|------|------|
| `/` | 收益统计、持仓表、走势图 |
| `/analysis` | 配比偏离、盈亏贡献、提醒 |
| `/assistant` | AI 助手（可配置 `AI_API_KEY`） |
| `/settings` | 自选基金 / 银行理财 |

## 文档

当前运行和发布方式见 [Cloudflare 部署文档](docs/06-部署文档.md)。其余设计文档记录早期单用户版本。

| 文档 | 路径 |
|------|------|
| PRD | [docs/01-PRD.md](docs/01-PRD.md) |
| 数据库设计 | [docs/02-数据库设计.md](docs/02-数据库设计.md) |
| 接口文档 | [docs/03-接口文档.md](docs/03-接口文档.md) |
| 缓存设计 | [docs/04-缓存设计.md](docs/04-缓存设计.md) |
| 开发指南 | [docs/05-开发指南.md](docs/05-开发指南.md) |
| 部署文档 | [docs/06-部署文档.md](docs/06-部署文档.md) |
| 迭代设计 | [docs/07-迭代设计.md](docs/07-迭代设计.md) |

## 技术栈

- **框架**：Next.js App Router（`src/app`）
- **UI**：shadcn/ui、Tailwind CSS v4
- **图标**：Lucide React（SVG）
- **动效**：Framer Motion（侧栏 Logo）
- **状态**：Zustand（UI / 设置抽屉）
- **请求**：`src/lib/http/client.ts` + React Query
- **存储**：Cloudflare D1，按用户 ID 隔离。
