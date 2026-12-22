import { describe, expect, it, vi } from "vitest";
import type { Memo, ReviewSnapshot, Task } from "../shared/types";
import { BadInputError, createBoardService } from "../server/services/board";
import type { ReviewSnapshotStore } from "../server/snapshots";
import type { DidaSource } from "../server/sources/dida";
import { SourceError } from "../server/sources/errors";
import type { FlomoSource } from "../server/sources/flomo";
import type { WereadClient } from "../server/sources/weread";
import type { WereadWeekDetail } from "../server/domain/reading";

const TZ = "Asia/Shanghai";

const memo: Memo = {
  id: "m1",
  contentHtml: "<p>old note</p>",
  tags: [],
  createdAt: "2025-01-01T00:00:00.000Z",
  updatedAt: "2025-01-01T00:00:00.000Z",
  url: null,
  wordCount: 2,
};

function makeTask(id: string, over: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    project: null,
    priority: 0,
    status: 0,
    dueAt: null,
    completedAt: null,
    isAllDay: false,
    ...over,
  };
}

function rawWeek(over: Partial<WereadWeekDetail> = {}): WereadWeekDetail {
  return {
    totalReadTime: 0,
    readDays: 0,
    dayAverageReadTime: 0,
    readTimes: {},
    readLongest: [],
    ...over,
  };
}

function memorySnapshots(): ReviewSnapshotStore & { map: Map<string, ReviewSnapshot> } {
  const map = new Map<string, ReviewSnapshot>();
  return {
    map,
    read: vi.fn(async (date: string) => map.get(date) ?? null),
    write: vi.fn(async (snapshot: ReviewSnapshot) => {
      map.set(snapshot.date, snapshot);
    }),
  };
}

function fakes(over: {
  now?: () => Date;
  dida?: Partial<DidaSource>;
  weread?: Partial<WereadClient>;
  flomo?: Partial<FlomoSource>;
} = {}) {
  const now = over.now ?? (() => new Date("2026-12-20T00:05:00.000Z"));
  const dida: DidaSource = {
    listOpen: vi.fn(async () => []),
    listCompleted: vi.fn(async () => []),
    ...over.dida,
  };
  const weread: WereadClient = {
    fetchWeek: vi.fn(async () => rawWeek()),
    ...over.weread,
  };
  const flomo: FlomoSource = {
    getDailyReview: vi.fn(async () => [memo]),
    getMemosBetween: vi.fn(async () => []),
    ...over.flomo,
  };
  const snapshots = memorySnapshots();
  return { now, dida, weread, flomo, snapshots };
}

describe("board service — today", () => {
  it("returns three ok modules for a normal day", async () => {
    const { now, dida, weread, flomo, snapshots } = fakes({
      dida: {
        listOpen: vi.fn(async () => [makeTask("due", { dueAt: "2026-12-20T02:00:00.000Z" })]),
        listCompleted: vi.fn(async () => [
          makeTask("done", { status: 2, completedAt: "2026-12-20T03:00:00.000Z" }),
        ]),
      },
      weread: {
        fetchWeek: vi.fn(async () => rawWeek({ totalReadTime: 60, readDays: 1 })),
      },
    });
    const board = createBoardService({
      timeZone: TZ,
      now,
      dida,
      weread,
      flomo,
      snapshots,
      cacheTtlMs: 0,
    });

    const data = await board.today();
    expect(data.date).toBe("2026-12-20");
    expect(data.tasks.status).toBe("ok");
    if (data.tasks.status === "ok") {
      expect(data.tasks.data.today.map((t) => t.id)).toEqual(["due"]);
      expect(data.tasks.data.completedCount).toBe(1);
    }
    expect(data.reading.status).toBe("ok");
    if (data.reading.status === "ok") expect(data.reading.data.totalSeconds).toBe(60);
    expect(data.review.status).toBe("ok");
    expect(weread.fetchWeek).toHaveBeenCalledWith("2026-12-14");
    expect(flomo.getDailyReview).toHaveBeenCalledTimes(1);
    expect(snapshots.map.has("2026-12-20")).toBe(true);
  });

  it("isolates a source failure and never leaks raw error text", async () => {
    const { now, dida, weread, flomo, snapshots } = fakes({
      dida: {
        listOpen: vi.fn(async () => {
          throw new Error("boom WEREAD_API_KEY=super-secret");
        }),
      },
    });
    const board = createBoardService({ timeZone: TZ, now, dida, weread, flomo, snapshots });

    const data = await board.today();
    expect(data.tasks.status).toBe("error");
    if (data.tasks.status === "error") {
      expect(data.tasks.message).not.toContain("super-secret");
      expect(data.tasks.message).toBe("这个模块暂时无法获取，请稍后再试。");
      expect(data.tasks.retryable).toBe(true);
    }
    expect(data.reading.status).toBe("ok");
    expect(data.review.status).toBe("ok");
  });

  it("passes through a SourceError's safe message", async () => {
    const { now, dida, weread, flomo, snapshots } = fakes({
      dida: {
        listOpen: vi.fn(async () => {
          throw new SourceError("dida", "滴答清单暂时无法获取，请稍后再试。");
        }),
      },
    });
    const board = createBoardService({ timeZone: TZ, now, dida, weread, flomo, snapshots });
    const data = await board.today();
    expect(data.tasks.status).toBe("error");
    if (data.tasks.status === "error") {
      expect(data.tasks.message).toBe("滴答清单暂时无法获取，请稍后再试。");
    }
  });

  it("returns safe empty modules when every source has no data", async () => {
    const { now, dida, weread, flomo, snapshots } = fakes();
    const board = createBoardService({ timeZone: TZ, now, dida, weread, flomo, snapshots });
    const data = await board.today();
    expect(data.tasks.status).toBe("ok");
    if (data.tasks.status === "ok") {
      expect(data.tasks.data).toEqual({ today: [], overdue: [], completedCount: 0 });
    }
    expect(data.reading.status).toBe("ok");
    if (data.reading.status === "ok") {
      expect(data.reading.data.topBooks).toEqual([]);
      expect(data.reading.data.compare).toBeNull();
    }
    expect(JSON.stringify(data)).not.toContain("NaN");
  });

  it("caches for the TTL and bypasses it with refresh", async () => {
    const { now, dida, weread, flomo, snapshots } = fakes();
    const board = createBoardService({
      timeZone: TZ,
      now,
      dida,
      weread,
      flomo,
      snapshots,
      cacheTtlMs: 60_000,
    });
    await board.today();
    await board.today();
    expect(dida.listOpen).toHaveBeenCalledTimes(1);
    await board.today({ refresh: true });
    expect(dida.listOpen).toHaveBeenCalledTimes(2);
    expect(flomo.getDailyReview).toHaveBeenCalledTimes(1);
  });

  it("rejects a malformed date with BadInputError", async () => {
    const { now, dida, weread, flomo, snapshots } = fakes();
    const board = createBoardService({ timeZone: TZ, now, dida, weread, flomo, snapshots });
    await expect(board.today({ date: "2026-13-40" })).rejects.toBeInstanceOf(BadInputError);
  });
});

