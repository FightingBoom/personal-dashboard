# 个人看板 v1 Implementation Plan

执行状态：已完成（2026-12-23，v1）。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在本地交付一个只读的个人看板：今天 / 回顾 / 周报三个视图，聚合滴答清单、flomo、微信读书；含按天回顾快照、模块级错误隔离、demo 模式和可公开的干净仓库。

**Architecture:** Node 26 + Hono 的本地服务负责三个 source adapter、纯函数领域计算、JSON 快照和 `/api/*`；React + Vite 的浏览器端负责三个 Tab、图表、加载 / 空 / 错状态。`shared/types.ts` 是全栈契约；每个模块独立返回 `Module<T>`，一个来源失败不影响其它模块。只有 `data/snapshots/YYYY-MM-DD/review.json` 会落盘（gitignore）。

**Tech Stack:** TypeScript (strict)、Node 26、npm、Hono + @hono/node-server、React 19 + Vite、Vitest + jsdom + @testing-library/react、luxon、@modelcontextprotocol/sdk、marked + sanitize-html。

**Spec:** `docs/superpowers/specs/2026-12-21-personal-dashboard-design.md`
**视觉参照（必须打开看一遍）：** `docs/prototype/index.html`（演示数据，全部虚构）

## Global Constraints

- Node 26；npm；提交 `package-lock.json`；不用 pnpm。`package.json` 的 `engines.node` 为 `>=26`。
- 默认时区 `DASHBOARD_TZ=Asia/Shanghai`；所有「今天 / 本周」计算都走 `server/domain/time.ts`，不得用服务器本地时区做日期归桶；周从周一开始。
- 服务只监听 `127.0.0.1`，默认端口 `4317`（`PORT` 可覆盖）；校验 Host 仅为 localhost / 127.0.0.1 的允许端口。
- API 不开 CORS 通配；v1 的接口全部是只读 GET。
- v1 只读：不调用任何滴答清单 / flomo 的写接口。
- 凭据只来自 `process.env` → 仓库根 `.env` → `~/.env`（优先级从高到低），名字为 `WEREAD_API_KEY` 和 `flomo_mcp_token`。不得写日志、不得从 API 返回、不得硬编码；仓库只提交 `.env.example`。
- `data/`（快照）不进 git；测试、fixture、截图只用合成数据；UI copy 用中文（与原型一致）。
- 对外请求用 `fetch`（带 `AbortSignal.timeout(10_000)`）或 `execFile`（15s）；不得 `exec` shell 字符串。
- 不引入外部字体 / 脚本 / 统计；界面只用 `docs/prototype/index.html` 里的纸色、衬线标题、绿色系视觉。
- `npm test`、`npm run typecheck`、`npm run build` 必须通过；TS strict，不开 `any` 逃逸。
- 不实现 spec 的「非目标」：不改任务、不写 flomo、不做 AI 周报、无登录、无云同步。

## Review Focus

1. **跨日边界**：`dueAt` / `completedAt` 在地理时区的 00:00 前后不能算错天；全天任务的 `dueAt` 是前一日 16:00Z。→ Task 1、2 的测试固定了这些边界。
2. **来源失败隔离**：dida 非零退出、WeRead `errcode`、flomo MCP 报错只能让所属模块显示 `status:"error"`，其它模块正常；错误文案不能带 token 或原始堆栈。→ Task 7。
3. **flomo 内容不可信**：`<script>`、`onerror`、`javascript:` 链接必须被剥掉，合法 `<mark>` / `<u>` / 列表 / 换行保留。→ Task 5。
4. **每日回顾快照**：同一天第二次请求不重复调 `get_daily_review`；损坏或缺快照能恢复；`refresh` 不替换已有快照。→ Task 6、7。
5. **空数据与零值**：0 条任务、0 分钟阅读、没有 top book、没有笔记时要有明确空状态，不出现 `NaN`、`undefined` 或破版。→ Task 2、9。

---

### Task 1: 脚手架 + 共享类型 + 配置 + 时间工具

**Files:**
- Create: `package.json`, `package-lock.json`（`npm install` 生成）, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.env.example`
- Create: `shared/types.ts`
- Create: `server/config.ts`, `server/domain/time.ts`
- Create: `web/index.html`, `web/src/main.tsx`, `web/src/App.tsx`（占位）
- Test: `tests/time.test.ts`, `tests/config.test.ts`

**Interfaces / Produces:**

`shared/types.ts` 必须有这些导出的名字与形状（后续任务不改名）：

```ts
export type Priority = 0 | 1 | 3 | 5;
export type TaskStatus = 0 | 2 | -1;
export interface ProjectRef { id: string; name: string; color: string; }
export interface Task {
  id: string; title: string; project: ProjectRef | null;
  priority: Priority; status: TaskStatus;
  dueAt: string | null; completedAt: string | null; isAllDay: boolean;
}
export interface ReadingDay { date: string; seconds: number; }
export interface BookReading { title: string; author: string; seconds: number; readerLink: string | null; }
export interface ReadingSummary {
  weekStart: string; weekEnd: string; totalSeconds: number; readDays: number;
  dayAverageSeconds: number; todaySeconds: number;
  daily: ReadingDay[]; // 固定 7 条，周一到周日
  compare: number | null; topBooks: BookReading[]; notesCount: number;
  previousTotalSeconds: number | null; // 仅完整周周报填，否则 null
}
export interface Memo {
  id: string; contentHtml: string; tags: string[]; createdAt: string; updatedAt: string;
  url: string | null; wordCount: number | null;
}
export interface ReviewSnapshot { date: string; fetchedAt: string; memos: Memo[]; }
export type Module<T> =
  | { status: "ok"; data: T; fetchedAt: string }
  | { status: "error"; message: string; retryable: boolean };
