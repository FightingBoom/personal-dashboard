import type { TodayData } from "../../../shared/types";
import { ModulePanel } from "../components/ModulePanel";
import { ReadingCard } from "../components/ReadingCard";
import { ReviewSection } from "../components/ReviewSection";
import { CappedTaskList } from "../components/TaskRow";
import { InlineError, ViewError, ViewSkeleton } from "../components/ViewStates";
import { chineseDate } from "../lib/presentation";
import type { ViewProps } from "../lib/view-props";

function SunArt() {
  return (
    <svg className="hero-art" viewBox="0 0 196 162" fill="none" aria-hidden="true">
      <circle cx="124" cy="74" r="37" fill="#f0dcb3" />
      <g stroke="#b48e51" strokeWidth="2" strokeLinecap="round" opacity=".7">
        <path d="M124 20v9" />
        <path d="M84 33l6 6" />
        <path d="M164 33l-6 6" />
        <path d="M68 69h10" />
        <path d="M172 69h10" />
      </g>
      <path d="M22 122c16-20 30-30 48-30 15 0 25 9 36 25 10 14 24 21 49 21H22v-16Z" fill="#c9d8c7" />
      <path d="M62 114c10-15 20-21 32-21 13 0 22 8 31 22 7 10 17 15 29 16" stroke="#86a28f" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M0 138h196" stroke="#6e8c7c" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M61 55c4-4 8-4 11 0M76 47c3-3 7-3 10 0" stroke="#7f9182" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function TodayView({
  data,
  loading,
  error,
  onRetry,
  onNavigate,
}: ViewProps<TodayData>) {
  if (loading && !data) return <ViewSkeleton />;
  if (error && !data) return <ViewError message={error} onRetry={onRetry} />;
  if (!data) return null;

  const tasks = data.tasks.status === "ok" ? data.tasks.data : null;

  return (
    <section
      className="view"
      id="view-today"
      role="tabpanel"
      aria-labelledby="tab-today"
    >
      {error && <InlineError message={error} onRetry={onRetry} />}
      <header className="hero">
        <div>
          <p className="eyebrow">{chineseDate(data.date)}</p>
          <h1>今天。</h1>
          {tasks ? (
            <p className="hero-lede">
              今天到期 <strong>{tasks.today.length}</strong> 件，还有{" "}
              <strong>{tasks.overdue.length}</strong> 件逾期。慢慢来。
            </p>
          ) : (
            <p className="hero-lede">今天的状态暂时有一部分没拿到。</p>
          )}
        </div>
        <SunArt />
      </header>

      <div className="today-layout">
        <section className="card task-card" aria-labelledby="task-heading">
          <div className="card-head">
            <div>
              <p className="kicker">滴答清单</p>
              <h2 id="task-heading">今天要做</h2>
            </div>
            {tasks && (
              <div className="badge-row" aria-label="任务统计">
                <span className="badge badge-rust">{tasks.overdue.length} 逾期</span>
                <span className="badge badge-plain">{tasks.today.length} 到期</span>
                <span className="badge badge-green">{tasks.completedCount} 已完成</span>
              </div>
            )}
          </div>

          <ModulePanel mod={data.tasks} onRetry={onRetry}>
            {(taskData) => (
              <>
                {taskData.overdue.length > 0 && (
                  <div className="task-group" data-list-scope>
                    <p className="group-head overdue">
                      <span className="group-dot" />
                      已逾期
                    </p>
                    <CappedTaskList tasks={taskData.overdue} variant="overdue" />
                  </div>
                )}

                <div className="task-group">
                  <p className="group-head">
                    <span className="group-dot" />
                    今天到期
                  </p>
                  {taskData.today.length > 0 ? (
                    <CappedTaskList tasks={taskData.today} variant="today" />
                  ) : (
                    <p className="list-empty">今天没有到期任务</p>
                  )}
                </div>

                <div className="task-footnote">
                  <span>
                    今天已完成 {taskData.completedCount} 件 · 还有{" "}
                    {taskData.today.length + taskData.overdue.length} 件未完成
                  </span>
                  <button className="text-btn" type="button" onClick={() => onNavigate("review")}>
                    去回顾看看 →
                  </button>
                </div>
              </>
            )}
          </ModulePanel>
        </section>

        <aside className="card reading-card" aria-labelledby="reading-heading">
          <ModulePanel mod={data.reading} onRetry={onRetry}>
            {(reading) => <ReadingCard reading={reading} date={data.date} />}
          </ModulePanel>
        </aside>
      </div>

      <ReviewSection
        mod={data.review}
        onRetry={onRetry}
        headingId="review-heading"
        heading="每日回顾"
        kicker="flomo"
        metaLine="今天挑出的旧笔记"
      />
    </section>
  );
}
