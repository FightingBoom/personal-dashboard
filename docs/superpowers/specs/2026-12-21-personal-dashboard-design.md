# 个人看板 — 设计文档

日期：2026-12-21
状态：已确认（2026-12-21）；2026-12-22 / 12-23 按评审修订；**2026-12-23 已实现 v1**

## 1. 为什么要做

每天有两个很短的时刻，加一个周末的长一点的回顾：

- **早上**打开，十几秒内看清：今天有哪些事要处理、阅读状态如何、flomo 今天挑出来的回顾是什么。
- **晚上**打开，回看今天完成了哪些任务、读了多久、随手记了什么。
- **周末**看一份周报：这周完成的任务、阅读时长、阅读天数、和上周相比怎么样。

它是「看一眼」的页面，不是任务管理器，也不是数据分析工具。数据来自已有的滴答清单、flomo、微信读书，不重复造一套。

## 2. 目标（v1）

交付一个只在本人 Mac 上运行的本地 Web 看板：

- 三个视图：**今天（早）**、**回顾（晚）**、**周报（周）**
- 聚合三个数据源：滴答清单（任务）、flomo（每日回顾、当天随笔）、微信读书（阅读统计）
- 「今天 / 回顾」按 Asia/Shanghai 时区的自然日计算；「周报」按周一至周日的自然周
- 单个来源失败不影响其他内容；空状态、错误状态都有明确说明
- 同一天的 flomo 每日回顾固定为当天第一次抓取到的那一组（本地快照），晚上看和早上一样
- 不依赖数据库、云服务或登录；`npm run dev` 即可启动
- 从第一天起按可开源方式组织：代码与个人信息、凭据、数据完全分离

## 3. 非目标（v1 不做）

- 不在看板里修改、完成、创建滴答清单任务
- 不向 flomo 写笔记或修改笔记
- 不做 AI 总结 / 生成式周报；周报是本地算出来的数字和列表
- 不做登录、多用户、云同步、手机 App / 云端部署
- 不新增数据源（天气、日历等）
- 不做「今日一句」日记；先把「看」做顺
- 不做定时推送 / 邮件周报；周报就是一个随时可看的页面

## 4. 反目标

- 任何 token、账号信息、个人笔记 / 任务 / 书单原文进入 git 或公开截图
- 看板变成又一个要维护的待办系统
- 一个来源失败就整页空白
- 为了小工具引入重型基础设施（数据库、Docker、Next.js、账号系统）
- 「今天没有任务」变成难看的空白 —— 要有说人话的空状态

## 5. 前提与约束（接入契约已核对）

- 机器：macOS；Node v26.8.2；npm 11.19.1（无 pnpm）；Git 2.39.5；时区 Asia/Shanghai
- **滴答清单**：通过 `dida` CLI 访问（需先完成 OAuth 登录），支持 JSON 输出
  - `task filter` 的 `--start-date/--end-date` 按原始 **dueDate** 过滤；`task completed` 按原始 **completedTime** 过滤（规范化后的 `Task` 字段叫 `dueAt` / `completedAt`）
  - 时间参数要带偏移（如 `2026-12-19T16:00:00+0000`）；全天任务的原始 dueDate 是前一天 16:00Z，即当天 00:00 CST（规范化为 `dueAt`）
- **flomo**：托管 MCP `https://flomoapp.com/mcp`（streamable HTTP）；Bearer token 由 `flomo_mcp_token` 提供（环境变量或 `~/.env`）
  - `get_daily_review` 返回的是一组**历史笔记**，没有「回顾日期」字段
  - 部分条目 `content_truncated=true`；需要全文时用 `memo_batch_get` 按 id 取（每批最多 10 个）
  - `memo_search` 可用起止日期查当天 / 本周新建的笔记
  - 支持格式有限：加粗、`<mark>`、`<u>`、有序 / 无序列表；不支持标题、引用、代码块等