export interface TodayTasks { today: Task[]; overdue: Task[]; completedCount: number; }
export interface CompletedTasks { count: number; tasks: Task[]; }
export interface ProjectCount { id: string | null; name: string; color: string; count: number; }
export interface WeeklyTasks {
  count: number; byDay: number[]; byProject: ProjectCount[];
  previousCount: number | null; tasks: Task[];
}
export interface TodayData { date: string; tasks: Module<TodayTasks>; reading: Module<ReadingSummary>; review: Module<ReviewSnapshot>; }
export interface ReviewData {
  date: string; completedTasks: Module<CompletedTasks>;
  readingToday: Module<ReadingSummary>; notesToday: Module<Memo[]>; review: Module<ReviewSnapshot>;
}
export interface WeeklyData {
  weekStart: string; weekEnd: string; todayDate: string; isComplete: boolean; isCurrent: boolean;
  tasks: Module<WeeklyTasks>; reading: Module<ReadingSummary>;
  notes: Module<{ count: number; memos: Memo[] }>;
}
export interface HealthData { ok: true; configured: { weread: boolean; flomo: boolean; dida: boolean }; }
```

`server/domain/time.ts` 导出（用 `luxon`，每条都可能被测试）：

```ts
export function localDateOf(iso: string, timeZone: string): string; // "YYYY-MM-DD"
export function dayBounds(date: string, timeZone: string): { start: string; endExclusive: string }; // ISO UTC
export function weekStartOf(date: string): string; // 输入 YYYY-MM-DD，返回该周周一（纯日期数学，UTC 算法）
export function addDays(date: string, days: number): string;
export function weekDates(weekStart: string): string[]; // 7 个日期，周一到周日
export function toDidaTime(iso: string): string; // "YYYY-MM-DDTHH:mm:ss+0000"（UTC）
```

`server/config.ts` 导出：

```ts
export interface AppConfig {
  port: number; timeZone: string; didaBin: string;
  wereadKey: string | null; flomoToken: string | null; flomoMcpUrl: string;
  dataDir: string | null;
}
export function parseEnvFile(text: string): Record<string, string>;
export function buildConfig(env: NodeJS.ProcessEnv, fileEnv: Record<string, string>): AppConfig;
export function loadConfig(): AppConfig; // 读 process.env + .env + ~/.env（忽略缺失文件）
```

- `PORT` 默认 4317；`DASHBOARD_TZ` 默认 `Asia/Shanghai`；`DIDA_BIN` 默认 `dida`；`flomoMcpUrl` 默认 `https://flomoapp.com/mcp`（`FLOMO_MCP_URL` 可覆盖）。
- 优先级 `process.env` > 仓库 `.env` > `~/.env`；`buildConfig` 是纯函数，测试注入小对象即可。
- `.env.example` 只放空键名 + 注释：`WEREAD_API_KEY=`、`flomo_mcp_token=`，以及可选的 `PORT` / `DASHBOARD_TZ` / `DIDA_BIN`。
- `tsconfig.json`: strict、`moduleResolution: "Bundler"`、`jsx: "react-jsx"`、include `server` / `web/src` / `shared` / `tests`；`vite.config.ts`: React plugin，root `web`，dev port 5173，proxy `/api` → `http://127.0.0.1:4317` 且 `changeOrigin: true`，build outDir `../dist/web`。
- package scripts 至少：`dev`（concurrently 跑 `tsx watch server/index.ts` 和 `vite --host 127.0.0.1`）、`build`、`start`、`test`（vitest run）、`typecheck`（tsc --noEmit）。依赖：`hono @hono/node-server luxon @modelcontextprotocol/sdk marked sanitize-html react react-dom`；dev：`typescript tsx vite @vitejs/plugin-react vitest @testing-library/react @testing-library/jest-dom jsdom @types/node @types/react @types/react-dom @types/luxon @types/sanitize-html concurrently cross-env`。

**Steps:**

- [ ] **Step 1: 写时间测试（先失败）**

`tests/time.test.ts` 至少断言：
- `localDateOf("2026-12-19T16:00:00.000Z","Asia/Shanghai") === "2026-12-20"`；`...T15:59:59.999Z` 仍是 12-20；`...T16:00:00.000Z` 是 12-21。
- `dayBounds("2026-12-20","Asia/Shanghai")` → `start: "2026-12-19T16:00:00.000Z"`，`endExclusive: "2026-12-20T16:00:00.000Z"`。
- `weekStartOf("2026-12-20") === "2026-12-14"`；`weekStartOf("2026-12-14") === "2026-12-14"`；`weekDates("2026-12-14")` 正好 7 个日期，首 2026-12-14 末 2026-12-20；`addDays("2026-12-31", 1) === "2027-01-01"`。
- `toDidaTime("2026-12-19T16:00:00.000Z") === "2026-12-19T16:00:00+0000"`。

`tests/config.test.ts` 至少断言：`parseEnvFile` 能读 `KEY=value`、`KEY="a b"`、忽略 `#` 注释、去空白；`buildConfig({} , {WEREAD_API_KEY:"k"})` 读出 key，`process.env` 的同名值优先于 fileEnv；缺省 `port=4317`, `timeZone="Asia/Shanghai"`。

Run: `npx vitest run tests/time.test.ts tests/config.test.ts`
Expected: FAIL（模块还不存在）。

- [ ] **Step 2: 安装依赖，写 package / tsconfig / vite / vitest / .env.example 与 `shared/types.ts`**
- [ ] **Step 3: 实现 `server/domain/time.ts` 与 `server/config.ts`，跑测试通过**
  Run: `npx vitest run tests/time.test.ts tests/config.test.ts` → PASS。
  Then: `npm run typecheck` → PASS。
- [ ] **Step 4: 写最小 `web/index.html` / `web/src/main.tsx` 与占位 App（能看到「个人看板」就可），确认 `npm run build` 通过**
- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts vitest.config.ts .env.example shared/types.ts server/config.ts server/domain/time.ts web/index.html web/src/main.tsx web/src/App.tsx tests/time.test.ts tests/config.test.ts
git commit -m "feat: scaffold dashboard, shared types, config and time utilities"
```

---

### Task 2: 领域计算（任务归类、阅读汇总、时长格式化）

**Files:**
- Create: `shared/format.ts`
- Create: `server/domain/tasks.ts`, `server/domain/reading.ts`
- Test: `tests/tasks.test.ts`, `tests/reading.test.ts`

**Interfaces / Produces:**

```ts
// shared/format.ts
export function formatDuration(seconds: number): string;
// 0–59s → "0 分钟"; 60 → "1 分钟"; 3540 → "59 分钟"; 3600 → "1 小时"; 8040 → "2 小时 14 分钟"

// server/domain/tasks.ts
export function classifyTodayTasks(tasks: Task[], date: string, timeZone: string): TodayTasks;
export function completedTasksOn(tasks: Task[], date: string, timeZone: string): CompletedTasks;
export function weeklyTaskSummary(completed: Task[], weekStart: string, timeZone: string, previousCount: number | null): WeeklyTasks;

