# 个人看板

一个本地运行的个人看板：**早上**看一眼状态，**晚上**回顾今天做了什么，**周末**看一份周报。把滴答清单、flomo、微信读书里本来就在的数据放在一页里。

> 状态：**v1 已实现**。实际应用按原型的视觉与交互实现，见 [设计文档](docs/superpowers/specs/2026-12-21-personal-dashboard-design.md)。

## 运行

需要 **Node.js 26**、npm。

### 先看演示（不需要任何账号）

```bash
npm install
npm run dev:demo
```

打开终端输出的地址（默认 http://127.0.0.1:5173）。演示模式只读 `fixtures/demo/` 的合成数据，不联网、不需要凭据。

### 接入自己的数据

```bash
npm install
cp .env.example .env      # 填自己的 WEREAD_API_KEY / flomo_mcp_token
dida auth login           # 滴答清单 CLI（需要自己的账号）
npm run dev
```

`npm run dev` 同时起本地 API（127.0.0.1:4317）和 Vite（http://127.0.0.1:5173）。
也可以构建后用一个端口：`npm run build && npm start`，打开 http://127.0.0.1:4317。

环境变量会依次从 `process.env` → 仓库 `.env` → `~/.env` 读取。`.env` 与 `data/` 均已忽略，**不要提交**。
数据源接入的字段与口径见 [docs/data-sources.md](docs/data-sources.md)。

## v1 有什么

- **今天**：到期 / 已逾期 / 已完成的任务，近 7 天阅读，「每日回顾」
- **回顾**：今天完成了什么、今天读了多久、今天记了什么
- **周报**：本周阅读节奏、读得最多的三本书、完成任务按天分布、随手记
- 单个来源失败只影响对应模块；加载、空、错状态都有；任务列表超过 5 条自动折叠
- 每日回顾按天快照：同一天固定为第一次抓到的那组；快照前补齐被截断的全文
- 只读：不修改滴答清单、flomo 或微信读书里的内容

## 开发

```bash
npm test           # vitest，全部用合成数据
npm run typecheck
npm run build
```

目录结构：

```
server/    Hono API、数据源适配器、领域计算、快照
shared/    前后端共享类型
web/       React + Vite 前端
tests/     Vitest 单测 / 组件测试
fixtures/  demo 模式合成数据
docs/      设计文档、实施计划、原型
data/      本地运行时快照（gitignore）
```

设计过程中的文档：

- [设计文档](docs/superpowers/specs/2026-12-21-personal-dashboard-design.md)
- [实施计划](docs/superpowers/plans/2026-12-21-personal-dashboard-v1.md)
- [可点原型](docs/prototype/index.html) · [原型说明与截图](docs/prototype/README.md)

## License

[MIT](LICENSE)