- **微信读书**：`POST https://i.weread.qq.com/api/agent/gateway`，body 必须带 `skill_version: "1.0.7"`；key 由 `WEREAD_API_KEY` 提供（环境变量或 `~/.env`）
  - 所有时长字段单位为**秒**；`readTimes` 的 key 是本地日期的零点时间戳
  - `/readdata/detail` 支持 `weekly / monthly / annually / overall`；可传 `baseTime`
  - 书籍链接只用回包里的 `readerLink` / `deepLink`，不自己拼
- 凭据只在本机：`~/.env`、`~/.config/dida-cli/config.json`；仓库里只有 `.env.example`
- 详细字段记录：[docs/data-sources.md](../../data-sources.md)（只记结构与口径，不含个人内容）

## 6. 方案比较与选择

| | 做法 | 好处 | 代价 |
|---|---|---|---|
| **A** | **本地 Web 看板**：Node 服务 + 浏览器页面 | 交互、即时刷新；快照和周报自然；符合早晚使用 | 默认只有本机能看；要自己起服务 |
| B | 静态日报生成器：定时脚本 → HTML | 最简单，可离线归档 | 没有实时刷新和交互，周报另做 |
| C | 云端 PWA | 手机随时看 | 密钥上云、部署运维、隐私风险 |

**选择 A（用户 2026-12-21 确认）。** B 的离线归档以后需要再说；C 超出 v1。之后想手机访问，可另议内网 / Tailscale 入口或部署，不影响现在的结构。

## 7. 产品设计

### 7.1 骨架

顶部一条：左 = 应用名；中 = 导航 Tab；右 =「更新于 HH:mm」+「刷新」按钮（日期在正文的 eyebrow 里）。

三个 Tab：`今天`（早）、`回顾`（晚）、`周报`（周）。默认落在「今天」。**不按系统时间自动跳 Tab**，免得早上想看回顾还要切回来。

「今天」这个 Tab 全天都能打开，主标题不用固定时段的问候：今天页用中性的「今天。」，回顾页用「回看今天。」（不写「早上好」）。

主容器最大宽度 1180px（左右内边距 32px）；桌面端两栏（主栏约 2/3 + 侧栏约 1/3，gap 24px），980px 以下收成单栏。卡片式；文字优先、数字大一点、少装饰。具体视觉在可点的 HTML 原型里确认。

**列表上限**：任务列表（今天到期、已逾期、今日完成）默认各显示前 5 条，超出折叠为「还有 N 件 · 展开」；展开后显示全部，可收起。避免积压的逾期把「今天要做」淹没。

### 7.2 「今天」

日期：`12月20日 · 周日`（原型演示日期）。

**① 今天要做**（滴答清单）

三个数字块：

- 「今天到期」：`status=0` 且 `dueAt` 落在今天的任务
- 「已逾期」：`status=0` 且 `dueAt` 早于今天零点
- 「今日已完成」：`completedAt` 落在今天的任务

列表先列逾期，再列今天到期。每条显示：标题、所属清单（带颜色点）、优先级、时间（有具体时间显示 HH:mm，全天显示「全天」）。勾选框只作视觉标识，不可点击完成。

空状态：「今天没有到期任务」；今天有完成过就再加一句「今天已完成 N 条」。有逾期就单独提示。

**不展示**：无截止日期的待办、未来任务（这些仍留在滴答清单里）。

**② 阅读**（微信读书 `mode=weekly` 当前周）

- 本周总时长、本周已读天数 `readDays`、今日阅读时长（`readTimes` 今天的桶；没有就「今天还没读」）
- 近 7 天小柱状图（周一至周日）
- `compare` 是微信读书的**日均较上期**，只能显示为「微信读书 · 日均较上期 +x% / -x%」，不说成「较上周」，也不和本地总时长周同比混用
- 本周读得最多的一本（`readLongest[0]` 的书名 / 专辑名）；没有就省略
- **零值状态**：本周 `totalSeconds === 0`（例如周一早晨）→ 标题写「本周还没开始读」，隐藏 0 值柱状图，不显示「读过 0 天」；等本周有数据后恢复常规显示。不改成滚动 7 天，周报仍按自然周。
- 阅读卡只显示书名 / 作者 / 时长；不请求封面图片 URL（见 §7.4）