// server/domain/reading.ts
export function buildReadingSummary(raw: WereadWeekDetail, opts: { weekStart: string; today: string; timeZone: string }): ReadingSummary;
```

- `classifyTodayTasks`: `today` = status 0 且本地日期(dueAt)==date（按优先级的稳定排序：高→低）；`overdue` = status 0 且 dueAt 的本地日期 < date；`completedCount` = status 2 且完成时间本地日期 == date。status -1 永远忽略；无 dueAt 的 open 任务既不在 today 也不在 overdue。
- `completedTasksOn`: 返回 status 2 且 completedAt 在 date 的列表，按 completedAt 升序，`count = tasks.length`。
- `weeklyTaskSummary`: `byDay` 固定 7 个数字（index 0 是 weekStart 周一）；`byProject` 按 count 降序、同数按名字；`previousCount` 原样带出；`tasks` 按 completedAt 升序。
- `buildReadingSummary`: 把 `readTimes` 的数字 key（unix 秒）转成 `localDateOf(..., tz)` 的日期桶，补齐 7 个日期为 0；`todaySeconds` 从 daily 取 `opts.today`；`topBooks` 从 `readLongest` 取最多 3 条，书名/作者从 `book` 或 `albumInfo` 取，link 只用 `book.readerLink || book.deepLink || null`；`notesCount = shareInfo?.notesCount ?? 0`；`compare = raw.compare ?? null`；`previousTotalSeconds: null`（周报服务会另填）。**`compare` 只代表微信读书的日均较上期，不能当总时长周同比用**；总时长周同比只能来自周报的 `previousTotalSeconds`。

**WereadWeekDetail**（`server/sources/weread.ts` 会产出的原始最小字段，供本任务测试构造）：

```ts
interface WereadWeekDetail {
  totalReadTime: number; readDays: number; dayAverageReadTime: number;
  readTimes: Record<string, number>;
  readLongest: Array<{ readTime: number; book?: { title: string; author: string; readerLink?: string; deepLink?: string }; albumInfo?: { title: string; author?: string } }>;
  shareInfo?: { notesCount?: number }; compare?: number;
}
```

**Steps:**

- [ ] **Step 1: 写失败测试**（关键断言必须包含）
  - 把 `localDateOf` 边界用于任务：dueAt `2026-12-19T16:00:00.000Z` 属于 12-20 的 today；dueAt `2026-12-20T15:59:59.999Z` 也是 12-20；dueAt `2026-12-20T16:00:00.000Z` 不是；超过今天 00:00 的 open 为 overdue；已完成且 dueAt 今天的项不在 today 而计入 completedCount；status -1 忽略。
  - 构造合成 `readTimes`（至少 7 个 key，用 luxon 从 Asia/Shanghai 的本地日期取 unix 秒）：断言 `daily.length === 7`、缺的日期是 0、排序从周一到周日、`todaySeconds` 正确；`readLongest` 有 4 条时 `topBooks.length === 3`，能取 `book` 和 `albumInfo`，缺 link 是 null；`compare` 缺失时 null；`shareInfo` 缺失时 `notesCount === 0`。
  - `formatDuration(0) === "0 分钟"`，59→`"0 分钟"`，3600→`"1 小时"`，8040→`"2 小时 14 分钟"`。
- [ ] **Step 2: 跑测试确认 FAIL** → `npx vitest run tests/tasks.test.ts tests/reading.test.ts`
- [ ] **Step 3: 实现** `shared/format.ts`、`server/domain/tasks.ts`、`server/domain/reading.ts`（使用 `server/domain/time.ts`）。
- [ ] **Step 4: 跑测试 PASS，`npm run typecheck` PASS**
- [ ] **Step 5: Commit** → `git add shared/format.ts server/domain/tasks.ts server/domain/reading.ts tests/tasks.test.ts tests/reading.test.ts && git commit -m "feat: add task classification and reading summary domain logic"`

---

### Task 3: 滴答清单适配器（dida CLI）

**Files:**
- Create: `server/sources/errors.ts`, `server/sources/dida.ts`
- Test: `tests/dida.test.ts`

**Interfaces / Produces:**

```ts
// server/sources/errors.ts
export class SourceError extends Error { source: "dida" | "weread" | "flomo"; }

// server/sources/dida.ts
export interface DidaSource {
  listOpen(): Promise<Task[]>;
  listCompleted(startDate: string, endDateInclusive: string): Promise<Task[]>; // 本地 YYYY-MM-DD；包含两端
}
export type DidaRunner = (args: string[]) => Promise<string>;
export function createDidaSource(opts: { bin: string; timeZone: string; run?: DidaRunner }): DidaSource;
```

- 默认 runner 用 `execFile(bin, args, { timeout: 15000, maxBuffer: 10 * 1024 * 1024 })`（不拼 shell）；失败 / 超时 / 非 JSON 都抛 `SourceError("dida", "滴答清单暂时无法获取，请稍后再试。")`（可日志但不包含凭据）。
- `listOpen()` → `["task","filter","--status","0","--json"]`；`listCompleted` → `["task","completed","--start-date", <startArg>, "--end-date", <endArg>, "--json"]`，其中 startArg = `toDidaTime(dayBounds(startDate).start)`，endArg = `toDidaTime(endExclusive - 1ms)`；结束日期包含当天的 23:59:59。
- 每次需要清单名：`["project","list","--json"]`，惰性加载并在实例内缓存（同一实例只调一次）。
- 映射 `raw task -> Task`：`priority` 直接取 0/1/3/5；`status` 取 0/2/-1；`dueAt = raw.dueDate ? new Date(raw.dueDate).toISOString() : null`（同理 completedAt/startDate）；`isAllDay` boolean；`project` 用 `projectId` 在项目中查，查不到 `null`；不要丢 title。
- 只处理 `--json` 直接输出的数组。

**Steps:**

- [ ] **Step 1: 写失败测试**（假 runner 记录收到的 args 并返回 JSON 字符串）
  - `listOpen` 把 fixture 映射成 Task（`dueAt` 是 ISO UTC、`project.name` 来自 project list、缺 project → null）。
  - `listCompleted("2026-12-20","2026-12-20")` 的 args 里 start 是 `2026-12-19T16:00:00+0000`，end 是 `2026-12-20T15:59:59+0000`；跨日范围 `("2026-12-14","2026-12-20")` 的起止是 `2026-12-13T16:00:00+0000` → `2026-12-20T15:59:59+0000`。
  - 两次调用后 `project list` 只被调 1 次（实例内缓存）。
  - `run` reject 或返回非 JSON → rejects `SourceError`，message 为中文通用提示。
- [ ] **Step 2: 跑测试 FAIL** → `npx vitest run tests/dida.test.ts`
- [ ] **Step 3: 实现** runner 与 source，处理空输出 / 非零退出。
- [ ] **Step 4: 用 fixture 测 PASS；`npm run typecheck` PASS**
- [ ] **Step 5: Commit** → `git add server/sources/errors.ts server/sources/dida.ts tests/dida.test.ts && git commit -m "feat: add dida CLI source adapter"`

---

### Task 4: 微信读书适配器

**Files:**
- Create: `server/sources/weread.ts`
- Test: `tests/weread.test.ts`

**Interfaces / Produces:**

```ts
export interface WereadClient { fetchWeek(weekStart: string): Promise<WereadWeekDetail>; }
export function createWereadClient(opts: {
  apiKey: string; timeZone: string; gatewayUrl?: string; fetchImpl?: typeof fetch;
}): WereadClient;
```

- POST `https://i.weread.qq.com/api/agent/gateway`，头 `Authorization: Bearer <apiKey>`、`Content-Type: application/json`；body 至少 `{api_name:"/readdata/detail", mode:"weekly", baseTime:<number>, skill_version:"1.0.7"}`。
- `baseTime` = `weekStart` 当天中午 12:00（Asia/Shanghai）的 **unix 秒**（已实测 API 接受；返回的 `baseTime` 会归一到周一 00:00）。当前周也用这个传法，避免依赖「不传等于当前」。
- `fetch` 用 `AbortSignal.timeout(10_000)`；HTTP 非 2xx、JSON 解析失败、`errcode` 非 0 都抛 `SourceError("weread", "微信读书暂时无法获取，请稍后再试。")`。
- 返回原始 `WereadWeekDetail`（可以直接是 API JSON 的子集）；不要在这里转 `ReadingSummary`（Task 2 的 `buildReadingSummary` 负责）。

