import type { CSSProperties } from "react";
import { formatDuration } from "../../../shared/format";
import type { ReadingSummary, Task, WeeklyData } from "../../../shared/types";
import { ModulePanel } from "../components/ModulePanel";
import { InlineError, ViewError, ViewSkeleton } from "../components/ViewStates";
import { addDays, weekStartOf } from "../lib/date";
import { WEEKDAY_LONG, pctText } from "../lib/presentation";
import type { ViewProps } from "../lib/view-props";

const COVER_COLORS = [
  { bg: "#dce7d6", ink: "#325846" },
  { bg: "#efe4cd", ink: "#775c2d" },
  { bg: "#e6dfed", ink: "#5d4a72" },
];

function mdNum(date: string): string {
  return `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`;
}

function dateCn(date: string): string {
  return `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8, 10))} 日`;
}

function weekDayOf(iso: string): string {
  const day = new Date(iso).getDay(); // Sunday = 0
  return WEEKDAY_LONG[(day + 6) % 7];
}

function taskFoot(data: WeeklyData, taskData: { count: number; byDay: number[]; previousCount: number | null }): string {
  const maxTask = Math.max(0, ...taskData.byDay);
  if (data.isComplete && taskData.previousCount !== null) {
    const diff = taskData.count - taskData.previousCount;
    return `较上一完整周 ${diff >= 0 ? "+" : ""}${diff} 件 · 单日最多 ${maxTask} 件`;
  }
  return `截至今天 · 单日最多 ${maxTask} 件`;
}

function taskLogText(task: Task): string {
  return task.title;
}

function weekLabel(data: WeeklyData): string {
  if (data.isCurrent) return "这一周";
  const weeksAgo = Math.round(
    (Date.parse(weekStartOf(data.todayDate)) - Date.parse(data.weekStart)) / (7 * 86_400_000),
  );
  if (weeksAgo === 1) return "上一周";
  if (weeksAgo > 1) return `${weeksAgo} 周前`;
  return "这一周";
}

function WeeklyReadingBars({ reading }: { reading: ReadingSummary }) {
  const max = Math.max(1, ...reading.daily.map((d) => d.seconds));
  const peak = reading.daily.findIndex((d) => d.seconds === max);
  return (
    <div
      className="week-bars"
      role="img"
      aria-label={`每日阅读分钟数：${reading.daily
        .map((day, i) => `${WEEKDAY_LONG[i]} ${Math.round(day.seconds / 60)}`)
        .join("，")}`}
    >
      {reading.daily.map((day, i) => {
        const minutes = Math.round(day.seconds / 60);
        const isZero = day.seconds === 0;
        return (
          <div
            key={day.date}
            className={`wb-col${isZero ? " is-zero" : ""}${!isZero && i === peak ? " is-peak" : ""}`}
            title={`${WEEKDAY_LONG[i]} · ${isZero ? "没有阅读" : `${minutes} 分钟`}`}
          >
            <span className="wb-val">{minutes}</span>
            <div className="wb-track">
              <span
                className="wb-bar"
                style={isZero ? undefined : { height: `${Math.round((day.seconds / max) * 100)}%` }}
              />
            </div>
            <span className="wb-day">{WEEKDAY_LONG[i]}</span>
          </div>
        );
      })}
    </div>
  );
}

function WeeklyTaskBars({ byDay }: { byDay: number[] }) {
  const max = Math.max(1, ...byDay);
  const peak = byDay.findIndex((n) => n === max);
  return (
    <div
      className="task-bars"
      role="img"
      aria-label={`每天完成任务数：${byDay
        .map((n, i) => `${WEEKDAY_LONG[i]} ${n}`)
        .join("，")}`}
    >
      {byDay.map((n, i) => {
        const isZero = n === 0;
        return (
          <div
            key={i}
            className={`tb-col${isZero ? " is-zero" : ""}${!isZero && i === peak ? " is-peak" : ""}`}
          >
            <span className="tb-val">{n}</span>
            <div className="tb-track">
              <span
                className="tb-bar"
                style={isZero ? undefined : { height: `${Math.round((n / max) * 100)}%` }}
              />
            </div>
            <span className="tb-day">{["一", "二", "三", "四", "五", "六", "日"][i]}</span>
          </div>
        );
      })}
    </div>
  );
}