时长显示：< 1 小时 → `X 分钟`；否则 `X 小时 Y 分钟`。

**③ 每日回顾**（flomo `get_daily_review`）

默认显示前 3–5 条，可「看全部 N 条」展开。每条展示：正文（受限 Markdown：加粗、`<mark>`、`<u>`、列表、换行）、原笔记日期、标签、原文链接（`url`）。

第一次在今天加载时，先对 `content_truncated=true` 的条目用 `memo_batch_get`（每批 ≤10 个 id）补齐全文，再把这一组内容的标准化结果（`contentHtml` 等）写为当天本地快照；当天后续访问（含「回顾」页）都只读快照，展开 / 收起不联网。显示时转义 HTML，只允许白名单格式标签。flomo 服务端何时更换每日回顾尚未确认；设计只保证「当天第一次成功抓取到的那组」在本机当天内不变。

### 7.3 「回顾」

v1 只展示今天，不做日期切换。底部的每日回顾就是今天这一份快照。

- **今天完成**：`completedAt` 落在今天的所有任务（不限 `dueAt`）。数量 + 列表：标题、清单、完成时间 HH:mm、优先级。排序按完成时间。列表默认前 5 条，超出「还有 N 件 · 展开」。空状态「今天还没有完成的任务」。
- **今天读了**：今日秒数 + 「本周累计 X · 已读 N 天」+ 本周读得最多的一本。**与「今天」视图共用同一条零值规则**：本周 `totalSeconds === 0` 时显示「本周还没开始读」，不显示已读 0 天 / 0 分钟；本周有数据但今天为 0 时，今日部分写「今天还没读」。
- **今天记了**：`memo_search` 查当天新建的 flomo 笔记（时间、正文、标签）。空状态「今天没有记 flomo」。
- 底部保留与「今天」相同的每日回顾（同一份快照）。

### 7.4 「周报」

- 标题：`本周 · 12月14日 – 12月20日`（原型演示），有 `← 上一周` / `下一周 →`（不能翻到未来）。默认当前周。**周日结束前仍是当前周**；当前周标「截至 MM-DD」，不标「完整周」；只有 `weekEnd < 今天` 的周才叫完整周。
- **已完成任务**：本周完成数量、按天的柱状图、按清单的分布；列表可展开看标题。
- **阅读**：本周总时长、阅读天数、日均（`dayAverageReadTime`）、每日柱状图、读得最多的 3 本（书名、作者、时长；封面只用书名首字 + 色块的占位，不加载封面图，不显示进度条）。
- **随手记**：本周新建的 flomo 笔记数，列最多 3–5 条。
- **对比**：只有已结束的完整周才显示「较上一完整周」（任务完成数、阅读总时长）。当前周（包括周日当天）不计算本地周同比，标题标「截至 12-20」。无论当前周还是完整周，微信读书回包的 `compare` 若返回，原样显示为「微信读书 · 日均较上期 ±x%」，不能写成总时长同比。
- 所有数字由本地根据三个来源算出来，不做 AI 生成文案；无定时推送。

### 7.5 状态与交互

- 加载：骨架占位。
- 空：说人话的空状态（见上）。
- 错误：按模块显示「暂时无法获取 · 重试」，其它模块照常显示。
- 「刷新」：强制重取任务、阅读、今天笔记；**不调用 `get_daily_review`、不替换当天 flomo 快照**。
- 显示最后更新时间。
- 页面顶部可显示三个来源各自的小圆点状态（可选）。

## 8. 技术设计

### 8.1 技术选型

- **TypeScript** 全栈；Node 26；npm（提交 `package-lock.json`）
- **服务端**：Hono（`hono` + `@hono/node-server`），静态资源由同一个服务提供
- **前端**：React 19 + Vite；手写 CSS（CSS 变量），不引 UI 组件库；图表用内联 SVG
- **数据**：本地 JSON 快照，不上数据库
- **flomo**：官方 `@modelcontextprotocol/sdk` 的 Streamable HTTP client
- **微信读书 / dida**：`fetch` / `child_process.execFile`
- **测试**：Vitest（与 Vite 同套）；测试只用假数据
- 理由：依赖少、本地一条命令起、开源后别人容易装；不引重型框架