**Steps:**

- [ ] **Step 1: 写失败测试**：fake fetch 返回合成 JSON，断言 URL、`method: "POST"`、`Authorization: Bearer test-key`、body 的 `api_name/mode/skill_version`、`baseTime` 等于 `2026-12-14 12:00 +08` 的秒数；`readTimes` 等字段原样传回。
  - `errcode: 1` → rejects `SourceError`；`fetch` reject（超时）→ `SourceError`。
  - 不存在 `compare` → 返回对象无 `compare` 也不崩（由 domain 置 null）。
- [ ] **Step 2: 跑测试 FAIL** → `npx vitest run tests/weread.test.ts`
- [ ] **Step 3: 实现** 请求、错误归一、类型。
- [ ] **Step 4: PASS + typecheck**
- [ ] **Step 5: Commit** → `git add server/sources/weread.ts tests/weread.test.ts && git commit -m "feat: add WeRead weekly stats adapter"`

---

### Task 5: flomo MCP 适配器 + 安全 HTML

**Files:**
- Create: `server/sources/flomo.ts`, `server/domain/memo-html.ts`
- Test: `tests/flomo.test.ts`, `tests/memo-html.test.ts`

**Interfaces / Produces:**

```ts
// server/domain/memo-html.ts
export function renderMemoHtml(content: string): string;

// server/sources/flomo.ts
export interface FlomoToolCaller { callTool(name: string, args?: Record<string, unknown>): Promise<unknown>; close(): Promise<void>; }
export interface FlomoSource {
  getDailyReview(): Promise<Memo[]>;
  getMemosBetween(startDate: string, endDate: string): Promise<Memo[]>;
}
export function createFlomoSource(caller: FlomoToolCaller): FlomoSource;
export function createMcpFlomoCaller(opts: { url: string; token: string }): Promise<FlomoToolCaller>;
```

- 真实 caller 用 `@modelcontextprotocol/sdk`：`Client` + `StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: "Bearer <token>" } } })`，callTool 返回后从 `content[0].text` 解析 JSON；连接的出错都转成 `SourceError("flomo", "flomo 暂时无法获取，请稍后再试。")`。测试不需要连真实 MCP。
- `getDailyReview()` → `callTool("get_daily_review", {})`，从返回 `memos[]` 取。对 `content_truncated === true` 的 id 调 `callTool("memo_batch_get", { ids: [...] })`（每批 ≤10）用返回的全文替换；然后按 `Memo` 规范化：`contentHtml = renderMemoHtml(content)`, `createdAt = created_at`, `updatedAt = updated_at`, `tags = tags ?? []`, `url = url ?? null`, `wordCount = word_count ?? null`。
- `getMemosBetween(startDate, endDate)` → `callTool("memo_search", { start_date: startDate, end_date: endDate, limit: 50 })`，返回 `memos` 规范化后按 createdAt 降序。调用方传本地日期，数据源按它的口径返回。
- `renderMemoHtml`: 用 `marked`（breaks: true，gfm）解析，再 `sanitize-html` 白名单：`p, br, strong, em, b, i, u, mark, ul, ol, li, a`；`a` 只允许 `href`，scheme 只有 `http/https`，`transformTags` 加 `target="_blank"` 和 `rel="noopener noreferrer"`。其余标签（尤其 `script, img, iframe, style`）和所有 `on*` 属性剥掉。测试用合成内容：`**粗**` → `<strong>`，`<mark>高亮</mark>`、`<u>`、`- 一项` 保留；换行变 `<br>`；`<script>alert(1)</script>` 不出现在结果；`<img src=x onerror=alert(1)>` 无 `onerror`；`<a href="javascript:alert(1)">x</a>` 无 `javascript:`。

**Steps:**

- [ ] **Step 1: 写 `tests/memo-html.test.ts` 与 `tests/flomo.test.ts`（fake caller 返回 `{content:[{type:"text",text:JSON.stringify(...)}]}`）**
  - daily review 有 1 条 `content_truncated:true`：fake 记录到先调 `get_daily_review` 再调 `memo_batch_get({ids:["m1"]})`，返回的 `Memo.contentHtml` 含全文。
  - `getMemosBetween("2026-12-14","2026-12-20")` 的 args 精确有 `start_date/end_date/limit`；结果按 createdAt 倒序。
  - caller 抛错 → rejects `SourceError`。
- [ ] **Step 2: 跑测试 FAIL** → `npx vitest run tests/memo-html.test.ts tests/flomo.test.ts`
- [ ] **Step 3: 实现** `memo-html.ts` 与 `flomo.ts`（包括真实 MCP caller）。
- [ ] **Step 4: PASS + typecheck**
- [ ] **Step 5: Commit** → `git add server/sources/flomo.ts server/domain/memo-html.ts tests/flomo.test.ts tests/memo-html.test.ts && git commit -m "feat: add flomo MCP adapter and sanitize memo HTML"`

---

### Task 6: 回顾快照 + load-or-capture

