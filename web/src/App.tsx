import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ReviewData, TodayData, WeeklyData } from "../../shared/types";
import { createApiClient } from "./api";
import { latestFetchedAt, fetchedHm } from "./lib/presentation";
import { VIEW_IDS, viewFromHash, type ViewId } from "./lib/views";
import { ReviewView } from "./views/ReviewView";
import { TodayView } from "./views/TodayView";
import { WeeklyView } from "./views/WeeklyView";

const TABS: Array<{ id: ViewId; label: string }> = [
  { id: "today", label: "今天" },
  { id: "review", label: "回顾" },
  { id: "weekly", label: "周报" },
];

const api = createApiClient();

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect width="36" height="36" rx="18" fill="#1e2721" />
      <path d="M18 9v4M10 12.6l2.7 2.7M26 12.6l-2.7 2.7" stroke="#f4efe4" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M11.2 22a6.8 6.8 0 0 1 13.6 0" stroke="#f4efe4" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M8 22h20" stroke="#f4efe4" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20 11a8.1 8.1 0 1 1-2.35-5.7M20 4v7h-7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function modulesOf(data: TodayData | ReviewData | WeeklyData | null) {
  if (!data) return [];
  if ("review" in data && "date" in data) {
    if ("completedTasks" in data) return [data.completedTasks, data.readingToday, data.notesToday, data.review];
    return [data.tasks, data.reading, data.review];
  }
  if ("weekStart" in data) return [data.tasks, data.reading, data.notes];
  return [];
}

export default function App() {
  const [view, setView] = useState<ViewId>(() => viewFromHash(window.location.hash));
  const [weeklyWeekStart, setWeeklyWeekStart] = useState<string | undefined>(undefined);
  const [data, setData] = useState<TodayData | ReviewData | WeeklyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshSeq, setRefreshSeq] = useState(0);
  const lastRefreshSeq = useRef(0);

  function scrollTop() {
    try {
      window.scrollTo(0, 0);
    } catch {
      // jsdom does not implement scrollTo
    }
  }

  function selectView(next: ViewId) {
    if (next === view) {
      if (next === "weekly" && weeklyWeekStart !== undefined) {
        setData(null);
        setWeeklyWeekStart(undefined);
      }
      scrollTop();
      return;
    }
    setData(null);
    setError(null);
    if (next === "weekly") setWeeklyWeekStart(undefined);
    setView(next);
    window.history.replaceState(null, "", `#${next}`);
    scrollTop();
  }

  function changeWeek(weekStart: string) {
    setData(null);
    setError(null);
    setWeeklyWeekStart(weekStart);
    scrollTop();
  }

  function reload() {
    setRefreshSeq((value) => value + 1);
  }

  useEffect(() => {
    function onHashChange() {
      const hashId = window.location.hash.slice(1);
      // Fragment links such as the skip link (#main) must not masquerade as
      // an unknown view and throw the user back to Today.
      if (!(VIEW_IDS as readonly string[]).includes(hashId)) return;
      const next = hashId as ViewId;
      setData(null);
      setError(null);
      if (next === "weekly") setWeeklyWeekStart(undefined);
      setView(next);
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    document.title = `${TABS.find((tab) => tab.id === view)?.label ?? "看板"} · 个人看板`;
  }, [view]);

  useEffect(() => {
    let cancelled = false;
    const force = refreshSeq !== lastRefreshSeq.current;
    lastRefreshSeq.current = refreshSeq;
    setLoading(true);
    setError(null);

    const load = async () => {
      try {
        if (view === "today") {
          const next = await api.today({ refresh: force });
          if (!cancelled) setData(next);
        } else if (view === "review") {
          const next = await api.review({ refresh: force });
          if (!cancelled) setData(next);
        } else {
          const next = await api.weekly({ weekStart: weeklyWeekStart, refresh: force });
          if (!cancelled) setData(next);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "请求失败，请稍后再试。");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [view, weeklyWeekStart, refreshSeq]);

  const latest = latestFetchedAt(modulesOf(data) as Array<{ fetchedAt?: string }>);

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = VIEW_IDS.indexOf(view);
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (current + 1) % VIEW_IDS.length;
    else if (event.key === "ArrowLeft") nextIndex = (current - 1 + VIEW_IDS.length) % VIEW_IDS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = VIEW_IDS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = VIEW_IDS[nextIndex];
    selectView(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        跳到内容
      </a>
      <header className="topbar">
        <a
          className="brand"
          href="#today"
          aria-label="个人看板，回到今天"
          onClick={(event) => {
            event.preventDefault();
            selectView("today");
          }}
        >
          <BrandMark />
          <span className="brand-copy">
            <span className="brand-name">一天</span>
            <span className="brand-tag">PERSONAL DASHBOARD</span>
          </span>
        </a>

        <nav className="tabs" role="tablist" aria-label="看板视图" onKeyDown={onTabKeyDown}>
          {TABS.map((tab) => (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              className={`tab${view === tab.id ? " is-active" : ""}`}
              role="tab"
              type="button"
              aria-selected={view === tab.id}
              aria-controls={`view-${tab.id}`}
              tabIndex={view === tab.id ? 0 : -1}
              onClick={() => selectView(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="topmeta">
          <span className="last-updated" id="lastUpdated">
            更新于 {latest ? fetchedHm(latest) : "—"}
          </span>
          <button
            className={`refresh-btn${loading ? " is-spinning" : ""}`}
            type="button"
            aria-label="刷新看板"
            onClick={reload}
            disabled={loading}
          >
            <RefreshIcon />
            <span>刷新</span>
          </button>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        {view === "today" && (
          <TodayView
            data={data as TodayData | null}
            loading={loading}
            error={error}
            onRetry={reload}
            onNavigate={selectView}
          />
        )}
        {view === "review" && (
          <ReviewView
            data={data as ReviewData | null}
            loading={loading}
            error={error}
            onRetry={reload}
            onNavigate={selectView}
          />
        )}
        {view === "weekly" && (
          <WeeklyView
            data={data as WeeklyData | null}
            loading={loading}
            error={error}
            onRetry={reload}
            onNavigate={selectView}
            onWeekChange={changeWeek}
          />
        )}
      </main>

      <footer className="site-footer">
        <span>
          <b>个人看板</b> · 只读 · 本地运行 · 所有数据都会留在本机
        </span>
        <span>滴答清单 · flomo · 微信读书</span>
      </footer>
    </>
  );
}