### 8.2 目录草案

```
personal-dashboard/
  server/
    app.ts               Hono 路由、Host 校验
    index.ts             启动、静态资源
    config.ts            环境变量、时区、端口
    sources/{dida,weread,flomo,errors}.ts
    domain/{time,tasks,reading,memo-html}.ts
    services/{board,review}.ts
    snapshots.ts
  shared/types.ts        全栈类型契约（唯一来源）
  shared/format.ts       时长格式化
  web/
    index.html
    src/{main,App,api}.tsx …
    src/{views,components,lib}/…
    src/styles.css
  tests/                 fixture 单测
  fixtures/demo/         假数据（可公开）
  docs/
  data/                  运行时数据和快照，**.gitignore**
  .env.example
  .gitignore
```

实现时可以调整目录，但「来源适配 / 领域计算 / 页面」要分开，方便测试和以后开源。

### 8.3 配置与凭据

- 读环境变量：`WEREAD_API_KEY`、`flomo_mcp_token`；也支持 `.env`（根目录，已 gitignore）和 `~/.env`（本机现成的）
- 其它：`PORT` 默认 `4317`；`DASHBOARD_TZ` 默认 `Asia/Shanghai`；`DIDA_BIN` 默认 `dida`
- 优先级：`process.env` > 仓库 `.env` > `~/.env`；值不打印、不写日志、不通过 API 返回
- `GET /api/health` 只返回「有没有配置」的布尔值
- `.env.example` 只有键名和说明，不含真值

### 8.4 三个适配器

**dida.ts**

- 用 `execFile`（不走 shell）调 `dida`，15s 超时
- 需要：`project list --json`（缓存）、`task filter --status 0 --json`（算逾期 / 今日到期）、`task completed --start-date ... --end-date ... --json`
- 把本地日的起止转成 API 要的带偏移时间；不能直接把日期字符串丢给 API（实测会 500）
- 任务规范化：把原始 `dueDate` / `completedTime` 转成 `dueAt` / `completedAt`（ISO UTC），输出 `id, title, project{id,name,color}, priority, dueAt, isAllDay, completedAt, status`
- 清单名查不到时显示「未分类」；输出解析失败当作一个来源错误

**weread.ts**

- `POST /api/agent/gateway`；body 带 `api_name: "/readdata/detail"`、`mode: "weekly"`、`skill_version: "1.0.7"`；回包 `errcode != 0` 当错误
- 每周都传 `baseTime` = 该周内的时间戳（用周一 12:00 Asia/Shanghai 的 unix 秒），服务端会归一到周一 00:00；当前周也这样传（已实测可用）
- 用 `readTimes` 做日柱图、`totalReadTime` 做总时长主口径；`readLongest` 取 top3
- 只使用回包给的 `readerLink` / `deepLink`
- 10s 超时（AbortSignal）

**flomo.ts**

- Streamable HTTP MCP，带 `Authorization: Bearer <flomo_mcp_token>`
- 用 `get_daily_review` 拿每日回顾；`memo_search`（start_date / end_date）拿当天 / 本周新记；`memo_batch_get` 在写快照前补齐全文
- 规范化为 `Memo { id, contentHtml, tags[], createdAt, updatedAt, url, wordCount }`（`content_truncated` 只在原始回包里）
- 内容按不可信 HTML 处理：先转义，再只恢复白名单（加粗、`<mark>`、`<u>`、列表、换行）；外链只允许 http/https，加 `rel="noopener noreferrer"`

### 8.5 接口（示意）

三个视图各一个 GET；每个模块有自己的 `status`，互不拖垮。**完整字段名和类型以实施计划 Task 1 的 `shared/types.ts` 为准**（例如 `Memo.contentHtml`、`ReadingSummary.previousTotalSeconds`、`WeeklyData.isCurrent / isComplete`）；下面是示意：