**Files:**
- Create: `server/snapshots.ts`, `server/services/review.ts`
- Test: `tests/snapshots.test.ts`, `tests/review-service.test.ts`

**Interfaces / Produces:**

```ts
// server/snapshots.ts
export interface ReviewSnapshotStore {
  read(date: string): Promise<ReviewSnapshot | null>;
  write(snapshot: ReviewSnapshot): Promise<void>;
}
export function createReviewSnapshotStore(dataDir: string): ReviewSnapshotStore;

// server/services/review.ts
export interface ReviewDeps {
  date: string; store: ReviewSnapshotStore;
  fetchMemos: () => Promise<Memo[]>; now?: () => Date;
}
export async function loadOrCaptureReview(deps: ReviewDeps): Promise<ReviewSnapshot>;
```

- 路径：`<dataDir>/snapshots/<date>/review.json`。`date` 必须匹配 `/^\d{4}-\d{2}-\d{2}$/`（防路径穿越，不合法的 `read` 返回 null、`write` 抛错）。
- `write`: `mkdir recursive`、写同目录临时文件（含 pid + random）再 `rename`；文件 mode `0600`；`fetchedAt` 由调用方提供。`read`: 文件不存在、不可读、JSON 坏、shape 不对（缺 `date/memos`）都返回 null，不抛。
- `loadOrCaptureReview`: 有快照就返回它、**不调用** `fetchMemos`；没有才 fetch，成功写 `{date, fetchedAt: now().toISOString(), memos}` 并返回；fetch 抛错时向上抛、不写文件；写失败也抛错（调用方会转模块错误）。
- `refresh` 不经手这个函数；上层只在没有快照时调用它。

**Steps:**

- [ ] **Step 1: 写失败测试**（用 `fs.mkdtemp(path.join(os.tmpdir(),"pd-"))`，afterEach 清理）
  - 无文件 `read` 返回 null；`write` 后读回相等、文件存在、mode 0600、无残留 `.tmp`。
  - 手写坏 JSON 再 `read` → null；缺 `memos` 的 JSON → null。
  - 先放好快照 → `loadOrCaptureReview` 的 fetch spy 调用 0 次，返回同一快照。
  - 无快照 → fetch 一次、写入、返回；再调用 → 不再 fetch。
  - 写入的 snapshot 保留 fetch 返回的 `contentHtml`（全文已补好）与 `fetchedAt`；快照里没有 `content_truncated` 这类未补齐标记。
  - fetch 抛错 → rejects 且没有创建 review.json。
  - 非法 date `../x` → write 拒绝。
- [ ] **Step 2: FAIL** → `npx vitest run tests/snapshots.test.ts tests/review-service.test.ts`
- [ ] **Step 3: 实现** store 与服务。
- [ ] **Step 4: PASS + typecheck**
- [ ] **Step 5: Commit** → `git add server/snapshots.ts server/services/review.ts tests/snapshots.test.ts tests/review-service.test.ts && git commit -m "feat: add per-day review snapshot store"`

---

### Task 7: Board service（模块隔离 + 缓存）+ HTTP API + 服务入口

**Files:**
- Create: `server/services/board.ts`, `server/app.ts`, `server/index.ts`
- Test: `tests/board.test.ts`, `tests/app.test.ts`

**Interfaces / Produces:**

```ts
// server/services/board.ts
export interface BoardService {
  today(opts?: { date?: string; refresh?: boolean }): Promise<TodayData>;
  review(opts?: { date?: string; refresh?: boolean }): Promise<ReviewData>;
  weekly(opts?: { weekStart?: string; refresh?: boolean }): Promise<WeeklyData>;
}
export function createBoardService(deps: {
  timeZone: string; now: () => Date; dida: DidaSource; weread: WereadClient;
  flomo: FlomoSource; snapshots: ReviewSnapshotStore; cacheTtlMs?: number;
}): BoardService;

// server/app.ts
export function createApp(deps: { board: BoardService; config: AppConfig; staticDir?: string }): Hono;

// server/index.ts
// loadConfig + createBoardService(real deps) + createApp + serve({hostname:"127.0.0.1", port})
```

- 默认日期：`localDateOf(now().toISOString(), timeZone)`；默认 weekStart：`weekStartOf(那个 date)`。`today/review` 返回的 `date` 就是解析后的 date；无效 date 抛 `BadInputError`，路由转 400 JSON `{error}`。weekStart 必须是周一。
- **模块包装**：`async function wrap<T>(fn, now)`：成功 `{status:"ok",data,fetchedAt: now().toISOString()}`；`SourceError` → `{status:"error", message: err.message, retryable:true}`；其它错误 → 固定 `{status:"error", message:"这个模块暂时无法获取，请稍后再试。", retryable:true}`（不泄露 `err.message` / stack / token）。每个顶层模块各自 `try/catch`；`Promise.all` 后互不影响。
- **today**：`dida.listOpen()` → `classifyTodayTasks`，`dida.listCompleted(date,date)` 的列表拿 `completedCount`（或直接 `completedTasksOn(...).count`）；`weread.fetchWeek(weekStartOf(date))` → `buildReadingSummary`（today=date）；`loadOrCaptureReview({date, store, fetchMemos: () => flomo.getDailyReview(), now})`。
- **review**：`completedTasksOn(await dida.listCompleted(date,date), date, tz)`；reading 同 today；`notesToday = flomo.getMemosBetween(date,date)`；review 同 snapshot 读取（get daily review 已捕获就不重复）。
- **weekly**：`weekEnd = addDays(weekStart,6)`；`isCurrent = weekStart === weekStartOf(localDateOf(now, tz))`；`isComplete = weekEnd < localDateOf(now, tz)`；`dida.listCompleted(weekStart,weekEnd)` → weeklyTaskSummary（若 isComplete 再取上一周 `addDays(weekStart,-7)` 的 completed count 作为 previousCount，取不到就 null）；reading 的 `buildReadingSummary` 后，若 isComplete 再拉上一周 summary 填 `previousTotalSeconds`（失败则 null，不影响主结果）；notes = flomo.getMemosBetween(weekStart,weekEnd)。`previousCount` 非完整周为 null。
- **缓存**：内存 `Map`，key `today:<date>` / `review:<date>` / `weekly:<weekStart>`，TTL 默认 60_000ms；`refresh` 绕过缓存并回填。测试注入 `cacheTtlMs:0` 可关闭；或直接用默认 + 同一 now 验证第二次不重复调。
- **路由**（GET）：
  - `/api/health` → `{ok:true, configured:{weread: !!config.wereadKey, flomo: !!config.flomoToken, dida: true}}`
  - `/api/today`、`/api/review` → 可选 `date=YYYY-MM-DD`、`refresh=1`；200 JSON `TodayData` / `ReviewData`；无效参数 400。
  - `/api/weekly` → 可选 `weekStart=YYYY-MM-DD`（必须周一）、`refresh=1`；200 JSON `WeeklyData`。
  - Host 校验：不用 `localhost`/`127.0.0.1` 的 Host 返回 403；开发时 Vite proxy 的 changeOrigin 要把它变成 `127.0.0.1:4317`。
  - production 时 `createApp` 的 `staticDir` 挂 `@hono/node-server/serve-static`，非 `/api/*` fallback 到 `index.html`（SPA）；找不到 dist 时给出清楚 console 提示而不是崩。
