import { describe, expect, it } from "vitest";
import type { ProjectRef, Task } from "../shared/types";
import { classifyTodayTasks, completedTasksOn, weeklyTaskSummary } from "../server/domain/tasks";

const TZ = "Asia/Shanghai";
const work: ProjectRef = { id: "work", name: "工作", color: "#6688aa" };
const study: ProjectRef = { id: "study", name: "学习", color: "#6f9c80" };
const life: ProjectRef = { id: "life", name: "生活", color: "#c6a251" };

function task(id: string, over: Partial<Task> = {}): Task {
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

describe("classifyTodayTasks", () => {
  it("classifies due / overdue / completed using the Shanghai calendar day", () => {
    const tasks = [
      task("today-start", { dueAt: "2026-12-19T16:00:00.000Z", priority: 1 }),
      task("today-end", { dueAt: "2026-12-20T15:59:59.999Z", priority: 5 }),
      task("next-day", { dueAt: "2026-12-20T16:00:00.000Z" }),
      task("overdue", { dueAt: "2026-12-19T15:59:59.999Z", priority: 3 }),
      task("completed", {
        status: 2,
        dueAt: "2026-12-20T01:00:00.000Z",
        completedAt: "2026-12-20T03:00:00.000Z",
      }),
      task("undated", { dueAt: null }),
      task("abandoned", { status: -1, dueAt: "2026-12-20T01:00:00.000Z" }),
    ];

    const result = classifyTodayTasks(tasks, "2026-12-20", TZ);
    expect(result.today.map((t) => t.id)).toEqual(["today-end", "today-start"]);
    expect(result.overdue.map((t) => t.id)).toEqual(["overdue"]);
    expect(result.completedCount).toBe(1);
  });
});

describe("completedTasksOn", () => {
  it("takes only completed tasks on that local day, sorted by completion time", () => {
    const tasks = [
      task("midnight", {
        status: 2,
        completedAt: "2026-12-19T16:00:00.000Z",
      }),
      task("morning", {
        status: 2,
        completedAt: "2026-12-20T03:00:00.000Z",
      }),
      task("next-midnight", {
        status: 2,
        completedAt: "2026-12-20T16:00:00.000Z",
      }),
      task("open", { completedAt: null }),
    ];
    const result = completedTasksOn(tasks, "2026-12-20", TZ);
    expect(result.count).toBe(2);
    expect(result.tasks.map((t) => t.id)).toEqual(["midnight", "morning"]);
  });
});

describe("weeklyTaskSummary", () => {
  it("buckets by Shanghai day and by project, and ignores outside-week tasks", () => {
    const tasks = [
      task("mon", { status: 2, completedAt: "2026-12-14T02:00:00.000Z", project: work }),
      task("tue", { status: 2, completedAt: "2026-12-15T02:00:00.000Z", project: study }),
      task("sun-1", { status: 2, completedAt: "2026-12-20T03:00:00.000Z", project: work }),
      task("sun-2", { status: 2, completedAt: "2026-12-20T05:00:00.000Z", project: life }),
      task("prev-week", { status: 2, completedAt: "2026-12-13T03:00:00.000Z", project: work }),
      task("open", { status: 0 }),
    ];
    const summary = weeklyTaskSummary(tasks, "2026-12-14", TZ, 5);

    expect(summary.count).toBe(4);
    expect(summary.byDay).toEqual([1, 1, 0, 0, 0, 0, 2]);
    expect(summary.previousCount).toBe(5);
    expect(summary.tasks.map((t) => t.id)).toEqual(["mon", "tue", "sun-1", "sun-2"]);
    expect(summary.byProject.map((p) => [p.name, p.count])).toEqual([
      ["工作", 2],
      ["学习", 1],
      ["生活", 1],
    ]);
  });
});