```ts
type Module<T> =
  | { status: "ok"; data: T; fetchedAt: string }
  | { status: "error"; message: string; retryable: boolean };

// GET /api/today?date=YYYY-MM-DD
interface TodayResponse {
  date: string;
  tasks: Module<{ today: Task[]; overdue: Task[]; completedCount: number }>;
  reading: Module<ReadingSummary>;
  review: Module<{ date: string; fetchedAt: string; memos: Memo[] }>;
}

// GET /api/review?date=YYYY-MM-DD
// 返回 completedTasks / readingToday / notesToday / review 四个 Module

// GET /api/weekly?weekStart=YYYY-MM-DD（周一）
// 返回 tasks / reading / notes 三个 Module
```

`message` 是给人看的中文，不带 token、原始堆栈。`?refresh=1` 绕过内存缓存。

### 8.6 缓存与快照

- 内存 TTL 缓存（约 60 秒）减少重复请求；点「刷新」强制绕过
- 快照位置：`data/snapshots/YYYY-MM-DD/review.json`
  ```json
  { "date": "YYYY-MM-DD", "fetchedAt": "ISO 时间", "memos": [ ... ] }
  ```
- 当天尚无快照时，第一次取 review 才调用 `get_daily_review`；成功后（含补齐全文）原子写入（临时文件 + rename；权限 0600）；有快照之后当天不再调用，一律读快照
- 快照损坏 → 当没有，重新抓。快照不存在且抓取失败 → 该模块显示错误 + 重试；重试成功再写快照
- 没有「已有快照但实时失败」的路径（有快照就不实时抓）；「刷新」对这个块无效，只显示快照的 `fetchedAt`
- `data/` 永远不进 git
- v1 只持久化每日回顾这一样，不存任务原文或周报

### 8.7 日期与计算口径

- 所有「今天 / 昨天 / 本周」都按 `DASHBOARD_TZ`（默认 Asia/Shanghai），不按任务的 timeZone
- 今天 = 本地日 00:00–24:00；本周 = 周一 00:00 起，到周日结束
- 今日到期 = `dueAt` 换算到本地日期等于今天 且 status=0
- 逾期 = status=0 且 `dueAt` < 今天 00:00
- 今日完成 = `completedAt` 在今天的区间（不论 `dueAt`）
- 本周完成 = `completedAt` 在本周区间
- 今日阅读 = 当前周 `readTimes` 今天的桶；本周阅读 = `totalReadTime`；已读天数 = `readDays`
- 完整周 = `weekEnd < 今天`；周日白天仍是当前周（`isComplete=false`），标题要写「截至」。
- **两套对比不可混用**：本地周同比只用于完整周，比较对象是上一完整周（完成任务数、`totalReadTime` 总时长）；WeRead 的 `compare` 是「日均较上期」，只在界面上写「微信读书 · 日均较上期」。
- 周报的「本周新记 flomo」= created_at 在本周区间

### 8.8 安全与隐私

- 服务只监听 `127.0.0.1`；检查 Host 头，只接受 `127.0.0.1:port` / `localhost:port`（防 DNS rebinding）
- 不开 CORS 通配；API 都是 GET（v1 只读）
- 不写 token 到日志 / 响应 / 错误文本
- 渲染 flomo 内容走转义 + 白名单
- 不引入外部字体 / 脚本 / 统计，也不加载微信读书封面图片 URL；完全离线可用的前端资源，封面用书名首字占位

### 8.9 测试与验收