- `server/index.ts`：创建 `loadConfig()`、真实 `dida/weread/flomo/snapshots` 依赖、`createBoardService`、`createApp`，`serve({fetch: app.fetch, hostname:"127.0.0.1", port: config.port})`；日志只打印 URL，不打印凭据。
- `server/index.ts` 的本地数据目录：`path.resolve(repoRoot, config.dataDir ?? "data")`；`DASHBOARD_DATA_DIR` 与其它变量一样走 `process.env` → 仓库 `.env` → `~/.env` 的配置优先级；测试和 demo 不写真实 `data/`。
- **注意**：日期边界的错误可能在多数实现里差 8 小时；Task 1/2 的测试已固定。

**Steps:**

- [ ] **Step 1: 写 `tests/board.test.ts`（fake dida/weread/flomo/snapshots + 固定 now）**
  - 全部 ok：today 三段结构正确，`date` = 固定今天；`2026-12-20`（周日）调 `weekly(weekStart: "2026-12-14")` 时 `isComplete === false`、`isCurrent === true`、`previousCount === null`（**周日当天仍是当前周**）。
  - dida.listOpen reject → `tasks.status === "error"`，`reading/review` 仍 ok；`error.message` 不含模拟的 `WEREAD_API_KEY=secret`。
  - 无任何数据（空数组）仍返回 ok，tasks: today []/overdue []/completedCount 0，reading 的 topBooks [] / compare null，review memos []。
  - 同日期连调两次 today 只让 dida.listOpen 调 1 次；第二次 `refresh:true` 会再调。
  - 周日调 today 的 weekStart 是周一；把 now 推到下周一 `2026-12-21` 再调同一 `weekly(weekStart: "2026-12-14")`，才 `isComplete === true`、`previousCount` 有值，且 `isCurrent === false`。周中（例如 12-16）同样 `isComplete === false`、`previousCount === null`。
- [ ] **Step 2: 写 `tests/app.test.ts`** using `app.request("http://localhost:4317/api/today?...")`
  - `/api/health` 返回 configured booleans；`/api/today` 默认 date 来自 board；`/api/weekly?weekStart=...` 传参；无效 date / 非周一 weekStart → 400；Host `evil.example` → 403；`?refresh=1` 传到 board 的 `refresh:true`。
- [ ] **Step 3: 跑测试 FAIL** → `npx vitest run tests/board.test.ts tests/app.test.ts`
- [ ] **Step 4: 实现 board / app / index 与 static fallback；跑 PASS + typecheck + `npm run build`。**
  - 手动：`npm run dev` 打开 `http://127.0.0.1:5173`（或 build 后 `npm start` 的 4317），`curl http://127.0.0.1:4317/api/health` 应 200。
- [ ] **Step 5: Commit** → `git add server/services/board.ts server/app.ts server/index.ts tests/board.test.ts tests/app.test.ts && git commit -m "feat: add board service, HTTP API and cache"`

---

### Task 8: 前端壳 + API client + 今天视图

**Files:**
- Create: `web/src/api.ts`, `web/src/lib/views.ts`, `web/src/components/ModulePanel.tsx`
- Create: `web/src/views/TodayView.tsx`, `web/src/components/{TaskRow,ReadingCard,ReviewSection}.tsx`
- Create: `web/src/styles.css`（把 `docs/prototype/index.html` 的 `:root` 变量与样式搬过来）
- Edit: `web/src/App.tsx`, `web/src/main.tsx`（Vite 入口）
- Test: `tests/web-api.test.ts`, `tests/view-routing.test.ts`, `tests/today-view.test.tsx`

**Interfaces / Produces:**

```ts
// web/src/lib/views.ts
export type ViewId = "today" | "review" | "weekly";
export function viewFromHash(hash: string): ViewId; // 未知 → "today"

// web/src/api.ts
export interface ApiClient {
  today(opts?: { refresh?: boolean; date?: string }): Promise<TodayData>;
  review(opts?: { refresh?: boolean; date?: string }): Promise<ReviewData>;
  weekly(opts?: { weekStart?: string; refresh?: boolean }): Promise<WeeklyData>;
}
export function createApiClient(fetchImpl?: typeof fetch): ApiClient;

// components
export function ModulePanel<T>(props: { mod: Module<T>; onRetry: () => void; children: (data: T) => React.ReactNode }): React.ReactElement;
```

- `createApiClient` 用相对 `/api/...`；`refresh=1` 只有当 opts.refresh 为 true 才拼；非 2xx 或 `!res.ok` 抛出带 API `error` 的 Error；JSON 解析失败也抛。
- App:
  - 读 `location.hash` 决定初始 view；点 tab 用 `history.replaceState(null,"", "#" + id)`，不整页刷新；`hashchange` / 浏览器前进也切；切 view 后 `window.scrollTo(0,0)`。
  - `today|review|weekly` 各调用对应 client；顶部三 tab 的 `aria-selected` 与 `role=tabpanel`/`hidden` 与原型一致；键盘 ← → Home End 可切。
  - 初次加载显示骨架（不必可点击）；请求失败显示一个页面级错误 + 重试；view 内部模块状态由 `ModulePanel` 显示「暂时无法获取 · 重试」。
  - 刷新按钮触发当前 view 的 `refresh:true`；保持之前数据可见时可用 aria-busy 标识。
  - 顶栏右侧显示「更新于 HH:mm」：取该 view 成功模块里最新的 `fetchedAt`（浏览器本地时间）；没有成功模块时显示「—」。
  - 空状态、用词与原型一致：「今天没有到期任务」「今天还没有完成的任务」「今天没有记 flomo」「今天还没读」「暂时无法获取 · 重试」。
