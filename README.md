# 个人看板

一个本地运行的个人看板：**早上**看一眼状态，**晚上**回顾今天做了什么，**周末**看一份周报。把滴答清单、flomo、微信读书里本来就在的数据放在一页里。

> 当前阶段：设计已确认，静态原型与实施计划已按 2026-12-22 评审意见修订，并于 12-23 对齐复核反馈，等待复核；**v1 尚未实现**。

## 先看这三样

- **[交互原型](docs/prototype/index.html)** —— 单文件、假数据，浏览器直接打开即可点
- [设计文档](docs/superpowers/specs/2026-12-21-personal-dashboard-design.md)
- [实施计划](docs/superpowers/plans/2026-12-21-personal-dashboard-v1.md)

更多：[数据源接入说明](docs/data-sources.md) · [原型说明与截图](docs/prototype/README.md)

![今天 · 原型截图](docs/prototype/screenshots/today-1440.png)

## 准备做成什么

- **今天**：今天到期 / 已逾期 / 已完成的任务，本周阅读概览，flomo 每日回顾
- **回顾**：今天完成了什么、今天读了多久、今天记了什么
- **周报**：这一周的阅读节奏、读得最多的三本书、完成的任务、随手记

几个约定：

- 本地 Web 看板：Node + TypeScript，React + Vite；默认监听 `127.0.0.1:4317`
- **只读**：不修改滴答清单、flomo 或微信读书里的内容
- 同一天的 flomo 每日回顾在第一次抓取后存为当天快照（本地 `data/`，不进 git）
- 单个来源出错只在对应模块显示错误，其它内容照常
- 没有登录、数据库或云服务；单用户、本地自托管

## 等实现完成后这样跑

```bash
npm install
cp .env.example .env      # 填自己的 WEREAD_API_KEY / flomo_mcp_token
dida auth login           # 滴答清单 CLI 登录（需要自己的账号）
npm run dev               # 打开 http://127.0.0.1:5173
```

不想接账号时可用假数据的 demo 模式（实现后提供）：

```bash
npm run dev:demo
```

前提：Node.js 26。账号和凭据只留在本机，`.env` 与 `data/` 已忽略，**不要提交**。

## 目录

```
docs/
  superpowers/specs/   设计文档（已确认）
  superpowers/plans/   实施计划
  prototype/           可点原型 + 演示截图
  data-sources.md      三个数据源的字段与口径
```

## License

[MIT](LICENSE)