- **单元测试**（假 fixture）：日期窗口、任务归类、时长格式化、周聚合、HTML 清理、快照读写与损坏处理
- **适配器测试**：注入假 fetch / 假 CLI 输出
- **手动 live smoke**（需本机凭据，不进 CI）：三个源各拉到真实数据
- **浏览器走查**：今天 / 回顾 / 周报三页，加载、空、错三种状态
- **边界**：任务列表超过 5 条时折叠为「还有 N 件」；本周阅读为 0 时显示「本周还没开始读」；周三/周日不会把当前周叫完整周
- 验收：
  1. `npm run dev` 打开后默认「今天」，三块都有内容或明确的空状态
  2. 今日到期 / 逾期 / 今日完成的口径正确（用已知任务对数）
  3. 关掉一个来源，其余两块正常，错误块能重试
  4. 同一天两次请求 review id 相同（快照生效）；清空快照后会重新拉
  5. 完整周的周报能翻到上一周，与上一完整周的对比正确；当前周只标「截至」、不显示本地周同比；WeRead `compare` 的标签是「微信读书 · 日均较上期」
  6. 运行后 `git status` 干净，仓库里没有 `.env`、`data/` 或个人内容
  7. 无凭据也能进 demo 模式看完整页面（假数据）
  8. 写快照前已经补齐被截断的全文（快照里的 `contentHtml` 无截断占位）；展开 / 收起不触发网络

### 8.10 实施顺序

1. 静态可点原型（假数据）——确认版式后再写实现
2. 服务端骨架 + 三个适配器 + 日期 / 归类纯函数 + 单测
3. 「今天」视图（含快照）
4. 「回顾」+「周报」
5. demo 模式、错误态、README、开源前清理

## 9. 已定 / 留给实现和以后

**已定**：本地 Web；三个视图；只读三条来源；时区口径；每日回顾按天快照；可开源分层；无 AI 总结；无账号。

**2026-12-22 评审后定**：不加载封面图（书名首字占位）；不改成滚动 7 天，阅读零值用专属空态；任务列表默认最多 5 条；删掉书下进度条；回顾补优先级和本周读得最多；周报补按天完成任务柱图；当前周（含周日）标「截至」、不显示本地周同比；`compare` 只叫「微信读书 · 日均较上期」；快照前补齐全文。

**2026-12-23 复核后定**：回顾页的「今天读了」与今天页共用阅读零值规则（`totalSeconds === 0` → 「本周还没开始读」）；主标题不用固定时段问候（用中性的「今天。」/「回看今天。」）；文档里的目录与字段名统一为实施计划口径（`shared/types.ts`、`domain/{time,tasks,reading}`、`dueAt` / `completedAt`）；原型加 `?state=zero` 零值预览和截图。

**留给实现者**：组件拆分、API 精确字段、缓存实现、图表细节、文案微调。

**需要用户以后定**：视觉风格（看原型）、是否要「今日一句」/ 手机访问 / 订阅推送。

**License**：MIT（用户授权按开源通用约定处理）。

**原型**：见 [docs/prototype/index.html](../../prototype/index.html)（单文件、假数据、可点 Tab 切换）；视觉细节以原型为准。

## 10. 开源与隐私

**分界线是「仓库公开」，不是 GitHub Release。** 一旦 public，git 历史和提交作者信息都可见；tag / Release 只是版本标记。个人自用的数据不用从你电脑上「清除」——它们本来就不该进仓库。

- **干净历史**：本仓库在 2026-12-21 重建过；之前的个人探查笔记和旧提交没有带进新仓库。以后也不提交真实个人内容。
- **规矩**：凭据只在 `~/.env` / 本地 config；`data/`、`.env` 都进 `.gitignore`；代码里不硬编码清单名、书名、标签、用户名。提交作者用 GitHub 账号设置里提供的 noreply 邮箱（`<ID>+<username>@users.noreply.github.com`），不要用真实邮箱。
- **给别人用**：README 写清安装 `dida` CLI 并登录、各自的 WeRead key 与 flomo token、`.env.example`、`npm install && npm run dev`
- **demo 模式**：`npm run dev:demo` 用 `fixtures/demo/` 的合成数据看完整页面，截图 / 文档 / 测试都用它
- **公开前检查单**：扫全部历史里的密钥与个人信息（含作者邮箱）；截图与 fixture 都是假的；README、`.env.example`、LICENSE 齐全；万一真漏过 token 就立刻去吊销