- 今天视图：从 `TodayData.tasks` 渲染 today（先 overdue），`completedCount`，`reading` 卡（大数、近 7 天柱、今日、`compare`、`topBooks[0]`），`ReviewSection` 从 `review` 快照渲染。
- **列表上限**：`today` / `overdue` 列表默认先显示 5 条（一个 `capList(items, 5)` 纯函数），超出显示「还有 N 件 · 展开」；展开剩余后可收起，`completedCount` 仍显示总数。`ReviewView` 的 completedTasks 同样适用。
- **阅读卡文案**：`reading.compare` 只能渲染成「微信读书 · 日均较上期 ±x%」，**不得**出现「较上周」这类总时长对比字眼；`compare === null` 就不显示。
- **零值状态**：`reading.totalSeconds === 0` 时标题显示「本周还没开始读」，隐藏 0 值柱图与「读过 0 天」；不要只渲染一组 0。周报仍按自然周。
- **问候语**：原型里的「早上好」改成中性的「今天。」（回顾页「回看今天。」）；「今天」这个 Tab 全天都可用，不能写死某个时段的问候。
- `ReviewSection`: 默认显示前 3 条，按钮「展开全部 N 条」；点开后渲染全部并改「收起」；`aria-expanded`；每天同快照会自然一致。`contentHtml` 用 `dangerouslySetInnerHTML`（服务端已 sanitize）。`原文` 链接用 `memo.url`（http/https 才给 href，否则不可点文字）。
- 视觉严格跟 prototype 的：纸色 `--paper:#f4efe4`、`--surface:#fffdf7`、`--ink:#1e2721`、`--green:#2e5d49`、衬线大标题 `(clamp 52–86px)`、圆角 24px 卡片、标签胶囊、14–17px 正文；`prefers-reduced-motion` 关闭动画。
- 响应式沿用原型断点（约 980 / 820 / 580px）。

**Steps:**

- [ ] **Step 1: 写失败测试**
  - `viewFromHash("")`→today；`"#weekly"`→weekly；`"#nope"`→today。
  - `createApiClient(fakeFetch).today({refresh:true})` 断言 URL `/api/today?refresh=1`，返回解析后 JSON；`weekly({weekStart:"2026-12-14"})` 的 query 正确；fake 500 时 rejects，message 含服务端 `error`。
  - `TodayView` 渲染（`renderToStaticMarkup` 或 RTL）包含任务标题、badge 和 `今天要做`；空 `today` 显示「今天没有到期任务」且不崩；`tasks.status:"error"` 时出现 `暂时无法获取` + 重试，不出现 `undefined/NaN`；0 分钟用 `0 分钟` 不是 NaN。
  - **列表上限**：7 条 overdue 的 fixture 第一次只渲染 5 条 +「还有 2 件 · 展开」；点击后 7 条都可见。
  - **compare 标签**：fixture `compare: 0.24` 的渲染包含「微信读书 · 日均较上期」且不包含「较上周」。
  - **零值**：fixture `totalSeconds: 0` 的渲染包含「本周还没开始读」，不包含「读过 0 天」。
  - **问候语**：渲染结果不包含「早上好」；含中性的「今天。」。
- [ ] **Step 2: 跑测试 FAIL** → `npx vitest run tests/web-api.test.ts tests/view-routing.test.ts tests/today-view.test.tsx`
- [ ] **Step 3: 实现 API client、App、TodayView 与组件；CSS 从 prototype 搬过来**
- [ ] **Step 4: `npm test` PASS、`npm run typecheck` PASS、`npm run build` PASS；用浏览器手动走查今天视图和空 / 错状态**
- [ ] **Step 5: Commit** → `git add web/src tests/web-api.test.ts tests/view-routing.test.ts tests/today-view.test.tsx && git commit -m "feat: add dashboard shell and today view"`

---

### Task 9: 回顾视图

**Files:**
- Create: `web/src/views/ReviewView.tsx`
- Edit: `web/src/App.tsx`（接上 review tab），`web/src/components/TaskRow.tsx` 可加 completed 样式
- Test: `tests/review-view.test.tsx`

**Interfaces:**
- 复用 `ModulePanel` / `ReviewSection` / `formatDuration`。
- 渲染 `ReviewData`：`completedTasks`（标题、清单、HH:mm 完成时间、**优先级**；count；默认前 5 条，超出「还有 N 件 · 展开」）、`readingToday`（大号今日分钟；本周累计 + 已读天数 + **本周读得最多的一本**），`notesToday`（09:40 样式时间、正文、tags；空→「今天没有记 flomo」），`review`（与今天同一份快照）。
- 空状态文案：「今天还没有完成的任务」「今天没有记 flomo」。
- **零值**：`readingToday.totalSeconds === 0` 时与「今天」视图共用同一条规则：显示「本周还没开始读」，不显示「已读 0 天」/「0 分钟」。

**Steps:**

- [ ] **Step 1: 写失败测试**：用合成 ReviewData 渲染，断言 "今天完成" / "今天读了" / "今天记了" / 「早上翻到的那几段」文案；断言完成项时间 "14:30"、优先级例如「高」和「本周读得最多」；6 条 completed 时只显示 5 条 +「还有 1 件 · 展开」；`notesToday: []` 显示空状态；`completedTasks.status:"error"` 时只那块显示错误，别的仍在。
- 零值：`readingToday.totalSeconds === 0` 的 fixture 出现「本周还没开始读」，不出现「已读 0 天」。
- [ ] **Step 2: FAIL** → `npx vitest run tests/review-view.test.tsx`
- [ ] **Step 3: 实现** + App 接线
- [ ] **Step 4: PASS + typecheck + build + 手动走查 / 对比 `docs/prototype/screenshots/review-1440.png`**
- [ ] **Step 5: Commit** → `git add web/src/views/ReviewView.tsx web/src/App.tsx tests/review-view.test.tsx && git commit -m "feat: add daily review view"`

---

### Task 10: 周报视图

**Files:**
- Create: `web/src/views/WeeklyView.tsx`, `web/src/lib/date.ts`（前端日期加减/ISO 周起点）
- Edit: `web/src/App.tsx`，必要时 `web/src/styles.css`
- Test: `tests/weekly-view.test.tsx`, `tests/web-date.test.ts`

