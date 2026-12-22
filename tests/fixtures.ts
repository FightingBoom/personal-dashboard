import type {
  Memo,
  ReadingSummary,
  ReviewData,
  ReviewSnapshot,
  Task,
  TodayData,
  WeeklyData,
} from "../shared/types";

const TZ_DATE = "2026-12-20";

export function makeTask(id: string, over: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    project: { id: "work", name: "工作", color: "#6688aa" },
    priority: 3,
    status: 0,
    dueAt: "2026-12-20T02:00:00.000Z",
    completedAt: null,
    isAllDay: false,
    ...over,
  };
}

export function makeMemo(id: string, over: Partial<Memo> = {}): Memo {
  return {
    id,
    contentHtml: `<p>第 ${id} 条旧笔记</p>`,
    tags: ["思考"],
    createdAt: "2025-11-03T00:00:00.000Z",
    updatedAt: "2025-11-03T00:00:00.000Z",
    url: "https://v.flomoapp.com/mine/?memo_id=" + id,
    wordCount: 20,
    ...over,
  };
}

export function makeReading(over: Partial<ReadingSummary> = {}): ReadingSummary {
  return {
    weekStart: "2026-12-14",
    weekEnd: "2026-12-20",
    totalSeconds: 198 * 60,
    readDays: 6,
    dayAverageSeconds: 1680,
    todaySeconds: 46 * 60,
    daily: [12, 0, 28, 22, 40, 50, 46].map((m, i) => ({
      date: `2026-12-${String(14 + i).padStart(2, "0")}`,
      seconds: m * 60,
    })),
    compare: 0.24,
    topBooks: [
      { title: "人类简史", author: "尤瓦尔·赫拉利", seconds: 92 * 60, readerLink: null },
      { title: "瓦尔登湖", author: "亨利·戴维·梭罗", seconds: 54 * 60, readerLink: null },
      { title: "小王子", author: "安托万·德·圣-埃克苏佩里", seconds: 41 * 60, readerLink: null },
    ],
    notesCount: 11,
    previousTotalSeconds: null,
    ...over,
  };
}

export function makeReviewSnapshot(over: Partial<ReviewSnapshot> = {}): ReviewSnapshot {
  return {
    date: TZ_DATE,
    fetchedAt: "2026-12-20T00:02:00.000Z",
    memos: Array.from({ length: 15 }, (_, i) => makeMemo(`m${i + 1}`)),
    ...over,
  };
}

export function makeTodayData(over: Partial<TodayData> = {}): TodayData {
  const tasks = [
    makeTask("today-1", { title: "整理本周的读书摘录", priority: 3 }),
    makeTask("today-2", { title: "给绿植浇水", priority: 1, isAllDay: true }),
    makeTask("today-3", { title: "回复合作方的邮件", priority: 5, dueAt: "2026-12-20T08:30:00.000Z" }),
  ];
  const overdue = [
    makeTask("overdue-1", { title: "把报销单交给 HR", priority: 5, dueAt: "2026-12-18T00:00:00.000Z" }),
  ];
  return {
    date: TZ_DATE,
    tasks: {
      status: "ok",
      fetchedAt: "2026-12-20T00:05:00.000Z",
      data: { today: tasks, overdue, completedCount: 0 },
    },
    reading: {
      status: "ok",
      fetchedAt: "2026-12-20T00:05:00.000Z",
      data: makeReading(),
    },
    review: {
      status: "ok",
      fetchedAt: "2026-12-20T00:02:00.000Z",
      data: makeReviewSnapshot(),
    },
    ...over,
  };
}

export function makeReviewData(over: Partial<ReviewData> = {}): ReviewData {
  return {
    date: TZ_DATE,
    completedTasks: {
      status: "ok",
      fetchedAt: "2026-12-20T13:40:00.000Z",
      data: {
        count: 6,
        tasks: [
          makeTask("c1", { title: "晨间散步 20 分钟", status: 2, completedAt: "2026-12-20T00:10:00.000Z", priority: 1, project: { id: "life", name: "生活", color: "#c6a251" } }),
          makeTask("c2", { title: "预约年度体检", status: 2, completedAt: "2026-12-20T02:15:00.000Z", priority: 1 }),
          makeTask("c3", { title: "整理会议纪要", status: 2, completedAt: "2026-12-20T06:30:00.000Z", priority: 3 }),
          makeTask("c4", { title: "完成项目复盘", status: 2, completedAt: "2026-12-20T09:20:00.000Z", priority: 5 }),
          makeTask("c5", { title: "清理下载文件夹", status: 2, completedAt: "2026-12-20T11:30:00.000Z", priority: 1 }),
          makeTask("c6", { title: "读《人类简史》第三章", status: 2, completedAt: "2026-12-20T13:05:00.000Z", priority: 3 }),
        ],
      },
    },
    readingToday: {
      status: "ok",
      fetchedAt: "2026-12-20T13:40:00.000Z",
      data: makeReading(),
    },
    notesToday: {
      status: "ok",
      fetchedAt: "2026-12-20T13:40:00.000Z",
      data: [
        makeMemo("n1", { contentHtml: "<p>把桌面收拾干净，泡了杯茶。</p>", createdAt: "2026-12-20T01:40:00.000Z" }),
        makeMemo("n2", { contentHtml: "<p>今天读到一个提醒：<mark>不必把每一个想法都变成待办</mark>。</p>", createdAt: "2026-12-20T13:15:00.000Z" }),
      ],
    },
    review: {
      status: "ok",
      fetchedAt: "2026-12-20T00:02:00.000Z",
      data: makeReviewSnapshot(),
    },
    ...over,
  };
}

export function makeWeeklyData(over: Partial<WeeklyData> = {}): WeeklyData {
  const byDay = [1, 0, 0, 1, 0, 0, 6];
  const taskNames = [
    "更新周计划",
    "完成季度资料归档",
    "晨间散步 20 分钟",
    "预约年度体检",
    "整理会议纪要",
    "完成项目复盘",
    "清理下载文件夹",
    "读《人类简史》第三章",
  ];
  const tasks = taskNames.slice(0, 8).map((title, i) =>
    makeTask(`wt${i}`, {
      title,
      status: 2,
      completedAt: `2026-12-${String((i < 2 ? 14 : 20) + (i === 1 ? 3 : 0)).padStart(2, "0")}T02:00:00.000Z`,
    }),
  );
  const notes = [1, 2, 3, 4].map((n) =>
    makeMemo(`wn${n}`, {
      contentHtml: `<p>这一周的第 ${n} 条随手记</p>`,
      createdAt: `2026-12-${12 + n}T01:00:00.000Z`,
    }),
  );

  return {
    weekStart: "2026-12-14",
    weekEnd: "2026-12-20",
    todayDate: TZ_DATE,
    isComplete: false,
    isCurrent: true,
    tasks: {
      status: "ok",
      fetchedAt: "2026-12-20T13:40:00.000Z",
      data: {
        count: 8,
        byDay,
        byProject: [
          { id: "work", name: "工作", color: "#6688aa", count: 4 },
          { id: "study", name: "学习", color: "#6f9c80", count: 2 },
          { id: "life", name: "生活", color: "#c6a251", count: 2 },
        ],
        previousCount: null,
        tasks,
      },
    },
    reading: {
      status: "ok",
      fetchedAt: "2026-12-20T13:40:00.000Z",
      data: makeReading(),
    },
    notes: {
      status: "ok",
      fetchedAt: "2026-12-20T13:40:00.000Z",
      data: { count: 4, memos: notes },
    },
    ...over,
  };
}