export function WeeklyView({
  data,
  loading,
  error,
  onRetry,
  onWeekChange,
}: ViewProps<WeeklyData> & { onWeekChange: (weekStart: string) => void }) {
  if (loading && !data) return <ViewSkeleton />;
  if (error && !data) return <ViewError message={error} onRetry={onRetry} />;
  if (!data) return null;

  const taskData = data.tasks.status === "ok" ? data.tasks.data : null;
  const readingData = data.reading.status === "ok" ? data.reading.data : null;
  const notesData = data.notes.status === "ok" ? data.notes.data : null;

  const maxTask = taskData ? Math.max(0, ...taskData.byDay) : 0;
  const maxReadMin = readingData
    ? Math.max(0, ...readingData.daily.map((day) => Math.round(day.seconds / 60)))
    : 0;
  const avgMinutes = readingData ? Math.round(readingData.dayAverageSeconds / 60) : 0;
  const readLongestDay = readingData
    ? readingData.daily.reduce(
        (best, day) => (day.seconds > best.seconds ? day : best),
        readingData.daily[0],
      )
    : null;
  const readLongestDayIndex = readingData && readLongestDay
    ? readingData.daily.indexOf(readLongestDay)
    : 0;

  const wereadCompare = readingData?.compare ?? null;
  const hasLocalCompare =
    data.isComplete &&
    readingData?.previousTotalSeconds !== null &&
    readingData?.previousTotalSeconds !== undefined;
  const localReadingCompare =
    hasLocalCompare && readingData && readingData.previousTotalSeconds! > 0
      ? (readingData.totalSeconds - readingData.previousTotalSeconds!) /
        readingData.previousTotalSeconds!
      : null;

  const ledeParts: string[] = [];
  if (taskData) ledeParts.push(`完成了 ${taskData.count} 件事`);
  if (readingData) ledeParts.push(`读了 ${formatDuration(readingData.totalSeconds)}`);
  const weekTitle = weekLabel(data);

  return (
    <section className="view" id="view-weekly" role="tabpanel" aria-labelledby="tab-weekly">
      {error && <InlineError message={error} onRetry={onRetry} />}
      <header className="hero">
        <div>
          <p className="eyebrow">
            {data.isComplete ? "周报 · 完整周" : `本周周报 · 截至 ${data.todayDate.slice(5)}`}
          </p>
          <h1>{weekTitle}。</h1>
          <p className="hero-lede">
            {ledeParts.length > 0 ? `${ledeParts.join("，")}。` : `${weekTitle}的数据暂时没有全部拿到。`}
          </p>
        </div>
        <div className="week-side">
          <p className="week-range">
            {mdNum(data.weekStart)} <span>—</span> {mdNum(data.weekEnd)}
          </p>
          <div className="week-nav" aria-label="切换周">
            <button
              className="week-btn"
              type="button"
              onClick={() => onWeekChange(addDays(data.weekStart, -7))}
            >
              ← 上一周
            </button>
            <button
              className="week-btn"
              type="button"
              disabled={data.isCurrent}
              onClick={() => onWeekChange(addDays(data.weekStart, 7))}
            >
              下一周 →
            </button>
          </div>
          <p className="week-state">
            {dateCn(data.weekStart)} — {dateCn(data.weekEnd)} ·{" "}
            {data.isComplete ? "完整周 · 已结束" : "本周尚未结束"}
          </p>
        </div>
      </header>

      <div className="week-stats" aria-label="周报数字摘要">
        <div className="week-stat">
          <span className="stat-label">完成任务</span>
          <span className="stat-value">{taskData ? <>{taskData.count} <small>件</small></> : "—"}</span>
          <span className="stat-foot">{taskData ? taskFoot(data, taskData) : "暂时无法获取"}</span>
        </div>
        <div className="week-stat">
          <span className="stat-label">阅读时长</span>
          <span className="stat-value">{readingData ? formatDuration(readingData.totalSeconds) : "—"}</span>
          <span className="stat-foot">{readingData ? `日均 ${avgMinutes} 分钟` : "暂时无法获取"}</span>
        </div>
        <div className="week-stat">
          <span className="stat-label">阅读天数</span>
          <span className="stat-value">{readingData ? <>{readingData.readDays} <small>/ 7 天</small></> : "—"}</span>
          <span className="stat-foot">
            {readingData ? `最长的一天 ${maxReadMin} 分钟` : "暂时无法获取"}
          </span>
        </div>
        <div className="week-stat">
          <span className="stat-label">随手记</span>
          <span className="stat-value">{notesData ? <>{notesData.count} <small>条</small></> : "—"}</span>
          <span className="stat-foot">
            {notesData
              ? `分布在 ${new Set(notesData.memos.map((m) => m.createdAt.slice(0, 10))).size} 天里`
              : "暂时无法获取"}
          </span>
        </div>
      </div>

      <div className="weekly-grid">
        <section className="card chart-card" aria-labelledby="week-chart-heading">
          <ModulePanel mod={data.reading} onRetry={onRetry}>
            {(reading) => (
              <>
                <div className="card-head">
                  <div>
                    <p className="kicker">阅读 · 每天的节奏</p>
                    <h2 id="week-chart-heading">
                      {weekTitle}，读了多久
                    </h2>
                  </div>
                  <p className="section-meta">
                    总计 <b>{Math.round(reading.totalSeconds / 60)} 分钟</b>
                    <br />
                    日均 <b>{avgMinutes} 分钟</b>
                  </p>
                </div>
                <WeeklyReadingBars reading={reading} />
                <div className="chart-footline">
                  <span>
                    读得最久的是{" "}
                    <b>
                      {WEEKDAY_LONG[readLongestDayIndex]} · {maxReadMin} 分钟
                    </b>
                    。
                  </span>
                  {hasLocalCompare && (
                    <span>
                      总时长较上一完整周{" "}
                      {localReadingCompare === null ? (
                        "—"
                      ) : (
                        <span className={`trend ${localReadingCompare >= 0 ? "up" : "down"}`}>
                          {pctText(localReadingCompare)}
                        </span>
                      )}
                    </span>
                  )}
                  {wereadCompare !== null && (
                    <span className="wecompare">
                      微信读书 · 日均较上期{" "}
                      <span className={`trend ${wereadCompare >= 0 ? "up" : "down"}`}>
                        {pctText(wereadCompare)}
                      </span>
                    </span>
                  )}
                </div>
              </>
            )}
          </ModulePanel>
        </section>

        <section className="card books-card" aria-labelledby="books-heading">
          <ModulePanel mod={data.reading} onRetry={onRetry}>
            {(reading) => (
              <>
                <div className="card-head">
                  <div>
                    <p className="kicker">微信读书</p>
                    <h2 id="books-heading">读得最多的三本</h2>
                  </div>
                </div>
                <ol className="book-list">
                  {reading.topBooks.map((book, i) => (
                    <li className="book-item" key={`${book.title}-${i}`}>
                      <span className="book-index">0{i + 1}</span>
                      <span
                        className="book-cover"
                        style={{
                          "--cover-bg": COVER_COLORS[i % COVER_COLORS.length].bg,
                          "--cover-ink": COVER_COLORS[i % COVER_COLORS.length].ink,
                        } as CSSProperties}
                        aria-hidden="true"
                      >
                        {Array.from(book.title)[0] ?? "书"}
                      </span>
                      <div>
                        <p className="book-title">{book.title}</p>
                        <p className="book-author">{book.author}</p>
                      </div>
                      <span className="book-time">
                        {Math.round(book.seconds / 60)}
                        <small>分</small>
                      </span>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </ModulePanel>
        </section>

        <section className="card projects-card" aria-labelledby="projects-heading">
          <ModulePanel mod={data.tasks} onRetry={onRetry}>
            {(tasks) => (
              <>
                <div className="card-head">
                  <div>
                    <p className="kicker">滴答清单</p>
                    <h2 id="projects-heading">完成的 {tasks.count} 件事</h2>
                  </div>
                  <span className="badge badge-plain">
                    {data.isComplete && tasks.previousCount !== null
                      ? `较上一完整周 ${tasks.count - tasks.previousCount >= 0 ? "+" : ""}${tasks.count - tasks.previousCount}`
                      : "截至今天"}
                  </span>
                </div>
                <div className="task-rhythm">
                  <p className="task-rhythm-label">每天完成</p>
                  <WeeklyTaskBars byDay={tasks.byDay} />
                </div>
                <div
                  className="project-split"
                  role="img"
                  aria-label={`按清单分布：${tasks.byProject.map((p) => `${p.name} ${p.count} 件`).join("，")}`}
                >
                  {tasks.byProject.map((project) => (
                    <span
                      key={project.name}
                      style={{
                        width: `${tasks.count ? (project.count / tasks.count) * 100 : 0}%`,
                        background: project.color,
                      }}
                    />
                  ))}
                </div>
                <ul className="project-legend">
                  {tasks.byProject.map((project) => (
                    <li className="legend-row" key={project.name}>
                      <span className="legend-dot" style={{ background: project.color }} />
                      <span className="legend-name">{project.name}</span>
                      <span className="legend-count">
                        {project.count}{" "}
                        <small>{tasks.count ? Math.round((project.count / tasks.count) * 100) : 0}%</small>
                      </span>
                    </li>
                  ))}
                </ul>
                <details className="completed-details">
                  <summary>看看完成的 {tasks.count} 件事</summary>
                  <ul className="completed-list">
                    {tasks.tasks.map((task) => (
                      <li key={task.id}>{taskLogText(task)}</li>
                    ))}
                  </ul>
                </details>
              </>
            )}
          </ModulePanel>
        </section>

        <section className="card weekly-notes" aria-labelledby="week-notes-heading">
          <ModulePanel mod={data.notes} onRetry={onRetry}>
            {(notes) => (
              <>
                <div className="card-head">
                  <div>
                    <p className="kicker">flomo</p>
                    <h2 id="week-notes-heading">
                      {weekTitle}，记下的
                    </h2>
                  </div>
                  <span className="badge badge-plain">{notes.count} 条</span>
                </div>
                {notes.memos.length === 0 ? (
                  <p className="list-empty">还没有记 flomo。</p>
                ) : (
                  <ul className="week-note-list">
                    {notes.memos.slice(0, 5).map((memo) => (
                      <li className="week-note-item" key={memo.id}>
                        <span className="week-note-day">{weekDayOf(memo.createdAt)}</span>
                        <div>
                          <p
                            className="week-note-text"
                            dangerouslySetInnerHTML={{ __html: memo.contentHtml }}
                          />
                          <span className="week-note-meta">
                            {memo.tags.map((tag) => `#${tag}`).join(" ")}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </ModulePanel>
        </section>
      </div>
    </section>
  );
}
