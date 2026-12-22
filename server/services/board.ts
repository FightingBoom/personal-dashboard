import type {
  Module,
  ReadingSummary,
  ReviewData,
  ReviewSnapshot,
  TodayData,
  WeeklyData,
  WeeklyTasks,
} from "../../shared/types";
import { buildReadingSummary } from "../domain/reading";
import { classifyTodayTasks, completedTasksOn, weeklyTaskSummary } from "../domain/tasks";
import { addDays, isDateOnly, localDateOf, weekStartOf } from "../domain/time";
import type { DidaSource } from "../sources/dida";
import { SourceError } from "../sources/errors";
import type { FlomoSource } from "../sources/flomo";
import type { WereadClient } from "../sources/weread";
import type { ReviewSnapshotStore } from "../snapshots";
import { loadOrCaptureReview } from "./review";

export class BadInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadInputError";
  }
}

export interface BoardService {
  today(opts?: { date?: string; refresh?: boolean }): Promise<TodayData>;
  review(opts?: { date?: string; refresh?: boolean }): Promise<ReviewData>;
  weekly(opts?: { weekStart?: string; refresh?: boolean }): Promise<WeeklyData>;
}

export interface BoardDeps {
  timeZone: string;
  now: () => Date;
  dida: DidaSource;
  weread: WereadClient;
  flomo: FlomoSource;
  snapshots: ReviewSnapshotStore;
  cacheTtlMs?: number;
}

function wrap<T>(fn: () => Promise<T>, now: () => Date): Promise<Module<T>> {
  return Promise.resolve()
    .then(fn)
    .then(
      (data) => ({ status: "ok" as const, data, fetchedAt: now().toISOString() }),
      (error: unknown) => ({
        status: "error" as const,
        message:
          error instanceof SourceError
            ? error.message
            : "这个模块暂时无法获取，请稍后再试。",
        retryable: true,
      }),
    );
}

export function createBoardService(deps: BoardDeps): BoardService {
  const { timeZone, now } = deps;
  const cacheTtlMs = deps.cacheTtlMs ?? 60_000;
  const cache = new Map<string, { expiresAt: number; value: unknown }>();

  function getCache<T>(key: string): T | undefined {
    if (cacheTtlMs <= 0) return undefined;
    const hit = cache.get(key);
    if (!hit) return undefined;
    if (Date.now() > hit.expiresAt) {
      cache.delete(key);
      return undefined;
    }
    return hit.value as T;
  }

  function putCache(key: string, value: unknown): void {
    if (cacheTtlMs <= 0) return;
    cache.set(key, { expiresAt: Date.now() + cacheTtlMs, value });
  }

  function getTodayDate(): string {
    return localDateOf(now().toISOString(), timeZone);
  }

  function validDateOrThrow(date: string): string {
    if (!isDateOnly(date)) throw new BadInputError("date 必须是 YYYY-MM-DD");
    return date;
  }

  function readReviewModule(date: string, refresh: boolean): Promise<Module<ReviewSnapshot>> {
    return wrap(
      () =>
        loadOrCaptureReview({
          date,
          store: deps.snapshots,
          fetchMemos: () => deps.flomo.getDailyReview(),
          now,
        }),
      now,
    );
  }

  function readingFor(date: string): Promise<Module<ReadingSummary>> {
    return wrap(async () => {
      const weekStart = weekStartOf(date);
      const raw = await deps.weread.fetchWeek(weekStart);
      return buildReadingSummary(raw, { weekStart, today: date, timeZone });
    }, now);
  }

  return {
    async today(opts = {}): Promise<TodayData> {
      const date = validDateOrThrow(opts.date ?? getTodayDate());
      const key = `today:${date}`;
      if (!opts.refresh) {
        const hit = getCache<TodayData>(key);
        if (hit) return hit;
      }

      const [tasks, reading, review] = await Promise.all([
        wrap(async () => {
          const [open, completedToday] = await Promise.all([
            deps.dida.listOpen(),
            deps.dida.listCompleted(date, date),
          ]);
          return classifyTodayTasks(
            [...open, ...completedToday],
            date,
            timeZone,
          );
        }, now),
        readingFor(date),
        readReviewModule(date, Boolean(opts.refresh)),
      ]);

      const data: TodayData = { date, tasks, reading, review };
      putCache(key, data);
      return data;
    },

    async review(opts = {}): Promise<ReviewData> {
      const date = validDateOrThrow(opts.date ?? getTodayDate());
      const key = `review:${date}`;
      if (!opts.refresh) {
        const hit = getCache<ReviewData>(key);
        if (hit) return hit;
      }

      const [completedTasks, readingToday, notesToday, review] = await Promise.all([
        wrap(async () => {
          const completed = await deps.dida.listCompleted(date, date);
          return completedTasksOn(completed, date, timeZone);
        }, now),
        readingFor(date),
        wrap(() => deps.flomo.getMemosBetween(date, date), now),
        readReviewModule(date, Boolean(opts.refresh)),
      ]);

      const data: ReviewData = { date, completedTasks, readingToday, notesToday, review };
      putCache(key, data);
      return data;
    },

    async weekly(opts = {}): Promise<WeeklyData> {
      const todayDate = getTodayDate();
      const weekStart = opts.weekStart ?? weekStartOf(todayDate);
      if (!isDateOnly(weekStart) || weekStartOf(weekStart) !== weekStart) {
        throw new BadInputError("weekStart 必须是某个周一（YYYY-MM-DD）");
      }
      const key = `weekly:${weekStart}`;
      if (!opts.refresh) {
        const hit = getCache<WeeklyData>(key);
        if (hit) return hit;
      }

      const weekEnd = addDays(weekStart, 6);
      const isComplete = weekEnd < todayDate;
      const isCurrent = weekStart === weekStartOf(todayDate);
      const previousStart = addDays(weekStart, -7);

      const [tasks, reading, notes] = await Promise.all([
        wrap<WeeklyTasks>(async () => {
          const completed = await deps.dida.listCompleted(weekStart, weekEnd);
          let previousCount: number | null = null;
          if (isComplete) {
            try {
              const previous = await deps.dida.listCompleted(
                previousStart,
                addDays(weekStart, -1),
              );
              previousCount = weeklyTaskSummary(previous, previousStart, timeZone, null).count;
            } catch {
              previousCount = null;
            }
          }
          return weeklyTaskSummary(completed, weekStart, timeZone, previousCount);
        }, now),
        wrap<ReadingSummary>(async () => {
          const raw = await deps.weread.fetchWeek(weekStart);
          const summary = buildReadingSummary(raw, {
            weekStart,
            today: todayDate,
            timeZone,
          });
          if (isComplete) {
            try {
              const previous = await deps.weread.fetchWeek(previousStart);
              summary.previousTotalSeconds = previous.totalReadTime;
            } catch {
              summary.previousTotalSeconds = null;
            }
          }
          return summary;
        }, now),
        wrap(async () => {
          const memos = await deps.flomo.getMemosBetween(weekStart, weekEnd);
          return { count: memos.length, memos };
        }, now),
      ]);

      const data: WeeklyData = {
        weekStart,
        weekEnd,
        todayDate,
        isComplete,
        isCurrent,
        tasks,
        reading,
        notes,
      };
      putCache(key, data);
      return data;
    },
  };
}
