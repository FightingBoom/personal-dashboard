# 数据源接入说明

本文记录个人看板依赖的三个数据源的接口、字段与口径。**只写通用信息**，不含任何个人内容或统计数字。

数据源都是第三方服务，接口可能变化；如调用方式改了，先更新这里和对应的适配器测试。

## 滴答清单 — `dida` CLI

安装并登录（需要自己的滴答清单账号）：

```bash
npm install -g @suibiji/dida-cli
dida auth login
dida auth status
```

- 命令名：`dida`（也可用 `dida-cli`）
- 常用：`task`（筛选、已完成、搜索、增删改）、`project`、`habit`、`focus`、`tag`、`calendar`、`countdown`、`preference`
- 看板只读：只调用查询类命令
- 本看板读取的全局配置：`~/.config/dida-cli/config.json`（由 CLI 自己管理，不进 git）

### 任务字段

`id`、`projectId`、`title`、`content`、`desc`、`status`、`priority`、`startDate`、`dueDate`、`isAllDay`、`timeZone`、`completedTime`、`tags`、`repeatFlag`、`repeatFrom`、`createdTime`、`modifiedTime`、`sortOrder`、`kind` 等。

| 字段 | 取值 |
| --- | --- |
| `status` | `0` 未完成 · `2` 已完成 · `-1` 已放弃 |
| `priority` | `0` 无 · `1` 低 · `3` 中 · `5` 高 |
| `isAllDay` | 全天任务为 `true` |

### 时间与筛选口径

- `dida task filter` 的 `--start-date/--end-date` 按 **dueDate** 过滤
- `dida task completed` 的 `--start-date/--end-date` 按 **completedTime** 过滤
- 时间参数要传带偏移的 ISO 时间，例如 `2026-01-01T00:00:00+0000`；只传 `YYYY-MM-DD` 可能报 500
- 时间带 UTC 偏移；全天任务的 `dueDate` 是**前一天 16:00Z = 当天 00:00 CST**
  - 例：北京时间 2026-01-01 的全天任务，`dueDate` 为 `2025-12-31T16:00:00.000+0000`
- 「今天」的区间 = 本地 00:00 到次日 00:00；换算成 UTC 后再传给 CLI

## flomo — 托管 MCP

- MCP 端点：`https://flomoapp.com/mcp`
- 传输：streamable HTTP
- 鉴权：`Authorization: Bearer <token>`；token 用 `flomo_mcp_token`（环境变量或 `~/.env`）提供
- 看板用到的工具：`get_daily_review`、`memo_search`、`memo_batch_get`（通过 MCP client 的 `listTools` / `callTool` 调用）

### `get_daily_review`

挑选一组历史笔记。返回的条目字段：

`id`、`content`、`tags[]`、`created_at`、`updated_at`、`url`、`word_count`、`content_truncated`、`has_image`、`has_voice`、`has_link`、`files[]`、`from`、`linked_memos[]`。

- `content` 是受限 Markdown：加粗、`<mark>`、`<u>`、有序 / 无序列表；不支持标题、引用、代码块
- 条目是**历史笔记**的混合，`created_at` 不是回顾日期；回包**没有「回顾日期 / 批次」字段** → 看板以抓取时的本地日期为准
- 同一天只抓一次：第一次把结果存为当天快照，后续读快照（不保证服务端当天永远返回同一组）
- 部分条目 `content_truncated=true`；需要全文时用 `memo_batch_get` 按 id 取（每批最多 10 个）

### `memo_search`

- 支持 `start_date` / `end_date`（`YYYY-MM-DD`）和 `limit`
- 用来查当天 / 本周新建的 flomo 笔记；看板用 `created_at` 落在区间内的结果

## 微信读书 — WeRead Agent API

- 入口：`POST https://i.weread.qq.com/api/agent/gateway`
- Header：`Authorization: Bearer <WEREAD_API_KEY>`（`WEREAD_API_KEY` 环境变量或 `~/.env`）
- body 必须带 `"skill_version": "1.0.7"`；业务参数与 `api_name` 平铺在同一层
- 示例 body：

```json
{"api_name": "/readdata/detail", "mode": "weekly", "skill_version": "1.0.7"}
```

### 阅读统计 `/readdata/detail`

- `mode`: `weekly` / `monthly` / `annually` / `overall`
- `baseTime`: 可选基准时间戳；`weekly` 会归一到该周周一 00:00；不传表示当前周期
- **所有时长字段单位都是秒**

| 字段 | 说明 |
| --- | --- |
| `totalReadTime` | 当前周期总时长（秒），**主口径** |
| `readTimes` | 按日 / 月 / 年的分桶秒数；key 是本地日期零点的时间戳；仅用于明细展示 / 交叉校验 |
| `readDays` | 有效阅读天数（单日满 1 分钟算） |
| `dayAverageReadTime` | 日均秒数 —— 按自然日平均，**不是按阅读天数** |
| `readLongest[]` | 读得最多的书或专辑；`readTime` 秒；书在 `book`，有声在 `albumInfo` |
| `shareInfo` | `notesCount` 等汇总；`hadReadingCount` / `finishReadingCount` 等 |
| `compare` | 当前周期与上一周期的日均时长对比（`0.2` 约 +20%）；不是每个周期都有 |
| `preferCategory` / `preferTime` / `rank` / `medals` | 其它可选信息，看板 v1 不用 |

- 书籍 / 阅读链接：只用回包里的 `readerLink` / `deepLink`，不要自己拼 URL
- 返回的 `errcode != 0` 视为错误
- 其它接口（书架、笔记、书详情）见 WeRead Agent API 各自的说明；v1 只用 `/readdata/detail`

## 数据来的时间

- 看板时区默认 `Asia/Shanghai`（`DASHBOARD_TZ` 可覆盖）；任务到期、完成时间都按这个时区归日
- 滴答清单、flomo、微信读书的同步有延迟；看板只展示「这次请求拿到的最新结果 + 抓取时间」，不承诺实时