describe("board service — weekly boundary", () => {
  it("treats Sunday as still-current and only marks the week complete on Monday", async () => {
    let nowDate = new Date("2026-12-20T00:05:00.000Z"); // Sunday 08:05 Shanghai
    const weekTask = makeTask("week-done", {
      status: 2,
      completedAt: "2026-12-15T02:00:00.000Z",
    });
    const prevTask = makeTask("prev-done", {
      status: 2,
      completedAt: "2026-12-08T02:00:00.000Z",
    });

    const dida: DidaSource = {
      listOpen: vi.fn(async () => []),
      listCompleted: vi.fn(async (start: string, end: string) => {
        if (start === "2026-12-14") return [weekTask];
        if (start === "2026-12-07" && end === "2026-12-13") return [prevTask];
        return [];
      }),
    };
    const weread: WereadClient = {
      fetchWeek: vi.fn(async (weekStart: string) =>
        weekStart === "2026-12-14"
          ? rawWeek({ totalReadTime: 198 * 60 })
          : weekStart === "2026-12-07"
            ? rawWeek({ totalReadTime: 145 * 60 })
            : rawWeek(),
      ),
    };
    const { flomo, snapshots } = fakes();
    const board = createBoardService({
      timeZone: TZ,
      now: () => nowDate,
      dida,
      weread,
      flomo,
      snapshots,
    });

    const sunday = await board.weekly({ weekStart: "2026-12-14" });
    expect(sunday.isComplete).toBe(false);
    expect(sunday.isCurrent).toBe(true);
    if (sunday.tasks.status === "ok") expect(sunday.tasks.data.previousCount).toBeNull();
    if (sunday.reading.status === "ok") expect(sunday.reading.data.previousTotalSeconds).toBeNull();

    nowDate = new Date("2026-12-21T00:05:00.000Z"); // Monday 08:05 Shanghai
    const monday = await board.weekly({ weekStart: "2026-12-14", refresh: true });
    expect(monday.isComplete).toBe(true);
    expect(monday.isCurrent).toBe(false);
    if (monday.tasks.status === "ok") expect(monday.tasks.data.previousCount).toBe(1);
    if (monday.reading.status === "ok") expect(monday.reading.data.previousTotalSeconds).toBe(145 * 60);
  });

  it("rejects a weekStart that is not a Monday", async () => {
    const { now, dida, weread, flomo, snapshots } = fakes();
    const board = createBoardService({ timeZone: TZ, now, dida, weread, flomo, snapshots });
    await expect(board.weekly({ weekStart: "2026-12-15" })).rejects.toBeInstanceOf(BadInputError);
  });
});
