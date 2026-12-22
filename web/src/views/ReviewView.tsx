import type { ReactNode } from "react";
import { formatDuration } from "../../../shared/format";
import type { ReviewData } from "../../../shared/types";
import { ModulePanel } from "../components/ModulePanel";
import { ReviewSection } from "../components/ReviewSection";
import { CappedTaskList } from "../components/TaskRow";
import { InlineError, ViewError, ViewSkeleton } from "../components/ViewStates";
import { chineseDate, localHm } from "../lib/presentation";
import type { ViewProps } from "../lib/view-props";

function MoonArt() {
  return (
    <svg className="hero-art" viewBox="0 0 196 162" fill="none" aria-hidden="true">
      <path d="M115 28a43 43 0 1 0 34 68 37 37 0 0 1-34-68Z" fill="#e9ddb6" />
      <circle cx="44" cy="47" r="2" fill="#b5a276" />
      <circle cx="65" cy="27" r="1.5" fill="#b5a276" />
      <circle cx="31" cy="82" r="1.5" fill="#b5a276" />
      <path d="M20 122c23-13 39-13 59-1 17 11 33 10 52 0 14-7 27-8 45-2" stroke="#a7b7a4" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M0 138h196" stroke="#8e9f90" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M50 99c8-8 18-8 26 0M76 99c8-8 18-8 26 0" stroke="#8e9f90" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ReviewView({
  data,
  loading,
  error,
  onRetry,
  onNavigate,
}: ViewProps<ReviewData>) {
  if (loading && !data) return <ViewSkeleton />;
  if (error && !data) return <ViewError message={error} onRetry={onRetry} />;
  if (!data) return null;

  const doneCount = data.completedTasks.status === "ok" ? data.completedTasks.data.count : null;
  const readingSeconds =
    data.readingToday.status === "ok" ? data.readingToday.data.todaySeconds : null;
  const notesCount = data.notesToday.status === "ok" ? data.notesToday.data.length : null;

  const lede: ReactNode[] = [];
  if (doneCount !== null) {
    lede.push(
      <span key="done">
        今天完成了 <strong>{doneCount}</strong> 件事
      </span>,
    );
  }
  if (readingSeconds !== null) {
    lede.push(
      <span key="reading">
        {readingSeconds > 0 ? (
          <>
            读了 <strong>{formatDuration(readingSeconds)}</strong>
          </>
        ) : (
          "今天还没读"
        )}
      </span>,
    );
  }
  if (notesCount !== null) {
    lede.push(
      <span key="notes">
        记下 <strong>{notesCount}</strong> 条想法
      </span>,
    );
  }

  return (
    <section
      className="view"
      id="view-review"
      role="tabpanel"
      aria-labelledby="tab-review"
    >
      {error && <InlineError message={error} onRetry={onRetry} />}
      <header className="hero">
        <div>
          <p className="eyebrow">{chineseDate(data.date)} · 夜</p>
          <h1>回看今天。</h1>
          <p className="hero-lede">{lede.length > 0 ? lede.flatMap((part, i) => (i > 0 ? ["，", part] : [part])).concat("。") : "今天的回顾暂时还没有内容。"}</p>
        </div>
        <MoonArt />
      </header>

      <div className="review-layout">
        <section className="card done-card" aria-labelledby="done-heading" data-list-scope>
          <div className="card-head">
            <div>
              <p className="kicker">滴答清单</p>
              <h2 id="done-heading">今天完成</h2>
            </div>
            {data.completedTasks.status === "ok" && (
              <span className="badge badge-green">{data.completedTasks.data.count} 件</span>
            )}
          </div>

          <ModulePanel mod={data.completedTasks} onRetry={onRetry}>
            {(completed) =>
              completed.tasks.length > 0 ? (
                <CappedTaskList tasks={completed.tasks} variant="done" />
              ) : (
                <p className="list-empty">今天还没有完成的任务</p>
              )
            }
          </ModulePanel>

          <div className="task-footnote">
            <span>按完成时间排序 · 滴答清单</span>
            <button className="text-btn" type="button" onClick={() => onNavigate("weekly")}>
              看看这一周 →
            </button>
          </div>
        </section>

        <div className="review-side">
          <section className="card today-read-card" aria-labelledby="today-read-heading">
            <p className="kicker">微信读书</p>
            <h2 id="today-read-heading">今天读了</h2>
            <ModulePanel mod={data.readingToday} onRetry={onRetry}>
              {(reading) =>
                reading.totalSeconds === 0 ? (
                  <>
                    <p className="today-read-zero">今天还没读</p>
                    <p className="today-read-zero-meta">本周还没开始读</p>
                  </>
                ) : (
                  <>
                    {reading.todaySeconds > 0 ? (
                      <p className="today-read-number">
                        {Math.floor(reading.todaySeconds / 60)}
                        <small>分钟</small>
                      </p>
                    ) : (
                      <p className="today-read-zero">今天还没读</p>
                    )}
                    <p className="today-read-meta">
                      本周 {formatDuration(reading.totalSeconds)} · 已读 {reading.readDays} 天
                    </p>
                    {reading.topBooks[0] && (
                      <p className="today-read-topbook">
                        本周读得最多 <b>《{reading.topBooks[0].title}》</b>
                      </p>
                    )}
                    {reading.todaySeconds > 0 && (
                      <>
                        <div className="read-share" aria-hidden="true">
                          <span
                            style={{
                              width: `${Math.min(100, Math.round((reading.todaySeconds / reading.totalSeconds) * 100))}%`,
                            }}
                          />
                        </div>
                        <p className="read-share-caption">
                          今天占本周阅读时长的{" "}
                          {Math.round((reading.todaySeconds / reading.totalSeconds) * 100)}%
                        </p>
                      </>
                    )}
                  </>
                )
              }
            </ModulePanel>
          </section>

          <section className="card notes-card" aria-labelledby="notes-heading">
            <div className="card-head">
              <div>
                <p className="kicker">flomo</p>
                <h2 id="notes-heading">今天记了</h2>
              </div>
              {data.notesToday.status === "ok" && (
                <span className="badge badge-green">{data.notesToday.data.length} 条</span>
              )}
            </div>
            <ModulePanel mod={data.notesToday} onRetry={onRetry}>
              {(notes) =>
                notes.length === 0 ? (
                  <p className="list-empty">今天没有记 flomo</p>
                ) : (
                  <div className="note-list">
                    {notes.map((note) => (
                      <article className="note-item" key={note.id}>
                        <div className="note-topline">
                          <span>{localHm(note.createdAt)}</span>
                          <span>{note.tags.map((tag) => `#${tag}`).join(" ")}</span>
                        </div>
                        <p
                          className="note-body"
                          dangerouslySetInnerHTML={{ __html: note.contentHtml }}
                        />
                      </article>
                    ))}
                  </div>
                )
              }
            </ModulePanel>
          </section>
        </div>
      </div>

      <ReviewSection
        mod={data.review}
        onRetry={onRetry}
        headingId="evening-review-heading"
        heading="早上翻到的那几段，再看一眼"
        kicker="flomo · 今日回顾"
        metaLine="和今天早上是同一份快照"
      />
    </section>
  );
}