**Interfaces:**
- `web/src/lib/date.ts`: `addDays(date: string, days: number): string` 与 `weekStartOf(date: string): string` 的纯前端版本（不依赖服务器时区，只做 YYYY-MM-DD 的 UTC 数学）。
- `WeeklyView` props 包含 `weekStart?: string`、`onWeekChange: (weekStart:string)=>void`（或等价）；根据 `WeeklyData.isCurrent` 决定「下一周」禁用。
- 展示：四个 stat cards（完成任务 / 阅读时长 / 阅读天数 / 随手记）；阅读每日柱图（7 天，0 值低线）；**按天完成任务柱图**（用 `byDay`，7 天，0 值低线）；`topBooks` 最多三本（书名/作者/分钟；封面用书名首字 `Array.from(title.trim())[0]` + 色块占位，**不要 `<img>`、不要 cover URL、不要进度条**）；`byProject` 的分布条 + legend；每周 flomo 笔记；`isComplete=false` 时标题区显示「截至 MM-DD」且不显示本地周同比；`isComplete=true` 时显示与上一完整周的对比（任务用 previousCount，阅读用 previousTotalSeconds，`previousTotalSeconds===0` 时不能除零 → show "—"）。
- `reading.compare` 不为 null 时按「微信读书 · 日均较上期 ±x%」单独标注（它是微信读书的日均口径），不能把它当作本地周同比。
- 切换周：`prevWeek = addDays(currentWeekStart,-7)`；`nextWeek=addDays(currentWeekStart,7)`，只有当前不是 `isCurrent` 才能点下一周。切换时用 `refresh:false`；UI 保留 loading 状态。
- 所有对比都不能显示 `NaN` / `Infinity`；没有数据或分母为 0 时显示 `—` 或隐藏；当前周的本地周同比一律不显示。

**Steps:**

- [ ] **Step 1: 写失败测试**
  - `addDays("2026-12-31",1)==="2027-01-01"`；`weekStartOf("2026-12-20")==="2026-12-14"`（用 UTC 数学，不受机器时区影响）。
  - WeeklyView fixture：出现「这一周，读了多久」「读得最多的三本」、`198 分钟` 的汇总、书名；**按天任务柱图**渲染 7 列（`byDay`）；`isComplete:false` 时出现「截至」且不出现本地总时长 `较上一完整周` 数字，`compare:0.24` 的文案必须含「微信读书 · 日均较上期」而不是「较上周」；点击「上一周」以 `2026-12-07` 调 `onWeekChange`；`isCurrent:true` 时「下一周」禁用；`previousTotalSeconds:0` 时不出现 `Infinity/NaN`。
- [ ] **Step 2: FAIL** → `npx vitest run tests/weekly-view.test.tsx tests/web-date.test.ts`
- [ ] **Step 3: 实现 WeeklyView + App 接线**
- [ ] **Step 4: PASS + typecheck + build + 手动走查对比 `docs/prototype/screenshots/weekly-1440.png`**
- [ ] **Step 5: Commit** → `git add web/src/views/WeeklyView.tsx web/src/lib/date.ts web/src/App.tsx tests/weekly-view.test.tsx tests/web-date.test.ts && git commit -m "feat: add weekly report view"`

---

### Task 11: demo 模式、README、CI 与端到端验收

**Files:**
- Create: `fixtures/demo/today.json`, `fixtures/demo/review.json`, `fixtures/demo/weekly.json`, `fixtures/demo/weekly-prev.json`（API 形状的合成数据，来自原型）
- Create: `server/demo.ts`（`createDemoBoardService()` 读 fixture）
- Edit: `server/index.ts`（`DASHBOARD_DEMO=1` 时不创建真实适配器，用 demo BoardService）
- Edit: `package.json`（`dev:demo`：`cross-env DASHBOARD_DEMO=1 ...`）
- Create: `.github/workflows/ci.yml`, `.nvmrc`（26），重写 `README.md`
- Test: `tests/demo.test.ts`

**Steps:**

- [ ] **Step 1: 写失败测试**：`createDemoBoardService()` 的 `today()` 返回 synthetic `TodayData`；不读 env、不调用 dida/flomo/weread；`GET /api/today` 在 demo app 下 200。
- [ ] **Step 2: FAIL → 实现 demo service / fixtures / npm script**
- [ ] **Step 3: README 更新**（公开给别人的，要具体可跑）
  - 项目是什么 + 截图（引用 `docs/prototype/screenshots/*.png` 或下一步截图）
  - Requirements: Node 26, npm, dida CLI (`npm i -g @suibiji/dida-cli && dida auth login`), `WEREAD_API_KEY`, `flomo_mcp_token`
  - 快速开始：`npm install` → `cp .env.example .env` 填 key → `npm run dev` → http://127.0.0.1:5173（或者 build/start 的 4317）
  - `npm run dev:demo` 不需要任何账号
  - env table、scripts、architecture 简短图、隐私/安全说明
  - 链接：design、plan、data-sources、prototype、LICENSE (MIT)
  - 「状态」要真实：实现已按计划完成（如果确实完成了）。
- [ ] **Step 4: CI**：`.github/workflows/ci.yml` on push/pull_request → setup-node 26 cache npm → npm ci → npm run typecheck → npm test → npm run build。
- [ ] **Step 5: 最终验收 / 清理**
  - `npm test -- --reporter=dot`, `npm run typecheck`, `npm run build` all PASS。
  - 手动浏览器走查（或截图检查）三个 tab 的 normal/empty/error 状态；截图输出放到 docs 时确认是 demo 数据。
  - `git status --short` 无未跟踪（除忽略）；`git ls-files | grep -E '\.env|data/'` 为空；`grep -R "WEREAD_API_KEY\|flomo_mcp_token"` 只在 `.env.example` / docs 中有空键名。
  - 扫描所有提交的 author 都是 GitHub noreply（`git log --format='%an <%ae>'`），无真实邮箱；`git log --all --oneline` 只有本计划之后的干净提交，没有旧历史。
  - `npm run dev:demo` 起后 curl `/api/health` 能服务。 
- [ ] **Step 6: Commit** → `git add ... && git commit -m "docs: add demo mode, README and CI"`

---

## Execution notes

- 本地仓库已经重建为干净历史：**不要**再引入任何个人数据、真实笔记文本、真实任务名、真实统计数字或旧 git 历史。`docs/data-sources.md` 只留通用接口说明。
- 提交作者已设为账号的 GitHub noreply（`39399368+FightingBoom@users.noreply.github.com`；账号设置里给出的那个）。公开前仍按 spec §10 的检查单再扫一遍。
- 每个 Task 的 commit message 仅作建议；真正要以 `git add` 具体列出的文件为准，避免把 `data/` / `.env` / screenshots 以外的临时文件 commit 进去。
- 如果某一步的测试先 PASS，说明写测试前已经实现 — 回去把实现删掉重走 TDD，或至少确认断言真的会失败。
- 完成后先给对方（和另一个审核 agent）看：设计 → 原型 → 本计划 → 实现 diff。不要自行开始执行；等用户选择执行方式并确认本计划。
